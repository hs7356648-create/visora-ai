import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react'
import QRCode from 'qrcode'
import {
  type ApiError,
  type PhoneSession,
  createPhoneSession,
  deletePhoneSession,
  phoneWsUrl,
  resolvePhoneBase,
} from './api'
import { ConnectionStatus, type DiagData } from './ConnectionStatus'
import { StatusPill } from './StatusPill'
import { Viewport, type CameraHandle, type StageActivity } from './Viewport'
import type { Track, Zone } from './liveIntelligence'
import {
  useDetectionLoop,
  type FpsPreference,
  type LoopStats,
} from './useDetectionLoop'
import {
  getRTCConfiguration,
  iceCandidateFromMessage,
  iceServersSummary,
  debugLog,
  type PhoneSocketMessage,
} from './webrtc'

// Explicit lifecycle. PAIRING/SESSION state is kept separate from CAMERA/MEDIA state:
//  - pairing states:   noSession | creating | qrReady | qrExpired | pairedOff | ending
//  - camera states:    cameraStarting | cameraLive (only meaningful once paired)
//  - error is transient and always paired-independent.
type CtrlState =
  | 'noSession'
  | 'creating'
  | 'qrReady'
  | 'qrExpired'
  | 'pairedOff'
  | 'cameraStarting'
  | 'cameraLive'
  | 'ending'
  | 'error'

interface PhoneCameraProps {
  fpsPref: FpsPreference
  healthOnline: boolean | null
  modelReady: boolean
  onStats?: (stats: LoopStats) => void
  onActivity?: (a: StageActivity) => void
  viewportRef?: React.RefObject<HTMLDivElement | null>
  tracks?: Track[]
  zones?: Zone[]
  countingLineY?: number | null
}

export const PhoneCamera = forwardRef<CameraHandle, PhoneCameraProps>(function PhoneCamera(
  { fpsPref, healthOnline, modelReady, onStats, onActivity, viewportRef, tracks, zones, countingLineY },
  ref,
) {
  const [state, setState] = useState<CtrlState>('noSession')
  const [session, setSession] = useState<PhoneSession | null>(null)
  const [qrTarget, setQrTarget] = useState<string | null>(null)
  const [qrImage, setQrImage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [videoPlaying, setVideoPlaying] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null)

  const videoRef = useRef<HTMLVideoElement>(null)
  const wsRef = useRef<WebSocket | null>(null)
  const pcRef = useRef<RTCPeerConnection | null>(null)
  const remoteStreamRef = useRef<MediaStream | null>(null)
  const remoteTrackRef = useRef<MediaStreamTrack | null>(null)
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([])
  const hasRemoteDescRef = useRef(false)
  const expTimerRef = useRef<number | null>(null)
  const mountedRef = useRef(true)
  const stateRef = useRef<CtrlState>('noSession')

  const [diag, setDiag] = useState<DiagData>({
    connectionState: 'new',
    iceConnectionState: 'new',
    signalingState: 'stable',
    iceGatheringState: 'new',
    remoteTrack: false,
    trackReadyState: 'none',
    trackEnabled: false,
    trackMuted: false,
    videoReadyState: 0,
    videoWidth: 0,
    videoHeight: 0,
    videoPaused: true,
    trackCount: 0,
    iceServers: iceServersSummary(),
  })

  const paired =
    state === 'pairedOff' || state === 'cameraStarting' || state === 'cameraLive'
  const cameraLive = state === 'cameraLive'

  const {
    result,
    detecting,
    fps,
    error: detectError,
    capture,
    clear,
  } = useDetectionLoop({
    active: cameraLive && modelReady,
    mode: 'Phone Camera',
    videoRef,
    fpsPref,
    onStats,
  })

  useEffect(() => {
    stateRef.current = state
    onActivity?.({
      running: cameraLive,
      starting: state === 'creating' || state === 'cameraStarting' || state === 'ending',
    })
  }, [state, cameraLive, onActivity])

  const send = useCallback((msg: PhoneSocketMessage) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg))
    }
  }, [])

  const clearPairingTimer = useCallback(() => {
    if (expTimerRef.current !== null) {
      window.clearInterval(expTimerRef.current)
      expTimerRef.current = null
    }
  }, [])

  // Camera/media lifecycle only. Leaves the pairing WS + session untouched.
  const stopMedia = useCallback(() => {
    clear()
    hasRemoteDescRef.current = false
    pendingCandidatesRef.current = []
    if (pcRef.current) {
      pcRef.current.close()
      pcRef.current = null
    }
    remoteTrackRef.current = null
    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((t) => t.stop())
      remoteStreamRef.current = null
    }
    if (videoRef.current) videoRef.current.srcObject = null
    setVideoPlaying(false)
  }, [clear])

  // Full reset: camera/media + pairing WS + session data.
  const teardownAll = useCallback(() => {
    stopMedia()
    clearPairingTimer()
    if (wsRef.current) {
      wsRef.current.onclose = null
      wsRef.current.close()
      wsRef.current = null
    }
    setSecondsLeft(null)
    hasRemoteDescRef.current = false
    pendingCandidatesRef.current = []
    setSession(null)
    setQrTarget(null)
    setQrImage(null)
  }, [stopMedia, clearPairingTimer])

  const startExpiryCountdown = useCallback(
    (expiresAt: string) => {
      clearPairingTimer()
      const update = () => {
        const left = Math.round((new Date(expiresAt).getTime() - Date.now()) / 1000)
        setSecondsLeft(Math.max(0, left))
        if (left <= 0) {
          clearPairingTimer()
          setSecondsLeft(null)
          setQrImage(null)
          setState((s) => (s === 'creating' || s === 'qrReady' ? 'qrExpired' : s))
          if (wsRef.current) {
            wsRef.current.onclose = null
            wsRef.current.close()
            wsRef.current = null
          }
        }
      }
      update()
      expTimerRef.current = window.setInterval(update, 1000)
    },
    [clearPairingTimer],
  )

  const beginWebRTC = useCallback(() => {
    if (pcRef.current) return
    debugLog('peer connection created')
    const pc = new RTCPeerConnection(getRTCConfiguration())
    pcRef.current = pc
    setVideoPlaying(false)

    pc.onconnectionstatechange = () => {
      debugLog('onconnectionstatechange', pc.connectionState)
      if (pc.connectionState === 'connected') {
        setError(null)
      } else if (pc.connectionState === 'failed') {
        setState('error')
        setError(
          'WebRTC connection failed. On different networks behind strict NAT, STUN may be insufficient.',
        )
      } else if (pc.connectionState === 'disconnected') {
        setError('Phone connection lost.')
      }
    }
    pc.oniceconnectionstatechange = () => {
      debugLog('oniceconnectionstatechange', pc.iceConnectionState)
      if (pc.iceConnectionState === 'failed') {
        setState('error')
        setError('Could not reach the phone directly. A TURN relay may be required across networks.')
      }
    }
    pc.onicegatheringstatechange = () => {
      debugLog('iceGatheringState', pc.iceGatheringState)
    }
    pc.onsignalingstatechange = () => {
      debugLog('signalingState', pc.signalingState)
    }
    pc.onicecandidate = (e) => {
      if (e.candidate) {
        debugLog('onicecandidate', e.candidate.candidate)
        send({
          type: 'candidate',
          candidate: e.candidate.candidate,
          sdpMid: e.candidate.sdpMid ?? null,
          sdpMLineIndex: e.candidate.sdpMLineIndex ?? null,
        })
      }
    }
    pc.ontrack = (e) => {
      debugLog('ontrack', e.track.kind, e.track.id, e.track.readyState)
      remoteStreamRef.current =
        e.streams && e.streams[0] ? e.streams[0] : new MediaStream([e.track])
      remoteTrackRef.current = e.track
      e.track.onended = () => {
        debugLog('remote video track ended')
        setVideoPlaying(false)
        setState((s) => (s === 'cameraLive' ? 'pairedOff' : s))
      }
      if (videoRef.current) {
        videoRef.current.srcObject = remoteStreamRef.current
        videoRef.current.play().catch(() => {})
      }
      setVideoPlaying(true)
      setState('cameraLive')
    }
    pc.addTransceiver('video', { direction: 'recvonly' })
    pc.createOffer()
      .then((offer) => pc.setLocalDescription(offer))
      .then(() => send({ type: 'offer', sdp: pc.localDescription?.sdp }))
  }, [send])

  const handleSignal = useCallback(
    (msg: PhoneSocketMessage) => {
      if (msg.type === 'error') {
        setError(msg.message)
        // Never stay stranded in "Starting...": recover to a recoverable paired state.
        setState((s) => (s === 'cameraStarting' ? 'pairedOff' : s))
        return
      }
      if (msg.type === 'session') {
        if (msg.status === 'connected') {
          clearPairingTimer()
          setSecondsLeft(null)
          setState((s) =>
            s === 'creating' || s === 'qrReady' || s === 'noSession' ? 'pairedOff' : s,
          )
        }
        return
      }
      if (msg.type === 'camera-stop') {
        stopMedia()
        setState((s) => (s === 'cameraLive' || s === 'cameraStarting' ? 'pairedOff' : s))
        return
      }
      if (msg.type === 'media-ready') {
        beginWebRTC()
        return
      }
      if (msg.type === 'end-session') {
        const id = session?.session_id
        teardownAll()
        if (id) deletePhoneSession(id).catch(() => {})
        setState('noSession')
        setError('Session ended by the phone.')
        return
      }
      if (msg.type === 'camera-start' || msg.type === 'pong') return

      const pc = pcRef.current
      if (!pc) {
        debugLog('unhandled phone signal (no peer connection)', msg)
        return
      }
      if (msg.type === 'answer') {
        debugLog('received answer')
        pc.setRemoteDescription({ type: 'answer', sdp: msg.sdp }).then(() => {
          hasRemoteDescRef.current = true
          for (const c of pendingCandidatesRef.current) {
            pc.addIceCandidate(c)
          }
          pendingCandidatesRef.current = []
        })
      } else if (msg.type === 'candidate') {
        debugLog('received remote ice candidate')
        const candidate = iceCandidateFromMessage(msg)
        if (hasRemoteDescRef.current) pc.addIceCandidate(candidate)
        else pendingCandidatesRef.current.push(candidate)
      } else {
        debugLog('unhandled phone signal', msg)
      }
    },
    [beginWebRTC, clearPairingTimer, session, stopMedia, teardownAll],
  )

  const connect = useCallback(async () => {
    setError(null)
    setState('creating')
    try {
      const created = await createPhoneSession()
      setSession(created)
      setQrImage(null)
      setQrTarget(`${resolvePhoneBase()}${created.phone_path}`)
      startExpiryCountdown(created.expires_at)

      const ws = new WebSocket(phoneWsUrl(created.session_id, 'controller'))
      wsRef.current = ws
      ws.onopen = () => setState((s) => (s === 'creating' ? 'qrReady' : s))
      ws.onclose = () => {
        if (!mountedRef.current) return
        setError('Signaling connection closed.')
        setState((s) => (s === 'qrReady' || s === 'creating' ? 'qrExpired' : s))
      }
      ws.onerror = () => setError('Signaling connection failed')
      ws.onmessage = (e) => {
        let msg: PhoneSocketMessage
        try {
          msg = JSON.parse(e.data as string) as PhoneSocketMessage
        } catch {
          return
        }
        handleSignal(msg)
      }
    } catch (e) {
      setState('error')
      setError((e as ApiError).message || 'Could not create a phone session')
    }
  }, [handleSignal, startExpiryCountdown])

  const generateNewQr = useCallback(() => {
    if (state === 'qrReady') {
      if (
        !window.confirm(
          'A pairing session is already active. Generate a new QR and invalidate it?',
        )
      ) {
        return
      }
    }
    const id = session?.session_id
    if (id) deletePhoneSession(id).catch(() => {})
    teardownAll()
    setError(null)
    void connect()
  }, [state, session, teardownAll, connect])

  // Resume / start the existing paired session's camera. Never creates a new pairing.
  const startMedia = useCallback(() => {
    if (state !== 'pairedOff') return
    setError(null)
    setState('cameraStarting')
    send({ type: 'camera-start' })
  }, [state, send])

  // Camera OFF only. Pairing/session survives.
  const stopCamera = useCallback(() => {
    if (state === 'cameraLive' || state === 'cameraStarting') {
      send({ type: 'camera-stop' })
    }
    stopMedia()
    setState((s) => (s === 'cameraLive' || s === 'cameraStarting' ? 'pairedOff' : s))
  }, [state, send, stopMedia])

  // Explicitly terminate the pairing session.
  const endSession = useCallback(() => {
    const id = session?.session_id
    setState('ending')
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      send({ type: 'end-session' })
    }
    teardownAll()
    if (id) deletePhoneSession(id).catch(() => {})
    setState('noSession')
    setError(null)
  }, [session, send, teardownAll])

  const start = useCallback(() => {
    if (state === 'noSession') {
      void connect()
      return
    }
    if (state === 'pairedOff') {
      startMedia()
      return
    }
  }, [state, connect, startMedia])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    return () => {
      if (session) deletePhoneSession(session.session_id).catch(() => {})
      teardownAll()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teardownAll])

  const updateDiag = useCallback(() => {
    const pc = pcRef.current
    const video = videoRef.current
    const track = remoteTrackRef.current
    const stream = video?.srcObject instanceof MediaStream ? video.srcObject : null
    setDiag({
      connectionState: pc ? pc.connectionState : 'new',
      iceConnectionState: pc ? pc.iceConnectionState : 'new',
      signalingState: pc ? pc.signalingState : 'stable',
      iceGatheringState: pc ? pc.iceGatheringState : 'new',
      remoteTrack: !!track,
      trackReadyState: track ? track.readyState : 'none',
      trackEnabled: track ? track.enabled : false,
      trackMuted: track ? track.muted : false,
      videoReadyState: video ? video.readyState : 0,
      videoWidth: video ? video.videoWidth : 0,
      videoHeight: video ? video.videoHeight : 0,
      videoPaused: video ? video.paused : true,
      trackCount: stream ? stream.getTracks().length : 0,
      iceServers: iceServersSummary(),
    })
  }, [])

  useEffect(() => {
    const id = window.setInterval(updateDiag, 500)
    return () => window.clearInterval(id)
  }, [updateDiag])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const onLoadedMetadata = () =>
      debugLog('video loadedmetadata', video.videoWidth, video.videoHeight)
    const onCanPlay = () => debugLog('video canplay')
    const onPlaying = () => {
      debugLog('video playing')
      setVideoPlaying(true)
    }
    const onPause = () => setVideoPlaying(false)
    const onVideoError = () => {
      debugLog('video error', video.error?.message)
      setVideoPlaying(false)
    }
    video.addEventListener('loadedmetadata', onLoadedMetadata)
    video.addEventListener('canplay', onCanPlay)
    video.addEventListener('playing', onPlaying)
    video.addEventListener('pause', onPause)
    video.addEventListener('error', onVideoError)
    return () => {
      video.removeEventListener('loadedmetadata', onLoadedMetadata)
      video.removeEventListener('canplay', onCanPlay)
      video.removeEventListener('playing', onPlaying)
      video.removeEventListener('pause', onPause)
      video.removeEventListener('error', onVideoError)
    }
  }, [])

  useEffect(() => {
    if (!qrTarget) return
    let cancelled = false
    QRCode.toDataURL(qrTarget, { width: 240, margin: 1 })
      .then((url) => {
        if (!cancelled) setQrImage(url)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [qrTarget])

  useImperativeHandle(
    ref,
    () => ({
      start,
      stop: stopCamera,
      capture: () => capture(),
    }),
    [start, stopCamera, capture],
  )

  const errorMsg = error || detectError

  return (
    <div className="stage">
      {state !== 'noSession' && !paired && state !== 'ending' && (
        <div className="pairing-bar">
          <div className="pairing-bar-main">
            {state === 'qrExpired' || !qrImage ? (
              <p className="camera-error">QR Code Expired</p>
            ) : (
              <img src={qrImage} alt="Scan to open phone camera page" className="qr" />
            )}
            {state !== 'qrExpired' && session && (
              <div className="pairing-code">
                <span className="pairing-code-label">Pairing code</span>
                <span className="pairing-code-value">{session.short_code}</span>
                {secondsLeft !== null && (
                  <span className="expiry-hint">expires in {formatLeft(secondsLeft)}</span>
                )}
              </div>
            )}
            {state === 'qrExpired' ? (
              <p className="camera-hint">The pairing QR code has expired.</p>
            ) : (
              <p className="camera-hint">Scan the QR or enter the pairing code on your phone.</p>
            )}
            {(state === 'qrReady' || state === 'qrExpired') && (
              <button className="btn btn-ghost btn-sm" onClick={generateNewQr}>
                Generate New QR
              </button>
            )}
          </div>
        </div>
      )}

      <Viewport
        ref={viewportRef}
        videoRef={videoRef}
        result={result}
        showOverlay={cameraLive}
        fps={fps}
        inferenceMs={result?.inference_ms}
        live={cameraLive && videoPlaying}
        sourceBadge="Phone Camera"
        detecting={detecting}
        tracks={tracks}
        zones={zones}
        countingLineY={countingLineY}
        placeholder={
          !paired ? (
            <div className="viewer-placeholder">
              {state === 'error'
                ? 'Unable to connect'
                : 'Phone stream will appear here once connected.'}
            </div>
          ) : state === 'cameraLive' ? null : (
            <div className="viewer-placeholder">
              {state === 'cameraStarting' ? 'Starting camera\u2026' : 'Paired \u2014 Camera Off'}
            </div>
          )
        }
      />

      {state === 'error' && errorMsg && (
        <div className="conn-failed">
          <p className="camera-error">{errorMsg}</p>
          <button className="btn btn-primary btn-sm" onClick={endSession}>
            End Session
          </button>
        </div>
      )}
      {state !== 'error' && errorMsg && <p className="camera-error">{errorMsg}</p>}

      {paired && (
        <div className="status-row">
          <StatusPill label="Phone Connected" tone="success" />
          <StatusPill
            label={
              cameraLive
                ? videoPlaying
                  ? 'Camera Live'
                  : 'Camera Starting'
                : 'Camera Off'
            }
            tone={cameraLive ? 'success' : 'info'}
            pulse={state === 'cameraStarting' || (cameraLive && !videoPlaying)}
          />
          {modelReady ? (
            <StatusPill label={detecting ? 'Detection Running' : 'Detection Ready'} tone="success" />
          ) : (
            <StatusPill label="Model Loading\u2026" tone="warning" pulse />
          )}
        </div>
      )}

      {paired && (
        <div className="stage-actions">
          {!cameraLive && state === 'pairedOff' && (
            <button className="btn btn-primary btn-sm" onClick={startMedia}>
              Start Camera
            </button>
          )}
          <button className="btn btn-danger btn-sm" onClick={endSession}>
            End Session
          </button>
        </div>
      )}

      <ConnectionStatus
        backend={healthOnline}
        webrtc={cameraLive && diag.connectionState === 'connected'}
        video={diag.remoteTrack}
        detection={detecting}
        diag={diag}
      />
    </div>
  )
})

function formatLeft(s: number): string {
  const m = Math.floor(s / 60)
  const sec = s % 60
  return `${m}:${String(sec).padStart(2, '0')}`
}
