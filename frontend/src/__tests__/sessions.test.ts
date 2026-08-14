import { describe, expect, it } from 'vitest'
import { deriveSessions, summarizeSession } from '../sessions'
import type { HistoryEntry } from '../history'

function entry(ts: string, overrides: Partial<HistoryEntry> = {}): HistoryEntry {
  return {
    id: Math.random().toString(36),
    timestamp: ts,
    mode: 'Phone Camera',
    count: 0,
    classes: [],
    maxConfidence: 0,
    inferenceMs: null,
    fps: 0,
    ...overrides,
  }
}

const t = (sec: number) => new Date(2026, 0, 1, 0, 0, sec).toISOString()

describe('deriveSessions', () => {
  it('returns empty for no history', () => {
    expect(deriveSessions([])).toEqual([])
  })

  it('groups frames within a time gap into one session', () => {
    // History is newest-first.
    const frames = [entry(t(4)), entry(t(3)), entry(t(2)), entry(t(1))]
    expect(deriveSessions(frames)).toHaveLength(1)
  })

  it('splits into multiple sessions when the gap is large', () => {
    // History is newest-first.
    const frames = [entry(t(101)), entry(t(100)), entry(t(2)), entry(t(1))]
    const sessions = deriveSessions(frames, 8000)
    expect(sessions).toHaveLength(2)
    expect(sessions[0]).toHaveLength(2)
    expect(sessions[1]).toHaveLength(2)
  })
})

describe('summarizeSession', () => {
  it('computes real metrics from the session frames', () => {
    const frames = [
      entry(t(1), { count: 3, fps: 2.5, inferenceMs: 40, mode: 'Phone Camera' }),
      entry(t(2), { count: 2, fps: 3.5, inferenceMs: 60, mode: 'Phone Camera' }),
    ]
    const summary = summarizeSession(frames, [])
    expect(summary.frames).toBe(2)
    expect(summary.objects).toBe(5)
    expect(summary.durationSec).toBe(1)
    expect(summary.avgFps).toBeCloseTo(3)
    expect(summary.avgInference).toBeCloseTo(50)
    expect(summary.source).toBe('Phone Camera')
  })

  it('counts alerts that fall within the session time window', () => {
    const frames = [entry(t(1), { count: 1 }), entry(t(10), { count: 1 })]
    // Alert at t=5 is inside; t=1000 is outside.
    const alertTimes = [new Date(2026, 0, 1, 0, 0, 5).getTime(), new Date(2026, 0, 1, 0, 0, 1000).getTime()]
    const summary = summarizeSession(frames, alertTimes)
    expect(summary.alerts).toBe(1)
  })
})
