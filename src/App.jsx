import { useCallback, useEffect, useRef, useState } from 'react'
import Popup from './components/Popup.jsx'
import ItemList from './components/ItemList.jsx'
import ItemForm from './components/ItemForm.jsx'
import BulkForm from './components/BulkForm.jsx'
import Settings from './components/Settings.jsx'
import LockScreen from './components/LockScreen.jsx'
import { alertDialog, confirmDialog } from './components/Dialog.jsx'
import { askPin } from './components/Prompts.jsx'
import { dailyCards, emptyData, isSample, makeItem, newId, sameDaily, todayCount } from './model.js'
import { loadPlain, makeLock, saveData, storedMode, unlockWithPin, wipeLocal } from './store.js'
import { forgetBackupKey } from './backup.js'
import { WrongKeyError } from './crypto.js'
import { takeImportFromHash } from './importLink.js'

// 링크(#add=...)로 받은 카드. 앱을 열 때 한 번만 읽고 주소에서 지운다.
const LINK_IMPORT = takeImportFromHash()

const AWAY_MS = 60_000 // 이만큼 넘게 다른 앱에 있다가 돌아오면 다시 잠그고/카드를 띄운다

function initialData() {
  const mode = storedMode()
  if (mode === 'pin') return null // 잠금 화면에서 연다
  try {
    return loadPlain() ?? emptyData()
  } catch {
    return emptyData()
  }
}

export default function App() {
  const [data, setData] = useState(initialData)
  const [locked, setLocked] = useState(() => storedMode() === 'pin')
  const [lockOn, setLockOn] = useState(() => storedMode() === 'pin')
  const [popup, setPopup] = useState(false)
  const [popupSeq, setPopupSeq] = useState(0)
  const [popupIds, setPopupIds] = useState([]) // 이번에 띄울 오늘의 카드
  const [editing, setEditing] = useState(null) // null | 'new' | 'bulk' | item
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [saveError, setSaveError] = useState('')
  const lockRef = useRef(null) // { key, salt, iter } 잠금이 켜져 있을 때만. 메모리에만 있고 저장하지 않는다.

  // 바뀔 때마다 폰에 저장 (잠금이 켜져 있으면 암호화해서).
  // 암호화는 비동기라서, 저장 순서가 뒤바뀌지 않게 앞 저장이 끝난 뒤에 다음 저장을 한다.
  const saving = useRef(Promise.resolve())
  useEffect(() => {
    if (!data || locked) return
    const lock = lockRef.current
    saving.current = saving.current
      .then(() => saveData(data, lock))
      .then(() => setSaveError(''))
      .catch(() => setSaveError('폰에 저장하지 못했어요. 저장 공간을 확인해 주세요.'))
  }, [data, locked])

  // 링크로 받은 카드: 내용이 준비되면(잠금이면 PIN을 푼 뒤) 확인을 받고 추가한다.
  const pendingImport = useRef(LINK_IMPORT)
  const [importTick, setImportTick] = useState(0)
  // 앱이 이미 열려 있을 때 링크를 누르면 페이지를 새로 불러오지 않고 주소의 # 뒷부분만 바뀐다
  useEffect(() => {
    const onHash = () => {
      const imp = takeImportFromHash()
      if (imp) {
        pendingImport.current = imp
        setImportTick((t) => t + 1)
      }
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  useEffect(() => {
    const imp = pendingImport.current
    if (!imp || !data || locked) return
    pendingImport.current = null
    const existing = new Set(data.items.map((i) => i.text))
    const fresh = imp.lines.filter((l) => !existing.has(l))
    const samples = data.items.filter(isSample).length
    ;(async () => {
      if (!fresh.length) {
        await alertDialog({ title: '이미 모두 들어 있어요', message: '링크의 문장이 이미 카드로 있어요.', icon: '✅' })
        openPopup(data)
        return
      }
      const preview = fresh.slice(0, 3).map((l) => `· ${l}`).join('\n') + (fresh.length > 3 ? `\n· … 외 ${fresh.length - 3}개` : '')
      const ok = await confirmDialog({
        title: `카드 ${fresh.length}장을 추가할까요?`,
        message: preview + (samples ? `\n\n처음에 들어 있던 예시 카드 ${samples}장은 지워요.` : ''),
        confirmText: '추가',
        icon: '📥',
      })
      if (!ok) {
        openPopup(data)
        return
      }
      const next = { ...data, items: [...data.items.filter((i) => !isSample(i)), ...fresh.map((t) => makeItem(imp.type, t))] }
      setData(next)
      openPopup(next, false)
    })()
  }, [data, locked, importTick])

  // 오늘의 카드를 정해서(처음이면 고르고 저장) 팝업을 연다.
  // auto: 앱을 열 때 저절로 띄우는 경우. 설정에서 꺼 두었거나 띄울 카드가 없으면 띄우지 않는다.
  const openPopup = (d, auto = true) => {
    if (!d || (auto && !d.settings.popup)) return
    const daily = dailyCards(d)
    if (auto && !daily.ids.length) return
    if (!sameDaily(daily, d.daily)) setData((cur) => (cur ? { ...cur, daily } : cur))
    setPopupIds(daily.ids)
    setPopupSeq((n) => n + 1) // 처음 카드부터 다시
    setPopup(true)
  }

  // 처음 열었을 때 바로 튀어나오기
  useEffect(() => {
    if (!locked && !pendingImport.current) openPopup(data)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const lockNow = useCallback(() => {
    lockRef.current = null
    setData(null) // 화면과 메모리에서 내용을 지운다
    setPopup(false)
    setEditing(null)
    setSettingsOpen(false)
    setLocked(true)
  }, [])

  // 다른 앱에 갔다가 돌아왔을 때
  const hiddenAt = useRef(0)
  const dataRef = useRef(data)
  dataRef.current = data
  useEffect(() => {
    const onVis = () => {
      if (document.hidden) {
        hiddenAt.current = Date.now()
        return
      }
      const away = hiddenAt.current && Date.now() - hiddenAt.current > AWAY_MS
      hiddenAt.current = 0
      if (!away) return
      if (lockRef.current) lockNow()
      else openPopup(dataRef.current)
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lockNow])

  const onUnlock = ({ data: d, lock }) => {
    lockRef.current = lock
    setData(d)
    setLocked(false)
    if (!pendingImport.current) openPopup(d)
  }

  const onReset = () => {
    lockRef.current = null
    setLockOn(false)
    setLocked(false)
    setData(emptyData())
  }

  // ---- 카드 고치기 ----
  const updateItem = (id, patch) =>
    setData((d) => ({ ...d, items: d.items.map((i) => (i.id === id ? { ...i, ...patch(i) } : i)) }))

  const toggleStar = (id) => updateItem(id, (i) => ({ star: !i.star, updatedAt: Date.now() }))
  const toggleDone = (id) => updateItem(id, (i) => ({ done: !i.done, updatedAt: Date.now() }))
  const markDone = (id) => updateItem(id, () => ({ done: true, updatedAt: Date.now() }))
  const markShown = useCallback(
    (id) => updateItem(id, (i) => ({ lastShown: Date.now(), shownCount: i.shownCount + 1 })),
    [],
  )

  const saveItem = (fields) => {
    const now = Date.now()
    if (editing === 'new') {
      setData((d) => ({
        ...d,
        items: [...d.items, { id: newId(), ...fields, createdAt: now, updatedAt: now, lastShown: 0, shownCount: 0 }],
      }))
    } else {
      updateItem(editing.id, () => ({ ...fields, updatedAt: now }))
    }
    setEditing(null)
  }

  const addBulk = ({ type, lines, removeSamples }) => {
    setData((d) => ({
      ...d,
      items: [...(removeSamples ? d.items.filter((i) => !isSample(i)) : d.items), ...lines.map((t) => makeItem(type, t))],
    }))
    setEditing(null)
    if (lines.length) alertDialog({ title: `카드 ${lines.length}장을 추가했어요`, message: '이제 앱을 열 때마다 튀어나와요.', icon: '✨' })
  }

  const deleteItem = () => {
    setData((d) => ({ ...d, items: d.items.filter((i) => i.id !== editing.id) }))
    setEditing(null)
  }

  // ---- 잠금 ----
  const enableLock = async () => {
    const pin = await askPin({ title: '새 PIN 6자리', subtitle: '앱을 열 때마다 입력해요. 잊으면 폰 안의 내용을 열 수 없어요.', confirm: true })
    if (!pin) return
    lockRef.current = await makeLock(pin)
    setLockOn(true)
    setData((d) => ({ ...d })) // 암호화해서 다시 저장
    await alertDialog({ title: '잠금을 켰어요', message: '이제 폰 안의 내용이 PIN으로 암호화돼요.', icon: '🔒' })
  }

  const disableLock = async () => {
    const ok = await confirmDialog({
      title: '잠금을 끌까요?',
      message: '폰 안의 내용이 암호화되지 않은 채로 저장되고, 폰을 만지는 사람은 누구나 볼 수 있어요.',
      confirmText: '끄기',
      tone: 'warn',
    })
    if (!ok) return
    lockRef.current = null
    setLockOn(false)
    setData((d) => ({ ...d }))
  }

  const changePin = async () => {
    const current = await askPin({ title: '지금 PIN 입력' })
    if (!current) return
    try {
      await unlockWithPin(current)
    } catch (err) {
      await alertDialog({ title: err instanceof WrongKeyError ? 'PIN이 맞지 않아요' : '확인하지 못했어요', tone: 'warn' })
      return
    }
    const pin = await askPin({ title: '새 PIN 6자리', confirm: true })
    if (!pin) return
    lockRef.current = await makeLock(pin)
    setData((d) => ({ ...d }))
    await alertDialog({ title: 'PIN을 바꿨어요', icon: '🔒' })
  }

  const wipe = async () => {
    wipeLocal()
    await forgetBackupKey()
    localStorage.removeItem('myeongsim-last-backup')
    localStorage.removeItem('myeongsim-backup-id')
    setSettingsOpen(false)
    onReset()
  }

  if (locked) return <LockScreen onUnlock={onUnlock} onReset={onReset} />
  if (!data) return null

  const popCount = todayCount(data)

  return (
    <div className="app">
      <header className="top">
        <h1 className="brand">명심</h1>
        <div className="top-actions">
          {lockOn && (
            <button type="button" className="icon-btn" aria-label="지금 잠그기" onClick={lockNow}>
              🔒
            </button>
          )}
          <button type="button" className="icon-btn" aria-label="설정" onClick={() => setSettingsOpen(true)}>
            ⚙
          </button>
        </div>
      </header>

      {saveError && <p className="banner banner-error">{saveError}</p>}

      <button type="button" className="hero" onClick={() => openPopup(data, false)} disabled={!popCount}>
        <span className="hero-icon" aria-hidden>
          🎴
        </span>
        <span>
          <strong>오늘의 카드 보기</strong>
          <span className="small block">{popCount ? `오늘의 카드 ${popCount}장 · 하루에 한 번 새로 골라요` : '띄울 카드가 없어요'}</span>
        </span>
      </button>

      <ItemList items={data.items} onEdit={setEditing} onToggleStar={toggleStar} onToggleDone={toggleDone} />

      <button type="button" className="fab" aria-label="카드 추가" onClick={() => setEditing('new')}>
        +
      </button>

      {popup && (
        <Popup
          key={popupSeq}
          items={data.items}
          ids={popupIds}
          onShown={markShown}
          onToggleStar={toggleStar}
          onDone={markDone}
          onClose={() => setPopup(false)}
        />
      )}

      {editing === 'bulk' && <BulkForm items={data.items} onAdd={addBulk} onClose={() => setEditing(null)} />}

      {editing && editing !== 'bulk' && (
        <ItemForm
          item={editing === 'new' ? null : editing}
          onSave={saveItem}
          onDelete={deleteItem}
          onBulk={() => setEditing('bulk')}
          onClose={() => setEditing(null)}
        />
      )}

      {settingsOpen && (
        <Settings
          data={data}
          lockOn={lockOn}
          onChangeSettings={(patch) => setData((d) => ({ ...d, settings: { ...d.settings, ...patch } }))}
          onEnableLock={enableLock}
          onDisableLock={disableLock}
          onChangePin={changePin}
          onLockNow={lockNow}
          onRestore={(restored) => setData(restored)}
          onWipe={wipe}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  )
}
