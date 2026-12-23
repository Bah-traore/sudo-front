import type { JSONContent } from '@tiptap/core'
import type { PedagogicalBlockDefinition, PedagogicalFieldDefinition } from './blockTypes'
import { createPedagogicalBlockId } from './blockIdentity'

export type PedagogicalBlockFormValues = Record<string, unknown>

export interface BlockFormValidation {
  success: boolean
  data?: PedagogicalBlockFormValues
  errors: Record<string, string>
}

function initialFieldValue(field: PedagogicalFieldDefinition): unknown {
  switch (field.input) {
    case 'reference': return { type: 'lesson', id: '', label: '' }
    case 'items': return [{ type: 'text', value: '' }]
    case 'table': return { headers: ['', ''], rows: [['', '']] }
    case 'annotations': return [{ label: '', description: '' }]
    default: return ''
  }
}

export function initialPedagogicalBlockValues(
  definition: PedagogicalBlockDefinition,
  initial: PedagogicalBlockFormValues = {},
): PedagogicalBlockFormValues {
  return Object.fromEntries(definition.fields.map((field) => [
    field.name,
    Object.hasOwn(initial, field.name) ? initial[field.name] : initialFieldValue(field),
  ]))
}

export function validatePedagogicalBlockForm(
  definition: PedagogicalBlockDefinition,
  values: PedagogicalBlockFormValues,
): BlockFormValidation {
  const errors: Record<string, string> = {}
  let normalized = values
  for (const field of definition.fields) {
    const rawValue = values[field.name]
    const emptyReference = field.input === 'reference'
      && typeof rawValue === 'object'
      && rawValue !== null
      && !String((rawValue as { id?: unknown }).id || '').trim()
    if (field.optional && (rawValue === '' || rawValue === undefined || rawValue === null || emptyReference)) {
      const { [field.name]: _omitted, ...remaining } = normalized
      normalized = remaining
      continue
    }
    const parsed = field.schema.safeParse(rawValue)
    if (!parsed.success) {
      errors[field.name] = parsed.error.issues[0]?.message || 'Valeur invalide.'
    } else {
      normalized = { ...normalized, [field.name]: parsed.data }
    }
  }
  if (Object.keys(errors).length) return { success: false, errors }

  const full = definition.schema.safeParse(normalized)
  if (full.success) return { success: true, data: full.data as PedagogicalBlockFormValues, errors }

  // Table configurations describe the table object itself as the single field schema.
  if (definition.fields.length === 1 && definition.fields[0].input === 'table') {
    const table = definition.schema.safeParse(normalized[definition.fields[0].name])
    if (table.success) return { success: true, data: normalized, errors }
  }
  for (const issue of full.error.issues) {
    const key = String(issue.path[0] ?? '_form')
    errors[key] = issue.message
  }
  return { success: false, errors }
}


export function createStructuredBlock(
  definition: PedagogicalBlockDefinition,
  values: PedagogicalBlockFormValues,
  content: JSONContent[] = [{ type: 'paragraph' }],
): JSONContent | null {
  if (definition.legacy) return null
  const validated = validatePedagogicalBlockForm(definition, values)
  if (!validated.success || !validated.data) return null
  return {
    type: 'pedagogicalBlock',
    attrs: { id: createPedagogicalBlockId(), kind: definition.type, title: definition.label, fields: validated.data },
    content,
  }
}

export function updateStructuredBlock(
  existing: JSONContent,
  definition: PedagogicalBlockDefinition,
  values: PedagogicalBlockFormValues,
): JSONContent | null {
  if (definition.legacy || existing.type !== 'pedagogicalBlock' || existing.attrs?.kind !== definition.type) return null
  const validated = validatePedagogicalBlockForm(definition, values)
  if (!validated.success || !validated.data) return null
  return {
    ...existing,
    attrs: { ...existing.attrs, fields: validated.data },
    content: existing.content,
  }
}
