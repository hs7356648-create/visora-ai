import type { HistoryEntry } from './history'

// Group detection history into sessions by timestamp gaps (a gap larger than
// gapMs starts a new session). Real-data based, used to report "sessions" and
// a "last session" summary without fabricating data.
export function deriveSessions(entries: HistoryEntry[], gapMs = 8000): HistoryEntry[][] {
  const ordered = entries.slice().reverse() // oldest first
  if (ordered.length === 0) return []
  const sessions: HistoryEntry[][] = []
  let current: HistoryEntry[] = [ordered[0]]
  let prevTime = new Date(ordered[0].timestamp).getTime()
  for (let i = 1; i < ordered.length; i++) {
    const t = new Date(ordered[i].timestamp).getTime()
    if (t - prevTime > gapMs) {
      sessions.push(current)
      current = []
    }
    current.push(ordered[i])
    prevTime = t
  }
  sessions.push(current)
  return sessions
}

export interface SessionSummary {
  frames: number
  objects: number
  durationSec: number
  avgFps: number
  avgInference: number
  source: string | null
  alerts: number
}

export function summarizeSession(session: HistoryEntry[], alertTimes: number[]): SessionSummary {
  const fpsVals = session.filter((e) => e.fps > 0).map((e) => e.fps)
  const infVals = session.filter((e) => e.inferenceMs != null).map((e) => e.inferenceMs as number)
  const first = new Date(session[0].timestamp).getTime()
  const last = new Date(session[session.length - 1].timestamp).getTime()
  const durationSec = Math.max(0, Math.round((last - first) / 1000))
  const modes = new Set(session.map((e) => e.mode))
  const alerts = alertTimes.filter((t) => t >= first && t <= last).length
  return {
    frames: session.length,
    objects: session.reduce((s, e) => s + e.count, 0),
    durationSec,
    avgFps: fpsVals.length ? fpsVals.reduce((a, b) => a + b, 0) / fpsVals.length : 0,
    avgInference: infVals.length ? infVals.reduce((a, b) => a + b, 0) / infVals.length : 0,
    source: modes.size === 1 ? [...modes][0] : modes.size > 1 ? 'Multiple' : null,
    alerts,
  }
}
