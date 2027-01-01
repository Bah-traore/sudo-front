import { describe, expect, it } from 'vitest'
import {
  computeGatewaySuccessRate,
  formatGatewayCompact,
  formatGatewayCost,
  formatGatewayDelta,
  formatGatewayLatency,
  formatGatewayPercent,
  gatewayDeltaTone,
} from './analytics'
import { DEMO_ANALYTICS, DEMO_ANALYTICS_PERIODS } from './demo-data'

describe('Gateway analytics formatting', () => {
  it('formats numbers, deltas and units for the French dashboard', () => {
    expect(formatGatewayCompact(5430)).toBe('5,43 k')
    expect(formatGatewayCompact(950)).toBe('950')
    expect(formatGatewayPercent(99.62)).toBe('99,6 %')
    expect(formatGatewayDelta(18.4)).toBe('+18,4 %')
    expect(formatGatewayDelta(-42.3)).toBe('−42,3 %')
    expect(formatGatewayDelta(0)).toBe('0,0 %')
    expect(formatGatewayLatency(743)).toBe('743 ms')
    expect(formatGatewayLatency(1240)).toBe('1,24 s')
    expect(formatGatewayCost(374.5)).toBe('374,50 USD')
  })

  it('colours deltas according to what is good for the metric', () => {
    expect(gatewayDeltaTone(12, true)).toBe('good')
    expect(gatewayDeltaTone(-12, true)).toBe('bad')
    expect(gatewayDeltaTone(-12, false)).toBe('good')
    expect(gatewayDeltaTone(12, false)).toBe('bad')
    expect(gatewayDeltaTone(0, true)).toBe('neutral')
  })

  it('never invents a success rate without operations', () => {
    expect(computeGatewaySuccessRate(0, 0)).toBe(0)
    expect(computeGatewaySuccessRate(4000, 15)).toBeCloseTo(99.625, 2)
  })
})

describe('Gateway demo analytics datasets', () => {
  it('expose every period with consistent totals and breakdowns', () => {
    expect(DEMO_ANALYTICS_PERIODS.map((item) => item.key)).toEqual(['24h', '7d', '30d'])

    for (const { key } of DEMO_ANALYTICS_PERIODS) {
      const dataset = DEMO_ANALYTICS[key]
      expect(dataset.key).toBe(key)
      expect(dataset.points.length).toBeGreaterThanOrEqual(7)
      expect(dataset.requests).toBe(dataset.points.reduce((total, point) => total + point.requests, 0))
      expect(dataset.operations).toBe(dataset.points.reduce((total, point) => total + point.operations, 0))
      expect(dataset.errors).toBe(dataset.points.reduce((total, point) => total + point.errors, 0))
      expect(dataset.successRate).toBeGreaterThan(95)
      expect(dataset.successRate).toBeLessThanOrEqual(100)
      expect(dataset.providerShares.reduce((total, provider) => total + provider.share, 0)).toBe(100)
      expect(dataset.operationStatuses.reduce((total, status) => total + status.value, 0)).toBe(dataset.operations)
      expect(dataset.tasks.reduce((total, task) => total + task.operations, 0)).toBeGreaterThan(0)
      expect(dataset.latencyP90).toBeGreaterThan(0)
      expect(dataset.cost).toBeGreaterThan(0)
    }
  })

  it('varies the demo period figures so the period switch is meaningful', () => {
    expect(DEMO_ANALYTICS['30d'].requests).toBeGreaterThan(DEMO_ANALYTICS['7d'].requests)
    expect(DEMO_ANALYTICS['7d'].requests).toBeGreaterThan(DEMO_ANALYTICS['24h'].requests)
  })
})
