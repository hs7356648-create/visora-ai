import type { Detection } from './api'
import { PALETTE, hashId } from './palette'

interface BoxOverlayProps {
  detection: Detection
  imageWidth: number
  imageHeight: number
}

export function BoxOverlay({ detection, imageWidth, imageHeight }: BoxOverlayProps) {
  const { box } = detection
  const color = PALETTE[hashId(detection.class_id)]
  const left = (box.x1 / imageWidth) * 100
  const top = (box.y1 / imageHeight) * 100
  const width = ((box.x2 - box.x1) / imageWidth) * 100
  const height = ((box.y2 - box.y1) / imageHeight) * 100

  return (
    <div
      className="bbox"
      style={{
        left: `${left}%`,
        top: `${top}%`,
        width: `${width}%`,
        height: `${height}%`,
        borderColor: color,
      }}
    >
      <span className="bbox-label" style={{ background: color }}>
        {detection.name} {(detection.confidence * 100).toFixed(1)}%
      </span>
    </div>
  )
}
