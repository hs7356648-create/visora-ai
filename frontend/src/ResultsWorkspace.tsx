import { useEffect, useMemo, useState } from 'react'
import { subscribeAlerts, type AlertEvent } from './alerts'
import { subscribeHistory, type HistoryEntry } from './history'
import { computeAnalytics } from './analytics'
import { deriveSessions, summarizeSession, type SessionSummary } from './sessions'
import { AnalyticsSection } from './AnalyticsSection'
import { HistoryPanel } from './HistoryPanel'
import { CaptureGallery, type GalleryItem } from './CaptureGallery'

type Tab = 'overview' | 'history' | 'analytics' | 'captures' | 'counting' | 'events'

const TABS: { key: Tab; label: string; desc: string }[] = [
  { key: 'overview', label: 'Overview', desc: 'What Visora detected and learned from your sessions.' },
  { key: 'history', label: 'History', desc: 'A structured feed of every detection frame.' },
  { key: 'analytics', label: 'Analytics', desc: 'Charts and statistics from real session data.' },
  { key: 'captures', label: 'Captures', desc: 'Downloaded detection frames, kept locally.' },
  { key: 'counting', label: 'Counting', desc: 'Line-crossing counts and counting events.' },
  { key: 'events', label: 'Events', desc: 'The historical timeline of zone, counting and system events.' },
]

interface ResultsWorkspaceProps {
  gallery: GalleryItem[]
  onRemoveGallery: (id: string) => void
  onClearGallery: () => void
}

export function ResultsWorkspace({ gallery, onRemoveGallery, onClearGallery }: ResultsWorkspaceProps) {
  const [tab, setTab] = useState<Tab>('overview')
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [alerts, setAlerts] = useState<AlertEvent[]>([])

  useEffect(() => subscribeHistory(setHistory), [])
  useEffect(() => subscribeAlerts(setAlerts), [])

  const analytics = useMemo(() => computeAnalytics(history), [history])
  const sessions = useMemo(() => deriveSessions(history), [history])
  const countEvents = useMemo(() => alerts.filter((a) => a.kind === 'count'), [alerts])

  const kpis = useMemo(() => {
    const fpsVals = history.filter((e) => e.fps > 0).map((e) => e.fps)
    const infVals = history.filter((e) => e.inferenceMs != null).map((e) => e.inferenceMs as number)
    return {
      sessions: sessions.length,
      objects: analytics.summary.totalObjects,
      counted: countEvents.length,
      alerts: alerts.length,
      avgFps: fpsVals.length ? fpsVals.reduce((a, b) => a + b, 0) / fpsVals.length : 0,
      avgInference: infVals.length ? infVals.reduce((a, b) => a + b, 0) / infVals.length : 0,
    }
  }, [history, sessions, countEvents, alerts, analytics])

  const countDown = countEvents.filter((a) => /crossed IN/.test(a.message) || /crossed IN$/.test(a.message)).length
  const countUp = countEvents.filter((a) => /crossed OUT/.test(a.message)).length
  const rate = useMemo(() => {
    const now = Date.now()
    return countEvents.filter((a) => now - a.time < 60000).length
  }, [countEvents])

  const lastSession: SessionSummary | null = useMemo(() => {
    if (!sessions.length) return null
    const alertTimes = alerts.map((a) => a.time)
    return summarizeSession(sessions[sessions.length - 1], alertTimes)
  }, [sessions, alerts])

  const hasData = history.length > 0 || alerts.length > 0

  return (
    <div className="workspace results-workspace">
      <div className="results-tabs" role="tablist" aria-label="Results sections">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            className={`results-tab ${tab === t.key ? 'active' : ''}`}
            onClick={() => setTab(t.key)}
            title={t.desc}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <OverviewPane
          kpis={kpis}
          analytics={analytics}
          lastSession={lastSession}
          alerts={alerts}
          countEvents={countEvents}
          hasData={hasData}
          onViewAllEvents={() => setTab('events')}
        />
      )}

      {tab === 'history' && <TabPane desc={TABS[1].desc}><HistoryPanel /></TabPane>}
      {tab === 'analytics' && <TabPane desc={TABS[2].desc}><AnalyticsSection /></TabPane>}
      {tab === 'captures' && <TabPane desc={TABS[3].desc}><CaptureGallery items={gallery} onRemove={onRemoveGallery} onClear={onClearGallery} /></TabPane>}

      {tab === 'counting' && (
        <TabPane desc={TABS[4].desc}>
          <div className="panel counting-results">
            <div className="panel-header">
              <h3>Counting Results</h3>
            </div>
            {countEvents.length === 0 ? (
              <p className="panel-empty">No counting results yet. Enable Line Counting in Live and cross the line to record counts.</p>
            ) : (
              <>
                <div className="counting-cards">
                  <CountingCard value={String(countDown + countUp)} label="TOTAL" />
                  <CountingCard value={String(countDown)} label="IN" />
                  <CountingCard value={String(countUp)} label="OUT" />
                  <CountingCard value={String(rate)} label="RATE (last 60s)" />
                </div>
                <CountingEvents events={countEvents} />
              </>
            )}
          </div>
        </TabPane>
      )}

      {tab === 'events' && (
        <TabPane desc={TABS[5].desc}>
          <EventsTimeline alerts={alerts} />
        </TabPane>
      )}
    </div>
  )
}

function TabPane({ desc, children }: { desc: string; children: React.ReactNode }) {
  return (
    <section className="results-pane">
      <p className="results-pane-desc">{desc}</p>
      {children}
    </section>
  )
}

function OverviewPane({
  kpis,
  analytics,
  lastSession,
  alerts,
  countEvents,
  hasData,
  onViewAllEvents,
}: {
  kpis: { sessions: number; objects: number; counted: number; alerts: number; avgFps: number; avgInference: number }
  analytics: ReturnType<typeof computeAnalytics>
  lastSession: SessionSummary | null
  alerts: AlertEvent[]
  countEvents: AlertEvent[]
  hasData: boolean
  onViewAllEvents: () => void
}) {
  if (!hasData) {
    return (
      <section className="results-pane">
        <div className="panel results-empty-state">
          <span className="results-empty-title">No completed sessions yet</span>
          <p className="panel-empty">Run a live detection session or analyze an image. Results, analytics, counting and events will appear here.</p>
        </div>
      </section>
    )
  }

  const countDown = countEvents.filter((a) => /crossed IN/.test(a.message) || /crossed IN$/.test(a.message)).length
  const countUp = countEvents.filter((a) => /crossed OUT/.test(a.message)).length

  return (
    <section className="results-pane">
      <div className="results-head">
        <h1>Results</h1>
        <p>Review detections, counting activity, sessions, alerts and captures.</p>
      </div>

      <div className="results-metrics">
        <Metric label="Total Sessions" value={String(kpis.sessions)} />
        <Metric label="Total Objects" value={String(kpis.objects)} />
        <Metric label="Total Counted" value={String(kpis.counted)} />
        <Metric label="Total Alerts" value={String(kpis.alerts)} />
        <Metric label="Avg FPS" value={kpis.avgFps ? kpis.avgFps.toFixed(1) : '\u2013'} />
        <Metric label="Avg Inference" value={kpis.avgInference ? `${kpis.avgInference.toFixed(1)} ms` : '\u2013'} />
      </div>

      <div className="results-dash">
        <div className="panel results-chart-panel">
          <div className="panel-header"><h3>Detection Activity Over Time</h3></div>
          {analytics.objectSeries.length < 2 ? (
            <p className="panel-empty">Run a detection session to build the timeline.</p>
          ) : (
            <LineChart points={analytics.objectSeries.map((p) => ({ x: p.t, y: p.count }))} ariaLabel="Detection activity over time" />
          )}
        </div>

        <div className="panel results-chart-panel">
          <div className="panel-header"><h3>Object Class Distribution</h3></div>
          {analytics.classDistribution.length === 0 ? (
            <p className="panel-empty">No detected classes yet.</p>
          ) : (
            <BarChart data={analytics.classDistribution.slice(0, 8).map((c) => ({ label: c.name, value: c.count }))} />
          )}
        </div>

        <div className="panel results-chart-panel">
          <div className="panel-header"><h3>Counting Summary</h3></div>
          {countEvents.length === 0 ? (
            <p className="panel-empty">No line-crossing events yet.</p>
          ) : (
            <div className="counting-cards counting-cards-sm">
              <CountingCard value={String(countDown + countUp)} label="TOTAL" />
              <CountingCard value={String(countDown)} label="IN" />
              <CountingCard value={String(countUp)} label="OUT" />
            </div>
          )}
        </div>

        <div className="panel results-chart-panel">
          <div className="panel-header">
            <h3>Recent Events</h3>
            <button className="btn btn-ghost btn-sm" onClick={onViewAllEvents}>View all events &rarr;</button>
          </div>
          {alerts.length === 0 ? (
            <p className="panel-empty">No events recorded yet.</p>
          ) : (
            <ul className="results-recent-events">
              {alerts.slice(0, 6).map((a) => (
                <li key={a.id} className="results-recent-event">
                  <span className="event-kind">{eventCategory(a)}</span>
                  <span className="event-msg">{a.message}</span>
                  <span className="event-time">{formatTime(a.time)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {lastSession && (
        <div className="panel results-session">
          <div className="panel-header"><h3>Last Session</h3></div>
          <div className="results-session-grid">
            <Metric label="Source" value={lastSession.source ?? '\u2013'} />
            <Metric label="Duration" value={formatDuration(lastSession.durationSec)} />
            <Metric label="Frames" value={String(lastSession.frames)} />
            <Metric label="Objects" value={String(lastSession.objects)} />
            <Metric label="Avg FPS" value={lastSession.avgFps ? lastSession.avgFps.toFixed(1) : '\u2013'} />
            <Metric label="Avg Inference" value={lastSession.avgInference ? `${lastSession.avgInference.toFixed(1)} ms` : '\u2013'} />
            <Metric label="Alerts" value={String(lastSession.alerts)} />
          </div>
        </div>
      )}
    </section>
  )
}

function CountingEvents({ events }: { events: AlertEvent[] }) {
  return (
    <div className="counting-history">
      <h4>Counting Events</h4>
      <ul className="event-list">
        {events.slice(0, 40).map((a) => (
          <li key={a.id} className="event-item event-count">
            <span className="event-time">{formatTime(a.time)}</span>
            <span className="event-kind">Crossing</span>
            <span className="event-msg">{a.message}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function EventsTimeline({ alerts }: { alerts: AlertEvent[] }) {
  if (alerts.length === 0) {
    return (
      <div className="panel events-panel">
        <div className="panel-header"><h3>Event Timeline</h3></div>
        <p className="panel-empty">No events recorded yet. Events from live sessions appear here as history.</p>
      </div>
    )
  }
  return (
    <div className="panel events-panel">
      <div className="panel-header"><h3>Event Timeline</h3></div>
      <ul className="event-list">
        {alerts.slice(0, 120).map((a) => (
          <li key={a.id} className={`event-item event-${a.kind}`}>
            <span className="event-time">{formatTime(a.time)}</span>
            <span className="event-kind">{eventCategory(a)}</span>
            <span className="event-msg">{a.message}</span>
            <span className="event-source">{sourceOf(a)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function eventCategory(a: AlertEvent): string {
  switch (a.kind) {
    case 'count': return 'Line Crossing'
    case 'zone': return / exited /.test(a.message) ? 'Zone Exit' : 'Zone Entry'
    case 'backend': return 'Backend'
    case 'model': return 'Model'
    case 'camera': return 'Camera'
    default: return 'System'
  }
}

function sourceOf(a: AlertEvent): string {
  switch (a.kind) {
    case 'count':
    case 'zone':
      return 'Phone Camera'
    default:
      return 'System'
  }
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="results-metric">
      <span className="results-metric-value">{value}</span>
      <span className="results-metric-label">{label}</span>
    </div>
  )
}

function CountingCard({ value, label }: { value: string; label: string }) {
  return (
    <div className="counting-card">
      <span className="counting-card-value">{value}</span>
      <span className="counting-card-label">{label}</span>
    </div>
  )
}

function formatTime(ms: number): string {
  const d = new Date(ms)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

function formatDuration(sec: number): string {
  if (!sec) return '0s'
  const m = Math.floor(sec / 60)
  const s = sec % 60
  if (m === 0) return `${s}s`
  return `${m}m ${s}s`
}

function LineChart({ points, ariaLabel }: { points: { x: number; y: number }[]; ariaLabel: string }) {
  const width = 560
  const height = 140
  const pad = 4
  const innerW = width - pad * 2
  const innerH = height - pad * 2
  const xs = points.map((p) => p.x)
  const xMin = Math.min(...xs)
  const spanX = Math.max(1, Math.max(...xs) - xMin)
  const maxY = Math.max(1, ...points.map((p) => p.y))
  const mapped = points.map((p) => ({
    x: pad + ((p.x - xMin) / spanX) * innerW,
    y: pad + innerH - (p.y / maxY) * innerH,
  }))
  const line = mapped.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={ariaLabel} className="chart-svg">
      <defs>
        <linearGradient id="resultsFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.35" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75].map((f) => (
        <line key={f} x1={pad} x2={width - pad} y1={pad + innerH * f} y2={pad + innerH * f} className="chart-grid" />
      ))}
      <polygon points={`${pad},${pad + innerH} ${line} ${width - pad},${pad + innerH}`} fill="url(#resultsFill)" />
      <polyline points={line} fill="none" className="chart-line" />
    </svg>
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
