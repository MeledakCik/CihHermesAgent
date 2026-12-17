import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import './studio.css'
import './pages.css'
import './chat.css'
import {ScreenGuard} from './AppHealth.tsx'
import {report} from './problems.ts'

window.addEventListener('error',event=>report('renderer',event.error))
window.addEventListener('unhandledrejection',event=>report('renderer',event.reason))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ScreenGuard><App /></ScreenGuard>
  </StrictMode>,
)
