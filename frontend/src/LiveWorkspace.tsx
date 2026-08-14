import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  type ApiError,
  type DetectionResponse,
  fetchModel,
  selectModel,
  setConfidence as setApiConfidence,
  setNms as setApiNms,
} from './api'
import { pushAlert, type AlertKind, type AlertLevel } from './alerts'
import {
  DEFAULT_ALERT_CONFIG,
  isAlertEnabled,
  type AlertConfig,
} from './alertConfig'
import { clearToasts, dismissToast, pushToast, subscribeToasts, type Toast } from './toasts'
import {
  countRate,
  LineCounter,
  overlayFlags,
  Tracker,
  ZoneMonitor,
  type CountingConfig,
  type LiveMode,
  type Track,
  type Zone,
  type ZoneTracker,
} from './liveIntelligence'
import { DetectionStats } from './DetectionStats'
import { LiveCamera } from './LiveCamera'
import { PhoneCamera } from './PhoneCamera'
import { ZoneEditor } from './ZoneEditor'
import type { GalleryItem } from './CaptureGallery'
import type { FpsPreference } from './useDetectionLoop'
import type { CameraHandle, StageActivity } from './Viewport'

interface LiveWorkspaceProps {
  healthOnline: boolean | null
  modelReady: boolean
  gallery: GalleryItem[]
  onAddGallery: (item: GalleryItem) => void
  initialSource?: 'pc' | 'phone'
}

const PROFILE_MODES = {
  fast: { confidence: 0.4, nms: 0.4, fps: 'low' },
  balanced: { confidence: 0.25, nms: 0.45, fps: 'balanced' },
  accurate: { confidence: 0.2, nms: 0.5, fps: 'high' },
  people: { confidence: 0.25, nms: 0.4, fps: 'balanced' },
  production: { confidence: 0.3, nms: 0.45, fps: 'high' },
} as const

const ALERT_LABELS: { key: keyof AlertConfig; label: string }[] = [
  { key: 'zoneEntry', label: 'Zone entry' },
  { key: 'zoneExit', label: 'Zone exit' },
  { key: 'lineCrossing', label: 'Line crossing' },
  { key: 'backend', label: 'Backend unavailable' },
  { key: 'model', label: 'Model unavailable' },
]

function buildClasses(result: DetectionResponse): { name: string; count: number }[] {
  const counts = new Map<number, number>()
  for (const d of result.detections) {
    counts.set(d.class_id, (counts.get(d.class_id) ?? 0) + 1)
  }
  return [...counts.entries()].map(([classId, count]) => {
    const first = result.detections.find((d) => d.class_id === classId)
    return { name: first?.name ?? String(classId), count }
  })
}

export function LiveWorkspace({ healthOnline, modelReady, onAddGallery, initialSource = 'pc' }: LiveWorkspaceProps) {
  const [source, setSource] = useState<'pc' | 'phone'>(initialSource)
  const [mode, setMode] = useState<LiveMode>('detection')
  const [fpsPref, setFpsPref] = useState<FpsPreference>('balanced')
  const [confidence, setConfidence] = useState(0.25)
  const [nms, setNms] = useState(0.45)
  const [models, setModels] = useState<string[]>([])
  const [activeModel, setActiveModel] = useState('')
  const [modelLoading, setModelLoading] = useState(false)
  const [modelTarget, setModelTarget] = useState<string | null>(null)
  const [modelError, setModelError] = useState<string | null>(null)
  const [liveStats, setLiveStats] = useState<{ result: DetectionResponse; fps: number } | null>(null)
  const [activity, setActivity] = useState<StageActivity>({ running: false, starting: false })
  const [toasts, setToasts] = useState<Toast[]>([])

  const [countingConfig, setCountingConfig] = useState<CountingConfig>({
    enabled: true,
    y: 0.5,
    countDown: true,
    countUp: true,
    labelDown: 'IN',
    labelUp: 'OUT',
    targetClass: 'all',
  })
  const [zones, setZones] = useState<Zone[]>([
    { id: 'z1', name: 'Monitored Zone', enabled: false, box: { x1: 0.2, y1: 0.25, x2: 0.8, y2: 0.75 }, targetClass: 'all' },
  ])
  const [zoneCounts, setZoneCounts] = useState<ZoneTracker[]>([])
  const [tracks, setTracks] = useState<Track[]>([])
  const [selectedZoneId, setSelectedZoneId] = useState<string>('z1')
  const [alertConfig, setAlertConfig] = useState<AlertConfig>(DEFAULT_ALERT_CONFIG)
  const [alertsOpen, setAlertsOpen] = useState(false)
  const [viewportBox, setViewportBox] = useState<HTMLElement | null>(null)

  const stageRef = useRef<CameraHandle>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const trackerRef = useRef(new Tracker())
  const counterRef = useRef(new LineCounter())
  const zoneMonitorRef = useRef(new ZoneMonitor())

  useEffect(() => subscribeToasts(setToasts), [])

  // Capture the video viewport node for the interactive zone editor.
  useEffect(() => {
    setViewportBox(viewportRef.current)
  }, [mode, source])

  // Reset session-local trackers when source changes.
  const running = source === 'pc' || source === 'phone' ? activity.running : false

  // Emit a live notification AND record it as a persistent historical event.
  const emitLive = useCallback((message: string, kind: AlertKind, level: AlertLevel) => {
    pushAlert(message, kind, level)
    pushToast(message, kind, level)
  }, [])

  // Reset runtime tracking/counting/zone state when not actively running
  // (camera off / session ended) or when in plain Detection mode.
  useEffect(() => {
    if (mode === 'detection' || !running) {
      trackerRef.current.reset()
      counterRef.current.reset()
      zoneMonitorRef.current.reset()
      setTracks([])
      setZoneCounts([])
      clearToasts()
    }
  }, [mode, running, source])

  // A new session/source must not replay the previous session's toasts.
  useEffect(() => {
    clearToasts()
  }, [source])

  // System alerts on health/model transitions.
  useEffect(() => {
    if (healthOnline === false && isAlertEnabled(alertConfig, 'backend')) {
      emitLive('Backend unavailable', 'backend', 'danger')
    }
  }, [healthOnline, alertConfig, emitLive])
  useEffect(() => {
    if (healthOnline === true && !modelReady && isAlertEnabled(alertConfig, 'model')) {
      emitLive('YOLO model not ready yet', 'model', 'warn')
    }
  }, [healthOnline, modelReady, alertConfig, emitLive])

  const handleStats = useCallback((s: { result: DetectionResponse; fps: number }) => {
    setLiveStats(s)
  }, [])

  const handleActivity = useCallback((a: StageActivity) => {
    setActivity(a)
  }, [])

  // Intelligence pipeline: tracking → counting → zones → alerts.
  // Runs ONLY while a live source is running and a non-detection mode is active,
  // so it never causes per-frame re-renders in plain Detection mode.
  useEffect(() => {
    if (mode === 'detection' || !running) return
    const result = liveStats?.result
    if (!result) return

    const t0 = import.meta.env.DEV ? performance.now() : 0
    const tracksNow = trackerRef.current.update(result)
    setTracks(tracksNow)

    if (mode === 'counting') {
      const { crossedDown, crossedUp } = counterRef.current.update(tracksNow, countingConfig)
      if (import.meta.env.DEV) {
        console.debug(
          `[counting] detections=${result.detections.length} tracks=${tracksNow.length} ` +
            `line=${countingConfig.y.toFixed(2)} crossings=${crossedDown.length + crossedUp.length} ` +
            `in=${crossedDown.length} out=${crossedUp.length}`,
        )
      }
      if (isAlertEnabled(alertConfig, 'lineCrossing')) {
        for (const t of crossedDown) emitLive(`${t.name} #${t.id} crossed ${countingConfig.labelDown}`, 'count', 'info')
        for (const t of crossedUp) emitLive(`${t.name} #${t.id} crossed ${countingConfig.labelUp}`, 'count', 'info')
      }
    }

    if (mode === 'zones') {
      const { zones: zc, events } = zoneMonitorRef.current.update(tracksNow, zones)
      setZoneCounts(zc)
      for (const ev of events) {
        const rule = ev.kind === 'enter' ? 'zoneEntry' : 'zoneExit'
        if (!isAlertEnabled(alertConfig, rule)) continue
        emitLive(`${ev.track.name} #${ev.track.id} ${ev.kind} ${ev.zone.name}`, 'zone', ev.kind === 'enter' ? 'warn' : 'info')
      }
    }

    if (import.meta.env.DEV) {
      console.debug(`[Perf] intelligence=${(performance.now() - t0).toFixed(2)}ms tracks=${tracksNow.length}`)
    }
  }, [mode, running, liveStats, countingConfig, zones, alertConfig, emitLive])

  const handleConfidence = useCallback((v: number) => {
    setConfidence(v)
    setApiConfidence(v)
  }, [])
  const handleNms = useCallback((v: number) => {
    setNms(v)
    setApiNms(v)
  }, [])

  const handleProfile = useCallback((key: keyof typeof PROFILE_MODES) => {
    const p = PROFILE_MODES[key]
    handleConfidence(p.confidence)
    handleNms(p.nms)
    setFpsPref(p.fps as FpsPreference)
  }, [handleConfidence, handleNms])

  useEffect(() => {
    let cancelled = false
    fetchModel()
      .then((info) => {
        if (cancelled) return
        setActiveModel(info.model)
        if (info.available.length) setModels(info.available)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  const handleSelectModel = useCallback(
    async (name: string) => {
      if (modelLoading || name === activeModel) return
      setModelError(null)
      setModelTarget(name)
      setModelLoading(true)
      try {
        const info = await selectModel(name)
        setActiveModel(info.model)
        if (info.available.length) setModels(info.available)
      } catch (e) {
        setModelError((e as ApiError).message || 'Model load failed')
      } finally {
        setModelLoading(false)
        setModelTarget(null)
      }
    },
    [modelLoading, activeModel],
  )

  const sourceLabel = source === 'pc' ? 'PC Camera' : 'Phone Camera'
  const countingRate = countRate(counterRef.current.events)
  const countingTotal = counterRef.current.down + counterRef.current.up
  const detectionsNow = liveStats?.result?.detections.length ?? 0
  const overlays = overlayFlags(mode, running, countingConfig.enabled)
  const detectedClasses = useMemo(() => {
    const set = new Set<string>()
    for (const d of liveStats?.result?.detections ?? []) set.add(d.name)
    return [...set]
  }, [liveStats])

  const doCapture = useCallback(() => {
    const shot = stageRef.current?.capture()
    if (!shot) return
    const res = liveStats?.result ?? null
    const item: GalleryItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      dataUrl: shot.dataUrl,
      filename: shot.filename,
      timestamp: new Date().toISOString(),
      count: res?.count ?? 0,
      classes: res ? buildClasses(res) : [],
      maxConfidence: res && res.detections.length
        ? Math.max(...res.detections.map((d) => d.confidence))
        : 0,
    }
    onAddGallery(item)
  }, [liveStats, onAddGallery])

  const toggleFullscreen = useCallback(() => {
    const el = viewportRef.current
    if (!el) return
    if (document.fullscreenElement) {
      void document.exitFullscreen()
    } else {
      void el.requestFullscreen().catch(() => {})
    }
  }, [])

  const updateZone = useCallback((id: string, patch: Partial<Zone>) => {
    setZones((zs) => zs.map((z) => (z.id === id ? { ...z, ...patch } : z)))
  }, [])
  const removeZone = useCallback((id: string) => {
    setZones((zs) => zs.filter((z) => z.id !== id))
  }, [])
  const addZone = useCallback(() => {
    const id = `z${Date.now()}`
    setZones((zs) => [
      ...zs,
      {
        id,
        name: `Zone ${zs.length + 1}`,
        enabled: true,
        box: { x1: 0.2, y1: 0.25, x2: 0.8, y2: 0.75 },
        targetClass: 'all',
      },
    ])
    setSelectedZoneId(id)
  }, [])

  const stageProps = {
    fpsPref,
    healthOnline,
    modelReady,
    onStats: handleStats,
    onActivity: handleActivity,
    viewportRef,
  }

  const activeTracks = tracks.length
  const entries = useMemo(() => tracks.filter((t) => t.frame === trackerRef.current.frameCount).length, [tracks])

  return (
    <div className="workspace live-workspace">
      <div className="status-strip" aria-label="Live status">
        <StatusItem label="Backend" value={healthOnline === false ? 'OFFLINE' : 'ONLINE'} tone={healthOnline === false ? 'danger' : 'ok'} />
        <StatusItem label="Model" value={modelReady ? 'READY' : healthOnline === true ? 'LOADING' : 'N/A'} tone={modelReady ? 'ok' : 'warn'} />
        <StatusItem label="Source" value={sourceLabel.toUpperCase()} tone="ok" />
        <StatusItem label="Mode" value={mode.toUpperCase()} tone="ok" />
        <StatusItem label="Camera" value={running ? 'RUNNING' : 'IDLE'} tone={running ? 'ok' : 'neutral'} />
      </div>

      <div className="dashboard-grid live-grid">
        <aside className="dash-left">
          <div className="panel control-panel">
            <div className="panel-header">
              <h3>Live Controls</h3>
            </div>

            <CPSection title="Source">
              <div className="segmented" role="radiogroup" aria-label="Live source">
                <button type="button" role="radio" aria-checked={source === 'phone'} className={`seg-btn ${source === 'phone' ? 'active' : ''}`} onClick={() => setSource('phone')}>
                  Phone Camera
                </button>
                <button type="button" role="radio" aria-checked={source === 'pc'} className={`seg-btn ${source === 'pc' ? 'active' : ''}`} onClick={() => setSource('pc')}>
                  PC Camera
                </button>
              </div>
            </CPSection>

            <CPSection title="Camera">
              <div className="control-actions">
                {running ? (
                  <button className="btn btn-danger btn-block" onClick={() => stageRef.current?.stop()}>Stop Camera</button>
                ) : (
                  <button className="btn btn-primary btn-block" onClick={() => stageRef.current?.start()} disabled={activity.starting}>
                    {activity.starting ? 'Starting\u2026' : 'Start Camera'}
                  </button>
                )}
              </div>
              <div className="control-actions">
                <button className="btn btn-ghost" onClick={doCapture} disabled={!running} title="Capture the current detection frame">Capture</button>
                <button className="btn btn-ghost" onClick={toggleFullscreen} disabled={!running} title="Toggle fullscreen view">Fullscreen</button>
              </div>
            </CPSection>

            <CPSection title="Detection">
              <Field label="Detection Profile">
                <select className="control-select" onChange={(e) => handleProfile(e.target.value as keyof typeof PROFILE_MODES)} defaultValue="balanced">
                  <option value="balanced">Balanced</option>
                  <option value="fast">Fast</option>
                  <option value="accurate">Accurate</option>
                  <option value="people">People Counting</option>
                  <option value="production">Production Counting</option>
                </select>
              </Field>
              <Field label="Confidence Threshold">
                <input type="range" className="control-range" min={0.05} max={0.95} step={0.05} value={confidence} onChange={(e) => handleConfidence(Number(e.target.value))} aria-label="Confidence threshold" />
                <span className="range-note">{confidence.toFixed(2)}</span>
              </Field>
              <Field label="NMS Threshold">
                <input type="range" className="control-range" min={0.05} max={0.95} step={0.05} value={nms} onChange={(e) => handleNms(Number(e.target.value))} aria-label="NMS threshold" />
                <span className="range-note">{nms.toFixed(2)}</span>
              </Field>
              <Field label="YOLO Model">
                <select className="control-select" value={modelLoading && modelTarget ? modelTarget : activeModel} disabled={modelLoading || !models.length} onChange={(e) => handleSelectModel(e.target.value)}>
                  {!models.length && <option value="">yolo11n</option>}
                  {models.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
                {modelError && <p className="field-note model-status model-status-error">Model load failed</p>}
              </Field>
              <Field label="Detection FPS">
                <select className="control-select" value={fpsPref} onChange={(e) => setFpsPref(e.target.value as FpsPreference)}>
                  <option value="low">Low</option>
                  <option value="balanced">Balanced</option>
                  <option value="high">High</option>
                </select>
              </Field>
            </CPSection>

            <CPSection title="Mode">
              <div className="segmented mode-seg">
                {(['detection', 'tracking', 'counting', 'zones'] as LiveMode[]).map((m) => (
                  <button key={m} type="button" className={`seg-btn ${mode === m ? 'active' : ''}`} onClick={() => setMode(m)}>
                    {modeLabel(m)}
                  </button>
                ))}
              </div>

              {mode === 'counting' && (
                <div className="mode-controls">
                  <Field label="Line Position">
                    <input type="range" className="control-range" min={0.05} max={0.95} step={0.01} value={countingConfig.y} onChange={(e) => setCountingConfig((c) => ({ ...c, y: Number(e.target.value) }))} aria-label="Counting line position" />
                    <span className="range-note">{Math.round(countingConfig.y * 100)}%</span>
                  </Field>
                  <Field label="Count Direction">
                    <div className="check-row">
                      <label><input type="checkbox" checked={countingConfig.countDown} onChange={(e) => setCountingConfig((c) => ({ ...c, countDown: e.target.checked }))} /> IN (down)</label>
                      <label><input type="checkbox" checked={countingConfig.countUp} onChange={(e) => setCountingConfig((c) => ({ ...c, countUp: e.target.checked }))} /> OUT (up)</label>
                    </div>
                  </Field>
                  <Field label="Target Class">
                    <select className="control-select" value={countingConfig.targetClass} onChange={(e) => setCountingConfig((c) => ({ ...c, targetClass: e.target.value }))}>
                      <option value="all">All objects</option>
                      {detectedClasses.map((name) => (
                        <option key={name} value={name}>{name}</option>
                      ))}
                    </select>
                  </Field>
                  <label className="check-row">
                    <input type="checkbox" checked={countingConfig.enabled} onChange={(e) => setCountingConfig((c) => ({ ...c, enabled: e.target.checked }))} /> Enable counting
                  </label>
                </div>
              )}

              {mode === 'zones' && (
                <div className="mode-controls">
                  {zones.map((z) => (
                    <div
                      key={z.id}
                      className={`zone-edit${z.id === selectedZoneId ? ' selected' : ''}`}
                      onClick={() => setSelectedZoneId(z.id)}
                    >
                      <div className="zone-edit-head">
                        <input className="control-input" value={z.name} onChange={(e) => updateZone(z.id, { name: e.target.value })} aria-label="Zone name" onClick={(e) => e.stopPropagation()} />
                        <button className="btn btn-danger btn-sm" onClick={(e) => { e.stopPropagation(); removeZone(z.id) }}>Delete</button>
                      </div>
                      <label className="check-row">
                        <input type="checkbox" checked={z.enabled} onChange={(e) => updateZone(z.id, { enabled: e.target.checked })} /> Enabled
                      </label>
                      <Field label="Target Class">
                        <select className="control-select" value={z.targetClass} onChange={(e) => updateZone(z.id, { targetClass: e.target.value })} onClick={(e) => e.stopPropagation()}>
                          <option value="all">All classes</option>
                          <option value="person">person</option>
                        </select>
                      </Field>
                    </div>
                  ))}
                  <button className="btn btn-ghost btn-block" onClick={addZone}>+ Add Zone</button>
                </div>
              )}
            </CPSection>

            <CPSection title="Alerts" collapsible open={alertsOpen} onToggle={() => setAlertsOpen((o) => !o)}>
              {ALERT_LABELS.map(({ key, label }) => (
                <label key={key} className="check-row alert-rule">
                  <input type="checkbox" checked={alertConfig[key]} onChange={(e) => setAlertConfig((c) => ({ ...c, [key]: e.target.checked }))} />
                  <span>{label}</span>
                </label>
              ))}
            </CPSection>
          </div>
        </aside>

        <main className="dash-center">
          <div className="stage-wrap">
            {source === 'pc' ? (
              <LiveCamera ref={stageRef} {...stageProps} maxWidth={1280} tracks={overlays.tracks ? tracks : undefined} countingLineY={overlays.countingLine ? countingConfig.y : null} />
            ) : (
              <PhoneCamera ref={stageRef} {...stageProps} tracks={overlays.tracks ? tracks : undefined} countingLineY={overlays.countingLine ? countingConfig.y : null} />
            )}
            {overlays.zones && (
              <ZoneEditor
                zones={zones}
                selectedId={selectedZoneId}
                onSelect={setSelectedZoneId}
                onChange={updateZone}
                viewportEl={viewportBox}
              />
            )}
          </div>
        </main>

        <aside className="dash-right">
          <DetectionStats
            result={liveStats?.result ?? null}
            fps={liveStats?.fps}
            mode={sourceLabel}
            emptyHint="Start the camera to begin live detection."
          />

          {mode === 'tracking' && (
            <IntelPanel title="Tracking">
              <StatRow label="Objects Tracked" value={String(activeTracks)} />
              <StatRow label="Active Tracks" value={String(activeTracks)} />
              <StatRow label="Total Tracks" value={String(trackerRef.current.count())} />
              <StatRow label="Entries" value={String(entries)} />
            </IntelPanel>
          )}

          {mode === 'counting' && (
            <IntelPanel title="Counting">
              <StatRow label="Detections" value={String(detectionsNow)} />
              <div className="counting-live">
                <div className="counting-live-cell">
                  <span className="counting-live-value">{counterRef.current.down}</span>
                  <span className="counting-live-label">{countingConfig.labelDown}</span>
                </div>
                <div className="counting-live-cell">
                  <span className="counting-live-value">{counterRef.current.up}</span>
                  <span className="counting-live-label">{countingConfig.labelUp}</span>
                </div>
                <div className="counting-live-cell">
                  <span className="counting-live-value">{countingTotal}</span>
                  <span className="counting-live-label">TOTAL</span>
                </div>
                <div className="counting-live-cell">
                  <span className="counting-live-value">{countingRate ? `${countingRate.toFixed(0)}` : '0'}</span>
                  <span className="counting-live-label">/MIN</span>
                </div>
              </div>
            </IntelPanel>
          )}

          {mode === 'zones' && (
            <IntelPanel title="Zones">
              {zoneCounts.map((z) => (
                <div key={z.id} className="zone-stat">
                  <div className="zone-stat-head">
                    <span>{z.name}</span>
                    <span className="zone-stat-inside">Inside: {z.inside}</span>
                  </div>
                  <div className="zone-stat-sub">
                    <span>Entered {z.entered}</span>
                    <span>Exited {z.exited}</span>
                  </div>
                </div>
              ))}
            </IntelPanel>
          )}
        </aside>
      </div>

      <AlertToasts toasts={toasts} />
    </div>
  )
}

function modeLabel(m: LiveMode): string {
  switch (m) {
    case 'detection':
      return 'Detection'
    case 'tracking':
      return 'Tracking'
    case 'counting':
      return 'Counting'
    case 'zones':
      return 'Zones'
  }
}

function CPSection({
  title,
  children,
  collapsible,
  open,
  onToggle,
}: {
  title: string
  children: React.ReactNode
  collapsible?: boolean
  open?: boolean
  onToggle?: () => void
}) {
  if (collapsible) {
    return (
      <div className="cp-section">
        <button type="button" className="cp-collapse" onClick={onToggle} aria-expanded={open}>
          <span className="cp-section-title">{title}</span>
          <span className="cp-chevron" aria-hidden="true">{open ? '\u2212' : '\u002B'}</span>
        </button>
        {open && <div className="cp-collapse-body">{children}</div>}
      </div>
    )
  }
  return (
    <div className="cp-section">
      <h4 className="cp-section-title">{title}</h4>
      {children}
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="control-field">
      <span className="control-label">{label}</span>
      {children}
    </div>
  )
}

function StatusItem({ label, value, tone }: { label: string; value: string; tone: 'ok' | 'warn' | 'danger' | 'neutral' }) {
  return (
    <div className="status-item">
      <span className="status-item-label">{label}</span>
      <span className={`status-item-value status-item-${tone}`}>
        <span className="status-item-dot" aria-hidden="true" />
        {value}
      </span>
    </div>
  )
}

function IntelPanel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="panel intel-panel">
      <div className="panel-header">
        <h3>{title}</h3>
      </div>
      <div className="intel-body">{children}</div>
    </div>
  )
}

function StatRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="intel-row">
      <span className="intel-label">{label}</span>
      <span className="intel-value">{value}</span>
    </div>
  )
}

function AlertToasts({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="alert-toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`alert-toast alert-toast-${t.level}`}>
          <span className="alert-toast-dot" />
          <span className="alert-toast-msg">{t.message}</span>
          <button type="button" className="alert-toast-close" onClick={() => dismissToast(t.id)} aria-label="Dismiss notification">
            &times;
          </button>
        </div>
      ))}
    </div>
  )
}
