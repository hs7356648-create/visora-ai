import {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useRef,
  useState,
} from 'react'
import { type ApiError, type DetectionResponse, detectImage } from './api'
import { BoxOverlay } from './BoxOverlay'
import { addHistory } from './history'
import { PALETTE, hashId } from './palette'
import type { CameraHandle } from './Viewport'

type Status = 'idle' | 'loading' | 'success' | 'error'

interface ImageViewerProps {
  onResult: (r: DetectionResponse | null) => void
  onStatus?: (s: Status) => void
  viewportRef?: React.RefObject<HTMLDivElement | null>
  showBoxes?: boolean
}

const ACCEPT = 'image/jpeg,image/png,image/webp,image/bmp,image/gif'
const ACCEPT_LIST = ['image/jpeg', 'image/png', 'image/webp', 'image/bmp', 'image/gif']

export const ImageViewer = forwardRef<CameraHandle, ImageViewerProps>(function ImageViewer(
  { onResult, onStatus, viewportRef, showBoxes = true },
  ref,
) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState<ApiError | null>(null)
  const [result, setResult] = useState<DetectionResponse | null>(null)
  const [dragActive, setDragActive] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)

  const acceptFile = useCallback((file: File | undefined | null) => {
    if (!file) return
    const ok = ACCEPT_LIST.includes(file.type)
    if (!ok) {
      setError({
        message: `Unsupported file type "${file.type || 'unknown'}". Use a JPEG, PNG, WebP, BMP or GIF image.`,
      })
      return
    }
    setSelectedFile(file)
    setResult(null)
    onResult(null)
    setError(null)
    setStatus('idle')
    onStatus?.('idle')
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return URL.createObjectURL(file)
    })
  }, [onResult, onStatus])

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      setDragActive(false)
      acceptFile(e.dataTransfer.files?.[0])
    },
    [acceptFile],
  )

  const clearAll = useCallback(() => {
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return null
    })
    setSelectedFile(null)
    setResult(null)
    onResult(null)
    setError(null)
    setStatus('idle')
    onStatus?.('idle')
    if (inputRef.current) inputRef.current.value = ''
  }, [onResult, onStatus])

  const onDetect = useCallback(async () => {
    if (!selectedFile) return
    setStatus('loading')
    onStatus?.('loading')
    setError(null)
    try {
      const data = await detectImage(selectedFile)
      setResult(data)
      onResult(data)
      setStatus('success')
      onStatus?.('success')
      addHistory(data, 'Image Detection', 0)
    } catch (e) {
      setError(e as ApiError)
      setResult(null)
      setStatus('error')
      onStatus?.('error')
    }
  }, [selectedFile, onResult, onStatus])

  const capture = useCallback((): { dataUrl: string; filename: string } | null => {
    const img = imgRef.current
    if (!img || !previewUrl) return null
    const canvas = document.createElement('canvas')
    canvas.width = img.naturalWidth || img.width
    canvas.height = img.naturalHeight || img.height
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    if (result) {
      const scaleX = canvas.width / result.image_width
      const scaleY = canvas.height / result.image_height
      for (const d of result.detections) {
        const { box } = d
        const x = box.x1 * scaleX
        const y = box.y1 * scaleY
        const w = (box.x2 - box.x1) * scaleX
        const h = (box.y2 - box.y1) * scaleY
        const color = PALETTE[hashId(d.class_id)]
        const lineWidth = Math.max(2, canvas.width / 320)
        ctx.strokeStyle = color
        ctx.lineWidth = lineWidth
        ctx.strokeRect(x, y, w, h)
        const label = `${d.name} ${(d.confidence * 100).toFixed(1)}%`
        const fontSize = Math.max(12, canvas.width / 42)
        ctx.font = `${fontSize}px system-ui, sans-serif`
        const tw = ctx.measureText(label).width
        ctx.fillStyle = color
        const labelY = Math.max(y - lineWidth - 2, 0)
        ctx.fillRect(x, labelY - fontSize - 6, tw + 10, fontSize + 8)
        ctx.fillStyle = '#fff'
        ctx.fillText(label, x + 5, labelY - 2)
      }
    }
    const pad = (n: number) => String(n).padStart(2, '0')
    const d = new Date()
    const filename = `yolo-detection-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(
      d.getDate(),
    )}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.png`
    return { dataUrl: canvas.toDataURL('image/png'), filename }
  }, [previewUrl, result])

  useImperativeHandle(
    ref,
    () => ({
      start: () => {},
      stop: () => {},
      capture,
    }),
    [capture],
  )

  const handleSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => acceptFile(e.target.files?.[0]),
    [acceptFile],
  )

  return (
    <div className="stage stage-image" ref={viewportRef}>
      <input ref={inputRef} type="file" accept={ACCEPT} hidden onChange={handleSelect} />
      {!previewUrl ? (
        <div
          className={`dropzone ${dragActive ? 'dropzone-active' : ''}`}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault()
            setDragActive(true)
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={onDrop}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click()
          }}
        >
          <div className="dropzone-icon">&#128444;</div>
          <p className="dropzone-title">Drag &amp; drop an image here</p>
          <p className="dropzone-hint">or click to browse. JPG, PNG, WebP, BMP or GIF up to 10 MB.</p>
        </div>
      ) : (
        <div className="selected-area">
          <div className="preview-wrap">
            <img
              ref={imgRef}
              src={previewUrl ?? undefined}
              alt="Selected preview"
              className="preview"
            />
            {result && status === 'success' && showBoxes && (
              <div className="overlay-layer">
                {result.detections.map((d, i) => (
                  <BoxOverlay
                    key={i}
                    detection={d}
                    imageWidth={result.image_width}
                    imageHeight={result.image_height}
                  />
                ))}
              </div>
            )}
          </div>
          <div className="controls">
            <button
              className="btn btn-primary"
              onClick={onDetect}
              disabled={status === 'loading'}
            >
              {status === 'loading' ? 'Detecting\u2026' : 'Detect Objects'}
            </button>
            <button className="btn btn-ghost" onClick={clearAll} disabled={status === 'loading'}>
              Clear
            </button>
          </div>
        </div>
      )}
      {status === 'loading' && (
        <div className="loading">
          <div className="spinner" />
          <p>Analyzing image{'\u2026'} this may take a moment on the first request.</p>
        </div>
      )}
      {error && (
        <div className="banner banner-error" role="alert">
          <span>{error.message}</span>
          <button
            className="banner-close"
            onClick={() => setError(null)}
            aria-label="Dismiss error"
          >
            &times;
          </button>
        </div>
      )}
    </div>
  )
})
