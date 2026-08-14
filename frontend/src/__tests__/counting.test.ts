import { describe, expect, it } from 'vitest'
import type { DetectionResponse } from '../api'
import { LineCounter, Tracker, type CountingConfig } from '../liveIntelligence'

// Portrait phone feed (480 wide × 640 tall), as reported from the real device.
const W = 480
const H = 640

const CONFIG: CountingConfig = {
  enabled: true,
  y: 0.5,
  countDown: true,
  countUp: true,
  labelDown: 'IN',
  labelUp: 'OUT',
  targetClass: 'all',
}

// Build a detection frame for a person whose box occupies y1..y2 (pixels).
function personFrame(y1: number, y2: number): DetectionResponse {
  return {
    detections: [
      { class_id: 0, name: 'person', confidence: 0.9, box: { x1: 150, y1, x2: 300, y2 } },
    ],
    count: 1,
    image_width: W,
    image_height: H,
    inference_ms: 45,
  }
}

// Drive tracker + counter for one frame.
function step(tracker: Tracker, counter: LineCounter, frame: DetectionResponse) {
  const tracks = tracker.update(frame)
  return counter.update(tracks, CONFIG)
}

describe('counting pipeline (detection → tracking → line crossing)', () => {
  it('keeps a stable track id for a continuously visible person', () => {
    const t = new Tracker()
    const frames = [personFrame(200, 280), personFrame(206, 286), personFrame(212, 292)]
    const ids = frames.map((f) => t.update(f)[0].id)
    expect(new Set(ids).size).toBe(1)
  })

  it('counts exactly one IN when the person crosses top → bottom', () => {
    const tracker = new Tracker()
    const counter = new LineCounter()
    // Above the line (centerY < 0.5).
    step(tracker, counter, personFrame(180, 260)) // cy=220 → 0.344
    step(tracker, counter, personFrame(180, 260)) // stays above
    // Crosses below.
    step(tracker, counter, personFrame(300, 380)) // cy=340 → 0.531
    expect(counter.down).toBe(1)
    expect(counter.up).toBe(0)
    // Stays below: no duplicate count.
    step(tracker, counter, personFrame(300, 380))
    step(tracker, counter, personFrame(300, 380))
    expect(counter.down).toBe(1)
  })

  it('counts one OUT when the person returns bottom → top', () => {
    const tracker = new Tracker()
    const counter = new LineCounter()
    step(tracker, counter, personFrame(300, 380)) // below
    step(tracker, counter, personFrame(180, 260)) // back above
    expect(counter.up).toBe(1)
    expect(counter.down).toBe(0)
    step(tracker, counter, personFrame(180, 260)) // stays
    expect(counter.up).toBe(1)
  })

  it('round-trip yields exactly one IN and one OUT for the same object', () => {
    const tracker = new Tracker()
    const counter = new LineCounter()
    step(tracker, counter, personFrame(180, 260)) // above
    step(tracker, counter, personFrame(300, 380)) // down → IN
    step(tracker, counter, personFrame(300, 380)) // stay
    step(tracker, counter, personFrame(180, 260)) // up → OUT
    step(tracker, counter, personFrame(180, 260)) // stay
    expect(counter.down).toBe(1)
    expect(counter.up).toBe(1)
    expect(counter.down + counter.up).toBe(2)
  })

  it('does not count while an object stays on one side of the line', () => {
    const tracker = new Tracker()
    const counter = new LineCounter()
    step(tracker, counter, personFrame(180, 260))
    step(tracker, counter, personFrame(184, 264))
    step(tracker, counter, personFrame(188, 268))
    expect(counter.down).toBe(0)
    expect(counter.up).toBe(0)
  })

  it('honours the target-class filter', () => {
    const tracker = new Tracker()
    const counter = new LineCounter()
    const cfg = { ...CONFIG, targetClass: 'person' }
    const frames = [personFrame(180, 260), personFrame(300, 380)]
    for (const f of frames) {
      const tracks = tracker.update(f)
      counter.update(tracks, cfg)
    }
    expect(counter.down).toBe(1)

    const counter2 = new LineCounter()
    const cfg2 = { ...CONFIG, targetClass: 'car' }
    const t2 = new Tracker()
    for (const f of frames) {
      const tracks = t2.update(f)
      counter2.update(tracks, cfg2)
    }
    expect(counter2.down).toBe(0)
  })

  it('maps a horizontal line correctly in portrait (480×640) normalized space', () => {
    // A line at normalized y = 0.5 corresponds to pixel row 320 in the 640-tall image.
    const above = personFrame(180, 260) // centerY 220 < 320
    const below = personFrame(300, 380) // centerY 340 > 320
    expect(centerYN(above) < 0.5).toBe(true)
    expect(centerYN(below) > 0.5).toBe(true)

    const tracker = new Tracker()
    const counter = new LineCounter()
    const r1 = step(tracker, counter, above)
    const r2 = step(tracker, counter, below)
    expect(r1.crossedDown).toHaveLength(0)
    expect(r2.crossedDown).toHaveLength(1)
    expect(counter.down).toBe(1)
  })

  it('produces tracks whenever detections exist', () => {
    const tracker = new Tracker()
    const tracks = tracker.update(personFrame(180, 260))
    expect(tracks).toHaveLength(1)
    expect(tracker.count()).toBe(1)
  })
})

function centerYN(frame: DetectionResponse): number {
  const b = frame.detections[0].box
  return (b.y1 + b.y2) / 2 / frame.image_height
}
