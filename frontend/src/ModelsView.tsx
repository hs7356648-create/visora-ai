import { useCallback, useEffect, useState } from 'react'
import { type ApiError, type ModelInfo, fetchModel, selectModel } from './api'

export function ModelsView() {
  const [models, setModels] = useState<string[]>([])
  const [active, setActive] = useState('')
  const [loading, setLoading] = useState(false)
  const [target, setTarget] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(() => {
    fetchModel()
      .then((info: ModelInfo) => {
        setActive(info.model)
        if (info.available.length) setModels(info.available)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const handleSelect = useCallback(
    async (name: string) => {
      if (loading || name === active) return
      setError(null)
      setTarget(name)
      setLoading(true)
      try {
        const info = await selectModel(name)
        setActive(info.model)
        if (info.available.length) setModels(info.available)
      } catch (e) {
        setError((e as ApiError).message || 'Model load failed')
      } finally {
        setLoading(false)
        setTarget(null)
      }
    },
    [loading, active],
  )

  return (
    <div className="models-page">
      <div className="models-head">
        <h1>Models</h1>
        <p>Select the YOLO model used by /detect. The change loads and warms the new model before it becomes active.</p>
      </div>

      <div className="models-status">
        <span className="models-active-dot" aria-hidden="true" />
        <div>
          <span className="models-status-label">ACTIVE MODEL</span>
          <strong>{active || '…'}</strong>
        </div>
      </div>

      {error && <p className="camera-error">{error}</p>}

      <div className="models-grid">
        {models.length === 0 && <p className="panel-empty">No models available on the backend.</p>}
        {models.map((m) => {
          const isActive = m === active
          const isTarget = loading && target === m
          return (
            <div key={m} className={`model-card${isActive ? ' active' : ''}`}>
              <div className="model-card-top">
                <span className="model-card-name">{m}</span>
                {isActive ? (
                  <span className="model-badge active">ACTIVE</span>
                ) : isTarget ? (
                  <span className="model-badge loading">LOADING</span>
                ) : null}
              </div>
              <p className="model-card-meta">Ultralytics YOLO</p>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => handleSelect(m)}
                disabled={isActive || loading}
              >
                {isActive ? 'In use' : isTarget ? 'Loading…' : 'Use model'}
              </button>
            </div>
          )
        })}
      </div>

      {loading && target && <p className="camera-hint">Loading {target}… warm-up in progress.</p>}
    </div>
  )
}
