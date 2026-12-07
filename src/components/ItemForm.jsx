import { useState } from 'react'
import Sheet from './Sheet.jsx'
import { confirmDialog } from './Dialog.jsx'
import { MAX_SOURCE, MAX_TEXT, TYPES, TYPE_KEYS } from '../model.js'

const PLACEHOLDER = {
  quote: '예) 천 리 길도 한 걸음부터.',
  promise: '예) 화내기 전에 숨 세 번 쉬기.',
  todo: '예) 엄마한테 전화하기',
}

// 카드 추가·수정 시트. item이 있으면 수정, 없으면 새로 만들기.
export default function ItemForm({ item, defaultType = 'quote', onSave, onDelete, onBulk, onClose }) {
  const [type, setType] = useState(item?.type ?? defaultType)
  const [text, setText] = useState(item?.text ?? '')
  const [source, setSource] = useState(item?.source ?? '')
  const [star, setStar] = useState(item?.star ?? false)
  const [done, setDone] = useState(item?.done ?? false)

  const submit = (e) => {
    e.preventDefault()
    if (!text.trim()) return
    onSave({ type, text: text.trim(), source: source.trim(), star, done: type === 'todo' && done })
  }

  const remove = async () => {
    const ok = await confirmDialog({
      title: '이 카드를 지울까요?',
      message: '지운 카드는 되돌릴 수 없어요.',
      confirmText: '지우기',
      tone: 'danger',
    })
    if (ok) onDelete()
  }

  return (
    <Sheet title={item ? '카드 고치기' : '새 카드'} onDismiss={onClose}>
      <form className="form" onSubmit={submit}>
        {!item && (
          <button type="button" className="bulk-link" onClick={onBulk}>
            📋 여러 줄 한 번에 추가하기 ›
          </button>
        )}
        <div className="segment three" role="radiogroup" aria-label="종류">
          {TYPE_KEYS.map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={type === k}
              className={type === k ? 'active' : ''}
              onClick={() => setType(k)}
            >
              {TYPES[k].icon} {TYPES[k].label}
            </button>
          ))}
        </div>

        <label>
          <span className="label">{TYPES[type].hint}</span>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={PLACEHOLDER[type]}
            maxLength={MAX_TEXT}
            rows={4}
            autoFocus={!item}
            required
          />
          <span className="counter tiny muted">
            {text.length}/{MAX_TEXT}
          </span>
        </label>

        <label>
          <span className="label">{type === 'quote' ? '누가 한 말인가요? (선택)' : '메모 (선택)'}</span>
          <input
            value={source}
            onChange={(e) => setSource(e.target.value)}
            maxLength={MAX_SOURCE}
            placeholder={type === 'quote' ? '예) 벤저민 프랭클린' : '예) 2026년 목표'}
          />
        </label>

        <label className="switch-row">
          <span>
            <strong>★ 중요</strong>
            <span className="muted small"> — 더 자주 튀어나와요</span>
          </span>
          <input type="checkbox" className="switch" checked={star} onChange={(e) => setStar(e.target.checked)} />
        </label>

        {type === 'todo' && (
          <label className="switch-row">
            <span>
              <strong>완료</strong>
              <span className="muted small"> — 끝난 일은 튀어나오지 않아요</span>
            </span>
            <input type="checkbox" className="switch" checked={done} onChange={(e) => setDone(e.target.checked)} />
          </label>
        )}

        <div className="form-actions">
          {item && (
            <button type="button" className="danger-btn" onClick={remove}>
              지우기
            </button>
          )}
          <button type="submit" className="primary-btn grow" disabled={!text.trim()}>
            저장
          </button>
        </div>
      </form>
    </Sheet>
  )
}
