export type AlertType = 'zoneEntry' | 'zoneExit' | 'lineCrossing' | 'backend' | 'model'

export type AlertConfig = Record<AlertType, boolean>

export const DEFAULT_ALERT_CONFIG: AlertConfig = {
  zoneEntry: true,
  zoneExit: true,
  lineCrossing: true,
  backend: true,
  model: true,
}

export function isAlertEnabled(config: AlertConfig, type: AlertType): boolean {
  return config[type]
}
