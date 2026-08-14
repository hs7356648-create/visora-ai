import { describe, expect, it } from 'vitest'
import { computeAnalytics } from '../analytics'
import type { HistoryEntry } from '../history'

function entry(partial: Partial<HistoryEntry>): HistoryEntry {
  return {
    id: Math.random().toString(36),
    timestamp: new Date().toISOString(),
    mode: 'Phone Camera',
    count: 0,
    classes: [],
    maxConfidence: 0,
    inferenceMs: null,
    fps: 0,
    ...partial,
  }
}

describe('computeAnalytics', () => {
  it('computes summary metrics from history', () => {
    const entries = [
      entry({ count: 3, fps: 2.5, inferenceMs: 40, maxConfidence: 0.82, classes: [{ name: 'person', count: 2 }, { name: 'car', count: 1 }] }),
      entry({ count: 1, fps: 3, inferenceMs: 50, maxConfidence: 0.9, classes: [{ name: 'person', count: 1 }] }),
    ]
    const a = computeAnalytics(entries)
    expect(a.summary.frames).toBe(2)
    expect(a.summary.totalObjects).toBe(4)
    expect(a.summary.avgFps).toBeCloseTo(2.75)
    expect(a.summary.avgInference).toBeCloseTo(45)
    expect(a.summary.mostDetected).toBe('person')
    expect(a.summary.avgConfidence).toBeCloseTo(0.86)
  })

  it('returns empty-safe defaults with no data', () => {
    const a = computeAnalytics([])
    expect(a.summary.frames).toBe(0)
    expect(a.summary.totalObjects).toBe(0)
    expect(a.summary.mostDetected).toBeNull()
    expect(a.objectSeries).toHaveLength(0)
    expect(a.fpsSeries).toHaveLength(0)
  })

  it('filters zero-FPS entries out of the FPS series', () => {
    const entries = [
      entry({ fps: 0, count: 1 }),
      entry({ fps: 2, count: 1 }),
      entry({ fps: 4, count: 1 }),
    ]
    const a = computeAnalytics(entries)
    expect(a.fpsSeries).toHaveLength(2)
    expect(a.summary.avgFps).toBeCloseTo(3)
  })

  it('buckets confidence values into distribution', () => {
    const entries = [
      entry({ maxConfidence: 0.55 }),
      entry({ maxConfidence: 0.95 }),
      entry({ maxConfidence: 0.72 }),
      entry({ maxConfidence: 0.65 }),
    ]
    const a = computeAnalytics(entries)
    const total = a.confidenceBuckets.reduce((s, b) => s + b.count, 0)
    expect(total).toBe(4)
    const b50 = a.confidenceBuckets.find((b) => b.label === '50–60%')
    const b90 = a.confidenceBuckets.find((b) => b.label === '90–100%')
    expect(b50?.count).toBe(1)
    expect(b90?.count).toBe(1)
  })

  it('builds a chronological object series', () => {
    const entries = [
      entry({ count: 5 }), // newest
      entry({ count: 2 }),
      entry({ count: 9 }), // oldest
    ]
    const a = computeAnalytics(entries)
    // History is newest-first; series should be oldest→newest.
    expect(a.objectSeries.map((p) => p.count)).toEqual([9, 2, 5])
  })
})
