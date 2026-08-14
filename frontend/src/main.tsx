import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import Root from './Root.tsx'
import PhonePage from './PhonePage.tsx'

const rootEl = document.getElementById('root')!

const match = window.location.pathname.match(/^\/phone\/([^/]+)/)
if (match) {
  const sessionId = decodeURIComponent(match[1])
  createRoot(rootEl).render(
    <StrictMode>
      <PhonePage sessionId={sessionId} />
    </StrictMode>,
  )
} else {
  createRoot(rootEl).render(
    <StrictMode>
      <Root />
    </StrictMode>,
  )
}
