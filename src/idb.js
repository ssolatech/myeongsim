// 백업 암호화 키를 이 기기에 기억해 두는 곳(IndexedDB).
// 키는 꺼낼 수 없는(non-extractable) CryptoKey 그대로 저장된다. 그래서 코드로도 키 값을 읽어 낼 수 없고,
// 이 앱 안에서 암호화/복호화에 쓰는 것만 된다.
const DB = 'myeongsim'
const STORE = 'keys'

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function run(mode, fn) {
  const db = await open()
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode)
      const req = fn(tx.objectStore(STORE))
      tx.oncomplete = () => resolve(req?.result)
      tx.onerror = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

export const idbGet = (k) => run('readonly', (s) => s.get(k)).catch(() => undefined)
export const idbSet = (k, v) => run('readwrite', (s) => s.put(v, k))
export const idbDel = (k) => run('readwrite', (s) => s.delete(k)).catch(() => {})
