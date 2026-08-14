import { useState } from 'react'
import type { StatusTone } from './StatusPill'

export interface DiagData {
  connectionState: string
  iceConnectionState: string
  signalingState: string
  iceGatheringState: string
  remoteTrack: boolean
  trackReadyState: string
  trackEnabled: boolean
  trackMuted: boolean
  videoReadyState: number
  videoWidth: number
  videoHeight: number
  videoPaused: boolean
  trackCount: number
  iceServers: string
}

type Boolish = boolean | null

const ROWS: { key: keyof DiagData; label: string; wide?: boolean }[] = [
  { key: 'connectionState', label: 'connectionState' },
  { key: 'iceConnectionState', label: 'iceConnectionState' },
  { key: 'signalingState', label: 'signalingState' },
  { key: 'iceGatheringState', label: 'iceGatheringState' },
  { key: 'remoteTrack', label: 'remote video track' },
  { key: 'trackReadyState', label: 'track.readyState' },
  { key: 'trackEnabled', label: 'track.enabled' },
  { key: 'trackMuted', label: 'track.muted' },
  { key: 'videoReadyState', label: 'video.readyState' },
  { key: 'videoWidth', label: 'video.videoWidth' },
  { key: 'videoHeight', label: 'video.videoHeight' },
  { key: 'videoPaused', label: 'video.paused' },
  { key: 'trackCount', label: 'srcObject tracks' },
  { key: 'iceServers', label: 'ICE/STUN/TURN servers', wide: true },
]

interface ConnRowSpec {
  label: string
  onText: string
  offText: string
  state: Boolish
}

function stateText(state: Boolish, onText: string, offText: string): string {
  if (state === null) return '\u2014'
  return state ? onText : offText
}

function tone(state: Boolish): StatusTone {
  if (state === null) return 'neutral'
  return state ? 'success' : 'danger'
}

function ConnRow({ label, state, onText, offText }: ConnRowSpec) {
  const t = tone(state)
  return (
    <div className={`conn-row conn-${t}`}>
      <span className="status-dot" aria-hidden="true" />
      <span className="conn-label">{label}</span>
      <span className="conn-state">{stateText(state, onText, offText)}</span>
    </div>
  )
}

export function ConnLabel({ label, state, onText, offText }: ConnRowSpec) {
  const t = tone(state)
  return (
    <span className={`conn-cell conn-${t}`}>
      <span className="status-dot" aria-hidden="true" />
      <span className="conn-label">{label}</span>
      <span className="conn-state">{stateText(state, onText, offText)}</span>
    </span>
  )
}

interface ConnectionStatusProps {
  backend: Boolish
  webrtc: Boolish
  video: Boolish
  detection: Boolish
  diag?: DiagData | null
}

export function ConnectionStatus({
  backend,
  webrtc,
  video,
  detection,
  diag,
}: ConnectionStatusProps) {
  const [open, setOpen] = useState(false)
  return (
    <div className="conn-status">
      <div className="conn-grid">
        <ConnRow label="Backend" state={backend} onText="Online" offText="Offline" />
        <ConnRow label="WebRTC" state={webrtc} onText="Connected" offText="Not connected" />
        <ConnRow label="Video Track" state={video} onText="Receiving" offText="No signal" />
        <ConnRow label="Detection" state={detection} onText="Running" offText="Idle" />
      </div>
      {diag && (
        <div className="conn-advanced">
          <button
            type="button"
            className="conn-toggle"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
          >
            Advanced Diagnostics
            <span className="conn-toggle-caret" aria-hidden="true">
              {open ? '\u2212' : '+'}
            </span>
          </button>
          {open && (
            <dl className="diag-grid">
              {ROWS.map((row) => (
                <div key={row.key} className={row.wide ? 'diag-row diag-wide' : 'diag-row'}>
                  <dt>{row.label}</dt>
                  <dd>{formatDiag(diag, row.key)}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}
    </div>
  )
}

function formatDiag(d: DiagData, key: keyof DiagData): string {
  if (key === 'iceServers') return d.iceServers
  const value = d[key]
  if (typeof value === 'boolean') return value ? 'yes' : 'no'
  return String(value)
}
