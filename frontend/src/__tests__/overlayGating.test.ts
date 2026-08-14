import { describe, expect, it } from 'vitest'
import { overlayFlags, ZoneMonitor, type Track, type Zone } from '../liveIntelligence'

describe('live overlay gating (Bug 1)', () => {
  it('detection mode shows no zone/line/track overlays', () => {
    expect(overlayFlags('detection', true, true)).toEqual({ tracks: false, countingLine: false, zones: false })
  })

  it('tracking mode shows tracks only', () => {
    expect(overlayFlags('tracking', true, true)).toEqual({ tracks: true, countingLine: false, zones: false })
  })

  it('counting mode shows the line (not zones) when counting is enabled', () => {
    expect(overlayFlags('counting', true, true)).toEqual({ tracks: true, countingLine: true, zones: false })
  })

  it('counting mode hides the line when counting is disabled', () => {
    expect(overlayFlags('counting', true, false)).toEqual({ tracks: true, countingLine: false, zones: false })
  })

  it('zones mode shows zones (and tracks), never the counting line', () => {
    expect(overlayFlags('zones', true, true)).toEqual({ tracks: true, countingLine: false, zones: true })
  })

  it('hides all overlays when the camera/session is not running (Bug 2)', () => {
    for (const mode of ['detection', 'tracking', 'counting', 'zones'] as const) {
      expect(overlayFlags(mode, false, true)).toEqual({ tracks: false, countingLine: false, zones: false })
    }
  })
})

describe('no duplicate alert emission (Bug 3D)', () => {
  const zone: Zone = {
    id: 'z1',
    name: 'Restricted',
    enabled: true,
    box: { x1: 0.2, y1: 0.2, x2: 0.8, y2: 0.8 },
    targetClass: 'all',
  }

  const person = (inside: boolean): Track => ({
    id: 1,
    name: 'person',
    classId: 0,
    box: inside
      ? { x1: 0.4, y1: 0.4, x2: 0.5, y2: 0.5 }
      : { x1: 0.05, y1: 0.05, x2: 0.1, y2: 0.1 },
    confidence: 0.9,
    lastSeen: 1,
    frame: 1,
  })

  it('emits only one event on the enter transition, not every frame', () => {
    const zm = new ZoneMonitor()
    // Baseline outside.
    zm.update([person(false)], [zone])
    const enter = zm.update([person(true)], [zone]).events
    expect(enter).toHaveLength(1)
    // Same state stays inside — no repeated events.
    const again = zm.update([person(true)], [zone]).events
    const andAgain = zm.update([person(true)], [zone]).events
    expect(again).toHaveLength(0)
    expect(andAgain).toHaveLength(0)
  })
})
