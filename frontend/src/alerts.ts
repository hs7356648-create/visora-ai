export type AlertLevel = 'info' | 'warn' | 'danger' | 'success'
export type AlertKind = 'zone' | 'count' | 'camera' | 'backend' | 'model' | 'system'

export interface AlertEvent {
  id: string
  time: number
  level: AlertLevel
  kind: AlertKind
  message: string
}

export interface AlertRule {
  id: string
  name: string
  enabled: boolean
  condition: string
}

export type AlertListener = (alerts: AlertEvent[]) => void

const MAX_ALERTS = 120
let alerts: AlertEvent[] = []
const listeners = new Set<AlertListener>()

function notify(): void {
  for (const fn of listeners) fn(alerts)
}

export function pushAlert(
  message: string,
  kind: AlertKind = 'system',
  level: AlertLevel = 'info',
): void {
  alerts = [
    { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, time: Date.now(), level, kind, message },
    ...alerts,
  ].slice(0, MAX_ALERTS)
  notify()
}

export function subscribeAlerts(fn: AlertListener): () => void {
  listeners.add(fn)
  fn(alerts)
  return () => {
    listeners.delete(fn)
  }
}

export function clearAlerts(): void {
  alerts = []
  notify()
}

export const DEFAULT_RULES: AlertRule[] = [
  { id: 'r1', name: 'Zone entry / exit', enabled: true, condition: 'Person entered / exited a monitored zone' },
  { id: 'r2', name: 'Line crossings', enabled: true, condition: 'Tracked object crosses the counting line' },
  { id: 'r3', name: 'Camera disconnected', enabled: true, condition: 'Live camera stream drops' },
  { id: 'r4', name: 'Backend unavailable', enabled: true, condition: 'Detect/health endpoint unreachable' },
  { id: 'r5', name: 'Model unavailable', enabled: true, condition: 'YOLO model not ready' },
]

export function defaultRules(): AlertRule[] {
  return DEFAULT_RULES.map((r) => ({ ...r }))
}
