import { useEffect, useState } from 'react'
import { type HealthResponse, fetchHealth, type ModelInfo, fetchModel } from './api'
import { BrandMark } from './BrandMark'
import type { Source } from './ControlPanel'

interface OverviewProps {
  healthOnline: boolean | null
  modelReady: boolean
  goLive: () => void
  goModels: () => void
  goResults: () => void
  onOpenSource: (s: Source) => void
}

export function Overview({
  healthOnline,
  modelReady,
  goLive,
  goModels,
  goResults,
  onOpenSource,
}: OverviewProps) {
  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [model, setModel] = useState<ModelInfo | null>(null)

  useEffect(() => {
    let cancelled = false
    fetchHealth().then((h) => !cancelled && setHealth(h)).catch(() => {})
    fetchModel().then((m) => !cancelled && setModel(m)).catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  const state = healthOnline === false ? 'offline' : modelReady ? 'ready' : 'loading'
  const modelName = model?.model || '—'

  return (
    <div className="ov">
      <div className="ov-hero">
        <div className="ov-hero-brand">
          <BrandMark size={30} />
          <div>
            <h1>Visora Workspace</h1>
            <p>Real-time AI object detection &amp; computer vision</p>
          </div>
        </div>
        <div className={`ov-status ov-status-${state}`}>
          <span className="ov-dot" aria-hidden="true" />
          <span>{state === 'ready' ? 'SYSTEM READY' : state === 'loading' ? 'INITIALIZING' : 'BACKEND OFFLINE'}</span>
        </div>
      </div>

      <div className="ov-metrics">
        <MetricCard label="Backend" value={healthOnline === false ? 'Offline' : 'Online'} tone={healthOnline === false ? 'danger' : 'ok'} />
        <MetricCard label="Active Model" value={modelName} tone={modelReady ? 'ok' : 'warn'} />
        <MetricCard label="Model State" value={health?.state ?? '—'} tone={modelReady ? 'ok' : 'warn'} />
        <MetricCard label="Model Loads" value={String(model?.loads ?? '—')} tone="ok" />
      </div>

      <div className="ov-panel">
        <h2>Workspace</h2>
        <p className="ov-lead">
          Visora detects objects live from your PC camera, your phone camera (over WebRTC) or from
          uploaded images, powered by YOLO on a FastAPI backend.
        </p>
        <div className="ov-actions">
          <button className="btn btn-primary" onClick={goLive}>
            Live Detection
          </button>
          <button className="btn btn-ghost" onClick={goModels}>
            Models
          </button>
          <button className="btn btn-ghost" onClick={goResults}>
            Results
          </button>
        </div>
      </div>

      <div className="ov-grid">
        <OverviewItem
          label="Phone Camera"
          body="Wireless real-time vision over WebRTC."
          cta="Open Phone Camera"
          onClick={() => onOpenSource('phone')}
        />
        <OverviewItem
          label="PC Camera"
          body="Analyze live video from your webcam."
          cta="Open PC Camera"
          onClick={() => onOpenSource('pc')}
        />
        <OverviewItem
          label="Image Detection"
          body="Upload an image and detect instantly."
          cta="Open Image Detection"
          onClick={() => onOpenSource('image')}
        />
      </div>
    </div>
  )
}

function MetricCard({ label, value, tone }: { label: string; value: string; tone: 'ok' | 'warn' | 'danger' }) {
  return (
    <div className="ov-metric">
      <span className="ov-metric-label">{label}</span>
      <strong className={`ov-metric-value ov-metric-${tone}`}>{value}</strong>
    </div>
  )
}

function OverviewItem({ label, body, cta, onClick }: { label: string; body: string; cta: string; onClick: () => void }) {
  return (
    <button type="button" className="ov-item" onClick={onClick}>
      <h3>{label}</h3>
      <p>{body}</p>
      <span className="ov-item-link">{cta} &rarr;</span>
    </button>
  )
}
