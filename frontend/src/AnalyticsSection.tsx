import { useEffect, useMemo, useState } from 'react'
import { clearHistory, subscribeHistory, type HistoryEntry } from './history'
import { computeAnalytics } from './analytics'

export function AnalyticsSection() {
  const [entries, setEntries] = useState<HistoryEntry[]>([])

  useEffect(() => subscribeHistory(setEntries), [])

  const analysis = useMemo(() => computeAnalytics(entries), [entries])
  const { objectSeries, fpsSeries, confidenceBuckets, classDistribution, summary } = analysis
  const hasData = entries.length > 0

  return (
    <section className="analytics">
      <div className="panel analytics-panel analytics-graph-panel">
        <div className="panel-header">
          <h3>Object Count Over Time</h3>
          {hasData && (
            <button className="btn btn-ghost btn-sm" onClick={clearHistory}>
              Clear
            </button>
          )}
        </div>
        {objectSeries.length < 2 ? (
          <div className="panel-empty analytics-empty">Run a live session to build the object-count timeline.</div>
        ) : (
          <LineChart
            points={objectSeries.map((p) => ({ x: p.t, y: p.count }))}
            ariaLabel="Object count over time"
          />
        )}
      </div>

      <div className="panel analytics-panel">
        <div className="panel-header">
          <h3>FPS Over Time</h3>
        </div>
        {fpsSeries.length < 2 ? (
          <div className="panel-empty">No FPS data yet.</div>
        ) : (
          <LineChart
            points={fpsSeries.map((p) => ({ x: p.t, y: p.fps }))}
            ariaLabel="Detection FPS over time"
            yMax={Math.max(10, ...fpsSeries.map((p) => p.fps))}
          />
        )}
      </div>

      <div className="analytics-duo">
        <div className="panel analytics-panel">
          <div className="panel-header">
            <h3>Confidence Distribution</h3>
          </div>
          {confidenceBuckets.every((b) => b.count === 0) ? (
            <div className="panel-empty">No confidence data yet.</div>
          ) : (
            <BarChart data={confidenceBuckets.map((b) => ({ label: b.label, value: b.count }))} />
          )}
        </div>

        <div className="panel analytics-panel">
          <div className="panel-header">
            <h3>Class Distribution</h3>
          </div>
          {classDistribution.length === 0 ? (
            <div className="panel-empty">No detected classes yet.</div>
          ) : (
            <BarChart data={classDistribution.map((c) => ({ label: c.name, value: c.count }))} />
          )}
        </div>
      </div>

      <div className="panel analytics-panel analytics-stats-panel">
        <div className="panel-header">
          <h3>Session Statistics</h3>
        </div>
        <div className="analytics-stats-grid">
          <Stat label="Session Duration" value={formatDuration(summary.durationSec)} />
          <Stat label="Frames Processed" value={String(summary.frames)} />
          <Stat label="Total Detections" value={String(summary.totalObjects)} />
          <Stat label="Average FPS" value={summary.avgFps ? summary.avgFps.toFixed(1) : '\u2013'} />
          <Stat label="Avg Inference" value={summary.avgInference ? `${summary.avgInference.toFixed(1)} ms` : '\u2013'} />
          <Stat label="Avg Confidence" value={summary.avgConfidence ? `${(summary.avgConfidence * 100).toFixed(1)}%` : '\u2013'} />
          <Stat label="Most Detected" value={summary.mostDetected ?? '\u2013'} />
        </div>
      </div>
    </section>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="analytics-stat">
      <span className="analytics-stat-value">{value}</span>
      <span className="analytics-stat-label">{label}</span>
    </div>
  )
}

function formatDuration(sec: number): string {
  if (!sec) return '0s'
  const m = Math.floor(sec / 60)
  const s = sec % 60
  if (m === 0) return `${s}s`
  return `${m}m ${s}s`
}

function LineChart({
  points,
  ariaLabel,
  yMax,
}: {
  points: { x: number; y: number }[]
  ariaLabel: string
  yMax?: number
}) {
  const width = 560
  const height = 140
  const pad = 4
  const innerW = width - pad * 2
  const innerH = height - pad * 2
  const xs = points.map((p) => p.x)
  const xMin = Math.min(...xs)
  const xMax = Math.max(...xs)
  const spanX = Math.max(1, xMax - xMin)
  const maxY = Math.max(1, yMax ?? Math.max(...points.map((p) => p.y)))

  const mapped = points.map((p) => {
    const x = pad + ((p.x - xMin) / spanX) * innerW
    const y = pad + innerH - (p.y / maxY) * innerH
    return { x, y }
  })

  const line = mapped.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')

  return (
    <div className="chart">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={ariaLabel} className="chart-svg">
        <defs>
          <linearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.35" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={pad} x2={width - pad} y1={pad + innerH * f} y2={pad + innerH * f} className="chart-grid" />
        ))}
        <polygon points={`${pad},${pad + innerH} ${line} ${width - pad},${pad + innerH}`} fill="url(#chartFill)" />
        <polyline points={line} fill="none" className="chart-line" />
        {mapped.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={2.5} className="chart-dot" />
        ))}
      </svg>
      <div className="chart-axis">
        <span>now</span>
        <span>{points.length} samples</span>
      </div>
    </div>
  )
}

function BarChart({ data }: { data: { label: string; value: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.value))
  return (
    <div className="bar-chart">
      {data.map((d) => (
        <div key={d.label} className="bar-row">
          <span className="bar-label">{d.label}</span>
          <div className="bar-track">
            <div className="bar-fill" style={{ width: `${(d.value / max) * 100}%` }} />
          </div>
          <span className="bar-value">{d.value}</span>
        </div>
      ))}
    </div>
  )
}
