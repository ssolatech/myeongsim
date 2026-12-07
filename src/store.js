// 폰(브라우저 localStorage)에 저장. 폰에 있는 내용이 원본이다.
// 잠금이 꺼져 있으면 그대로 저장하고, 잠금이 켜져 있으면 PIN으로 만든 키로 암호화해서 저장한다.
import { ITERATIONS, decryptJson, deriveKey, encryptJson, fromB64, randomBytes, toB64 } from './crypto.js'
import { sanitize } from './model.js'

const KEY = 'myeongsim-data'
const FAIL_KEY = 'myeongsim-fails'

/** 'none'(처음) | 'plain'(잠금 없음) | 'pin'(잠금) */
export function storedMode() {
  const env = readEnvelope()
  return env?.mode ?? 'none'
}

function readEnvelope() {
  try {
    const env = JSON.parse(localStorage.getItem(KEY))
    return env && (env.mode === 'plain' || env.mode === 'pin') ? env : null
  } catch {
    return null
  }
}

/** 잠금이 꺼져 있을 때 데이터 읽기 */
export function loadPlain() {
  const env = readEnvelope()
  return env?.mode === 'plain' ? sanitize(env.data) : null
}

/** PIN으로 열기. 틀리면 WrongKeyError. 성공하면 { data, lock } (lock은 다음 저장에 쓰는 키 정보) */
export async function unlockWithPin(pin) {
  const env = readEnvelope()
  if (env?.mode !== 'pin') throw new Error('잠금 정보가 없어요.')
  const salt = fromB64(env.salt)
  const iter = Number.isInteger(env.iter) && env.iter >= 100_000 ? env.iter : ITERATIONS
  const key = await deriveKey(pin, salt, iter)
  const data = sanitize(await decryptJson(key, env))
  return { data, lock: { key, salt: env.salt, iter } }
}

/** 새 PIN으로 잠금 정보(키) 만들기 */
export async function makeLock(pin) {
  const salt = randomBytes(16)
  return { key: await deriveKey(pin, salt), salt: toB64(salt), iter: ITERATIONS }
}

/** 저장. lock이 있으면 암호화, 없으면 그대로. */
export async function saveData(data, lock) {
  const env = lock
    ? { mode: 'pin', v: 1, salt: lock.salt, iter: lock.iter, ...(await encryptJson(lock.key, data)) }
    : { mode: 'plain', v: 1, data }
  localStorage.setItem(KEY, JSON.stringify(env))
}

export function wipeLocal() {
  localStorage.removeItem(KEY)
  localStorage.removeItem(FAIL_KEY)
}

// ---- PIN 여러 번 틀렸을 때 기다리기 ----
// 5번 틀리면 30초, 그 뒤로 틀릴 때마다 두 배(최대 1시간) 기다려야 다시 입력할 수 있다.

export function failState() {
  try {
    const s = JSON.parse(localStorage.getItem(FAIL_KEY))
    return { fails: num(s?.fails), until: num(s?.until) }
  } catch {
    return { fails: 0, until: 0 }
  }
}
const num = (v) => (Number.isFinite(v) && v > 0 ? v : 0)

export function recordFail() {
  const fails = failState().fails + 1
  const wait = fails >= 5 ? Math.min(30_000 * 2 ** (fails - 5), 3_600_000) : 0
  const state = { fails, until: wait ? Date.now() + wait : 0 }
  localStorage.setItem(FAIL_KEY, JSON.stringify(state))
  return state
}

export const clearFails = () => localStorage.removeItem(FAIL_KEY)
