import type { FpsPreference } from './useDetectionLoop'

export type Source = 'pc' | 'phone' | 'image'

const SOURCES: { value: Source; label: string; hint: string }[] = [
  { value: 'phone', label: 'Phone Camera', hint: 'Stream from your phone over WebRTC' },
  { value: 'pc', label: 'PC Camera', hint: 'Detect from your webcam' },
  { value: 'image', label: 'Image', hint: 'Upload a still image' },
]

const FPS_OPTIONS: { value: FpsPreference; label: string; hint: string }[] = [
  { value: 'low', label: 'Low', hint: '~2 FPS, lowest CPU load' },
  { value: 'balanced', label: 'Balanced', hint: '~3 FPS, good balance' },
  { value: 'high', label: 'High', hint: '~5 FPS, heavier CPU load' },
]

const RES_OPTIONS: { value: number; label: string }[] = [
  { value: 640, label: '640p' },
  { value: 1280, label: '720p' },
  { value: 1920, label: '1080p' },
]

interface ControlPanelProps {
  source: Source
  onSource: (s: Source) => void
  fpsPref: FpsPreference
  onFpsPref: (p: FpsPreference) => void
  maxWidth: number
  onMaxWidth: (w: number) => void
  confidence: number
  onConfidence: (v: number) => void
  nms: number
  onNms: (v: number) => void
  models: string[]
  activeModel: string
  modelLoading: boolean
  modelTarget: string | null
  modelError: string | null
  onSelectModel: (name: string) => void
  running: boolean
  starting: boolean
  onStart: () => void
  onStop: () => void
  onCapture: () => void
  onFullscreen: () => void
  captureDisabled: boolean
}

export function ControlPanel({
  source,
  onSource,
  fpsPref,
  onFpsPref,
  maxWidth,
  onMaxWidth,
  confidence,
  onConfidence,
  nms,
  onNms,
  models,
  activeModel,
  modelLoading,
  modelTarget,
  modelError,
  onSelectModel,
  running,
  starting,
  onStart,
  onStop,
  onCapture,
  onFullscreen,
  captureDisabled,
}: ControlPanelProps) {
  const isLive = source === 'pc' || source === 'phone'

  return (
    <div className="panel control-panel">
      <div className="panel-header">
        <h3>Controls</h3>
      </div>

      <Section title="Source">
        <Field label="Camera Source" hint="Choose the detection input source">
          <div className="segmented" role="radiogroup" aria-label="Camera source">
            {SOURCES.map((s) => (
              <button
                key={s.value}
                type="button"
                role="radio"
                aria-checked={source === s.value}
                className={`seg-btn ${source === s.value ? 'active' : ''}`}
                onClick={() => onSource(s.value)}
                title={s.hint}
              >
                {s.label}
              </button>
            ))}
          </div>
        </Field>
      </Section>

      {isLive && (
        <Section title="Camera">
          <div className="control-actions">
            {running ? (
              <button className="btn btn-danger btn-block" onClick={onStop}>
                Stop Camera
              </button>
            ) : (
              <button
                className="btn btn-primary btn-block"
                onClick={onStart}
                disabled={starting}
              >
                {starting ? 'Starting\u2026' : 'Start Camera'}
              </button>
            )}
          </div>
          <div className="control-actions">
            <button
              className="btn btn-ghost"
              onClick={onCapture}
              disabled={captureDisabled}
              title="Capture the current detection frame"
            >
              Capture
            </button>
            <button
              className="btn btn-ghost"
              onClick={onFullscreen}
              disabled={!running}
              title="Toggle fullscreen view"
            >
              Fullscreen
            </button>
          </div>
        </Section>
      )}

      {isLive && (
        <Section title="Performance">
          <div className="control-row">
            <Field label="Resolution" hint="Camera capture resolution">
              <select
                className="control-select"
                value={maxWidth}
                onChange={(e) => onMaxWidth(Number(e.target.value))}
                disabled={running}
              >
                {RES_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Detection FPS" hint="How often frames are sent to YOLO">
              <select
                className="control-select"
                value={fpsPref}
                onChange={(e) => onFpsPref(e.target.value as FpsPreference)}
              >
                {FPS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value} title={o.hint}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </Section>
      )}

      <Section title="Detection">
        <Field label="Confidence Threshold" hint="Minimum confidence required for YOLO to report a detection.">
          <input
            type="range"
            className="control-range"
            min={0.05}
            max={0.95}
            step={0.05}
            value={confidence}
            onChange={(e) => onConfidence(Number(e.target.value))}
            aria-label="Confidence threshold"
          />
          <RangeNote value={confidence.toFixed(2)} />
        </Field>

        <Field label="NMS Threshold" hint="Controls how much overlapping YOLO bounding boxes are suppressed. Lower values remove overlapping boxes more aggressively.">
          <input
            type="range"
            className="control-range"
            min={0.05}
            max={0.95}
            step={0.05}
            value={nms}
            onChange={(e) => onNms(Number(e.target.value))}
            aria-label="NMS threshold"
          />
          <RangeNote value={nms.toFixed(2)} />
        </Field>

        <Field label="YOLO Model" hint="Select the YOLO model used by /detect. The change loads and warms the new model before it becomes active.">
          <select
            className="control-select"
            value={modelLoading && modelTarget ? modelTarget : activeModel}
            disabled={modelLoading || !models.length}
            onChange={(e) => onSelectModel(e.target.value)}
          >
            {!models.length && <option value="">yolo11n</option>}
            {models.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <ModelStatusNote
            loading={modelLoading}
            target={modelTarget}
            error={modelError}
            active={activeModel}
          />
        </Field>
      </Section>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="cp-section">
      <h4 className="cp-section-title">{title}</h4>
      {children}
    </div>
  )
}

function Field({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <div className="control-field">
      <span className="control-label">
        {label}
        {hint && (
          <span className="tooltip" role="tooltip" title={hint}>
            &#9432;
          </span>
        )}
      </span>
      {children}
    </div>
  )
}

function RangeNote({ value }: { value: string }) {
  return <span className="range-note">{value}</span>
}

function ModelStatusNote({
  loading,
  target,
  error,
  active,
}: {
  loading: boolean
  target: string | null
  error: string | null
  active: string
}) {
  const text = loading
    ? `Loading ${target ?? 'model'}...`
    : error
      ? `Model load failed - ${active || 'current'} remains active`
      : `${active || 'model'} Ready`
  const tone = loading ? 'loading' : error ? 'error' : 'ok'
  return <p className={`field-note model-status model-status-${tone}`}>{text}</p>
}
