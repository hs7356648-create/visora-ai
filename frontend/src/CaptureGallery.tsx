import { useState } from 'react'
import { downloadDataUrl } from './useDetectionLoop'

export interface GalleryItem {
  id: string
  dataUrl: string
  filename: string
  timestamp: string
  count: number
  classes: { name: string; count: number }[]
  maxConfidence: number
}

interface CaptureGalleryProps {
  items: GalleryItem[]
  onRemove: (id: string) => void
  onClear: () => void
}

export function CaptureGallery({ items, onRemove, onClear }: CaptureGalleryProps) {
  const [preview, setPreview] = useState<GalleryItem | null>(null)

  return (
    <section className="gallery">
      <div className="panel gallery-panel">
        <div className="panel-header">
          <h3>Capture Gallery</h3>
          {items.length > 0 && (
            <button className="btn btn-ghost btn-sm" onClick={onClear}>
              Clear All
            </button>
          )}
        </div>
        {items.length === 0 ? (
          <p className="panel-empty">
            No captures yet. Use the Capture button to save a detection frame.
          </p>
        ) : (
          <div className="gallery-grid">
            {items.map((item) => (
              <article key={item.id} className="gallery-card">
                <button
                  type="button"
                  className="gallery-thumb"
                  onClick={() => setPreview(item)}
                  aria-label="Preview capture"
                >
                  <img src={item.dataUrl} alt="Detection capture" />
                  <span className="gallery-count">{item.count} obj</span>
                </button>
                <div className="gallery-meta">
                  <span className="gallery-time">{formatTime(item.timestamp)}</span>
                  <span className="gallery-conf">
                    {item.maxConfidence ? `${(item.maxConfidence * 100).toFixed(1)}%` : '\u2013'}
                  </span>
                </div>
                {item.classes.length > 0 && (
                  <div className="history-classes">
                    {item.classes.map((c) => (
                      <span key={c.name} className="history-class">
                        {c.name} {c.count}
                      </span>
                    ))}
                  </div>
                )}
                <div className="gallery-actions">
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => downloadDataUrl(item.dataUrl, item.filename)}
                    aria-label="Download capture"
                  >
                    Download
                  </button>
                  <button
                    className="btn btn-danger btn-sm"
                    onClick={() => onRemove(item.id)}
                    aria-label="Delete capture"
                  >
                    Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {preview && (
        <div className="gallery-modal" role="dialog" aria-modal="true" onClick={() => setPreview(null)}>
          <div className="gallery-modal-card" onClick={(e) => e.stopPropagation()}>
            <img src={preview.dataUrl} alt="Detection capture preview" />
            <div className="gallery-modal-actions">
              <span className="gallery-modal-time">{formatTime(preview.timestamp)}</span>
              <div className="gallery-actions">
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => downloadDataUrl(preview.dataUrl, preview.filename)}
                >
                  Download
                </button>
                <button className="btn btn-ghost btn-sm" onClick={() => setPreview(null)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

function formatTime(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(
    d.getMinutes(),
  )}:${pad(d.getSeconds())}`
}
