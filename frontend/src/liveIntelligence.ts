import type { DetectionResponse } from './api'

export type LiveMode = 'detection' | 'tracking' | 'counting' | 'zones'

export interface OverlayFlags {
  tracks: boolean
  countingLine: boolean
  zones: boolean
}

// Decides which live overlays are rendered for a mode + running state.
// Overlays from multiple modes are never shown at once, and nothing is shown
// while the camera/session is not running.
export function overlayFlags(
  mode: LiveMode,
  running: boolean,
  countingEnabled: boolean,
): OverlayFlags {
  if (!running) return { tracks: false, countingLine: false, zones: false }
  switch (mode) {
    case 'detection':
      return { tracks: false, countingLine: false, zones: false }
    case 'tracking':
      return { tracks: true, countingLine: false, zones: false }
    case 'counting':
      return { tracks: true, countingLine: countingEnabled, zones: false }
    case 'zones':
      return { tracks: true, countingLine: false, zones: true }
  }
}

export interface Box {
  x1: number
  y1: number
  x2: number
  y2: number
}

export type NormBox = Box

export type TrackState = 'active' | 'lost' | 'retired'

export interface Track {
  id: number
  name: string
  classId: number
  box: Box
  confidence: number
  lastSeen: number
  frame: number
  state?: TrackState
}

interface TrackMeta {
  center: { x: number; y: number }
  prevCenter: { x: number; y: number }
  vx: number
  vy: number
  lastSeenAt: number
}

// Lightweight centroid/IoU tracker, session-local, time-based grace period.
// Goal: keep a stable ID per detected object across short occlusions.
// Not identity recognition / ReID.
export class Tracker {
  // Tune the short-term re-association window here (milliseconds).
  private static GRACE_MS = 2500
  private static MATCH_IOU = 0.2
  private static MATCH_RADIUS = 0.5 // normalized; generous for ~3 FPS fast motion

  private tracks = new Map<number, Track>()
  private meta = new Map<number, TrackMeta>()
  private nextId = 1
  private frame = 0

  reset(): void {
    this.tracks.clear()
    this.meta.clear()
    this.nextId = 1
    this.frame = 0
  }

  private predict(track: Track, now: number): { x: number; y: number } {
    const m = this.meta.get(track.id)
    if (!m) return { x: 0, y: 0 }
    const elapsed = Math.max(0, now - m.lastSeenAt)
    return {
      x: m.center.x + m.vx * elapsed,
      y: m.center.y + m.vy * elapsed,
    }
  }

  update(result: DetectionResponse): Track[] {
    this.frame += 1
    const now = Date.now()

    const dets = result.detections.map((d) => {
      const box = {
        x1: d.box.x1 / result.image_width,
        y1: d.box.y1 / result.image_height,
        x2: d.box.x2 / result.image_width,
        y2: d.box.y2 / result.image_height,
      }
      return {
        classId: d.class_id,
        name: d.name,
        confidence: d.confidence,
        box,
        c: { x: (box.x1 + box.x2) / 2, y: (box.y1 + box.y2) / 2 },
      }
    })

    const wasLost = new Set<number>()
    for (const [id, t] of this.tracks) if (t.state === 'lost') wasLost.add(id)

    const matchedTrackIds = new Set<number>()
    const usedDetIds = new Set<number>()

    // Greedy match detections to same-class tracks by IoU + distance to the
    // track's predicted (motion-extrapolated) center.
    for (let di = 0; di < dets.length; di++) {
      const det = dets[di]
      let bestId = -1
      let bestScore = Tracker.MATCH_IOU
      for (const [id, track] of this.tracks) {
        if (matchedTrackIds.has(id)) continue
        if (track.classId !== det.classId) continue
        const pred = this.predict(track, now)
        const dist = Math.hypot(det.c.x - pred.x, det.c.y - pred.y)
        const i = iou(track.box, det.box)
        const score = Math.max(i, 1 - dist / Tracker.MATCH_RADIUS)
        if (score > bestScore) {
          bestScore = score
          bestId = id
        }
      }
      if (bestId !== -1) {
        const track = this.tracks.get(bestId)!
        const meta = this.meta.get(bestId)!
        const dt = Math.max(1, now - meta.lastSeenAt)
        const nvx = (det.c.x - meta.center.x) / dt
        const nvy = (det.c.y - meta.center.y) / dt
        meta.vx = 0.7 * nvx + 0.3 * meta.vx
        meta.vy = 0.7 * nvy + 0.3 * meta.vy
        meta.prevCenter = meta.center
        meta.center = det.c
        meta.lastSeenAt = now
        track.box = det.box
        track.confidence = det.confidence
        track.lastSeen = this.frame
        track.frame = this.frame
        track.state = 'active'
        matchedTrackIds.add(bestId)
        usedDetIds.add(di)
      }
    }

    // Unmatched detections become new tracks.
    const createdIds: number[] = []
    for (let di = 0; di < dets.length; di++) {
      if (usedDetIds.has(di)) continue
      const det = dets[di]
      const id = this.nextId++
      const track: Track = {
        id,
        name: det.name,
        classId: det.classId,
        box: det.box,
        confidence: det.confidence,
        lastSeen: this.frame,
        frame: this.frame,
        state: 'active',
      }
      this.tracks.set(id, track)
      this.meta.set(id, { center: det.c, prevCenter: det.c, vx: 0, vy: 0, lastSeenAt: now })
      createdIds.push(id)
    }

    // Mark unmatched tracks as lost, or retire them after the grace window.
    const retiredIds: number[] = []
    for (const [id, track] of this.tracks) {
      if (matchedTrackIds.has(id)) continue
      const meta = this.meta.get(id)
      if (meta && now - meta.lastSeenAt > Tracker.GRACE_MS) {
        track.state = 'retired'
        retiredIds.push(id)
      } else {
        track.state = 'lost'
      }
    }
    for (const id of retiredIds) {
      this.tracks.delete(id)
      this.meta.delete(id)
    }

    const visibleIds = new Set([...matchedTrackIds, ...createdIds])
    if (import.meta.env.DEV) {
      const reactivated = [...matchedTrackIds].filter((id) => wasLost.has(id))
      if (createdIds.length || reactivated.length || retiredIds.length) {
        console.debug(
          `[Tracking] matched=${matchedTrackIds.size} detections=${dets.length} ` +
            `new=[${createdIds.join(',')}] reactivated=[${reactivated.join(',')}] ` +
            `retired=[${retiredIds.join(',')}] graceMs=${Tracker.GRACE_MS}`,
        )
      }
    }

    return [...this.tracks.values()]
      .filter((t) => visibleIds.has(t.id))
      .map((t) => ({ ...t, state: 'active' }))
  }

  count(): number {
    return this.tracks.size
  }

  get frameCount(): number {
    return this.frame
  }
}

function iou(a: Box, b: Box): number {
  const x1 = Math.max(a.x1, b.x1)
  const y1 = Math.max(a.y1, b.y1)
  const x2 = Math.min(a.x2, b.x2)
  const y2 = Math.min(a.y2, b.y2)
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1)
  const areaA = (a.x2 - a.x1) * (a.y2 - a.y1)
  const areaB = (b.x2 - b.x1) * (b.y2 - b.y1)
  return inter / (areaA + areaB - inter || 1)
}

// -------- Line crossing counting --------
export interface CountingConfig {
  enabled: boolean
  y: number // 0..1 normalized vertical position of the line
  countDown: boolean // object moving downward (increasing y)
  countUp: boolean // object moving upward (decreasing y)
  labelDown: string
  labelUp: string
  targetClass: string // 'all' or specific class name
}

export interface Counter {
  down: number
  up: number
}

// Tracks previous side of each track id to count once per crossing.
export class LineCounter {
  private lastSide = new Map<number, number>()
  down = 0
  up = 0
  events: number[] = []

  reset(): void {
    this.lastSide.clear()
    this.down = 0
    this.up = 0
    this.events = []
  }

  update(tracks: Track[], config: CountingConfig): { crossedDown: Track[]; crossedUp: Track[] } {
    if (!config.enabled) return { crossedDown: [], crossedUp: [] }
    const crossedDown: Track[] = []
    const crossedUp: Track[] = []

    for (const t of tracks) {
      if (config.targetClass !== 'all' && t.name !== config.targetClass) continue
      const cy = centerY(t.box)
      const side = cy >= config.y ? 1 : -1
      const prev = this.lastSide.get(t.id)
      if (prev !== undefined && prev !== side) {
        // moved across the line
        if (side === 1) {
          this.down += 1
          crossedDown.push(t)
        } else {
          this.up += 1
          crossedUp.push(t)
        }
        this.events.push(Date.now())
        if (this.events.length > 400) this.events = this.events.slice(-200)
      }
      this.lastSide.set(t.id, side)
    }
    return { crossedDown, crossedUp }
  }
}

function centerY(b: Box): number {
  return (b.y1 + b.y2) / 2
}

export function centerX(b: Box): number {
  return (b.x1 + b.x2) / 2
}

// -------- Detection zones --------
export interface Zone {
  id: string
  name: string
  enabled: boolean
  box: Box // normalized 0..1
  targetClass: string
}

export interface ZoneTracker {
  id: string
  name: string
  box: Box
  inside: number
  entered: number
  exited: number
}

export class ZoneMonitor {
  private lastInside = new Map<string, boolean>()

  reset(): void {
    this.lastInside.clear()
  }

  // Returns zones with live counts and a list of entry/exit events for this frame.
  update(
    tracks: Track[],
    zones: Zone[],
  ): { zones: ZoneTracker[]; events: { zone: Zone; track: Track; kind: 'enter' | 'exit' }[] } {
    const events: { zone: Zone; track: Track; kind: 'enter' | 'exit' }[] = []
    const result = zones.map((z) => {
      const t: ZoneTracker = { id: z.id, name: z.name, box: z.box, inside: 0, entered: 0, exited: 0 }
      if (!z.enabled) return t
      for (const tr of tracks) {
        if (z.targetClass !== 'all' && tr.name !== z.targetClass) continue
        const inside = pointInBox(center(tr.box), z.box)
        if (inside) t.inside += 1
        const key = `${z.id}:${tr.id}`
        const prev = this.lastInside.get(key)
        if (prev === true && !inside) {
          t.exited += 1
          events.push({ zone: z, track: tr, kind: 'exit' })
        } else if (prev === false && inside) {
          t.entered += 1
          events.push({ zone: z, track: tr, kind: 'enter' })
        }
        this.lastInside.set(key, inside)
      }
      return t
    })
    return { zones: result, events }
  }
}

function center(b: Box): { x: number; y: number } {
  return { x: (b.x1 + b.x2) / 2, y: (b.y1 + b.y2) / 2 }
}

function pointInBox(p: { x: number; y: number }, b: Box): boolean {
  return p.x >= b.x1 && p.x <= b.x2 && p.y >= b.y1 && p.y <= b.y2
}

export function countRate(events: number[], windowMs = 60000): number {
  const now = Date.now()
  const recent = events.filter((t) => now - t < windowMs).length
  const min = windowMs / 60000
  return recent / Math.max(0.001, min)
}
