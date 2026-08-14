import { useEffect, useRef, useState } from 'react'
import type { NormBox, Zone } from './liveIntelligence'
import {
  dragBox,
  handlePosition,
  normalizePoint,
  resizeBox,
  type Rect,
  type ZoneHandle,
} from './zoneEditing'

interface ZoneEditorProps {
  zones: Zone[]
  selectedId: string | null
  onSelect: (id: string) => void
  onChange: (id: string, patch: Partial<Zone>) => void
  viewportEl: HTMLElement | null
}

interface Interaction {
  id: string
  mode: 'move' | 'resize'
  handle?: ZoneHandle
  grab?: { x: number; y: number }
}

export function ZoneEditor({ zones, selectedId, onSelect, onChange, viewportEl }: ZoneEditorProps) {
  const [rect, setRect] = useState<Rect>({ left: 0, top: 0, width: 0, height: 0 })
  const [interaction, setInteraction] = useState<Interaction | null>(null)
  const rectRef = useRef(rect)
  rectRef.current = rect

  useEffect(() => {
    if (!viewportEl) return
    const measure = () => {
      const r = viewportEl.getBoundingClientRect()
      setRect({ left: r.left, top: r.top, width: r.width, height: r.height })
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(viewportEl)
    window.addEventListener('scroll', measure)
    window.addEventListener('resize', measure)
    return () => {
      ro.disconnect()
      window.removeEventListener('scroll', measure)
      window.removeEventListener('resize', measure)
    }
  }, [viewportEl])

  useEffect(() => {
    if (!interaction) return
    const onMove = (e: PointerEvent) => {
      const zone = zones.find((z) => z.id === interaction.id)
      if (!zone) return
      const p = normalizePoint(e.clientX, e.clientY, rectRef.current)
      if (interaction.mode === 'move' && interaction.grab) {
        onChange(interaction.id, { box: dragBox(zone.box, interaction.grab, p) })
      } else if (interaction.handle) {
        onChange(interaction.id, { box: resizeBox(zone.box, interaction.handle, p) })
      }
    }
    const onUp = () => setInteraction(null)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
  }, [interaction, zones, onChange])

  const startMove = (e: React.PointerEvent, id: string) => {
    const zone = zones.find((z) => z.id === id)
    if (!zone) return
    e.stopPropagation()
    e.preventDefault()
    onSelect(id)
    const p = normalizePoint(e.clientX, e.clientY, rectRef.current)
    setInteraction({ id, mode: 'move', grab: { x: p.x - zone.box.x1, y: p.y - zone.box.y1 } })
  }

  const startResize = (e: React.PointerEvent, id: string, handle: ZoneHandle) => {
    e.stopPropagation()
    e.preventDefault()
    onSelect(id)
    setInteraction({ id, mode: 'resize', handle })
  }

  if (rect.width <= 0 || rect.height <= 0) return null

  return (
    <div
      className="zone-editor"
      style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }}
      aria-hidden="true"
    >
      {zones
        .filter((z) => z.enabled)
        .map((z) => {
          const selected = z.id === selectedId
          return (
            <div
              key={z.id}
              className={`zone-editor-box${selected ? ' selected' : ''}`}
              style={boxStyle(z.box)}
              onPointerDown={(e) => startMove(e, z.id)}
              role="button"
              tabIndex={selected ? 0 : -1}
              aria-label={`${z.name} zone`}
            >
              <span className="zone-editor-tag">{z.name}</span>
              {selected && (
                <>
                  {(['nw', 'ne', 'sw', 'se'] as ZoneHandle[]).map((h) => {
                    const pos = handlePosition(z.box, h)
                    return (
                      <span
                        key={h}
                        className={`zone-handle zone-handle-${h}`}
                        style={{ left: `${pos.x * 100}%`, top: `${pos.y * 100}%` }}
                        onPointerDown={(e) => startResize(e, z.id, h)}
                      />
                    )
                  })}
                </>
              )}
            </div>
          )
        })}
    </div>
  )
}

function boxStyle(box: NormBox): React.CSSProperties {
  return {
    left: `${box.x1 * 100}%`,
    top: `${box.y1 * 100}%`,
    width: `${(box.x2 - box.x1) * 100}%`,
    height: `${(box.y2 - box.y1) * 100}%`,
  }
}
