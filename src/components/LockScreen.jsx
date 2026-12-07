import { useState } from 'react'
import PinPad from './PinPad.jsx'
import { confirmDialog } from './Dialog.jsx'
import { WrongKeyError } from '../crypto.js'
import { clearFails, failState, recordFail, unlockWithPin, wipeLocal } from '../store.js'
import { forgetBackupKey } from '../backup.js'

// 잠금이 켜져 있을 때 앱을 열면 나오는 화면. PIN이 맞아야 폰 안의 암호화된 내용을 풀 수 있다.
export default function LockScreen({ onUnlock, onReset }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [reset, setReset] = useState(0)
  const [waitUntil, setWaitUntil] = useState(() => failState().until)

  const submit = async (pin) => {
    if (failState().until > Date.now()) return setReset((r) => r + 1)
    setBusy(true)
    try {
      const result = await unlockWithPin(pin)
      clearFails()
      onUnlock(result)
    } catch (err) {
      setBusy(false)
      if (err instanceof WrongKeyError) {
        const s = recordFail()
        setWaitUntil(s.until)
        setError(`PIN이 맞지 않아요. (${s.fails}번 틀림)`)
      } else {
        setError(err.message || '열지 못했어요.')
      }
      setReset((r) => r + 1)
    }
  }

  const forgot = async () => {
    const ok = await confirmDialog({
      title: 'PIN을 잊으셨나요?',
      message:
        'PIN 없이는 이 폰에 암호화된 내용을 열 수 없어요.\n\n' +
        '이 폰의 내용을 모두 지우고 처음부터 시작할 수 있어요. 드라이브에 백업해 두었다면, ' +
        '백업 비밀번호로 설정 > 드라이브에서 불러오기를 해서 되살릴 수 있어요.',
      confirmText: '지우고 새로 시작',
      tone: 'danger',
    })
    if (!ok) return
    wipeLocal()
    await forgetBackupKey() // 지운 뒤 다른 사람이 백업을 불러오지 못하게 백업 비밀번호를 다시 묻게 한다
    onReset()
  }

  return (
    <div className="lock-screen">
      <h1 className="brand">명심</h1>
      <PinPad
        title="PIN을 입력해 주세요"
        error={error}
        busy={busy}
        waitUntil={waitUntil}
        resetKey={reset}
        onComplete={submit}
        footer={
          <button type="button" className="text-btn" onClick={forgot}>
            PIN을 잊었어요
          </button>
        }
      />
    </div>
  )
}
