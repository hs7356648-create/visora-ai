import type { NormBox } from './liveIntelligence'

export interface Rect {
  left: number
  top: number
  width: number
  height: number
}

export type ZoneHandle = 'nw' | 'ne' | 'sw' | 'se'

export function normalizePoint(x: number, y: number, rect: Rect): { x: number; y: number } {
  if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 }
  return {
    x: clamp01((x - rect.left) / rect.width),
    y: clamp01((y - rect.top) / rect.height),
  }
}

export function clampBox(box: NormBox, min = 0.05): NormBox {
  let x1 = clamp01(box.x1)
  let y1 = clamp01(box.y1)
  let x2 = clamp01(box.x2)
  let y2 = clamp01(box.y2)
  if (x2 - x1 < min) x2 = Math.min(1, x1 + min)
  if (y2 - y1 < min) y2 = Math.min(1, y1 + min)
  const round = (v: number) => Math.round(v * 1e4) / 1e4
  return { x1: round(x1), y1: round(y1), x2: round(x2), y2: round(y2) }
}

// Move a box by a grab offset (distance between pointer and box top-left).
export function dragBox(
  box: NormBox,
  grab: { x: number; y: number },
  point: { x: number; y: number },
): NormBox {
  const w = box.x2 - box.x1
  const h = box.y2 - box.y1
  const x1 = clamp01(point.x - grab.x)
  const y1 = clamp01(point.y - grab.y)
  return clampBox({ x1, y1, x2: x1 + w, y2: y1 + h })
}

// Resize a box keeping the corner opposite the handle fixed.
export function resizeBox(
  box: NormBox,
  handle: ZoneHandle,
  point: { x: number; y: number },
): NormBox {
  let { x1, y1, x2, y2 } = box
  if (handle === 'nw' || handle === 'sw') x1 = point.x
  if (handle === 'ne' || handle === 'se') x2 = point.x
  if (handle === 'nw' || handle === 'ne') y1 = point.y
  if (handle === 'sw' || handle === 'se') y2 = point.y
  return clampBox({ x1, y1, x2, y2 })
}

export function handlePosition(box: NormBox, handle: ZoneHandle): { x: number; y: number } {
  const x = handle === 'nw' || handle === 'sw' ? box.x1 : box.x2
  const y = handle === 'nw' || handle === 'ne' ? box.y1 : box.y2
  return { x, y }
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v))
}
