import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react'
import { ConnectionStatus, type DiagData } from './ConnectionStatus'
import { Viewport, type CameraHandle, type StageActivity } from './Viewport'
import type { Track, Zone } from './liveIntelligence'
import {
  useDetectionLoop,
  type FpsPreference,
  type LoopStats,
} from './useDetectionLoop'

type CamStatus = 'off' | 'starting' | 'live' | 'error'

interface LiveCameraProps {
  fpsPref: FpsPreference
  maxWidth: number
  healthOnline: boolean | null
  modelReady: boolean
  onStats?: (stats: LoopStats) => void
  onActivity?: (a: StageActivity) => void
  viewportRef?: React.RefObject<HTMLDivElement | null>
  tracks?: Track[]
  zones?: Zone[]
  countingLineY?: number | null
}

export const LiveCamera = forwardRef<CameraHandle, LiveCameraProps>(function LiveCamera(
  { fpsPref, maxWidth, healthOnline, modelReady, onStats, onActivity, viewportRef, tracks, zones, countingLineY },
  ref,
) {
  const [camStatus, setCamStatus] = useState<CamStatus>('off')
  const [camError, setCamError] = useState<string | null>(null)

  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const active = camStatus === 'live' && modelReady
  const { result, detecting, fps, error: detectError, capture, clear } = useDetectionLoop({
    active,
    mode: 'PC Camera',
    videoRef,
    fpsPref,
    onStats,
  })

  useEffect(() => {
    onActivity?.({ running: camStatus === 'live', starting: camStatus === 'starting' })
  }, [camStatus, onActivity])

  const stopTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    if (videoRef.current) videoRef.current.srcObject = null
  }, [])

  const stop = useCallback(() => {
    stopTracks()
    clear()
    setCamError(null)
    setCamStatus('off')
  }, [stopTracks, clear])

  const start = useCallback(async () => {
    setCamError(null)
    setCamStatus('starting')
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('This browser does not support camera access (getUserMedia).')
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: maxWidth },
          height: { ideal: Math.round((maxWidth * 9) / 16) },
        },
        audio: false,
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play().catch(() => {})
      }
      setCamStatus('live')
    } catch (e) {
      stopTracks()
      const name = (e as Error)?.name
      const message =
        name === 'NotAllowedError' || name === 'PermissionDeniedError'
          ? 'Camera permission denied. Allow camera access in your browser and try again.'
          : (e as Error)?.message || 'Could not start the camera.'
      setCamError(message)
      setCamStatus('error')
    }
  }, [maxWidth, stopTracks])

  useImperativeHandle(
    ref,
    () => ({
      start: () => {
        void start()
      },
      stop,
      capture: () => capture(),
    }),
    [start, stop, capture],
  )

  const diag: DiagData | null =
    camStatus === 'live'
      ? {
          connectionState: 'connected',
          iceConnectionState: 'connected',
          signalingState: 'stable',
          iceGatheringState: 'complete',
          remoteTrack: active,
          trackReadyState: active ? 'live' : 'none',
          trackEnabled: true,
          trackMuted: false,
          videoReadyState: videoRef.current?.readyState ?? 0,
          videoWidth: videoRef.current?.videoWidth ?? 0,
          videoHeight: videoRef.current?.videoHeight ?? 0,
          videoPaused: videoRef.current?.paused ?? true,
          trackCount: streamRef.current ? streamRef.current.getTracks().length : 0,
          iceServers: 'Local camera (no WebRTC)',
        }
      : null

  const error = detectError || camError

  return (
    <div className="stage">
      <Viewport
        ref={viewportRef}
        videoRef={videoRef}
        result={result}
        showOverlay={active}
        fps={fps}
        inferenceMs={result?.inference_ms}
        live={active}
        sourceBadge="PC Camera"
        detecting={detecting}
        tracks={tracks}
        zones={zones}
        countingLineY={countingLineY}
        placeholder={
          camStatus !== 'live' ? (
            <div className="viewer-placeholder">
              {camStatus === 'error'
                ? 'Camera unavailable'
                : camStatus === 'starting'
                  ? 'Requesting camera access\u2026'
                  : 'Camera is off. Start the camera to begin.'}
            </div>
          ) : null
        }
      />
      {camStatus === 'live' && !modelReady && (
        <p className="camera-hint">YOLO model is loading\u2026 detection will start automatically.</p>
      )}
      {error && <p className="camera-error">{error}</p>}
      <ConnectionStatus
        backend={healthOnline}
        webrtc={active}
        video={active}
        detection={detecting}
        diag={diag}
      />
    </div>
  )
})
