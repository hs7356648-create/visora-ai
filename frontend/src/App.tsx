import { useCallback, useEffect, useState } from 'react'
import { fetchHealth } from './api'
import { AppDocs } from './AppDocs'
import { AnalyzeWorkspace } from './AnalyzeWorkspace'
import { BrandMark } from './BrandMark'
import type { GalleryItem } from './CaptureGallery'
import { LiveWorkspace } from './LiveWorkspace'
import { ModelsView } from './ModelsView'
import { Overview } from './Overview'
import { ResultsWorkspace } from './ResultsWorkspace'
import { StatusPill } from './StatusPill'
import './App.css'
import './visora.css'

type Workspace = 'overview' | 'live' | 'analyze' | 'results' | 'models' | 'docs'

interface NavItem {
  key: Workspace
  label: string
  path: string
}

const NAV: NavItem[] = [
  { key: 'overview', label: 'Overview', path: '/app' },
  { key: 'live', label: 'Live', path: '/app/live' },
  { key: 'analyze', label: 'Analyze', path: '/app/analyze' },
  { key: 'results', label: 'Results', path: '/app/results' },
  { key: 'models', label: 'Models', path: '/app/models' },
  { key: 'docs', label: 'Documentation', path: '/app/docs' },
]

function pathToWorkspace(path: string): Workspace {
  if (path.startsWith('/app/live')) return 'live'
  if (path.startsWith('/app/analyze')) return 'analyze'
  if (path.startsWith('/app/results')) return 'results'
  if (path.startsWith('/app/models')) return 'models'
  if (path.startsWith('/app/docs')) return 'docs'
  return 'overview'
}

export default function App({ onHome }: { onHome?: () => void }) {
  const [path, setPath] = useState(window.location.pathname)
  const [healthOnline, setHealthOnline] = useState<boolean | null>(null)
  const [modelState, setModelState] = useState<'idle' | 'loading' | 'ready' | 'unknown'>('unknown')
  const [gallery, setGallery] = useState<GalleryItem[]>([])
  const [liveIntent, setLiveIntent] = useState<'pc' | 'phone' | null>(null)
  const [liveMounted, setLiveMounted] = useState(false)

  const workspace = pathToWorkspace(path)

  // Keep the Live workspace mounted once it has been entered, so a phone
  // pairing/session survives route navigation (Live → Results → Live).
  // Navigating away only hides it; it is torn down by explicit End Session.
  useEffect(() => {
    if (workspace === 'live') setLiveMounted(true)
  }, [workspace])
  const showLive = workspace === 'live' || liveMounted

  const checkHealth = useCallback(async () => {
    try {
      const health = await fetchHealth()
      setHealthOnline(true)
      setModelState(health.state ?? 'unknown')
    } catch {
      setHealthOnline(false)
      setModelState('unknown')
    }
  }, [])

  useEffect(() => {
    checkHealth()
    const id = window.setInterval(checkHealth, 3000)
    return () => window.clearInterval(id)
  }, [checkHealth])

  useEffect(() => {
    const onChange = () => setPath(window.location.pathname)
    window.addEventListener('popstate', onChange)
    return () => window.removeEventListener('popstate', onChange)
  }, [])

  const modelReady = healthOnline === true && modelState === 'ready'

  const goTo = useCallback((to: string) => {
    if (window.location.pathname === to) return
    window.history.pushState({}, '', to)
    setPath(to)
  }, [])

  const goNav = useCallback((item: NavItem) => {
    if (item.key === 'live') setLiveIntent(null)
    goTo(item.path)
  }, [goTo])

  const openSource = useCallback((s: 'phone' | 'pc' | 'image') => {
    if (s === 'image') {
      goTo('/app/analyze')
    } else {
      setLiveIntent(s)
      goTo('/app/live')
    }
  }, [goTo])

  const addGallery = useCallback((item: GalleryItem) => {
    setGallery((g) => [item, ...g])
  }, [])
  const removeGallery = useCallback((id: string) => {
    setGallery((g) => g.filter((item) => item.id !== id))
  }, [])
  const clearGallery = useCallback(() => setGallery([]), [])

  return (
    <div className="app">
      <header className="header">
        <button className="brand brand-btn" onClick={onHome} aria-label="Visora AI — back to landing">
          <span className="brand-mark" aria-hidden="true">
            <BrandMark size={28} />
          </span>
          <span className="brand-text">
            <h1>VISORA AI</h1>
            <p className="subtitle">Real-time AI object detection</p>
          </span>
        </button>
        <nav className="topnav" aria-label="Main navigation">
          {NAV.map((item) => (
            <button
              key={item.key}
              className={`nav-btn ${workspace === item.key ? 'active' : ''}`}
              onClick={() => goNav(item)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <div className="header-status">
          {healthOnline === true && (
            <StatusPill
              label={modelReady ? 'Model Ready' : modelState === 'loading' ? 'Model Loading\u2026' : 'Model Unavailable'}
              tone={modelReady ? 'success' : modelState === 'loading' ? 'warning' : 'danger'}
              pulse={modelState === 'loading'}
            />
          )}
          {healthOnline !== null ? (
            <StatusPill
              label={healthOnline ? 'Backend Online' : 'Backend Offline'}
              tone={healthOnline ? 'success' : 'danger'}
              pulse={healthOnline === false}
            />
          ) : (
            <StatusPill label={'Backend \u2026'} tone="neutral" pulse />
          )}
        </div>
      </header>

      {healthOnline === false && (
        <div className="banner banner-error backend-banner" role="alert">
          <span>Backend is unavailable. Reconnect when the server is back up.</span>
          <button className="btn btn-ghost btn-sm" onClick={checkHealth}>Reconnect</button>
        </div>
      )}
      {healthOnline === true && !modelReady && (
        <div className="banner banner-warning backend-banner" role="alert">
          <span>
            YOLO model is warming up ({modelState}). Camera preview stays active; detection starts automatically when the model is ready.
          </span>
        </div>
      )}

      {workspace === 'overview' && (
        <Overview
          healthOnline={healthOnline}
          modelReady={modelReady}
          goLive={() => goNav(NAV[1])}
          goModels={() => goNav(NAV[4])}
          goResults={() => goNav(NAV[3])}
          onOpenSource={openSource}
        />
      )}

      {showLive && (
        <div className={workspace === 'live' ? 'ws-page' : 'ws-page ws-hidden'}>
          <LiveWorkspace
            healthOnline={healthOnline}
            modelReady={modelReady}
            gallery={gallery}
            onAddGallery={addGallery}
            initialSource={liveIntent ?? 'pc'}
          />
        </div>
      )}

      {workspace === 'analyze' && (
        <AnalyzeWorkspace gallery={gallery} onAddGallery={addGallery} />
      )}

      {workspace === 'results' && (
        <ResultsWorkspace
          gallery={gallery}
          onRemoveGallery={removeGallery}
          onClearGallery={clearGallery}
        />
      )}

      {workspace === 'models' && <ModelsView />}

      {workspace === 'docs' && <AppDocs />}

      <footer className="footer">
        <p>
          <strong>VISORA AI</strong> &middot; Powered by Ultralytics YOLO &middot; FastAPI backend at <code>/detect</code>
        </p>
      </footer>
    </div>
  )
}
