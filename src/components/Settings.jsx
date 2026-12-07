import { useEffect, useState } from 'react'
import Sheet from './Sheet.jsx'
import { alertDialog, confirmDialog } from './Dialog.jsx'
import { askPassword } from './Prompts.jsx'
import * as google from '../google.js'
import { MIN_PASSWORD, downloadBackup, openBackup, setBackupPassword, storedBackupKey, uploadBackup } from '../backup.js'
import { WrongKeyError } from '../crypto.js'
import { MAX_DAILY, TYPES, TYPE_KEYS } from '../model.js'

const LAST_KEY = 'myeongsim-last-backup'

const fmt = (iso) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

const PW_MESSAGE =
  `백업 파일을 잠그는 비밀번호예요. ${MIN_PASSWORD}자 이상, PIN과 다르게 정하는 걸 권해요.\n` +
  '폰을 바꾸거나 앱을 지웠을 때 이 비밀번호가 있어야 백업을 열 수 있어요. 잊으면 아무도 되살릴 수 없으니 꼭 따로 적어 두세요.'

export default function Settings({ data, lockOn, onChangeSettings, onEnableLock, onDisableLock, onChangePin, onLockNow, onRestore, onWipe, onClose }) {
  const { settings } = data
  const [busy, setBusy] = useState('')
  const [last, setLast] = useState(() => localStorage.getItem(LAST_KEY) || '')
  const [hasKey, setHasKey] = useState(false)

  useEffect(() => {
    storedBackupKey().then((k) => setHasKey(Boolean(k)))
    // 로그인 팝업이 막히지 않게 구글 스크립트를 미리 불러 둔다
    if (google.hasGoogleClient) google.prepareSignIn().catch(() => {})
  }, [])

  const toggleType = (k) => {
    const has = settings.popupTypes.includes(k)
    if (has && settings.popupTypes.length === 1) return // 하나는 남긴다
    onChangeSettings({ popupTypes: has ? settings.popupTypes.filter((t) => t !== k) : [...settings.popupTypes, k] })
  }

  // 버튼을 누른 직후 바로 로그인 창을 띄워야 브라우저가 막지 않는다.
  const withDrive = (label, fn) => async () => {
    try {
      if (!google.isSignedIn()) await google.signIn()
      setBusy(label)
      await fn()
    } catch (err) {
      await alertDialog({ title: '드라이브 작업을 하지 못했어요', message: err.message || String(err), tone: 'warn' })
    } finally {
      setBusy('')
    }
  }

  const doUpload = async (bk) => {
    const savedAt = await uploadBackup(data, bk)
    localStorage.setItem(LAST_KEY, savedAt)
    setLast(savedAt)
  }

  const backup = withDrive('백업하는 중…', async () => {
    let bk = await storedBackupKey()
    if (!bk) {
      // 이 기기에서 처음 백업: 드라이브에 이미 백업이 있으면 덮어쓰기 전에 알려 준다
      const existing = await downloadBackup()
      if (existing) {
        const ok = await confirmDialog({
          title: '드라이브에 예전 백업이 있어요',
          message: `${fmt(existing.savedAt)}에 만든 백업이 있어요. 새 비밀번호로 백업하면 예전 백업은 덮어써져요.\n\n예전 내용이 필요하면 먼저 '드라이브에서 불러오기'를 해 주세요.`,
          confirmText: '덮어쓰기',
          tone: 'warn',
        })
        if (!ok) return
      }
      setBusy('')
      const pw = await askPassword({ title: '백업 비밀번호 정하기', message: PW_MESSAGE, confirm: true, min: MIN_PASSWORD })
      if (!pw) return
      setBusy('암호화하는 중…')
      bk = await setBackupPassword(pw)
      setHasKey(true)
      setBusy('백업하는 중…')
    }
    await doUpload(bk)
    await alertDialog({ title: '백업했어요', message: `카드 ${data.items.length}개를 암호화해서 드라이브에 올렸어요.`, icon: '☁️' })
  })

  const restore = withDrive('불러오는 중…', async () => {
    const env = await downloadBackup()
    if (!env) {
      await alertDialog({ title: '백업이 없어요', message: '드라이브에서 명심 백업 파일을 찾지 못했어요.', tone: 'warn' })
      return
    }
    let restored = await openBackup(env).catch((err) => {
      if (err instanceof WrongKeyError) return null
      throw err
    })
    while (!restored) {
      setBusy('')
      const pw = await askPassword({ title: '백업 비밀번호', message: '백업을 만들 때 정한 비밀번호를 입력해 주세요.' })
      if (!pw) return
      setBusy('여는 중…')
      try {
        restored = await openBackup(env, pw)
        setHasKey(true)
      } catch (err) {
        if (!(err instanceof WrongKeyError)) throw err
        await alertDialog({ title: '비밀번호가 맞지 않아요', message: '다시 입력해 주세요.', tone: 'warn' })
      }
    }
    setBusy('')
    const ok = await confirmDialog({
      title: '백업으로 바꿀까요?',
      message: `${fmt(env.savedAt)} 백업 (카드 ${restored.items.length}개)\n\n지금 폰에 있는 카드 ${data.items.length}개는 백업 내용으로 바뀌어요.`,
      confirmText: '바꾸기',
      tone: 'warn',
    })
    if (ok) {
      onRestore(restored)
      await alertDialog({ title: '불러왔어요', message: `카드 ${restored.items.length}개를 되살렸어요.`, icon: '✨' })
    }
  })

  const changePassword = withDrive('바꾸는 중…', async () => {
    setBusy('')
    const pw = await askPassword({ title: '새 백업 비밀번호', message: PW_MESSAGE, confirm: true, min: MIN_PASSWORD })
    if (!pw) return
    setBusy('암호화하는 중…')
    const bk = await setBackupPassword(pw)
    setBusy('백업하는 중…')
    await doUpload(bk) // 드라이브 파일도 바로 새 비밀번호로 다시 잠근다
    await alertDialog({ title: '바꿨어요', message: '이제 백업은 새 비밀번호로만 열 수 있어요.', icon: '🔑' })
  })

  const wipe = async () => {
    const ok = await confirmDialog({
      title: '이 폰의 내용을 모두 지울까요?',
      message: '카드, 잠금, 이 기기에 기억된 백업 비밀번호가 지워져요. 드라이브 백업은 그대로 남아요.',
      confirmText: '모두 지우기',
      tone: 'danger',
    })
    if (ok) onWipe()
  }

  return (
    <Sheet title="설정" onDismiss={onClose}>
      <div className="settings">
        <section>
          <h3>🎴 튀어나오기</h3>
          <label className="switch-row">
            <span>
              앱을 열 때 카드 띄우기
              <span className="muted small block">다른 앱에 갔다가 1분 뒤 돌아와도 다시 떠요.</span>
            </span>
            <input
              type="checkbox"
              className="switch"
              checked={settings.popup}
              onChange={(e) => onChangeSettings({ popup: e.target.checked })}
            />
          </label>
          <div className="switch-row">
            <span>
              한 번에 보여 줄 카드
              <span className="muted small block">앱을 열 때마다 전체 카드에서 새로 골라요. ⭐ 중요한 카드와 오래 안 본 카드가 더 자주 나와요.</span>
            </span>
            <div className="stepper" role="group" aria-label="한 번에 보여 줄 카드 수">
              <button
                type="button"
                aria-label="한 장 줄이기"
                disabled={settings.dailyCount <= 1}
                onClick={() => onChangeSettings({ dailyCount: settings.dailyCount - 1 })}
              >
                −
              </button>
              <strong aria-live="polite">{settings.dailyCount}장</strong>
              <button
                type="button"
                aria-label="한 장 늘리기"
                disabled={settings.dailyCount >= MAX_DAILY}
                onClick={() => onChangeSettings({ dailyCount: settings.dailyCount + 1 })}
              >
                +
              </button>
            </div>
          </div>
          <p className="label">띄울 종류</p>
          <div className="chips">
            {TYPE_KEYS.map((k) => (
              <button
                key={k}
                type="button"
                className={`chip ${settings.popupTypes.includes(k) ? 'active' : ''}`}
                aria-pressed={settings.popupTypes.includes(k)}
                onClick={() => toggleType(k)}
              >
                {TYPES[k].icon} {TYPES[k].label}
              </button>
            ))}
          </div>
        </section>

        <section>
          <h3>🔒 잠금</h3>
          <label className="switch-row">
            <span>
              PIN 잠금
              <span className="muted small block">
                {lockOn
                  ? '켜짐 — 폰 안의 내용이 암호화돼 있어요. 1분 넘게 나갔다 오면 다시 잠겨요.'
                  : '꺼짐 — 폰을 만지는 사람은 누구나 볼 수 있어요.'}
              </span>
            </span>
            <input
              type="checkbox"
              className="switch"
              checked={lockOn}
              onChange={(e) => (e.target.checked ? onEnableLock() : onDisableLock())}
            />
          </label>
          {lockOn && (
            <div className="row-btns">
              <button type="button" className="chip" onClick={onChangePin}>
                PIN 바꾸기
              </button>
              <button type="button" className="chip" onClick={onLockNow}>
                지금 잠그기
              </button>
            </div>
          )}
        </section>

        <section>
          <h3>☁️ 드라이브 백업</h3>
          {google.hasGoogleClient ? (
            <>
              <p className="muted small">
                내 구글 드라이브의 '명심' 폴더에 <strong>암호화된 파일</strong>로 올려요. 백업 비밀번호 없이는 구글도 내용을 볼 수 없어요.
                이 앱은 자기가 만든 파일에만 접근해요.
              </p>
              <p className="small">
                {last ? `마지막 백업: ${fmt(last)}` : '아직 이 폰에서 백업한 적이 없어요.'}
              </p>
              <div className="row-btns">
                <button type="button" className="primary-btn" onClick={backup} disabled={Boolean(busy)}>
                  ☁ 지금 백업
                </button>
                <button type="button" className="chip" onClick={restore} disabled={Boolean(busy)}>
                  드라이브에서 불러오기
                </button>
              </div>
              {hasKey && (
                <button type="button" className="text-btn" onClick={changePassword} disabled={Boolean(busy)}>
                  백업 비밀번호 바꾸기
                </button>
              )}
              {busy && <p className="busy small">{busy}</p>}
            </>
          ) : (
            <p className="muted small">구글 클라이언트 ID가 설정되지 않아서 백업을 쓸 수 없어요. (.env.local)</p>
          )}
        </section>

        <section>
          <h3>🧹 초기화</h3>
          <button type="button" className="danger-btn" onClick={wipe}>
            이 폰의 내용 모두 지우기
          </button>
        </section>

        <p className="version tiny muted">버전 {__APP_VERSION__}</p>
      </div>
    </Sheet>
  )
}
