import { useState } from 'react'
import Sheet from './Sheet.jsx'
import { MAX_BULK, TYPES, TYPE_KEYS, isSample, splitLines } from '../model.js'

// 여러 문장을 붙여 넣어 한 번에 카드로 만드는 시트. 한 줄 = 카드 한 장.
export default function BulkForm({ items, onAdd, onClose }) {
  const [type, setType] = useState('quote')
  const [text, setText] = useState('')
  const sampleCount = items.filter(isSample).length
  const [removeSamples, setRemoveSamples] = useState(sampleCount > 0)

  const existing = new Set(items.map((i) => i.text))
  const lines = splitLines(text)
  const fresh = lines.filter((l) => !existing.has(l))
  const dup = lines.length - fresh.length

  const submit = (e) => {
    e.preventDefault()
    if (fresh.length || (removeSamples && sampleCount)) onAdd({ type, lines: fresh, removeSamples: removeSamples && sampleCount > 0 })
  }

  return (
    <Sheet title="여러 줄 한 번에 추가" onDismiss={onClose}>
      <form className="form" onSubmit={submit}>
        <div className="segment three" role="radiogroup" aria-label="종류">
          {TYPE_KEYS.map((k) => (
            <button key={k} type="button" role="radio" aria-checked={type === k} className={type === k ? 'active' : ''} onClick={() => setType(k)}>
              {TYPES[k].icon} {TYPES[k].label}
            </button>
          ))}
        </div>

        <label>
          <span className="label">한 줄에 한 문장씩 적거나 붙여 넣어요. (최대 {MAX_BULK}줄)</span>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={'첫 번째 문장\n두 번째 문장\n세 번째 문장'}
            rows={9}
            maxLength={60_000}
            autoFocus
          />
          <span className="counter tiny muted">
            카드 {fresh.length}장{dup ? ` · 이미 있는 문장 ${dup}개는 빼요` : ''}
          </span>
        </label>

        {sampleCount > 0 && (
          <label className="switch-row">
            <span>
              <strong>예시 카드 {sampleCount}장 지우기</strong>
              <span className="muted small block">처음에 들어 있던 속담·물 마시기 같은 카드</span>
            </span>
            <input type="checkbox" className="switch" checked={removeSamples} onChange={(e) => setRemoveSamples(e.target.checked)} />
          </label>
        )}

        <div className="form-actions">
          <button type="submit" className="primary-btn grow" disabled={!fresh.length && !(removeSamples && sampleCount)}>
            {fresh.length ? `카드 ${fresh.length}장 추가` : '예시 카드 지우기'}
          </button>
        </div>
      </form>
    </Sheet>
  )
}
