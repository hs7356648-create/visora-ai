export interface SignalMessage {
  type: 'offer' | 'answer' | 'candidate' | 'ping'
  sdp?: string
  candidate?: string | null
  sdpMid?: string | null
  sdpMLineIndex?: number | null
}

export interface SessionMessage {
  type: 'session'
  status: 'waiting' | 'connected'
}

export interface ErrorMessage {
  type: 'error'
  message: string
}

export type PhoneSocketMessage =
  | SignalMessage
  | SessionMessage
  | ErrorMessage
  | { type: 'pong' }
  | { type: 'camera-start' }
  | { type: 'camera-stop' }
  | { type: 'media-ready' }
  | { type: 'end-session' }

const DEFAULT_STUN = 'stun:stun.l.google.com:19302'

// Read STUN/TURN config from Vite env vars so credentials are never hardcoded.
//   VITE_STUN_SERVERS  comma/space-separated STUN urls (optional; defaults to a public STUN)
//   VITE_TURN_URL      e.g. turn:relay.example.com:3478?transport=udp (optional)
//   VITE_TURN_USERNAME TURN username (optional)
//   VITE_TURN_CREDENTIAL TURN credential (optional)
export function getRTCConfiguration(): RTCConfiguration {
  const iceServers: RTCIceServer[] = []

  const stun = (import.meta.env.VITE_STUN_SERVERS as string | undefined)?.trim()
  if (stun) {
    for (const url of stun.split(/[\s,]+/)) {
      if (url) iceServers.push({ urls: url })
    }
  } else {
    iceServers.push({ urls: DEFAULT_STUN })
  }

  const turnUrl = (import.meta.env.VITE_TURN_URL as string | undefined)?.trim()
  if (turnUrl) {
    const turn: RTCIceServer = { urls: turnUrl }
    const username = (import.meta.env.VITE_TURN_USERNAME as string | undefined)?.trim()
    const credential = (import.meta.env.VITE_TURN_CREDENTIAL as string | undefined)?.trim()
    if (username) turn.username = username
    if (credential) turn.credential = credential
    iceServers.push(turn)
  }

  return { iceServers }
}

export function iceServersSummary(): string {
  const { iceServers } = getRTCConfiguration()
  return (iceServers ?? [])
    .map((s) => {
      const url = Array.isArray(s.urls) ? s.urls.join(', ') : String(s.urls)
      const auth = s.username || s.credential ? ' (auth)' : ''
      return `${url}${auth}`
    })
    .join(', ')
}

export const STUN_SERVERS: RTCConfiguration = getRTCConfiguration()

export function iceCandidateFromMessage(msg: SignalMessage): RTCIceCandidateInit {
  return {
    candidate: msg.candidate ?? '',
    sdpMid: msg.sdpMid ?? null,
    sdpMLineIndex: msg.sdpMLineIndex ?? null,
  }
}

// Diagnostics helper that only logs in development builds.
export function debugLog(...args: unknown[]): void {
  if (import.meta.env.DEV) {
    // eslint-disable-next-line no-console
    console.debug('[webrtc]', ...args)
  }
}
