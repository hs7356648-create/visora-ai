import { useCallback, useMemo, useRef, useState } from 'react'
import { type DetectionResponse } from './api'
import { ImageViewer } from './ImageViewer'
import { downloadDataUrl } from './useDetectionLoop'
import type { GalleryItem } from './CaptureGallery'
import type { CameraHandle } from './Viewport'

interface AnalyzeWorkspaceProps {
  gallery: GalleryItem[]
  onAddGallery: (item: GalleryItem) => void
}

export function AnalyzeWorkspace({ onAddGallery }: AnalyzeWorkspaceProps) {
  const [result, setResult] = useState<DetectionResponse | null>(null)
  const [showBoxes, setShowBoxes] = useState(true)
  const stageRef = useRef<CameraHandle>(null)

  const summary = useMemo(() => {
    if (!result) return null
    const dets = result.detections
    const total = dets.length
    const distribution = new Map<string, number>()
    for (const d of dets) distribution.set(d.name, (distribution.get(d.name) ?? 0) + 1)
    const confs = dets.map((d) => d.confidence)
    const avg = confs.length ? confs.reduce((a, b) => a + b, 0) / confs.length : 0
    const highest = confs.length ? Math.max(...confs) : 0
    return { total, distribution: [...distribution.entries()], avg, highest, inference: result.inference_ms }
  }, [result])

  const handleResult = useCallback((r: DetectionResponse | null) => {
    setResult(r)
  }, [])

  const doCapture = useCallback(() => {
    const shot = stageRef.current?.capture()
    if (!shot) return
    downloadDataUrl(shot.dataUrl, shot.filename)
    if (result) {
      const counts = new Map<number, number>()
      for (const d of result.detections) {
        counts.set(d.class_id, (counts.get(d.class_id) ?? 0) + 1)
      }
      const item: GalleryItem = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        dataUrl: shot.dataUrl,
        filename: shot.filename,
        timestamp: new Date().toISOString(),
        count: result.count,
        classes: [...counts.entries()].map(([classId, count]) => ({
          name: result.detections.find((d) => d.class_id === classId)?.name ?? String(classId),
          count,
        })),
        maxConfidence: result.detections.length
          ? Math.max(...result.detections.map((d) => d.confidence))
          : 0,
      }
      onAddGallery(item)
    }
  }, [result, onAddGallery])

  const doExportJson = useCallback(() => {
    if (!result) return
    const payload = {
      exportedAt: new Date().toISOString(),
      image_width: result.image_width,
      image_height: result.image_height,
      inference_ms: result.inference_ms,
      count: result.count,
      detections: result.detections.map((d) => ({
        class_id: d.class_id,
        name: d.name,
        confidence: d.confidence,
        box: d.box,
      })),
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `yolo-results-${Date.now()}.json`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }, [result])

  return (
    <div className="workspace analyze-workspace">
      <div className="status-strip" aria-label="Analyze status">
        <span className="status-item">
          <span className="status-item-label">Mode</span>
          <span className="status-item-value status-item-ok">
            <span className="status-item-dot" aria-hidden="true" />
            IMAGE ANALYSIS
          </span>
        </span>
        {result && (
          <span className="status-item">
            <span className="status-item-label">Detections</span>
            <span className="status-item-value status-item-ok">{result.count}</span>
          </span>
        )}
      </div>

      <div className="analyze-layout">
        <main className="analyze-stage">
          <ImageViewer
            ref={stageRef}
            onResult={handleResult}
            showBoxes={showBoxes}
          />
        </main>

        <aside className="analyze-side">
          <div className="panel control-panel">
            <div className="panel-header">
              <h3>Analysis</h3>
            </div>

            <div className="cp-section">
              <h4 className="cp-section-title">View</h4>
              <div className="segmented" role="radiogroup" aria-label="View toggle">
                <button type="button" role="radio" aria-checked={showBoxes} className={`seg-btn ${showBoxes ? 'active' : ''}`} onClick={() => setShowBoxes(true)}>
                  Detected
                </button>
                <button type="button" role="radio" aria-checked={!showBoxes} className={`seg-btn ${!showBoxes ? 'active' : ''}`} onClick={() => setShowBoxes(false)}>
                  Original
                </button>
              </div>
            </div>

            <div className="cp-section">
              <h4 className="cp-section-title">Actions</h4>
              <div className="control-actions">
                <button className="btn btn-ghost" onClick={doCapture} disabled={!result}>Download PNG</button>
                <button className="btn btn-ghost" onClick={doExportJson} disabled={!result}>Export JSON</button>
              </div>
            </div>

            {summary && (
              <div className="cp-section">
                <h4 className="cp-section-title">Detection Summary</h4>
                <div className="stat-grid">
                  <StatTile value={String(summary.total)} label="Objects" />
                  <StatTile value={summary.inference != null ? `${summary.inference.toFixed(1)} ms` : '\u2013'} label="Inference" />
                  <StatTile value={`${(summary.avg * 100).toFixed(1)}%`} label="Avg Confidence" />
                  <StatTile value={`${(summary.highest * 100).toFixed(1)}%`} label="Highest" />
                </div>
                <div className="object-counts">
                  <div className="object-total">Object Distribution</div>
                  {summary.distribution.length === 0 ? (
                    <p className="panel-empty">No objects found.</p>
                  ) : (
                    <ul className="object-list">
                      {summary.distribution.map(([name, count]) => (
                        <li key={name} className="object-row">
                          <span className="object-name">{name} {'\u00d7'} {count}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}

function StatTile({ value, label }: { value: number | string; label: string }) {
  return (
    <div className="stat-tile">
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
    </div>
  )
}
