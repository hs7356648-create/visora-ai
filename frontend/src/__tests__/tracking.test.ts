import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DetectionResponse } from '../api'
import { LineCounter, Tracker, type CountingConfig } from '../liveIntelligence'

afterEach(() => {
  vi.useRealTimers()
})

const W = 480
const H = 640

// Build a portrait (480×640) frame with one detection at a normalized center (cx, cy).
function frameAt(cx: number, cy: number, name = 'person', classId = 0): DetectionResponse {
  const bw = 60
  const bh = 90
  const x1 = Math.max(0, cx * W - bw / 2)
  const y1 = Math.max(0, cy * H - bh / 2)
  return {
    detections: [{ class_id: classId, name, confidence: 0.9, box: { x1, y1, x2: x1 + bw, y2: y1 + bh } }],
    count: 1,
    image_width: W,
    image_height: H,
    inference_ms: 45,
  }
}

function emptyFrame(): DetectionResponse {
  return { detections: [], count: 0, image_width: W, image_height: H, inference_ms: 45 }
}

function twoFrames(a: { cx: number; cy: number }, b: { cx: number; cy: number }): DetectionResponse {
  const mk = (cx: number, cy: number) => {
    const bw = 60
    const bh = 90
    return { class_id: 0, name: 'person', confidence: 0.9, box: { x1: cx * W - bw / 2, y1: cy * H - bh / 2, x2: cx * W + bw / 2, y2: cy * H + bh / 2 } }
  }
  return { detections: [mk(a.cx, a.cy), mk(b.cx, b.cy)], count: 2, image_width: W, image_height: H, inference_ms: 45 }
}

describe('tracker: short-term persistence & re-association', () => {
  it('creates a track from a detection', () => {
    const t = new Tracker()
    const tracks = t.update(frameAt(0.5, 0.4))
    expect(tracks).toHaveLength(1)
    expect(tracks[0].name).toBe('person')
  })

  it('persists the id while briefly missing (within grace)', () => {
    vi.useFakeTimers()
    const t = new Tracker()
    t.update(frameAt(0.5, 0.4))
    const id = t.update(frameAt(0.5, 0.4))[0].id
    t.update(emptyFrame())
    vi.setSystemTime(Date.now() + 1000)
    const back = t.update(frameAt(0.5, 0.4))
    expect(back[0].id).toBe(id)
  })

  it('reactivates the SAME id after a short disappearance', () => {
    vi.useFakeTimers()
    const t = new Tracker()
    t.update(frameAt(0.5, 0.4))
    const id = t.update(frameAt(0.5, 0.4))[0].id
    vi.setSystemTime(Date.now() + 1500)
    const back = t.update(frameAt(0.52, 0.41))
    expect(back[0].id).toBe(id)
  })

  it('retires the track after the grace period and assigns a new id', () => {
    vi.useFakeTimers()
    const t = new Tracker()
    t.update(frameAt(0.5, 0.4))
    const id = t.update(frameAt(0.5, 0.4))[0].id
    vi.setSystemTime(Date.now() + 4000)
    const far = t.update(frameAt(0.9, 0.9))
    expect(far[0].id).not.toBe(id)
    expect(t.count()).toBe(1)
  })

  it('does not let a returning object steal a nearby object\'s id', () => {
    vi.useFakeTimers()
    const t = new Tracker()
    t.update(twoFrames({ cx: 0.3, cy: 0.4 }, { cx: 0.7, cy: 0.4 }))
    const ids = t.update(twoFrames({ cx: 0.3, cy: 0.4 }, { cx: 0.7, cy: 0.4 }))
    const aId = ids[0].id
    const bId = ids[1].id
    expect(aId).not.toBe(bId)
    // A is occluded; only B visible.
    t.update(frameAt(0.7, 0.4))
    // A returns near its own location while B stays.
    vi.setSystemTime(Date.now() + 800)
    const back = t.update(twoFrames({ cx: 0.3, cy: 0.4 }, { cx: 0.7, cy: 0.4 }))
    expect(back.map((tr) => tr.id).sort()).toEqual([aId, bId].sort())
  })

  it('associates fast movement within the match radius', () => {
    const t = new Tracker()
    t.update(frameAt(0.5, 0.3))
    const id = t.update(frameAt(0.5, 0.3))[0].id
    // Moves ~0.3 normalized in one frame.
    const fast = t.update(frameAt(0.5, 0.6))
    expect(fast[0].id).toBe(id)
  })

  it('keeps portrait 480×640 boxes normalized to 0..1', () => {
    const t = new Tracker()
    const tracks = t.update(frameAt(0.5, 0.4))
    const box = tracks[0].box
    expect(box.x1).toBeGreaterThanOrEqual(0)
    expect(box.x2).toBeLessThanOrEqual(1)
    expect(box.y1).toBeGreaterThanOrEqual(0)
    expect(box.y2).toBeLessThanOrEqual(1)
    expect(box.x1).toBeLessThan(box.x2)
  })

  it('clears all tracks on session reset', () => {
    const t = new Tracker()
    t.update(frameAt(0.5, 0.4))
    expect(t.count()).toBe(1)
    t.reset()
    expect(t.count()).toBe(0)
    const fresh = t.update(frameAt(0.5, 0.4))
    expect(fresh[0].id).toBe(1)
  })
})

describe('tracker + counting: no duplicate after temporary disappearance', () => {
  const cfg: CountingConfig = {
    enabled: true,
    y: 0.5,
    countDown: true,
    countUp: true,
    labelDown: 'IN',
    labelUp: 'OUT',
    targetClass: 'all',
  }

  it('does not re-count a crossing after a brief occlusion', () => {
    vi.useFakeTimers()
    const tracker = new Tracker()
    const counter = new LineCounter()

    const step = (f: DetectionResponse) => counter.update(tracker.update(f), cfg)

    step(frameAt(0.5, 0.3)) // above
    step(frameAt(0.5, 0.55)) // crosses down → IN = 1
    expect(counter.down).toBe(1)

    // Briefly disappears, then returns still below the line.
    step(emptyFrame())
    vi.setSystemTime(Date.now() + 800)
    step(frameAt(0.5, 0.55))
    step(frameAt(0.5, 0.55))

    expect(counter.down).toBe(1)
    expect(counter.up).toBe(0)

    // A real return to the top side is the only thing that should count OUT.
    step(frameAt(0.5, 0.3))
    expect(counter.up).toBe(1)
  })
})
