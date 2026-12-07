import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import PinPad from './PinPad.jsx'

// 어디서든 부를 수 있는 입력 창 두 가지. 화면에는 <PromptHost /> 하나만 두면 된다. (main.jsx)
//   const pin = await askPin({ title, confirm: true })        → 6자리 문자열 또는 null(취소)
//   const pw  = await askPassword({ title, message, confirm }) → 문자열 또는 null(취소)

let current = null
const listeners = new Set()
const emit = () => listeners.forEach((l) => l())

function show(options) {
  return new Promise((resolve) => {
    current?.resolve(null)
    current = { ...options, resolve }
    emit()
  })
}

function finish(value) {
  if (!current) return
  const { resolve } = current
  current = null
  emit()
  resolve(value)
}

export const askPin = ({ title, subtitle, confirm = false }) => show({ kind: 'pin', title, subtitle, confirm })
export const askPassword = ({ title, message, confirm = false, min = 1 }) =>
  show({ kind: 'password', title, message, confirm, min })

const subscribe = (l) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function PromptHost() {
  const p = useSyncExternalStore(subscribe, () => current)
  useEffect(() => {
    if (!p) return
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        finish(null)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [p])
  if (!p) return null
  return p.kind === 'pin' ? <PinPrompt key={p.title} p={p} /> : <PasswordPrompt p={p} />
}

function PinPrompt({ p }) {
  const [first, setFirst] = useState(null)
  const [error, setError] = useState('')
  const [reset, setReset] = useState(0)

  const onComplete = (pin) => {
    if (!p.confirm) return finish(pin)
    if (first === null) {
      setFirst(pin)
      setError('')
      setReset((r) => r + 1)
    } else if (pin === first) {
      finish(pin)
    } else {
      setFirst(null)
      setError('두 번 입력한 PIN이 달라요. 처음부터 다시 입력해 주세요.')
      setReset((r) => r + 1)
    }
  }

  return (
    <div className="full-overlay">
      <PinPad
        title={first === null ? p.title : 'PIN을 한 번 더 입력해 주세요'}
        subtitle={first === null ? p.subtitle : '확인을 위해 같은 숫자 6자리를 입력해요.'}
        error={error}
        resetKey={reset}
        onComplete={onComplete}
        footer={
          <button type="button" className="text-btn" onClick={() => finish(null)}>
            취소
          </button>
        }
      />
    </div>
  )
}

function PasswordPrompt({ p }) {
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef(null)
  useEffect(() => inputRef.current?.focus(), [])

  const submit = (e) => {
    e.preventDefault()
    if (pw.length < p.min) return setError(`${p.min}자 이상으로 정해 주세요.`)
    if (p.confirm && pw !== pw2) return setError('두 비밀번호가 달라요.')
    finish(pw)
  }

  return (
    <div className="dialog-dim">
      <form className="dialog prompt" onSubmit={submit} aria-labelledby="prompt-title">
        <div className="dialog-icon" aria-hidden>
          🔑
        </div>
        <h2 id="prompt-title">{p.title}</h2>
        {p.message && <p className="dialog-message">{p.message}</p>}
        <input
          ref={inputRef}
          type={show ? 'text' : 'password'}
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          placeholder="백업 비밀번호"
          autoComplete={p.confirm ? 'new-password' : 'current-password'}
          maxLength={128}
        />
        {p.confirm && (
          <input
            type={show ? 'text' : 'password'}
            value={pw2}
            onChange={(e) => setPw2(e.target.value)}
            placeholder="한 번 더 입력"
            autoComplete="new-password"
            maxLength={128}
          />
        )}
        <label className="check">
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> 비밀번호 보기
        </label>
        {error && <p className="error small">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="dialog-btn cancel" onClick={() => finish(null)}>
            취소
          </button>
          <button type="submit" className="dialog-btn ok">
            확인
          </button>
        </div>
      </form>
    </div>
  )
}
