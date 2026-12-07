import { useEffect, useRef, useState } from 'react'
import { TYPES, countPopupCards, pickCard } from '../model.js'

// 앱을 열면 확! 튀어나오는 전체 화면 카드.
// 넘기면(옆으로 밀거나 '다음') 이번에 안 본 카드 중에서 다시 고른다. 다 보면 끝 화면이 나온다.
export default function Popup({ items, types, onShown, onToggleStar, onDone, onClose }) {
  const skip = useRef(new Set())
  const [cardId, setCardId] = useState(() => pickCard(items, types)?.id ?? null)
  const [seq, setSeq] = useState(0) // 카드가 바뀔 때마다 등장 애니메이션을 다시 하기 위한 번호
  const [leaving, setLeaving] = useState(null) // 'left' | 'down'
  const total = useRef(countPopupCards(items, types)).current
  const drag = useRef(null)
  const cardRef = useRef(null)

  const card = items.find((i) => i.id === cardId) ?? null

  // 보여 준 카드는 '본 시각'을 기록한다. (오래 안 본 카드가 더 잘 나오게)
  useEffect(() => {
    if (cardId) {
      skip.current.add(cardId)
      onShown(cardId)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardId, seq])

  useEffect(() => {
    document.documentElement.classList.add('locked')
    const onKey = (e) => {
      if (e.key === 'Escape') close()
      if (e.key === 'ArrowRight' || e.key === ' ') next()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.documentElement.classList.remove('locked')
    }
  })

  const next = () => {
    if (leaving) return
    setLeaving('left')
    setTimeout(() => {
      setCardId(pickCard(items, types, skip.current)?.id ?? null)
      setSeq((s) => s + 1)
      setLeaving(null)
    }, 220)
  }

  const close = () => {
    if (leaving) return
    setLeaving('down')
    setTimeout(onClose, 200)
  }

  const done = () => {
    onDone(card.id)
    next()
  }

  // 옆으로 밀어서 넘기기
  const onPointerDown = (e) => {
    if (e.target.closest('button')) return
    drag.current = { x: e.clientX, id: e.pointerId }
    cardRef.current?.setPointerCapture(e.pointerId)
  }
  const onPointerMove = (e) => {
    if (!drag.current || !cardRef.current) return
    const dx = e.clientX - drag.current.x
    cardRef.current.style.transform = `translateX(${dx}px) rotate(${dx / 25}deg)`
  }
  const onPointerUp = (e) => {
    if (!drag.current) return
    const dx = e.clientX - drag.current.x
    drag.current = null
    if (cardRef.current) cardRef.current.style.transform = ''
    if (Math.abs(dx) > 70) next()
  }

  const seen = skip.current.size
  const t = card ? TYPES[card.type] : null
  const size = !card ? '' : card.text.length > 140 ? 'long' : card.text.length > 60 ? 'mid' : 'short'

  return (
    <div className={`popup ${leaving === 'down' ? 'popup-out' : ''}`} role="dialog" aria-modal="true" aria-label="오늘의 명심">
      <div className="popup-top">
        <span className="popup-title">오늘도 명심 ✦</span>
        <button type="button" className="icon-btn light" aria-label="닫기" onClick={close}>
          ✕
        </button>
      </div>

      {card ? (
        <div
          ref={cardRef}
          key={seq}
          className={`pop-card type-${card.type} ${leaving === 'left' ? 'card-out' : ''}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <div className="pop-card-head">
            <span className="badge">
              {t.icon} {t.label}
            </span>
            <button
              type="button"
              className={`star-btn ${card.star ? 'on' : ''}`}
              aria-label={card.star ? '중요 표시 빼기' : '중요 표시'}
              aria-pressed={card.star}
              onClick={() => onToggleStar(card.id)}
            >
              {card.star ? '★' : '☆'}
            </button>
          </div>
          <p className={`pop-text ${size}`}>{card.text}</p>
          {card.source && <p className="pop-source">— {card.source}</p>}
          <p className="pop-hint">옆으로 밀면 다음 카드</p>
        </div>
      ) : (
        <div key={seq} className="pop-card pop-end">
          <div className="pop-end-icon">🌱</div>
          <p className="pop-text short">{total ? '오늘 카드를 모두 봤어요' : '띄울 카드가 없어요'}</p>
          <p className="muted small">{total ? '마음에 새기고, 좋은 하루 보내요.' : '카드를 추가하면 여기에 튀어나와요.'}</p>
        </div>
      )}

      <div className="popup-actions">
        {card && card.type === 'todo' && (
          <button type="button" className="pop-btn ghost" onClick={done}>
            ✅ 완료했어요
          </button>
        )}
        {card && total > 1 && (
          <button type="button" className="pop-btn ghost" onClick={next}>
            다음 카드 › <span className="count">{Math.min(seen, total)}/{total}</span>
          </button>
        )}
        <button type="button" className="pop-btn main" onClick={close}>
          {card ? '명심할게요' : '닫기'}
        </button>
      </div>
    </div>
  )
}
