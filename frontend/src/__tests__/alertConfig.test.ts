import { describe, expect, it } from 'vitest'
import {
  DEFAULT_ALERT_CONFIG,
  isAlertEnabled,
  type AlertConfig,
} from '../alertConfig'

describe('alertConfig', () => {
  it('defaults to all rules enabled', () => {
    for (const key of Object.keys(DEFAULT_ALERT_CONFIG) as (keyof AlertConfig)[]) {
      expect(DEFAULT_ALERT_CONFIG[key]).toBe(true)
    }
  })

  it('reports an enabled rule', () => {
    expect(isAlertEnabled(DEFAULT_ALERT_CONFIG, 'lineCrossing')).toBe(true)
  })

  it('reports a disabled rule', () => {
    const config: AlertConfig = { ...DEFAULT_ALERT_CONFIG, zoneEntry: false }
    expect(isAlertEnabled(config, 'zoneEntry')).toBe(false)
    expect(isAlertEnabled(config, 'zoneExit')).toBe(true)
  })
})
