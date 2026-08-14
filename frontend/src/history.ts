import type { DetectionResponse } from './api'

export interface HistoryEntry {
  id: string
  timestamp: string
  mode: string
  count: number
  classes: { name: string; count: number }[]
  maxConfidence: number
  inferenceMs: number | null
  fps: number
}

const KEY = 'yolo.detection.history'
const MAX_ENTRIES = 200

type Listener = (entries: HistoryEntry[]) => void

const listeners = new Set<Listener>()
let cache: HistoryEntry[] | null = null

function load(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as HistoryEntry[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function save(entries: HistoryEntry[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(entries.slice(0, MAX_ENTRIES)))
  } catch {
    // storage full or unavailable - ignore
  }
}

function getHistory(): HistoryEntry[] {
  if (cache === null) cache = load()
  return cache
}

export function subscribeHistory(fn: Listener): () => void {
  listeners.add(fn)
  fn(getHistory())
  return () => {
    listeners.delete(fn)
  }
}

function notify(): void {
  const entries = getHistory()
  for (const fn of listeners) fn(entries)
}

export function addHistory(
  data: DetectionResponse,
  mode: string,
  fps: number,
): void {
  const counts = new Map<number, number>()
  for (const d of data.detections) {
    counts.set(d.class_id, (counts.get(d.class_id) ?? 0) + 1)
  }
  const classes = [...counts.entries()].map(([classId, count]) => {
    const first = data.detections.find((d) => d.class_id === classId)
    return { name: first?.name ?? String(classId), count }
  })
  const entry: HistoryEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    mode,
    count: data.count,
    classes,
    maxConfidence: data.detections.length
      ? Math.max(...data.detections.map((d) => d.confidence))
      : 0,
    inferenceMs: data.inference_ms,
    fps,
  }
  cache = [entry, ...getHistory()].slice(0, MAX_ENTRIES)
  save(cache)
  notify()
}

export function clearHistory(): void {
  cache = []
  save(cache)
  notify()
}
