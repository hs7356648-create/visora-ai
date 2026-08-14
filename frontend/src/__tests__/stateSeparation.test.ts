import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearAlerts, pushAlert, subscribeAlerts } from '../alerts'
import { clearToasts, dismissToast, pushToast, subscribeToasts } from '../toasts'

// The two stores must be fully independent: live toasts are transient, while
// historical alerts persist for Results.
describe('transient toasts vs historical alerts separation', () => {
  beforeEach(() => {
    clearToasts()
    clearAlerts()
  })
  afterEach(() => {
    clearToasts()
    clearAlerts()
    vi.useRealTimers()
  })

  it('pushToast creates a live toast and clearToasts empties it', () => {
    const seen: string[] = []
    subscribeToasts((t) => {
      seen.length = 0
      seen.push(...t.map((x) => x.message))
    })
    pushToast('person #66 crossed OUT')
    expect(seen).toContain('person #66 crossed OUT')
    clearToasts()
    expect(seen).toHaveLength(0)
  })

  it('End Session (clearToasts) does NOT clear historical alerts', () => {
    const alertSeen: string[] = []
    subscribeAlerts((a) => {
      alertSeen.length = 0
      alertSeen.push(...a.map((x) => x.message))
    })
    pushAlert('person #66 crossed IN', 'count', 'info')
    pushToast('person #66 crossed OUT', 'count', 'info')

    clearToasts() // session ends

    expect(alertSeen).toContain('person #66 crossed IN')
  })

  it('dismissToast removes only a toast, leaving historical events intact', () => {
    pushAlert('person #66 crossed IN', 'count', 'info')
    const toastId = pushToast('person #66 crossed OUT', 'count', 'info')

    let toasts = 1
    subscribeToasts((t) => (toasts = t.length))
    dismissToast(toastId)
    expect(toasts).toBe(0)

    let alerts = 0
    subscribeAlerts((a) => (alerts = a.length))
    expect(alerts).toBe(1)
  })

  it('a new session starts with empty transient notification state (no replay)', () => {
    pushToast('old event from session A')
    clearToasts()
    const fresh: string[] = []
    subscribeToasts((t) => fresh.push(...t.map((x) => x.message)))
    expect(fresh).toHaveLength(0)
  })

  it('a toast auto-expires after its TTL', () => {
    vi.useFakeTimers()
    pushToast('transient', 'system', 'info', 50)
    let count = 0
    subscribeToasts((t) => (count = t.length))
    expect(count).toBe(1)
    vi.advanceTimersByTime(60)
    expect(count).toBe(0)
  })
})
