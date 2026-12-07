import { useEffect, useState } from 'react'

export const PIN_LENGTH = 6

// 6자리 숫자 PIN 입력판. 6자리가 채워지면 onComplete(pin)을 부른다.
// resetKey가 바뀌면 입력을 비운다. (틀렸을 때 다시 입력하게)
export default function PinPad({ title, subtitle, error, busy, waitUntil = 0, onComplete, footer, resetKey }) {
  const [pin, setPin] = useState('')
  const [now, setNow] = useState(Date.now())
  const waiting = waitUntil > now
  const disabled = busy || waiting

  useEffect(() => setPin(''), [resetKey])

  // 기다리는 시간 표시용 시계
  useEffect(() => {
    if (!waiting) return
    const t = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(t)
  }, [waiting])
  useEffect(() => setNow(Date.now()), [waitUntil])

  const press = (d) => {
    if (disabled || pin.length >= PIN_LENGTH) return
    const next = pin + d
    setPin(next)
    if (next.length === PIN_LENGTH) setTimeout(() => onComplete(next), 120) // 마지막 점이 찍히는 걸 보여 준 뒤
  }
  const back = () => !disabled && setPin((p) => p.slice(0, -1))

  // PC 키보드로도 입력
  useEffect(() => {
    const onKey = (e) => {
      if (/^\d$/.test(e.key)) press(e.key)
      else if (e.key === 'Backspace') back()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const secs = Math.ceil((waitUntil - now) / 1000)

  return (
    <div className="pin">
      <div className="pin-head">
        <div className="pin-lock" aria-hidden>
          🔒
        </div>
        <h2>{title}</h2>
        {subtitle && <p className="muted small">{subtitle}</p>}
      </div>
      <div className={`pin-dots ${error ? 'shake' : ''}`} key={error ? `e${resetKey}` : 'ok'} aria-label={`${pin.length}자리 입력됨`}>
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <span key={i} className={i < pin.length ? 'on' : ''} />
        ))}
      </div>
      <p className="pin-msg" role="status">
        {waiting ? `너무 많이 틀렸어요. ${secs}초 뒤에 다시 입력할 수 있어요.` : busy ? '확인하는 중…' : error || ' '}
      </p>
      <div className="pin-keys">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} type="button" className="pin-key" onClick={() => press(d)} disabled={disabled}>
            {d}
          </button>
        ))}
        <span />
        <button type="button" className="pin-key" onClick={() => press('0')} disabled={disabled}>
          0
        </button>
        <button type="button" className="pin-key fn" onClick={back} disabled={disabled} aria-label="지우기">
          ⌫
        </button>
      </div>
      {footer}
    </div>
  )
}
