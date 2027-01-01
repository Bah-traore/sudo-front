import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { GatewayReadStatePanel } from './GatewayConsolePage'
import { formatGatewayCell, gatewayMetricDisplay } from '../presentation'

describe('Gateway console safe states', () => {
  it('keeps unavailable separate from a real zero value', () => {
    expect(gatewayMetricDisplay(undefined)).toBe('Non fourni')
    expect(gatewayMetricDisplay({ kind: 'count', value: 0 })).toBe('0')
  })

  it('does not render a secret value even if a malformed response provides one', () => {
    expect(formatGatewayCell('secretAvailable', 'sensitive-value')).toBe('Non vérifié')
    expect(formatGatewayCell('secretAvailable', true)).toBe('Référence disponible')
  })

  it('renders backend unavailable without a retry action', () => {
    const html = renderToStaticMarkup(<GatewayReadStatePanel state={{ status: 'unavailable' }} />)
    expect(html).toContain('Backend indisponible')
    expect(html).toContain('Aucune donnée n’a été chargée')
    expect(html).not.toContain('Réessayer')
    expect(html).not.toContain('sensitive-value')
  })

  it('renders forbidden as an accessible error state', () => {
    const html = renderToStaticMarkup(<GatewayReadStatePanel state={{ status: 'forbidden' }} />)
    expect(html).toContain('role="alert"')
    expect(html).toContain('Accès refusé')
  })
})
