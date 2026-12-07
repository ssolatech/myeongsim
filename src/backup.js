// 구글 드라이브 암호화 백업.
// 드라이브의 '명심' 폴더에 '명심-백업.enc.json' 파일 하나를 두고, 올릴 때마다 덮어쓴다.
// 파일 안에는 암호문만 들어 있다. 백업 비밀번호가 없으면 구글도, 파일을 가져간 사람도 내용을 읽을 수 없다.
// 백업 비밀번호로 만든 키는 이 기기의 IndexedDB에 꺼낼 수 없는 키로 기억해 두어서, 매번 입력하지 않아도 된다.
import * as google from './google.js'
import { ITERATIONS, decryptJson, deriveKey, encryptJson, fromB64, randomBytes, toB64 } from './crypto.js'
import { idbDel, idbGet, idbSet } from './idb.js'
import { sanitize } from './model.js'

const FOLDER = '명심'
const FILE = '명심-백업.enc.json'
const FILE_ID_KEY = 'myeongsim-backup-id'
const KEY_NAME = 'backup-key'
export const MIN_PASSWORD = 8

/** 이 기기에 기억된 백업 키 { key, salt, iter } 또는 undefined */
export const storedBackupKey = () => idbGet(KEY_NAME)
export const forgetBackupKey = () => idbDel(KEY_NAME)

/** 새 백업 비밀번호를 정하고 이 기기에 키를 기억한다. */
export async function setBackupPassword(password) {
  const salt = randomBytes(16)
  const bk = { key: await deriveKey(password, salt), salt: toB64(salt), iter: ITERATIONS }
  await idbSet(KEY_NAME, bk)
  return bk
}

async function findBackupFile() {
  const saved = localStorage.getItem(FILE_ID_KEY)
  if (saved) {
    try {
      const res = await google.readMeta(saved)
      if (!res.trashed) return saved
    } catch (err) {
      if (err.status !== 404 && err.status !== 403) throw err // 지워졌으면 이름으로 다시 찾는다
    }
  }
  const folder = await google.findFile(FOLDER, null, 'application/vnd.google-apps.folder')
  const found = folder ? await google.findFile(FILE, folder) : null
  if (found) localStorage.setItem(FILE_ID_KEY, found)
  return found
}

/** 지금 폰 내용을 암호화해서 드라이브에 올린다. */
export async function uploadBackup(data, bk) {
  const env = {
    app: 'myeongsim',
    v: 1,
    kdf: 'PBKDF2-SHA256',
    iter: bk.iter,
    salt: bk.salt,
    ...(await encryptJson(bk.key, data)),
    savedAt: new Date().toISOString(),
  }
  const blob = new Blob([JSON.stringify(env)], { type: 'application/json' })
  const id = await findBackupFile()
  if (id) {
    await google.updateFile(id, blob)
  } else {
    const folder = await google.ensureFolder(FOLDER)
    localStorage.setItem(FILE_ID_KEY, await google.createFile(FILE, folder, blob))
  }
  return env.savedAt
}

const B64 = /^[A-Za-z0-9+/]+={0,2}$/

/** 드라이브에서 백업 파일을 받는다. 없으면 null. (아직 풀지 않은 상태) */
export async function downloadBackup() {
  const id = await findBackupFile()
  if (!id) return null
  const text = await (await google.readFile(id)).text()
  if (text.length > 10_000_000) throw new Error('백업 파일이 너무 커요.')
  let env
  try {
    env = JSON.parse(text)
  } catch {
    throw new Error('백업 파일을 읽을 수 없어요.')
  }
  const ok =
    env?.app === 'myeongsim' &&
    [env.salt, env.iv, env.ct].every((v) => typeof v === 'string' && B64.test(v)) &&
    Number.isInteger(env.iter) &&
    env.iter >= 100_000 &&
    env.iter <= 10_000_000
  if (!ok) throw new Error('명심 백업 파일이 아니거나 손상됐어요.')
  return env
}

/**
 * 받은 백업을 푼다. password가 없으면 이 기기에 기억된 키로 시도한다.
 * 키가 맞지 않으면 WrongKeyError. password로 풀었으면 그 키를 이 기기에 기억한다.
 */
export async function openBackup(env, password) {
  let bk
  if (password) {
    bk = { key: await deriveKey(password, fromB64(env.salt), env.iter), salt: env.salt, iter: env.iter }
  } else {
    bk = await storedBackupKey()
    if (!bk || bk.salt !== env.salt) return null // 기억된 키가 없거나 다른 비밀번호로 만든 백업
  }
  const data = sanitize(await decryptJson(bk.key, env))
  if (password) await idbSet(KEY_NAME, bk)
  return data
}
