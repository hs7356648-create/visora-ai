import { useCallback, useEffect, useRef, useState } from 'react'
import { deletePhoneSession, phoneWsUrl } from './api'
import { StatusPill } from './StatusPill'
import {
  getRTCConfiguration,
  iceCandidateFromMessage,
  debugLog,
  type PhoneSocketMessage,
} from './webrtc'
import './App.css'
import './visora.css'

// Explicit lifecycle. PAIRING/SESSION (WS) is kept alive across camera stop/start.
// Camera/media state is separate.
type PhoneState =
  | 'connecting'
  | 'pairedOff'
  | 'cameraStarting'
  | 'cameraLive'
  | 'ended'
  | 'error'

type Facing = 'environment' | 'user'

function stateLabel(state: PhoneState): string {
  switch (state) {
    case 'connecting':
      return 'Connecting\u2026'
    case 'pairedOff':
      return 'Phone Connected'
    case 'cameraStarting':
      return 'Starting\u2026'
    case 'cameraLive':
      return 'Connected'
    case 'ended':
      return 'Disconnected'
    case 'error':
      return 'Error'
  }
}

function stateTone(state: PhoneState) {
  if (state === 'cameraLive' || state === 'pairedOff') return 'success' as const
  if (state === 'connecting' || state === 'cameraStarting') return 'warning' as const
  if (state === 'error') return 'danger' as const
  return 'neutral' as const
}

const CAMERA_TIMEOUT_MS = 5000

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new DOMException('Camera acquisition timed out', 'TimeoutError'))
    }, ms)
    promise.then(
      (v) => {
        clearTimeout(timer)
        resolve(v)
      },
      (e) => {
        clearTimeout(timer)
        reject(e)
      },
    )
  })
}

async function tryCamera(video: MediaTrackConstraints): Promise<MediaStream | null> {
  if (!navigator.mediaDevices?.getUserMedia) return null
  try {
    return await withTimeout(
      navigator.mediaDevices.getUserMedia({ video, audio: false }),
      CAMERA_TIMEOUT_MS,
    )
  } catch (e) {
    const name = (e as Error)?.name
    debugLog(`[CameraSwitch] getUserMedia rejected (${name || 'Unknown'}):`, e)
    return null
  }
}

function videoTrackDeviceId(track: MediaStreamTrack | null): string | undefined {
  if (!track) return undefined
  try {
    const s = track.getSettings()
    if (s.deviceId) return s.deviceId
  } catch {
    // ignore
  }
  try {
    const c = track.getCapabilities?.()
    const d = c?.deviceId
    if (Array.isArray(d)) return d[0]
    if (typeof d === 'string') return d
  } catch {
    // ignore
  }
  return undefined
}

function isTrackLive(track: MediaStreamTrack | null): boolean {
  return !!track && track.readyState === 'live' && track.enabled
}

function readFacingMode(track: MediaStreamTrack | null): Facing | null {
  if (!track) return null
  try {
    const s = track.getSettings()
    if (s.facingMode === 'user' || s.facingMode === 'environment') return s.facingMode
  } catch {
    // ignore
  }
  try {
    const c = track.getCapabilities?.()
    const f = c?.facingMode
    if (Array.isArray(f)) {
      for (const v of f) if (v === 'user' || v === 'environment') return v
    } else if (f === 'user' || f === 'environment') {
      return f
    }
  } catch {
    // ignore
  }
  return null
}

function getCurrentFacingMode(track: MediaStreamTrack | null, appState: Facing): Facing {
  const fromTrack = readFacingMode(track)
  if (fromTrack) return fromTrack
  return appState
}


export default function PhonePage({ sessionId }: { sessionId: string }) {
  const [state, setState] = useState<PhoneState>('connecting')
  const [error, setError] = useState<string | null>(null)
  const [cameraOn, setCameraOn] = useState(false)
  const [facing, setFacing] = useState<Facing>('environment')
  const [switching, setSwitching] = useState(false)
  const [switchMsg, setSwitchMsg] = useState<string | null>(null)
  const [switchMsgTone, setSwitchMsgTone] = useState<'success' | 'error' | null>(null)

  const wsRef = useRef<WebSocket | null>(null)
  const pcRef = useRef<RTCPeerConnection | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const switchLockRef = useRef(false)
  const currentFacingModeRef = useRef<Facing>('environment')
  const currentDeviceIdRef = useRef<string | null>(null)
  const switchMsgTimerRef = useRef<number | null>(null)
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([])
  const hasRemoteDescRef = useRef(false)
  const mountedRef = useRef(true)
  const stateRef = useRef<PhoneState>('connecting')
  const endedRef = useRef(false)
  const startMediaRef = useRef<() => void>(() => {})

  const send = useCallback((msg: PhoneSocketMessage) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg))
    }
  }, [])

  const showSwitchMsg = useCallback((msg: string, tone: 'success' | 'error') => {
    if (switchMsgTimerRef.current !== null) window.clearTimeout(switchMsgTimerRef.current)
    setSwitchMsg(msg)
    setSwitchMsgTone(tone)
    switchMsgTimerRef.current = window.setTimeout(() => {
      setSwitchMsg(null)
      setSwitchMsgTone(null)
      switchMsgTimerRef.current = null
    }, 2500)
  }, [])

  // Media/camera only. Keeps the pairing WS alive.
  const stopMedia = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.close()
      pcRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    if (videoRef.current) videoRef.current.srcObject = null
    hasRemoteDescRef.current = false
    pendingCandidatesRef.current = []
    setCameraOn(false)
  }, [])

  // Full teardown: media + pairing WS.
  const closeAll = useCallback(() => {
    stopMedia()
    if (wsRef.current) {
      wsRef.current.onclose = null
      wsRef.current.close()
      wsRef.current = null
    }
  }, [stopMedia])

  useEffect(() => {
    stateRef.current = state
  }, [state])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (switchMsgTimerRef.current !== null) window.clearTimeout(switchMsgTimerRef.current)
      closeAll()
    }
  }, [closeAll])

  const setupPeerConnection = useCallback(() => {
    if (pcRef.current) return
    const pc = new RTCPeerConnection(getRTCConfiguration())
    pcRef.current = pc
    pc.onconnectionstatechange = () => {
      debugLog('connectionState', pc.connectionState)
      if (pc.connectionState === 'connected') {
        setError(null)
        setState('cameraLive')
      } else if (pc.connectionState === 'failed') {
        setState('error')
        setError('WebRTC connection failed. A TURN relay may be required across networks.')
      } else if (pc.connectionState === 'disconnected') {
        setError('Connection to the PC was lost.')
      }
    }
    pc.onicecandidate = (e) => {
      if (e.candidate) {
        debugLog('local ice candidate', e.candidate.candidate)
        send({
          type: 'candidate',
          candidate: e.candidate.candidate,
          sdpMid: e.candidate.sdpMid ?? null,
          sdpMLineIndex: e.candidate.sdpMLineIndex ?? null,
        })
      }
    }
  }, [send])

  const addLocalTracks = useCallback(() => {
    if (!streamRef.current || !pcRef.current) return
    streamRef.current.getTracks().forEach((t) => pcRef.current!.addTrack(t, streamRef.current!))
  }, [])

  const handleMessage = useCallback(
    (raw: string) => {
      let msg: PhoneSocketMessage
      try {
        msg = JSON.parse(raw) as PhoneSocketMessage
      } catch {
        return
      }
      if (msg.type === 'session' && msg.status === 'connected') {
        setState((s) => (s === 'connecting' ? 'pairedOff' : s))
        return
      }
      if (msg.type === 'error') {
        setError(msg.message)
        setState((s) => (s === 'cameraStarting' ? 'pairedOff' : s))
        return
      }
      if (msg.type === 'camera-start') {
        if (stateRef.current !== 'cameraLive' && stateRef.current !== 'cameraStarting') {
          startMediaRef.current()
        }
        return
      }
      if (msg.type === 'camera-stop') {
        stopMedia()
        setState((s) => (s === 'cameraLive' || s === 'cameraStarting' ? 'pairedOff' : s))
        setError(null)
        return
      }
      if (msg.type === 'end-session') {
        endedRef.current = true
        closeAll()
        setState('ended')
        setError('Session ended by the PC.')
        return
      }
      if (msg.type === 'media-ready' || msg.type === 'pong') return

      const pc = pcRef.current
      if (!pc) {
        debugLog('unhandled phone signal (no peer connection)', msg)
        return
      }
      if (msg.type === 'offer') {
        debugLog('received offer')
        pc.setRemoteDescription({ type: 'offer', sdp: msg.sdp })
          .then(() => {
            hasRemoteDescRef.current = true
            for (const c of pendingCandidatesRef.current) pc.addIceCandidate(c)
            pendingCandidatesRef.current = []
            return pc.createAnswer()
          })
          .then((answer) => pc.setLocalDescription(answer))
          .then(() => send({ type: 'answer', sdp: pc.localDescription?.sdp }))
          .catch((e) => setError((e as Error).message || 'Could not answer the connection'))
      } else if (msg.type === 'candidate') {
        debugLog('received remote ice candidate')
        const candidate = iceCandidateFromMessage(msg)
        if (hasRemoteDescRef.current) pc.addIceCandidate(candidate)
        else pendingCandidatesRef.current.push(candidate)
      } else {
        debugLog('unhandled phone signal', msg)
      }
    },
    [send, stopMedia, closeAll],
  )

  const openSignaling = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return
    const ws = new WebSocket(phoneWsUrl(sessionId, 'phone'))
    wsRef.current = ws
    ws.onmessage = (e) => handleMessage(e.data as string)
    ws.onclose = () => {
      if (!mountedRef.current) return
      if (endedRef.current) return
      stopMedia()
      setState('ended')
      setError('Connection to the PC was closed.')
    }
    ws.onerror = () => setError('Signaling connection failed')
  }, [sessionId, handleMessage, stopMedia])

  useEffect(() => {
    endedRef.current = false
    openSignaling()
    return () => {
      endedRef.current = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openSignaling])

  // Start (or restart) the camera using the existing session. Sends media-ready so the
  // controller (re)negotiates the WebRTC offer. Never creates a new pairing.
  const startMedia = useCallback(async () => {
    if (streamRef.current) return
    setError(null)
    setState('cameraStarting')
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) openSignaling()
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('This browser does not support camera access (getUserMedia).')
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: facing },
        audio: false,
      })
      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      streamRef.current = stream
      currentFacingModeRef.current = facing
      currentDeviceIdRef.current = videoTrackDeviceId(stream.getVideoTracks()[0] ?? null) ?? null
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play().catch(() => {})
      }
      setCameraOn(true)
      setupPeerConnection()
      addLocalTracks()
      setState('cameraStarting')
      send({ type: 'media-ready' })
    } catch (e) {
      const name = (e as Error)?.name
      const message =
        name === 'NotAllowedError' || name === 'PermissionDeniedError'
          ? 'Camera permission denied. Allow camera access and try again.'
          : (e as Error)?.message || 'Could not start the camera.'
      setError(message)
      setState('error')
      setCameraOn(false)
    }
  }, [facing, setupPeerConnection, addLocalTracks, openSignaling, send])

  useEffect(() => {
    startMediaRef.current = () => {
      void startMedia()
    }
  }, [startMedia])

  const stopCamera = useCallback(() => {
    send({ type: 'camera-stop' })
    stopMedia()
    setState((s) => (s === 'cameraLive' || s === 'cameraStarting' ? 'pairedOff' : s))
    setError(null)
  }, [send, stopMedia])

  const endSession = useCallback(() => {
    endedRef.current = true
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      send({ type: 'end-session' })
    }
    closeAll()
    deletePhoneSession(sessionId).catch(() => {})
    setState('ended')
    setError(null)
  }, [sessionId, send, closeAll])

  // Switch cameras by applying constraints to the LIVE track (applyConstraints),
  // which keeps the existing RTCRtpSender / RTCPeerConnection and WebRTC session
  // fully intact. Only if that is unsupported / rejected / fails to change the
  // camera do we fall back to stop -> getUserMedia -> replaceTrack on the same
  // existing sender. We never rely on deviceId ordering to pick front vs rear.
  const switchCamera = useCallback(async () => {
    if (!cameraOn || switchLockRef.current) return
    switchLockRef.current = true
    setSwitching(true)
    setError(null)
    setSwitchMsg(null)
    setSwitchMsgTone(null)

    const pc = pcRef.current
    const sender = pc?.getSenders().find((s) => s.track?.kind === 'video') ?? null
    const video = videoRef.current
    const stream = streamRef.current
    const track = stream?.getVideoTracks()[0] ?? null
    const trackId = track?.id ?? null

    const currentFacing = getCurrentFacingMode(track, currentFacingModeRef.current)
    const requested: Facing = currentFacing === 'environment' ? 'user' : 'environment'

    debugLog('[CameraSwitch] ===== SWITCH START =====')
    debugLog('[CameraSwitch] current facing =', currentFacing)
    debugLog('[CameraSwitch] requested facing =', requested)
    debugLog('[CameraSwitch] current track id =', trackId)
    debugLog('[CameraSwitch] current track readyState =', track?.readyState)

    const previewAlive = (): boolean => {
      const v = videoRef.current
      const st = v?.srcObject as MediaStream | null
      const vt = st?.getVideoTracks()[0] ?? null
      const sameTrack = !!trackId && vt?.id === trackId
      const hasDims = !!v && v.videoWidth > 0 && v.videoHeight > 0
      const playing = !!v && !v.paused && v.readyState >= 2
      debugLog('[CameraSwitch] video track id =', vt?.id ?? null)
      debugLog('[CameraSwitch] video dimensions =', `${v?.videoWidth ?? 0}x${v?.videoHeight ?? 0}`)
      debugLog('[CameraSwitch] video paused =', v?.paused)
      debugLog('[CameraSwitch] video readyState =', v?.readyState)
      return sameTrack && hasDims && playing
    }

    const applySupported = !!track && typeof track.applyConstraints === 'function'
    debugLog('[CameraSwitch] applyConstraints supported =', applySupported)

    const applyResult = async (): Promise<{ ok: boolean; facing: Facing }> => {
      if (!track || !applySupported) return { ok: false, facing: currentFacing }
      try {
        debugLog('[CameraSwitch] applyConstraints started =', requested)
        await track.applyConstraints({ facingMode: { exact: requested } })
        debugLog('[CameraSwitch] applyConstraints completed')
      } catch (e) {
        debugLog('[CameraSwitch] applyConstraints rejected =', (e as Error)?.name)
        return { ok: false, facing: currentFacing }
      }
      if (track.readyState !== 'live') {
        debugLog('[CameraSwitch] track not live after constraints')
        return { ok: false, facing: currentFacing }
      }
      const actual = readFacingMode(track)
      debugLog('[CameraSwitch] actual facing after constraints =', actual ?? null)
      if (actual !== null && actual !== requested) {
        debugLog('[CameraSwitch] facing did not reach requested direction')
        return { ok: false, facing: actual }
      }
      if (!previewAlive()) {
        debugLog('[CameraSwitch] preview not alive after constraints')
        return { ok: false, facing: actual ?? requested }
      }
      return { ok: true, facing: actual ?? requested }
    }

    const applyOutcome = await applyResult()
    if (applyOutcome.ok) {
      currentFacingModeRef.current = applyOutcome.facing
      setFacing(applyOutcome.facing)
      setCameraOn(true)
      setError(null)
      showSwitchMsg('Camera switched', 'success')
      debugLog('[CameraSwitch] completed =', applyOutcome.facing)
      debugLog('[CameraSwitch] ===== SWITCH SUCCESS (applyConstraints) =====')
      switchLockRef.current = false
      setSwitching(false)
      return
    }

    debugLog('[CameraSwitch] FALLBACK getUserMedia')
    let newStream: MediaStream | null = null
    let fallbackTrack: MediaStreamTrack | null = null
    let acquiredFacing: Facing = requested
    try {
      if (track) track.stop()

      newStream = await withTimeout(
        tryCamera({ facingMode: { exact: requested } }),
        CAMERA_TIMEOUT_MS,
      )
      if (!newStream) {
        newStream = await withTimeout(tryCamera({ facingMode: requested }), CAMERA_TIMEOUT_MS)
      }
      if (!newStream) throw new Error('Could not acquire the opposite camera')

      fallbackTrack = newStream.getVideoTracks()[0] ?? null
      if (!fallbackTrack || !isTrackLive(fallbackTrack)) {
        throw new Error('New stream has no live video track')
      }
      debugLog('[CameraSwitch] fallback new track =', fallbackTrack.id)
      const fbFacing = readFacingMode(fallbackTrack)
      debugLog('[CameraSwitch] fallback facing =', fbFacing ?? null)
      if (fbFacing) acquiredFacing = fbFacing

      if (!sender) throw new Error('No video sender on peer connection')
      await sender.replaceTrack(fallbackTrack)
      if (sender.track !== fallbackTrack) throw new Error('replaceTrack did not take effect')

      streamRef.current = newStream
      if (video) {
        video.srcObject = newStream
        await video.play().catch(() => {})
      }

      const st = video?.srcObject as MediaStream | null
      const alive =
        !!video &&
        isTrackLive(fallbackTrack) &&
        !video.paused &&
        video.videoWidth > 0 &&
        video.videoHeight > 0 &&
        st?.getVideoTracks()[0]?.id === fallbackTrack.id
      if (!alive) throw new Error('Fallback preview not playing')

      currentFacingModeRef.current = acquiredFacing
      currentDeviceIdRef.current = videoTrackDeviceId(fallbackTrack) ?? null
      setFacing(acquiredFacing)
      setCameraOn(true)
      setError(null)
      showSwitchMsg('Camera switched', 'success')
      debugLog('[CameraSwitch] completed =', acquiredFacing)
      debugLog('[CameraSwitch] ===== SWITCH SUCCESS (fallback) =====')
    } catch (e) {
      debugLog('[CameraSwitch] fallback failed =', (e as Error)?.message ?? e)
      if (newStream) newStream.getTracks().forEach((t) => t.stop())

      debugLog('[CameraSwitch] restoring original camera')
      let restored = false
      if (track) {
        try {
          const origStream = await withTimeout(
            tryCamera({ facingMode: currentFacing }),
            CAMERA_TIMEOUT_MS,
          )
          const origTrack = origStream?.getVideoTracks()[0] ?? null
          if (origStream && origTrack && sender) {
            await sender.replaceTrack(origTrack)
            if (sender.track === origTrack) {
              streamRef.current = origStream
              if (video) {
                video.srcObject = origStream
                await video.play().catch(() => {})
              }
              restored = true
            }
          }
          if (!restored) origStream?.getTracks().forEach((t) => t.stop())
        } catch (re) {
          debugLog('[CameraSwitch] restore error =', re)
        }
      }
      if (restored) {
        currentFacingModeRef.current = currentFacing
        setFacing(currentFacing)
      }
      setError('Could not switch camera. Please try again.')
      showSwitchMsg('Could not switch camera', 'error')
      debugLog(`[CameraSwitch] restore succeeded = ${restored}`)
    } finally {
      switchLockRef.current = false
      setSwitching(false)
      debugLog('[CameraSwitch] ===== SWITCH END =====')
    }
  }, [cameraOn, showSwitchMsg])

  return (
    <div className="phone-page">
      <header className="phone-header">
        <h1>YOLO Phone Camera</h1>
        <StatusPill
          label={stateLabel(state)}
          tone={stateTone(state)}
          pulse={state === 'connecting' || state === 'cameraStarting'}
        />
      </header>

      <div className="phone-viewport">
        <video ref={videoRef} className="phone-video" muted playsInline autoPlay />
        {!cameraOn && (
          <div className="viewer-placeholder">
            {state === 'error'
              ? 'Camera unavailable'
              : state === 'ended'
                ? 'Session ended. Scan a new QR to pair again.'
                : 'Camera Off'}
          </div>
        )}
      </div>

      {state === 'cameraStarting' && <p className="camera-hint">Requesting camera access\u2026</p>}
      {switching && <p className="camera-hint">Switching camera\u2026</p>}
      {!switching && switchMsg && (
        <p className={switchMsgTone === 'success' ? 'camera-hint' : 'camera-error'}>{switchMsg}</p>
      )}
      {error && <p className="camera-error">{error}</p>}

      <div className="phone-controls">
        {state === 'cameraLive' ? (
          <>
            <button className="btn btn-danger" onClick={stopCamera}>
              Stop Camera
            </button>
            <button className="btn btn-ghost" onClick={switchCamera} disabled={switching}>
              {switching ? 'Switching\u2026' : 'Switch Camera'}
            </button>
          </>
        ) : state === 'pairedOff' ? (
          <button className="btn btn-primary" onClick={startMedia}>
            Start Camera
          </button>
        ) : state === 'connecting' || state === 'cameraStarting' ? (
          <button className="btn btn-primary" disabled>
            {state === 'cameraStarting' ? 'Starting\u2026' : 'Connecting\u2026'}
          </button>
        ) : null}

        {(state === 'cameraLive' || state === 'pairedOff' || state === 'cameraStarting') && (
          <button className="btn btn-danger" onClick={endSession} disabled={state === 'cameraStarting'}>
            End Session
          </button>
        )}
      </div>

      {state === 'cameraLive' && (
        <div className="status-row">
          <StatusPill label="Camera Live" tone="success" />
        </div>
      )}
      {state === 'pairedOff' && (
        <div className="status-row">
          <StatusPill label="Phone Connected" tone="success" />
          <StatusPill label="Camera Off" tone="info" />
        </div>
      )}
      {state === 'ended' && (
        <div className="status-row">
          <StatusPill label="Session Ended" tone="neutral" />
        </div>
      )}

      <p className="phone-note">No app needed. This page is served by your PC&apos;s YOLO app.</p>
    </div>
  )
}
