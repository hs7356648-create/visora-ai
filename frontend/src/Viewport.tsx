import { forwardRef, type ReactNode, type RefObject } from 'react'
import { type DetectionResponse } from './api'
import { BoxOverlay } from './BoxOverlay'
import { PALETTE, hashId } from './palette'
import type { Track, Zone } from './liveIntelligence'

export interface StageHandle {
  capture: () => { dataUrl: string; filename: string } | null
}

export interface CameraHandle extends StageHandle {
  start: () => void
  stop: () => void
}

export interface StageActivity {
  running: boolean
  starting: boolean
}

interface ViewportProps {
  videoRef: RefObject<HTMLVideoElement | null>
  result: DetectionResponse | null
  showOverlay: boolean
  fps?: number
  inferenceMs?: number | null
  live?: boolean
  recording?: boolean
  sourceBadge?: string
  detecting?: boolean
  placeholder?: ReactNode
  tracks?: Track[]
  zones?: Zone[]
  countingLineY?: number | null
}

export const Viewport = forwardRef<HTMLDivElement, ViewportProps>(function Viewport(
  {
    videoRef,
    result,
    showOverlay,
    fps,
    inferenceMs,
    live = false,
    recording = false,
    sourceBadge,
    detecting = false,
    placeholder,
    tracks,
    zones,
    countingLineY,
  },
  ref,
) {
  return (
    <div className="stage-viewport" ref={ref}>
      <video ref={videoRef} className="stage-video" muted playsInline autoPlay />
      {showOverlay && result && (
        <div className="overlay-layer">
          {tracks && tracks.length > 0 ? (
            tracks.map((t) => (
              <TrackOverlay key={t.id} track={t} />
            ))
          ) : (
            result.detections.map((d, i) => (
              <BoxOverlay
                key={i}
                detection={d}
                imageWidth={result.image_width}
                imageHeight={result.image_height}
              />
            ))
          )}
        </div>
      )}
      {zones &&
        zones
          .filter((z) => z.enabled)
          .map((z) => <ZoneOverlay key={z.id} zone={z} />)}
      {countingLineY != null && (
        <div className="counting-line" style={{ top: `${countingLineY * 100}%` }} aria-hidden="true">
          <span className="counting-line-tag">COUNTING LINE</span>
        </div>
      )}
      {placeholder}
      <div className="stage-badges" aria-live="polite">
        {sourceBadge && <span className="stage-badge stage-badge-source">{sourceBadge}</span>}
        {live && <span className="stage-badge stage-badge-live">LIVE</span>}
        {recording && <span className="stage-badge stage-badge-rec">REC</span>}
        {fps !== undefined && fps > 0 && (
          <span className="stage-badge stage-badge-mono">{fps.toFixed(1)} FPS</span>
        )}
        {inferenceMs != null && (
          <span className="stage-badge stage-badge-mono">{inferenceMs.toFixed(1)} ms</span>
        )}
        {detecting && <span className="stage-badge stage-badge-detect">Detecting</span>}
      </div>
    </div>
  )
})

function TrackOverlay({ track }: { track: Track }) {
  const color = PALETTE[hashId(track.classId)]
  const left = track.box.x1 * 100
  const top = track.box.y1 * 100
  const width = (track.box.x2 - track.box.x1) * 100
  const height = (track.box.y2 - track.box.y1) * 100
  return (
    <div
      className="bbox track-bbox"
      style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%`, borderColor: color }}
    >
      <span className="bbox-label" style={{ background: color }}>
        {track.name} #{track.id}
      </span>
    </div>
  )
}

function ZoneOverlay({ zone }: { zone: Zone }) {
  const left = zone.box.x1 * 100
  const top = zone.box.y1 * 100
  const width = (zone.box.x2 - zone.box.x1) * 100
  const height = (zone.box.y2 - zone.box.y1) * 100
  return (
    <div className="zone-overlay" style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }}>
      <span className="zone-overlay-tag">{zone.name}</span>
    </div>
  )
}
