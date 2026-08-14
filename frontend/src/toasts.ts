import type { AlertKind, AlertLevel } from './alerts'

export interface Toast {
  id: string
  time: number
  kind: AlertKind
  level: AlertLevel
  message: string
}

export type ToastListener = (toasts: Toast[]) => void

const MAX_TOASTS = 5
const DEFAULT_TTL = 4500

let toasts: Toast[] = []
let nextId = 1
const listeners = new Set<ToastListener>()
const timers = new Map<string, ReturnType<typeof setTimeout>>()

function notify(): void {
  for (const fn of listeners) fn(toasts)
}

export function pushToast(
  message: string,
  kind: AlertKind = 'system',
  level: AlertLevel = 'info',
  ttlMs: number = DEFAULT_TTL,
): string {
  const id = `toast-${nextId++}`
  toasts = [
    { id, time: Date.now(), kind, level, message },
    ...toasts,
  ].slice(0, MAX_TOASTS)
  const timer = setTimeout(() => dismissToast(id), ttlMs)
  timers.set(id, timer)
  notify()
  return id
}

export function dismissToast(id: string): void {
  const timer = timers.get(id)
  if (timer !== undefined) {
    clearTimeout(timer)
    timers.delete(id)
  }
  toasts = toasts.filter((t) => t.id !== id)
  notify()
}

// Clear all transient toasts and cancel every pending timer. Used when a live
// session ends, so no stale notification survives into a new session or route.
export function clearToasts(): void {
  for (const timer of timers.values()) clearTimeout(timer)
  timers.clear()
  toasts = []
  notify()
}

export function subscribeToasts(fn: ToastListener): () => void {
  listeners.add(fn)
  fn(toasts)
  return () => {
    listeners.delete(fn)
  }
}
