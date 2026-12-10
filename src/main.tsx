import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { isFirebaseConfigured } from './lib/firebaseConfig'
import './index.css'
import App from './App.tsx'
import { SetupEnvPage } from './pages/SetupEnvPage.tsx'

registerSW({ immediate: true })

// Após um deploy, uma aba antiga pode pedir um arquivo que não existe mais:
// recarrega uma vez para pegar a versão nova.
window.addEventListener('vite:preloadError', () => {
  const last = Number(sessionStorage.getItem('chunk-reload') ?? 0)
  if (Date.now() - last < 30_000) return
  sessionStorage.setItem('chunk-reload', String(Date.now()))
  window.location.reload()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isFirebaseConfigured() ? <App /> : <SetupEnvPage />}
  </StrictMode>,
)
