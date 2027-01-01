import { describe, expect, it } from 'vitest'
import { gatewaySectionHref, parseGatewayRoute } from './routes'

describe('Gest AI Gateway routes', () => {
  it('maps the base route to overview', () => {
    expect(parseGatewayRoute('#/ai-gateway')).toEqual({ section: 'overview' })
    expect(parseGatewayRoute('#/ai-gateway/overview')).toEqual({ section: 'overview' })
  })

  it('parses distinct sections and allowed details', () => {
    expect(parseGatewayRoute('#/ai-gateway/ledger')?.section).toBe('ledger')
    expect(parseGatewayRoute('#/ai-gateway/operations/op-123')).toEqual({ section: 'operations', detailId: 'op-123' })
    expect(gatewaySectionHref('tasks')).toBe('#/ai-gateway/tasks')
  })

  it('marks unknown or unsupported detail routes invalid', () => {
    expect(parseGatewayRoute('#/ai-gateway/missing')?.invalid).toBe(true)
    expect(parseGatewayRoute('#/ai-gateway/toString')?.invalid).toBe(true)
    expect(parseGatewayRoute('#/ai-gateway/operations/a%2Fb')?.invalid).toBe(true)
    expect(parseGatewayRoute('#/ai-gateway/ledger/entry-1')?.invalid).toBe(true)
  })

  it('does not capture unrelated application routes', () => {
    expect(parseGatewayRoute('#/dashboard')).toBeNull()
    expect(parseGatewayRoute('#/ai-gateway-extra')).toBeNull()
  })
})
