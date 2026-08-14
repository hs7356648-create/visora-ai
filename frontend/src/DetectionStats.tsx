import type { DetectionResponse } from './api'
import { PALETTE, hashId } from './palette'

interface DetectionStatsProps {
  result: DetectionResponse | null
  fps?: number
  mode: string
  emptyHint?: string
}

export function DetectionStats({ result, fps, mode, emptyHint }: DetectionStatsProps) {
  return (
    <div className="panel stats-panel">
      <div className="panel-header">
        <h3>Detection Stats</h3>
        <span className="mode-badge">{mode}</span>
      </div>
      {!result ? (
        <p className="panel-empty">{emptyHint ?? 'No detections yet.'}</p>
      ) : (
        <>
          <div className="stat-grid">
            <StatTile value={result.count} label="Objects" />
            <StatTile
              value={result.inference_ms != null ? `${result.inference_ms.toFixed(1)} ms` : '\u2013'}
              label="Inference"
            />
            {fps !== undefined && <StatTile value={fps} label="FPS" />}
            <StatTile value={`${result.image_width}\u00d7${result.image_height}`} label="Resolution" />
            <StatTile value={maxConfidence(result)} label="Confidence" />
          </div>
          <ObjectCounts result={result} />
        </>
      )}
    </div>
  )
}

function maxConfidence(result: DetectionResponse): string {
  if (!result.detections.length) return '\u2013'
  const max = Math.max(...result.detections.map((d) => d.confidence))
  return `${(max * 100).toFixed(1)}%`
}

function ObjectCounts({ result }: { result: DetectionResponse }) {
  const groups = new Map<number, { name: string; count: number; maxConf: number }>()
  for (const d of result.detections) {
    const g = groups.get(d.class_id) ?? { name: d.name, count: 0, maxConf: 0 }
    g.count += 1
    g.maxConf = Math.max(g.maxConf, d.confidence)
    groups.set(d.class_id, g)
  }

  return (
    <div className="object-counts">
      <div className="object-total">Total Objects: {result.count}</div>
      {groups.size === 0 ? (
        <p className="panel-empty">No objects found.</p>
      ) : (
        <ul className="object-list">
          {[...groups.entries()].map(([classId, g]) => (
            <li key={classId} className="object-row">
              <span className="color-chip" style={{ background: PALETTE[hashId(classId)] }} />
              <span className="object-name">
                {g.name} {'\u00d7'} {g.count}
              </span>
              <span className="object-conf">{(g.maxConf * 100).toFixed(1)}%</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function StatTile({ value, label }: { value: number | string; label: string }) {
  return (
    <div className="stat-tile">
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
    </div>
  )
}
