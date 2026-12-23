import type { LucideIcon } from 'lucide-react'
import type { ZodType } from 'zod'

export type PedagogicalSubject =
  | 'mathematiques'
  | 'histoire-geographie'
  | 'physique-chimie'
  | 'svt'
  | 'langues'

export type PedagogicalBlockType =
  | 'definition' | 'property' | 'theorem' | 'proof' | 'step' | 'example' | 'method' | 'note' | 'warning' | 'application'
  | 'frequent_error' | 'intuition' | 'reminder' | 'takeaway' | 'tip' | 'counterexample' | 'figure'
  | 'structured_table' | 'vocabulary' | 'flash_question' | 'corollary' | 'formula'
  | 'historical_marker' | 'map' | 'source_document' | 'law' | 'unit' | 'experiment' | 'annotated_diagram'
  | 'language_rule' | 'example_sentence' | 'conjugation_table'

export type PedagogicalBlockColor = 'green' | 'blue' | 'amber' | 'red' | 'purple' | 'teal' | 'slate'
export type PedagogicalFieldInput = 'text' | 'richText' | 'resource' | 'reference' | 'items' | 'table' | 'annotations'
export type PedagogicalRenderer = 'richText' | 'fields' | 'resource' | 'table' | 'question' | 'formula' | 'document'

export interface PedagogicalFieldDefinition {
  name: string
  label: string
  input: PedagogicalFieldInput
  optional: boolean
  schema: ZodType
}

export interface PedagogicalBlockDefinition {
  type: PedagogicalBlockType
  label: string
  icon: LucideIcon
  color: PedagogicalBlockColor
  subjects: 'all' | readonly PedagogicalSubject[]
  fields: readonly PedagogicalFieldDefinition[]
  schema: ZodType
  editorRenderer: PedagogicalRenderer
  previewRenderer: PedagogicalRenderer
  legacy?: boolean
}
