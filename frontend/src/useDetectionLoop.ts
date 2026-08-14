import { useCallback, useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { type ApiError, type DetectionResponse, detectFrame } from './api'
import { addHistory } from './history'
import { PALETTE, hashId } from './palette'
import { debugLog } from './webrtc'

export type FpsPreference = 'low' | 'balanced' | 'high'

export const FPS_INTERVALS: Record<FpsPreference, number> = {
  low: 500,
  balanced: 330,
  high: 200,
}

export interface LoopStats {
  result: DetectionResponse
  fps: number
}

interface Options {
  active: boolean
  mode: string
  videoRef: RefObject<HTMLVideoElement | null>
  maxFrameWidth?: number
  fpsPref: FpsPreference
  onStats?: (stats: LoopStats) => void
}

export function downloadDataUrl(dataUrl: string, filename: string): void {
  const a = document.createElement('a')
  a.href = dataUrl
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
}

function timestampFilename(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `yolo-detection-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(
    d.getHours(),
  )}${pad(d.getMinutes())}${pad(d.getSeconds())}.png`
}

export function useDetectionLoop({
  active,
  mode,
  videoRef,
  maxFrameWidth = 640,
  fpsPref,
  onStats,
}: Options) {
  const [result, setResult] = useState<DetectionResponse | null>(null)
  const [detecting, setDetecting] = useState(false)
  const [fps, setFps] = useState(0)
  const [error, setError] = useState<string | null>(null)

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const busyRef = useRef(false)
  const mountedRef = useRef(true)
  const activeRef = useRef(false)
  const lastResultTimeRef = useRef(0)
  const fpsRef = useRef(0)
  const fpsPrefRef = useRef(fpsPref)
  const modeRef = useRef(mode)
  const onStatsRef = useRef(onStats)
  const lastResultRef = useRef<DetectionResponse | null>(null)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    fpsPrefRef.current = fpsPref
  }, [fpsPref])
  useEffect(() => {
    modeRef.current = mode
  }, [mode])
  useEffect(() => {
    onStatsRef.current = onStats
  }, [onStats])

  const clear = useCallback(() => {
    lastResultRef.current = null
    lastResultTimeRef.current = 0
    fpsRef.current = 0
    setResult(null)
    setFps(0)
    setError(null)
    setDetecting(false)
  }, [])

  const tick = useCallback(() => {
    const perf = import.meta.env.DEV
    const t0 = perf ? performance.now() : 0
    if (busyRef.current || !activeRef.current) {
      debugLog('[detect] tick skip (busy or inactive)', busyRef.current, activeRef.current)
      return
    }
    const video = videoRef.current
    if (!video) {
      debugLog('[detect] tick skip (no video element)')
      return
    }
    if (!video.videoWidth || !video.videoHeight) {
      debugLog('[detect] tick skip (no frame yet)', video.videoWidth, video.videoHeight, video.readyState)
      return
    }
    debugLog('[detect] capture frame', video.videoWidth, 'x', video.videoHeight, 'readyState', video.readyState)

    const scale = Math.min(1, maxFrameWidth / video.videoWidth)
    const width = Math.round(video.videoWidth * scale)
    const height = Math.round(video.videoHeight * scale)

    let canvas = canvasRef.current
    if (!canvas) {
      canvas = document.createElement('canvas')
      canvasRef.current = canvas
    }
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      debugLog('[detect] tick skip (no 2d context)')
      return
    }
    ctx.drawImage(video, 0, 0, width, height)
    debugLog('[detect] drawImage done', width, 'x', height)
    const captureMs = perf ? performance.now() - t0 : 0

    busyRef.current = true
    setDetecting(true)
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          debugLog('[detect] toBlob returned null')
          busyRef.current = false
          setDetecting(false)
          return
        }
        if (!activeRef.current) {
          debugLog('[detect] toBlob done but inactive, dropping')
          busyRef.current = false
          setDetecting(false)
          return
        }
        debugLog('[detect] toBlob produced', blob.size, 'bytes', blob.type)
        const tNet = perf ? performance.now() : 0
        detectFrame(blob)
          .then((data) => {
            if (!mountedRef.current || !activeRef.current) {
              debugLog('[detect] ignoring result (inactive/unmounted)')
              return
            }
            debugLog(
              '[detect] /detect parsed ok',
              'count=', data.count,
              'detections=', data.detections.length,
              'w=', data.image_width,
              'h=', data.image_height,
              'inference_ms=', data.inference_ms,
            )
            lastResultRef.current = data
            setResult(data)
            const now = performance.now()
            if (lastResultTimeRef.current) {
              const f = Math.round((1000 / (now - lastResultTimeRef.current)) * 10) / 10
              fpsRef.current = f
              setFps(f)
            }
            lastResultTimeRef.current = now
            setError(null)
            onStatsRef.current?.({ result: data, fps: fpsRef.current })
            debugLog('[detect] onStats fired, fps=', fpsRef.current, 'mode=', modeRef.current)
            addHistory(data, modeRef.current, fpsRef.current)
            debugLog('[detect] history entry added')
            if (perf) {
              const networkMs = performance.now() - tNet
              const renderMs = performance.now() - now
              console.debug(
                `[Perf] capture=${captureMs.toFixed(1)}ms network+infer=${networkMs.toFixed(1)}ms ` +
                  `(backend=${data.inference_ms?.toFixed(1)}ms) render=${renderMs.toFixed(1)}ms ` +
                  `total=${(performance.now() - t0).toFixed(1)}ms fps=${fpsRef.current}`,
              )
            }
          })
          .catch((e: ApiError) => {
            debugLog('[detect] /detect request/parse failed', e.message, e.status)
            if (!mountedRef.current || !activeRef.current) return
            setError(e.message || 'Detection failed')
          })
          .finally(() => {
            if (!activeRef.current) return
            busyRef.current = false
            setDetecting(false)
          })
      },
      'image/jpeg',
      0.8,
    )
  }, [maxFrameWidth, videoRef])

  const runLoop = useCallback(() => {
    if (!mountedRef.current || !activeRef.current) return
    try {
      tick()
    } catch (err) {
      debugLog('[detect] tick threw an exception', err)
    }
    timerRef.current = window.setTimeout(runLoop, FPS_INTERVALS[fpsPrefRef.current])
  }, [tick])

  useEffect(() => {
    mountedRef.current = true
    activeRef.current = active
    if (active) {
      runLoop()
    }
    return () => {
      mountedRef.current = false
      activeRef.current = false
      busyRef.current = false
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
  }, [active, runLoop])

  const capture = useCallback((): { dataUrl: string; filename: string } | null => {
    const video = videoRef.current
    if (!video || !video.videoWidth || !video.videoHeight) return null
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)

    const det = lastResultRef.current
    if (det) {
      const scaleX = canvas.width / det.image_width
      const scaleY = canvas.height / det.image_height
      for (const d of det.detections) {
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
    return { dataUrl: canvas.toDataURL('image/png'), filename: timestampFilename() }
  }, [videoRef])

  return { result, detecting, fps, error, capture, clear }
}
