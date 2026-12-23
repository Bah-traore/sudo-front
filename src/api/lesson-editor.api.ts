import { getJSON, postJSON } from './client'
import type { PedagogicalDocumentV3, StoredPedagogicalDocument } from '../features/editor/types/document'

export interface LessonDocumentResponse {
  success: boolean
  id: number
  title: string
  main_content: string
  content_json: StoredPedagogicalDocument
  lesson_metadata?: LessonMetadata
  expected_lesson_metadata?: LessonMetadata
  expected_document_generation: number
  expected_document_revision: string
  expected_source_tuple_fingerprint: string
  expected_lesson_title: string
}

export interface LessonMetadata {
  description: string
  resume: string
  prerequis: string
  duree_minutes: number
  premium_requis: boolean
}

export interface LessonDocumentPreconditions {
  expected_document_generation: number
  expected_document_revision: string
  expected_source_tuple_fingerprint: string
  expected_lesson_title: string
}

export function getLessonDocument(lessonId: string) {
  const path = `/superadmin/apprentissage/lecons/${encodeURIComponent(lessonId)}/react-editor/document/`
  return getJSON<LessonDocumentResponse>(path)
}

export function saveLessonDocument(
  lessonId: string,
  document: PedagogicalDocumentV3,
  preconditions: LessonDocumentPreconditions,
  metadata?: { value: LessonMetadata; expected: LessonMetadata },
) {
  const path = `/superadmin/apprentissage/lecons/${encodeURIComponent(lessonId)}/react-editor/document/`
  return postJSON<LessonDocumentResponse>(path, {
    document,
    ...preconditions,
    ...(metadata ? {
      metadata: metadata.value,
      expected_lesson_metadata: metadata.expected,
    } : {}),
  })
}
