// 링크로 카드 가져오기: https://.../myeongsim/#add=<base64url(JSON {t: 종류, l: [문장...]})>
// '#' 뒷부분은 브라우저가 서버로 보내지 않는다. 그래서 문장이 GitHub 서버나 저장소에 남지 않는다.
// 읽은 뒤에는 주소창에서 바로 지운다. 실제로 추가하기 전에는 항상 사용자에게 확인을 받는다.
import { TYPES, splitLines } from './model.js'

export function encodeImport(type, lines) {
  const bytes = new TextEncoder().encode(JSON.stringify({ t: type, l: lines }))
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function decode(code) {
  const b64 = code.replace(/-/g, '+').replace(/_/g, '/')
  const s = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4))
  const bytes = Uint8Array.from(s, (c) => c.charCodeAt(0))
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
}

/** 주소에 가져올 카드가 있으면 { type, lines }를 돌려주고 주소에서 지운다. 없거나 잘못됐으면 null. */
export function takeImportFromHash() {
  const m = location.hash.match(/^#add=([A-Za-z0-9_-]{1,80000})$/)
  if (!m) return null
  history.replaceState(null, '', location.pathname + location.search)
  try {
    const raw = decode(m[1])
    const type = TYPES[raw?.t] ? raw.t : 'quote'
    const lines = Array.isArray(raw?.l) ? splitLines(raw.l.filter((x) => typeof x === 'string').join('\n')) : []
    return lines.length ? { type, lines } : null
  } catch {
    return null
  }
}
