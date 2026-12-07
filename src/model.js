// 카드 종류, 데이터 모양 검사, 튀어나올 카드 고르기.

export const TYPES = {
  quote: { label: '명언', icon: '💬', hint: '마음에 새길 문장' },
  promise: { label: '다짐', icon: '🔥', hint: '나에게 하는 약속' },
  todo: { label: '할 일', icon: '✅', hint: '잊지 말아야 할 일' },
}
export const TYPE_KEYS = Object.keys(TYPES)

export const MAX_TEXT = 500
export const MAX_SOURCE = 60
const MAX_ITEMS = 2000

export const DEFAULT_SETTINGS = {
  popup: true, // 앱을 열 때 카드 띄우기
  popupTypes: ['quote', 'promise', 'todo'],
}

export const newId = () => crypto.randomUUID()

export function sampleData() {
  const now = Date.now()
  const item = (type, text, source = '', star = false) => ({
    id: newId(), type, text, source, star, done: false, createdAt: now, updatedAt: now, lastShown: 0, shownCount: 0,
  })
  return {
    items: [
      item('quote', '천 리 길도 한 걸음부터.', '속담', true),
      item('quote', '오늘 할 수 있는 일을 내일로 미루지 마라.', '벤저민 프랭클린'),
      item('promise', '남과 비교하지 말고, 어제의 나와 비교하기.', '', true),
      item('todo', '오늘 물 2L 마시기'),
    ],
    settings: { ...DEFAULT_SETTINGS },
  }
}

const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '')
const num = (v) => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0)

/** 폰에서 읽은 데이터나 드라이브에서 받은 백업을 믿지 않고, 모양을 검사해서 깨끗한 데이터로 만든다. */
export function sanitize(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.items)) throw new Error('데이터 모양이 올바르지 않아요.')
  const seen = new Set()
  const items = []
  for (const it of raw.items.slice(0, MAX_ITEMS)) {
    if (!it || typeof it !== 'object') continue
    const text = str(it.text, MAX_TEXT).trim()
    const id = typeof it.id === 'string' && /^[\w-]{1,64}$/.test(it.id) && !seen.has(it.id) ? it.id : newId()
    if (!text || !TYPES[it.type]) continue
    seen.add(id)
    items.push({
      id,
      type: it.type,
      text,
      source: str(it.source, MAX_SOURCE).trim(),
      star: it.star === true,
      done: it.done === true,
      createdAt: num(it.createdAt),
      updatedAt: num(it.updatedAt),
      lastShown: num(it.lastShown),
      shownCount: num(it.shownCount),
    })
  }
  const s = raw.settings && typeof raw.settings === 'object' ? raw.settings : {}
  const popupTypes = Array.isArray(s.popupTypes) ? TYPE_KEYS.filter((t) => s.popupTypes.includes(t)) : DEFAULT_SETTINGS.popupTypes
  return {
    items,
    settings: { popup: s.popup !== false, popupTypes: popupTypes.length ? popupTypes : DEFAULT_SETTINGS.popupTypes },
  }
}

const DAY = 86_400_000

/**
 * 튀어나올 카드를 하나 고른다.
 * ⭐ 중요 카드는 3배, 한 번도 안 본 카드는 3배, 오래 안 본 카드일수록(최대 2주) 최대 3배까지 더 잘 나온다.
 * 이번에 이미 본 카드(skip)는 다른 카드가 남아 있는 동안 다시 나오지 않는다. 끝난 할 일은 나오지 않는다.
 */
export function pickCard(items, types, skip = new Set(), now = Date.now()) {
  const shown = items.filter((i) => types.includes(i.type) && !(i.type === 'todo' && i.done))
  const pool = shown.filter((i) => !skip.has(i.id))
  if (!pool.length) return null
  const weights = pool.map((i) => {
    const fresh = i.lastShown ? 1 + Math.min((now - i.lastShown) / DAY, 14) / 7 : 3
    return (i.star ? 3 : 1) * fresh
  })
  let r = Math.random() * weights.reduce((a, b) => a + b, 0)
  for (let k = 0; k < pool.length; k++) {
    r -= weights[k]
    if (r <= 0) return pool[k]
  }
  return pool[pool.length - 1]
}

export const countPopupCards = (items, types) =>
  items.filter((i) => types.includes(i.type) && !(i.type === 'todo' && i.done)).length
