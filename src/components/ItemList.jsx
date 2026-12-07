import { useState } from 'react'
import { TYPES, TYPE_KEYS } from '../model.js'

const FILTERS = [
  { key: 'all', label: '전체' },
  ...TYPE_KEYS.map((k) => ({ key: k, label: `${TYPES[k].icon} ${TYPES[k].label}` })),
  { key: 'star', label: '★ 중요' },
]

export default function ItemList({ items, onEdit, onToggleStar, onToggleDone }) {
  const [filter, setFilter] = useState('all')

  const shown = items
    .filter((i) => (filter === 'all' ? true : filter === 'star' ? i.star : i.type === filter))
    // 중요 → 안 끝난 일 → 최근에 고친 순
    .sort((a, b) => b.star - a.star || a.done - b.done || b.updatedAt - a.updatedAt)

  return (
    <>
      <div className="filters" role="tablist">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            role="tab"
            aria-selected={filter === f.key}
            className={`chip ${filter === f.key ? 'active' : ''}`}
            onClick={() => setFilter(f.key)}
          >
            {f.label}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="empty muted">
          {items.length ? '이 분류에는 아직 카드가 없어요.' : '아래 + 버튼으로 첫 카드를 만들어 보세요.'}
        </p>
      ) : (
        <ul className="items">
          {shown.map((it) => (
            <li key={it.id} className={`item type-${it.type} ${it.done ? 'done' : ''}`}>
              {it.type === 'todo' ? (
                <button
                  type="button"
                  className={`check-btn ${it.done ? 'on' : ''}`}
                  aria-label={it.done ? '완료 취소' : '완료'}
                  aria-pressed={it.done}
                  onClick={() => onToggleDone(it.id)}
                >
                  {it.done ? '✓' : ''}
                </button>
              ) : (
                <span className="item-icon" aria-hidden>
                  {TYPES[it.type].icon}
                </span>
              )}
              <button type="button" className="item-body" onClick={() => onEdit(it)}>
                <span className="item-text">{it.text}</span>
                {it.source && <span className="item-source">— {it.source}</span>}
              </button>
              <button
                type="button"
                className={`star-btn ${it.star ? 'on' : ''}`}
                aria-label={it.star ? '중요 표시 빼기' : '중요 표시'}
                aria-pressed={it.star}
                onClick={() => onToggleStar(it.id)}
              >
                {it.star ? '★' : '☆'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
