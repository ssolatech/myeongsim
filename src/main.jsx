import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import { DialogHost } from './components/Dialog.jsx'
import { PromptHost } from './components/Prompts.jsx'
import './index.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
    <PromptHost />
    <DialogHost />
  </StrictMode>,
)

// 배포된 앱에서만 서비스 워커를 등록한다. (개발 중에는 캐시 때문에 헷갈리지 않게)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => null)
    if (!reg) return
    // 새 버전이 배포돼 있으면 새 서비스 워커가 자리를 잡는 순간 화면을 새로 고쳐 바로 적용한다.
    // (처음 설치할 때는 새로 고치지 않는다)
    const hadController = Boolean(navigator.serviceWorker.controller)
    let reloading = false
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading) return
      reloading = true
      location.reload()
    })
    // 홈 화면 앱은 다시 열어도 예전 화면을 이어서 보여 주므로, 돌아올 때마다 새 버전이 있는지 확인한다.
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) reg.update().catch(() => {})
    })
  })
}
