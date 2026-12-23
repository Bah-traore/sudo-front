export class SerialSaveQueue {
  private tail: Promise<void> = Promise.resolve()

  run<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.tail.then(operation, operation)
    this.tail = result.then(() => undefined, () => undefined)
    return result
  }
}

export function canApplyDocumentResponse(
  activeLessonId: string,
  requestLessonId: string,
  currentLocalVersion: number,
  requestLocalVersion: number,
) {
  return activeLessonId === requestLessonId && currentLocalVersion === requestLocalVersion
}

export function isDocumentConflictCode(code: string | undefined) {
  return code === 'generation_stale'
    || code === 'revision_stale'
    || code === 'source_tuple_stale'
    || code === 'lesson_title_stale'
}
