import type { HistoryEntry } from './history'

export interface Point {
  x: number
  y: number
}

export interface AnalysisResult {
  objectSeries: { t: number; count: number }[]
  fpsSeries: { t: number; fps: number }[]
  confidenceBuckets: { label: string; count: number }[]
  classDistribution: { name: string; count: number }[]
  summary: {
    frames: number
    totalObjects: number
    avgFps: number
    avgInference: number
    durationSec: number
    mostDetected: string | null
    avgConfidence: number
  }
}

const MAX_POINTS = 60
const CONF_BUCKETS = [
  { min: 0.5, max: 0.6, label: '50–60%' },
  { min: 0.6, max: 0.7, label: '60–70%' },
  { min: 0.7, max: 0.8, label: '70–80%' },
  { min: 0.8, max: 0.9, label: '80–90%' },
  { min: 0.9, max: 1.0, label: '90–100%' },
]

export function computeAnalytics(entries: HistoryEntry[]): AnalysisResult {
  // Chronological order (history is newest-first).
  const ordered = entries.slice().reverse()

  const objectSeries = ordered
    .slice(-MAX_POINTS)
    .map((e) => ({ t: new Date(e.timestamp).getTime(), count: e.count }))

  const fpsSeries = ordered
    .filter((e) => e.fps > 0)
    .slice(-MAX_POINTS)
    .map((e) => ({ t: new Date(e.timestamp).getTime(), fps: e.fps }))

  const bucketCounts = CONF_BUCKETS.map((b) => ({
    ...b,
    count: ordered.filter((e) => e.maxConfidence >= b.min && e.maxConfidence < b.max).length,
  }))

  const classCounts = new Map<string, number>()
  for (const e of ordered) {
    for (const c of e.classes) {
      classCounts.set(c.name, (classCounts.get(c.name) ?? 0) + c.count)
    }
  }
  const classDistribution = [...classCounts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)

  const frames = ordered.length
  const totalObjects = ordered.reduce((s, e) => s + e.count, 0)
  const fpsVals = ordered.filter((e) => e.fps > 0).map((e) => e.fps)
  const infVals = ordered.filter((e) => e.inferenceMs != null).map((e) => e.inferenceMs as number)
  const avgFps = fpsVals.length ? fpsVals.reduce((a, b) => a + b, 0) / fpsVals.length : 0
  const avgInference = infVals.length ? infVals.reduce((a, b) => a + b, 0) / infVals.length : 0
  const avgConfidence = ordered.length
    ? ordered.reduce((s, e) => s + e.maxConfidence, 0) / ordered.length
    : 0
  const mostDetected = classDistribution.length ? classDistribution[0].name : null

  const first = frames ? new Date(ordered[0].timestamp).getTime() : 0
  const last = frames ? new Date(ordered[ordered.length - 1].timestamp).getTime() : 0
  const durationSec = frames ? Math.max(0, Math.round((last - first) / 1000)) : 0

  return {
    objectSeries,
    fpsSeries,
    confidenceBuckets: bucketCounts,
    classDistribution,
    summary: {
      frames,
      totalObjects,
      avgFps,
      avgInference,
      durationSec,
      mostDetected,
      avgConfidence,
    },
  }
}
