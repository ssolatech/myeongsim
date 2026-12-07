// 브라우저에 들어 있는 WebCrypto로 암호화한다. (외부 라이브러리 없음)
// - 비밀번호/PIN → PBKDF2(SHA-256, 60만 번 반복)로 256비트 키를 만든다. 반복이 많을수록 무차별 대입이 느려진다.
// - 내용은 AES-GCM으로 암호화한다. 키가 틀리거나 내용이 조금이라도 바뀌면 풀리지 않고 오류가 난다.
// - 만든 키는 밖으로 꺼낼 수 없는(non-extractable) 키다.
export const ITERATIONS = 600_000

const enc = new TextEncoder()
const dec = new TextDecoder()

export function toB64(bytes) {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s)
}

export function fromB64(text) {
  const s = atob(text)
  const out = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i)
  return out
}

export const randomBytes = (n) => crypto.getRandomValues(new Uint8Array(n))

export async function deriveKey(secret, salt, iterations = ITERATIONS) {
  const base = await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

export async function encryptJson(key, value) {
  const iv = randomBytes(12) // 암호화할 때마다 새로 만든다
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(value)))
  return { iv: toB64(iv), ct: toB64(new Uint8Array(ct)) }
}

/** 키가 틀리면 WrongKeyError */
export async function decryptJson(key, { iv, ct }) {
  let plain
  try {
    plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(iv) }, key, fromB64(ct))
  } catch {
    throw new WrongKeyError()
  }
  return JSON.parse(dec.decode(plain))
}

export class WrongKeyError extends Error {
  constructor() {
    super('비밀번호가 맞지 않아요.')
  }
}
