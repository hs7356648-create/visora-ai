import { useEffect, useState } from 'react'
import { clearHistory, subscribeHistory, type HistoryEntry } from './history'

export function HistoryPanel() {
  const [entries, setEntries] = useState<HistoryEntry[]>([])

  useEffect(() => subscribeHistory(setEntries), [])

  return (
    <div className="panel history-panel">
      <div className="panel-header">
        <h3>Detection History</h3>
        {entries.length > 0 && (
          <button className="btn btn-ghost btn-sm" onClick={clearHistory}>
            Clear
          </button>
        )}
      </div>
      {entries.length === 0 ? (
        <p className="panel-empty">No detections yet. Run a live session to build history.</p>
      ) : (
        <ul className="history-list">
          {entries.map((e) => (
            <li key={e.id} className="history-entry">
              <div className="history-top">
                <span className="history-mode">{e.mode}</span>
                <span className="history-time">{formatTime(e.timestamp)}</span>
              </div>
              <div className="history-meta">
                <span>{e.count} object{e.count === 1 ? '' : 's'}</span>
                <span>{e.inferenceMs != null ? `${e.inferenceMs.toFixed(1)} ms` : '\u2013'}</span>
                {e.fps > 0 && <span>{e.fps} fps</span>}
              </div>
              {e.classes.length > 0 && (
                <div className="history-classes">
                  {e.classes.map((c) => (
                    <span key={c.name} className="history-class">
                      {c.name} {c.count}
                    </span>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function formatTime(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}
