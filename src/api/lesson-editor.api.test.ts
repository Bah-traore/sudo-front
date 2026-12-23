import { afterEach, describe, expect, it, vi } from 'vitest'
import { saveLessonDocument, type LessonDocumentPreconditions } from './lesson-editor.api'
import type { PedagogicalDocumentV3 } from '../features/editor/types/document'

const preconditions: LessonDocumentPreconditions = {
  expected_document_generation: 7,
  expected_document_revision: `ldoc1-${'a'.repeat(64)}`,
  expected_source_tuple_fingerprint: `lsrc1-${'b'.repeat(64)}`,
  expected_lesson_title: 'Titre chargé',
}

const document = {
  schema_version: 3,
  format: 'gest-pedagogical-editor',
  context: 'lesson',
  title: 'Leçon',
  content: { type: 'doc', content: [] },
  metadata: {},
  blocks: [],
} as unknown as PedagogicalDocumentV3

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

afterEach(() => vi.unstubAllGlobals())

describe('React lesson document API', () => {
  it('sends the exact server-issued preconditions with the document', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ csrf_token: 'csrf-value' }))
      .mockResolvedValueOnce(jsonResponse({ success: true }))
    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('window', { location: { origin: 'http://localhost' }, dispatchEvent: vi.fn() })

    await saveLessonDocument('42', document, preconditions)

    expect(fetchMock).toHaveBeenCalledTimes(2)
    const [url, options] = fetchMock.mock.calls[1] as [string, RequestInit]
    expect(url).toBe('/superadmin/apprentissage/lecons/42/react-editor/document/')
    expect(options.method).toBe('POST')
    expect(options.headers).toMatchObject({ 'X-CSRFToken': 'csrf-value' })
    expect(JSON.parse(String(options.body))).toEqual({ document, ...preconditions })
  })

  it('preserves a structured server conflict code', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse({
      success: false,
      error: { code: 'source_tuple_stale', message: 'Une version plus récente existe.' },
    }, 409))
    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('window', { location: { origin: 'http://localhost' }, dispatchEvent: vi.fn() })

    await expect(saveLessonDocument('42', document, preconditions)).rejects.toMatchObject({
      name: 'ApiError',
      status: 409,
      code: 'source_tuple_stale',
    })
  })
})
