export type StatusTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger'

interface StatusPillProps {
  label: string
  tone?: StatusTone
  pulse?: boolean
}

export function StatusPill({ label, tone = 'neutral', pulse = false }: StatusPillProps) {
  return (
    <span className={`status-pill status-${tone}${pulse ? ' status-pulse' : ''}`}>
      <span className="status-dot" aria-hidden="true" />
      <span>{label}</span>
    </span>
  )
}
