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
  dailyCount: 4, // 하루에 보여 줄 카드 수
}
export const MAX_DAILY = 10

export const newId = () => crypto.randomUUID()

// 처음에는 빈 상태로 시작한다. 사용자의 문장은 코드(공개 저장소)에 넣지 않고 앱에서 직접 입력받는다.
export const emptyData = () => ({ items: [], settings: { ...DEFAULT_SETTINGS }, daily: null })

// 예전 버전이 처음 실행 때 넣던 예시 카드. '여러 줄 추가'에서 한 번에 지울 수 있게 알아보는 데만 쓴다.
const SAMPLE_TEXTS = new Set([
  '천 리 길도 한 걸음부터.',
  '오늘 할 수 있는 일을 내일로 미루지 마라.',
  '남과 비교하지 말고, 어제의 나와 비교하기.',
  '오늘 물 2L 마시기',
])
export const isSample = (item) => SAMPLE_TEXTS.has(item.text)

export const MAX_BULK = 200

/** 붙여 넣은 글을 줄 단위 카드 문장으로 나눈다. 빈 줄, 앞의 번호·글머리표, 겹치는 줄은 뺀다. */
export function splitLines(text) {
  const seen = new Set()
  const out = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/^\s*(?:[-*•·]|\d+[.)])\s*/, '').trim().slice(0, MAX_TEXT)
    if (!line || seen.has(line)) continue
    seen.add(line)
    out.push(line)
    if (out.length >= MAX_BULK) break
  }
  return out
}

export function makeItem(type, text, source = '', star = false) {
  const now = Date.now()
  return { id: newId(), type, text, source, star, done: false, createdAt: now, updatedAt: now, lastShown: 0, shownCount: 0 }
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
    settings: {
      popup: s.popup !== false,
      popupTypes: popupTypes.length ? popupTypes : DEFAULT_SETTINGS.popupTypes,
      dailyCount: Number.isInteger(s.dailyCount) && s.dailyCount >= 1 && s.dailyCount <= MAX_DAILY ? s.dailyCount : DEFAULT_SETTINGS.dailyCount,
    },
    daily: cleanDaily(raw.daily),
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


// ---- 오늘의 카드 ----
// 하루에 dailyCount장을 골라 data.daily = { date, ids }에 기억한다. (잠금이 켜져 있으면 함께 암호화된다)
// 그날은 몇 번을 열어도 같은 카드가 나오고, 날짜가 바뀌면 새로 고른다.

/** 이 폰 시간 기준 오늘 날짜 'YYYY-MM-DD' */
export function todayKey(now = Date.now()) {
  const d = new Date(now)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function cleanDaily(v) {
  if (!v || typeof v.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v.date) || !Array.isArray(v.ids)) return null
  return { date: v.date, ids: v.ids.filter((id) => typeof id === 'string').slice(0, MAX_DAILY) }
}

const eligible = (items, types) => items.filter((i) => types.includes(i.type) && !(i.type === 'todo' && i.done))

/**
 * 오늘의 카드 { date, ids }. 오늘 이미 고른 카드가 있으면 그대로 쓰고,
 * 지웠거나 끝낸 할 일이 빠져서 모자라거나 장수 설정이 바뀌었으면 그만큼만 채우거나 줄인다.
 */
export function dailyCards(data, now = Date.now()) {
  const { items, settings, daily } = data
  const date = todayKey(now)
  const pool = eligible(items, settings.popupTypes)
  const ok = new Set(pool.map((i) => i.id))
  const ids = daily?.date === date ? daily.ids.filter((id) => ok.has(id)).slice(0, settings.dailyCount) : []
  while (ids.length < settings.dailyCount) {
    const c = pickCard(pool, settings.popupTypes, new Set(ids), now)
    if (!c) break
    ids.push(c.id)
  }
  return { date, ids }
}

export const sameDaily = (a, b) => Boolean(a && b && a.date === b.date && a.ids.join() === b.ids.join())

/** 오늘 띄울 수 있는 카드 수 (하루 장수와 띄울 수 있는 카드 수 중 작은 쪽) */
export const todayCount = (data) => Math.min(data.settings.dailyCount, eligible(data.items, data.settings.popupTypes).length)
