import type { GatewayAnalyticsPoint } from './types'

export type GatewayNumericPointKey = Exclude<keyof GatewayAnalyticsPoint, 'label'>

export function sumGatewayPointField(
  points: readonly GatewayAnalyticsPoint[],
  field: GatewayNumericPointKey,
) {
  return points.reduce((total, point) => total + point[field], 0)
}

export function averageGatewayPointField(
  points: readonly GatewayAnalyticsPoint[],
  field: GatewayNumericPointKey,
) {
  if (points.length === 0) return 0
  return sumGatewayPointField(points, field) / points.length
}

export function computeGatewaySuccessRate(operations: number, errors: number) {
  if (!Number.isFinite(operations) || operations <= 0) return 0
  const safeErrors = Number.isFinite(errors) ? Math.max(0, errors) : 0
  const rate = ((operations - safeErrors) / operations) * 100
  return Math.min(100, Math.max(0, rate))
}

export function formatGatewayInteger(value: number) {
  if (!Number.isFinite(value)) return '—'
  return Math.round(value).toLocaleString('fr-FR')
}

export function formatGatewayCompact(value: number) {
  if (!Number.isFinite(value)) return '—'
  const absolute = Math.abs(value)
  if (absolute >= 1_000_000) {
    return (value / 1_000_000).toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + ' M'
  }
  if (absolute >= 1_000) {
    return (value / 1_000).toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + ' k'
  }
  return Math.round(value).toLocaleString('fr-FR')
}

export function formatGatewayPercent(value: number, digits = 1) {
  if (!Number.isFinite(value)) return '—'
  return value.toLocaleString('fr-FR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }) + ' %'
}

export function formatGatewayDelta(deltaPct: number) {
  if (!Number.isFinite(deltaPct)) return '—'
  const sign = deltaPct > 0 ? '+' : deltaPct < 0 ? '−' : ''
  const absolute = Math.abs(deltaPct).toLocaleString('fr-FR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })
  return `${sign}${absolute} %`
}

export function formatGatewayLatency(milliseconds: number) {
  if (!Number.isFinite(milliseconds)) return '—'
  if (Math.abs(milliseconds) >= 1000) {
    return (milliseconds / 1000).toLocaleString('fr-FR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }) + ' s'
  }
  return Math.max(0, Math.round(milliseconds)).toLocaleString('fr-FR') + ' ms'
}

export function formatGatewayCost(value: number, currency = 'USD') {
  if (!Number.isFinite(value)) return '—'
  const amount = value.toLocaleString('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return `${amount} ${currency}`
}

export function gatewayDeltaTone(deltaPct: number, positiveIsGood = true) {
  if (!Number.isFinite(deltaPct) || deltaPct === 0) return 'neutral' as const
  const isIncrease = deltaPct > 0
  return isIncrease === positiveIsGood ? 'good' as const : 'bad' as const
}
