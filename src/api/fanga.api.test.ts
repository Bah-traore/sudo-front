import { afterEach, describe, expect, it, vi } from 'vitest'
import { getFangaSources } from './fanga.api'

function jsonResponse(payload: unknown) {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

afterEach(() => vi.unstubAllGlobals())

describe('Fanga source batch API', () => {
  it('sends all resource references in one grouped request', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ csrf_token: 'csrf-value' }))
      .mockResolvedValueOnce(jsonResponse({ sources: { 'lecon:12': null, 'video:21': null, 'video_legacy:22': null } }))
    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('window', { location: { origin: 'http://localhost' }, dispatchEvent: vi.fn() })

    const resources = [
      { type: 'lecon' as const, id: 12 },
      { type: 'video' as const, id: 21 },
      { type: 'video_legacy' as const, id: 22 },
    ]
    const result = await getFangaSources(resources)

    expect(fetchMock).toHaveBeenCalledTimes(2)
    const [url, options] = fetchMock.mock.calls[1] as [string, RequestInit]
    expect(url).toBe('/superadmin/apprentissage/api/fanga/sources/')
    expect(options.method).toBe('POST')
    expect(options.headers).toMatchObject({ 'X-CSRFToken': 'csrf-value' })
    expect(String(options.body)).toContain('resources=%5B%7B%22type%22%3A%22lecon%22')
    expect(Object.keys(result.sources)).toEqual(['lecon:12', 'video:21', 'video_legacy:22'])
  })

  it('chunks a large tree batch below the server request limit', async () => {
    vi.resetModules()
    const { getFangaSources: getGroupedSources } = await import('./fanga.api')
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ csrf_token: 'csrf-value' }))
      .mockResolvedValueOnce(jsonResponse({ sources: { 'lecon:1': null } }))
      .mockResolvedValueOnce(jsonResponse({ sources: { 'lecon:201': null } }))
    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('window', { location: { origin: 'http://localhost' }, dispatchEvent: vi.fn() })

    const result = await getGroupedSources(Array.from({ length: 201 }, (_, index) => ({
      type: 'lecon' as const,
      id: index + 1,
    })))

    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(Object.keys(result.sources)).toEqual(['lecon:1', 'lecon:201'])
  })
})
