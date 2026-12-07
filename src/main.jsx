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
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}))
}
