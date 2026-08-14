import { describe, expect, it } from 'vitest'
import { clampBox, dragBox, normalizePoint, resizeBox } from '../zoneEditing'
import type { NormBox } from '../liveIntelligence'

const rect = { left: 0, top: 0, width: 100, height: 100 }

describe('normalizePoint', () => {
  it('converts screen coords to normalized 0..1', () => {
    expect(normalizePoint(25, 75, rect)).toEqual({ x: 0.25, y: 0.75 })
  })

  it('clamps out-of-bounds points', () => {
    expect(normalizePoint(-10, 150, rect)).toEqual({ x: 0, y: 1 })
  })

  it('handles empty rect safely', () => {
    expect(normalizePoint(10, 10, { left: 0, top: 0, width: 0, height: 0 })).toEqual({ x: 0, y: 0 })
  })
})

describe('dragBox', () => {
  const box: NormBox = { x1: 0.2, y1: 0.3, x2: 0.5, y2: 0.6 }

  it('moves a box preserving size', () => {
    const grab = { x: 0.1, y: 0.1 }
    const moved = dragBox(box, grab, { x: 0.4, y: 0.5 })
    expect(moved.x2 - moved.x1).toBeCloseTo(box.x2 - box.x1)
    expect(moved.y2 - moved.y1).toBeCloseTo(box.y2 - box.y1)
    expect(moved.x1).toBeCloseTo(0.3)
    expect(moved.y1).toBeCloseTo(0.4)
  })

  it('clamps a box dragged past the edge', () => {
    const moved = dragBox(box, { x: 0.1, y: 0.1 }, { x: 0, y: 0.05 })
    expect(moved.x1).toBeGreaterThanOrEqual(0)
    expect(moved.y1).toBeGreaterThanOrEqual(0)
  })
})

describe('resizeBox', () => {
  const box: NormBox = { x1: 0.2, y1: 0.3, x2: 0.6, y2: 0.7 }

  it('resizes from the SE handle keeping NW fixed', () => {
    const r = resizeBox(box, 'se', { x: 0.9, y: 0.9 })
    expect(r.x1).toBeCloseTo(0.2)
    expect(r.y1).toBeCloseTo(0.3)
    expect(r.x2).toBeCloseTo(0.9)
    expect(r.y2).toBeCloseTo(0.9)
  })

  it('resizes from the NW handle keeping SE fixed', () => {
    const r = resizeBox(box, 'nw', { x: 0.05, y: 0.05 })
    expect(r.x2).toBeCloseTo(0.6)
    expect(r.y2).toBeCloseTo(0.7)
    expect(r.x1).toBeCloseTo(0.05)
    expect(r.y1).toBeCloseTo(0.05)
  })

  it('enforces a minimum box size', () => {
    const r = resizeBox({ x1: 0.4, y1: 0.4, x2: 0.5, y2: 0.5 }, 'se', { x: 0.41, y: 0.41 })
    expect(r.x2 - r.x1).toBeGreaterThanOrEqual(0.05 - 1e-9)
  })
})

describe('clampBox', () => {
  it('clamps all corners to 0..1', () => {
    const c = clampBox({ x1: -1, y1: -1, x2: 1.5, y2: 1.5 })
    expect(c.x1).toBe(0)
    expect(c.y1).toBe(0)
    expect(c.x2).toBe(1)
    expect(c.y2).toBe(1)
  })
})
