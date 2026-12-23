import { describe, expect, it } from 'vitest'
import { canApplyDocumentResponse, isDocumentConflictCode, SerialSaveQueue } from './saveCoordination'

describe('lesson document save coordination', () => {
  it('serializes manual and automatic save operations through one queue', async () => {
    const queue = new SerialSaveQueue()
    const order: string[] = []
    let releaseFirst: (() => void) | undefined
    const firstGate = new Promise<void>((resolve) => { releaseFirst = resolve })

    const first = queue.run(async () => {
      order.push('first-start')
      await firstGate
      order.push('first-end')
    })
    const second = queue.run(async () => { order.push('second-start') })

    await Promise.resolve()
    expect(order).toEqual(['first-start'])
    releaseFirst?.()
    await Promise.all([first, second])
    expect(order).toEqual(['first-start', 'first-end', 'second-start'])
  })

  it('rejects adopting a response after changing lessons or local content', () => {
    expect(canApplyDocumentResponse('lesson-1', 'lesson-1', 4, 4)).toBe(true)
    expect(canApplyDocumentResponse('lesson-2', 'lesson-1', 4, 4)).toBe(false)
    expect(canApplyDocumentResponse('lesson-1', 'lesson-1', 5, 4)).toBe(false)
  })

  it('identifies document and title concurrency conflicts', () => {
    expect(isDocumentConflictCode('generation_stale')).toBe(true)
    expect(isDocumentConflictCode('revision_stale')).toBe(true)
    expect(isDocumentConflictCode('source_tuple_stale')).toBe(true)
    expect(isDocumentConflictCode('lesson_title_stale')).toBe(true)
    expect(isDocumentConflictCode('invalid_document')).toBe(false)
  })
})
