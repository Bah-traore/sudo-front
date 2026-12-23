export type DocumentContext = 'lesson' | 'exercise' | 'exam' | 'correction'

export type JsonPrimitive = string | number | boolean | null
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue }

export interface TiptapMark {
  type: string
  attrs?: Record<string, JsonValue>
}

export interface TiptapNode {
  type: string
  attrs?: Record<string, JsonValue>
  content?: TiptapNode[]
  marks?: TiptapMark[]
  text?: string
}

/** Canonical editor envelope for new React-authored pedagogical documents. */
export type PedagogicalDocumentV3 = Record<string, unknown> & {
  schema_version: 3
  format: 'gest-pedagogical-editor'
  context: DocumentContext
  title: string
  content: TiptapNode
  metadata: Record<string, JsonValue>
  blocks: Array<Record<string, JsonValue>>
}

/** The existing lesson JSON formats stay readable until their converter is validated. */
export type LegacyPedagogicalDocument = Record<string, unknown> & {
  schema_version: 1 | 2
  title?: string
  main_content?: string
  blocks: Array<Record<string, JsonValue>>
}

export type StoredPedagogicalDocument = PedagogicalDocumentV3 | LegacyPedagogicalDocument

export function createEmptyDocument(
  context: DocumentContext,
  title = '',
): PedagogicalDocumentV3 {
  return {
    schema_version: 3,
    format: 'gest-pedagogical-editor',
    context,
    title,
    content: { type: 'doc', content: [{ type: 'paragraph' }] },
    metadata: {},
    blocks: [],
  }
}

export function isPedagogicalDocumentV3(value: unknown): value is PedagogicalDocumentV3 {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const candidate = value as Record<string, unknown>
  const validContext = ['lesson', 'exercise', 'exam', 'correction'].includes(String(candidate.context))
  const content = candidate.content
  return candidate.schema_version === 3
    && candidate.format === 'gest-pedagogical-editor'
    && validContext
    && typeof candidate.title === 'string'
    && Boolean(content && typeof content === 'object' && !Array.isArray(content))
    && typeof (content as Record<string, unknown>).type === 'string'
    && Boolean(candidate.metadata && typeof candidate.metadata === 'object' && !Array.isArray(candidate.metadata))
}
