import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DetectionResponse } from '../api'
import { Tracker, ZoneMonitor, type Track, type Zone } from '../liveIntelligence'

afterEach(() => {
  vi.useRealTimers()
})

function det(box: { x1: number; y1: number; x2: number; y2: number }, name: string, classId: number): DetectionResponse {
  return {
    detections: [{ class_id: classId, name, confidence: 0.9, box }],
    count: 1,
    image_width: 100,
    image_height: 100,
    inference_ms: 10,
  }
}

function empty(): DetectionResponse {
  return { detections: [], count: 0, image_width: 100, image_height: 100, inference_ms: 10 }
}

function track(name: string, box: { x1: number; y1: number; x2: number; y2: number }): Track {
  return { id: 0, name, classId: 0, box, confidence: 0.9, lastSeen: 1, frame: 1 }
}

describe('Tracker', () => {
  it('keeps a stable id for the same object across frames', () => {
    const t = new Tracker()
    const a = det({ x1: 10, y1: 10, x2: 40, y2: 60 }, 'person', 0)
    const b = det({ x1: 12, y1: 11, x2: 42, y2: 61 }, 'person', 0)
    const first = t.update(a)
    const second = t.update(b)
    expect(first[0].id).toBe(second[0].id)
    expect(t.count()).toBe(1)
  })

  it('reactivates the same id after a short disappearance (within grace)', () => {
    vi.useFakeTimers()
    const t = new Tracker()
    const a = det({ x1: 10, y1: 10, x2: 40, y2: 60 }, 'person', 0)
    t.update(a)
    const firstId = t.update(a)[0].id
    // Briefly missing (well under the 2500 ms grace).
    t.update(empty())
    vi.setSystemTime(Date.now() + 800)
    const after = t.update(a)
    expect(after[0].id).toBe(firstId)
  })

  it('retires a track after the grace period and issues a new id', () => {
    vi.useFakeTimers()
    const t = new Tracker()
    const a = det({ x1: 10, y1: 10, x2: 40, y2: 60 }, 'person', 0)
    t.update(a)
    const firstId = t.update(a)[0].id
    // Gone longer than the 2500 ms grace, and reappears far away.
    vi.setSystemTime(Date.now() + 3000)
    const far = det({ x1: 70, y1: 70, x2: 90, y2: 95 }, 'person', 0)
    const after = t.update(far)
    expect(after[0].id).not.toBe(firstId)
    expect(t.count()).toBe(1)
  })

  it('matches only the same class', () => {
    const t = new Tracker()
    t.update(det({ x1: 10, y1: 10, x2: 40, y2: 60 }, 'person', 0))
    const tracks = t.update(det({ x1: 10, y1: 10, x2: 40, y2: 60 }, 'car', 2))
    expect(tracks.map((tr) => tr.name)).toContain('car')
    expect(t.count()).toBe(2)
  })
})

describe('ZoneMonitor', () => {
  const zone: Zone = {
    id: 'z1',
    name: 'Restricted',
    enabled: true,
    box: { x1: 0.2, y1: 0.2, x2: 0.8, y2: 0.8 },
    targetClass: 'person',
  }

  it('counts only the target class inside a zone', () => {
    const zm = new ZoneMonitor()
    const person = track('person', { x1: 0.4, y1: 0.4, x2: 0.5, y2: 0.5 })
    const car = { ...track('car', { x1: 0.4, y1: 0.4, x2: 0.5, y2: 0.5 }), classId: 2 }
    // First frame establishes a baseline (outside) so transitions are detected.
    const outside = { ...person, box: { x1: 0.05, y1: 0.05, x2: 0.1, y2: 0.1 } }
    zm.update([outside], [zone])
    const { zones, events } = zm.update([person, car], [zone])
    expect(zones[0].inside).toBe(1)
    expect(zones[0].entered).toBe(1)
    expect(events).toHaveLength(1)
    expect(events[0].kind).toBe('enter')
    expect(events[0].track.name).toBe('person')
  })

  it('emits exit when a tracked object leaves', () => {
    const zm = new ZoneMonitor()
    const person = track('person', { x1: 0.4, y1: 0.4, x2: 0.5, y2: 0.5 })
    zm.update([person], [zone])
    const out = { ...person, box: { x1: 0.05, y1: 0.05, x2: 0.1, y2: 0.1 } }
    const { zones, events } = zm.update([out], [zone])
    expect(zones[0].inside).toBe(0)
    expect(events).toHaveLength(1)
    expect(events[0].kind).toBe('exit')
  })

  it('ignores disabled zones', () => {
    const zm = new ZoneMonitor()
    const person = track('person', { x1: 0.4, y1: 0.4, x2: 0.5, y2: 0.5 })
    const { zones, events } = zm.update([person], [{ ...zone, enabled: false }])
    expect(zones[0].inside).toBe(0)
    expect(events).toHaveLength(0)
  })
})
