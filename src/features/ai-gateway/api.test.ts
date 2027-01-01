import { afterEach, describe, expect, it, vi } from 'vitest'
import { gatewayAdminApi } from './api'

afterEach(() => vi.unstubAllGlobals())

describe('Gateway admin API placeholder', () => {
  it('reports unavailable without sending an HTTP request', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)

    const results = await Promise.all([
      gatewayAdminApi.readOverview(),
      gatewayAdminApi.readList('operations'),
      gatewayAdminApi.readDetail('operations', 'op-synthetic'),
    ])

    expect(results.map((result) => result.status)).toEqual(['unavailable', 'unavailable', 'unavailable'])
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})
