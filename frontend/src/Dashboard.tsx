import { useCallback, useEffect, useRef, useState } from 'react'
import {
  type ApiError,
  type DetectionResponse,
  fetchModel,
  selectModel,
  setConfidence as setApiConfidence,
  setNms as setApiNms,
} from './api'
import { ControlPanel, type Source } from './ControlPanel'
import { CaptureGallery, type GalleryItem } from './CaptureGallery'
import { AnalyticsSection } from './AnalyticsSection'
import { HistoryPanel } from './HistoryPanel'
import { DetectionStats } from './DetectionStats'
import { ImageViewer } from './ImageViewer'
import { LiveCamera } from './LiveCamera'
import { PhoneCamera } from './PhoneCamera'
import { type FpsPreference, type LoopStats } from './useDetectionLoop'
import type { CameraHandle, StageActivity } from './Viewport'

interface DashboardProps {
  source: Source
  onSource: (s: Source) => void
  healthOnline: boolean | null
  modelReady: boolean
  gallery: GalleryItem[]
  onAddGallery: (item: GalleryItem) => void
  onRemoveGallery: (id: string) => void
  onClearGallery: () => void
}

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

export function Dashboard({
  source,
  onSource,
  healthOnline,
  modelReady,
  gallery,
  onAddGallery,
  onRemoveGallery,
  onClearGallery,
}: DashboardProps) {
  const [fpsPref, setFpsPref] = useState<FpsPreference>('balanced')
  const [maxWidth, setMaxWidth] = useState(1280)
  const [confidence, setConfidence] = useState(0.25)
  const [nms, setNms] = useState(0.45)
  const [models, setModels] = useState<string[]>([])
  const [activeModel, setActiveModel] = useState('')
  const [modelLoading, setModelLoading] = useState(false)
  const [modelTarget, setModelTarget] = useState<string | null>(null)
  const [modelError, setModelError] = useState<string | null>(null)
  const [liveStats, setLiveStats] = useState<LoopStats | null>(null)
  const [activity, setActivity] = useState<StageActivity>({ running: false, starting: false })
  const [imageResult, setImageResult] = useState<DetectionResponse | null>(null)

  const stageRef = useRef<CameraHandle>(null)
  const viewportRef = useRef<HTMLDivElement>(null)

  const isLive = source === 'pc' || source === 'phone'
  const sidebarResult = source === 'image' ? imageResult : liveStats?.result ?? null
  const sidebarFps = source === 'image' ? undefined : (liveStats?.fps ?? 0)
  const sidebarMode =
    source === 'image' ? 'Image Detection' : source === 'pc' ? 'PC Camera' : 'Phone Camera'
  const running = isLive ? activity.running : false
  const starting = isLive ? activity.starting : false
  const captureDisabled = source === 'image' ? !imageResult : !running

  const sourceLabel =
    source === 'image' ? 'Image' : source === 'pc' ? 'PC Camera' : 'Phone Camera'

  useEffect(() => {
    setLiveStats(null)
    setImageResult(null)
    setActivity({ running: false, starting: false })
  }, [source])

  const handleStats = useCallback((stats: LoopStats) => {
    setLiveStats(stats)
  }, [])

  const handleActivity = useCallback((a: StageActivity) => {
    setActivity(a)
  }, [])

  const handleConfidence = useCallback((v: number) => {
    setConfidence(v)
    setApiConfidence(v)
  }, [])

  const handleNms = useCallback((v: number) => {
    setNms(v)
    setApiNms(v)
  }, [])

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

  const handleImageResult = useCallback((r: DetectionResponse | null) => {
    setImageResult(r)
  }, [])

  const doCapture = useCallback(() => {
    const shot = stageRef.current?.capture()
    if (!shot) return
    const res = source === 'image' ? imageResult : liveStats?.result ?? null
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
  }, [source, imageResult, liveStats, onAddGallery])

  const toggleFullscreen = useCallback(() => {
    const el = viewportRef.current
    if (!el) return
    if (document.fullscreenElement) {
      void document.exitFullscreen()
    } else {
      void el.requestFullscreen().catch(() => {})
    }
  }, [])

  const stageProps = {
    fpsPref,
    healthOnline,
    modelReady,
    onStats: handleStats,
    onActivity: handleActivity,
    viewportRef,
  }

  return (
    <div className="dashboard">
      <div className="status-strip" aria-label="System status">
        <StatusItem
          label="Backend"
          value={healthOnline === false ? 'OFFLINE' : 'ONLINE'}
          tone={healthOnline === false ? 'danger' : 'ok'}
        />
        <StatusItem
          label="Model"
          value={modelReady ? 'READY' : healthOnline === true ? 'LOADING' : 'N/A'}
          tone={modelReady ? 'ok' : 'warn'}
        />
        <StatusItem
          label="Source"
          value={sourceLabel.toUpperCase()}
          tone="ok"
        />
        <StatusItem
          label="Camera"
          value={running ? 'RUNNING' : 'IDLE'}
          tone={running ? 'ok' : 'neutral'}
        />
      </div>

      <div className="dashboard-grid">
        <aside className="dash-left">
          <ControlPanel
            source={source}
            onSource={onSource}
            fpsPref={fpsPref}
            onFpsPref={setFpsPref}
            maxWidth={maxWidth}
            onMaxWidth={setMaxWidth}
            confidence={confidence}
            onConfidence={handleConfidence}
            nms={nms}
            onNms={handleNms}
            models={models}
            activeModel={activeModel}
            modelLoading={modelLoading}
            modelTarget={modelTarget}
            modelError={modelError}
            onSelectModel={handleSelectModel}
            running={running}
            starting={starting}
            onStart={() => stageRef.current?.start()}
            onStop={() => stageRef.current?.stop()}
            onCapture={doCapture}
            onFullscreen={toggleFullscreen}
            captureDisabled={captureDisabled}
          />
        </aside>

        <main className="dash-center">
          {source === 'pc' && (
            <LiveCamera ref={stageRef} {...stageProps} maxWidth={maxWidth} />
          )}
          {source === 'phone' && <PhoneCamera ref={stageRef} {...stageProps} />}
          {source === 'image' && (
            <ImageViewer
              ref={stageRef}
              onResult={handleImageResult}
              viewportRef={viewportRef}
            />
          )}
        </main>

        <aside className="dash-right">
          <DetectionStats
            result={sidebarResult}
            fps={sidebarFps}
            mode={sidebarMode}
            emptyHint={
              source === 'image'
                ? 'Detect an image to see statistics.'
                : 'Start the camera to begin live detection.'
            }
          />
          <HistoryPanel />
        </aside>
      </div>

      <AnalyticsSection />

      <CaptureGallery items={gallery} onRemove={onRemoveGallery} onClear={onClearGallery} />
    </div>
  )
}

function StatusItem({
  label,
  value,
  tone,
}: {
  label: string
  value: string
  tone: 'ok' | 'warn' | 'danger' | 'neutral'
}) {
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
