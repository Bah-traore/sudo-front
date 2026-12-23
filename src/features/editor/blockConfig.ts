import { z } from 'zod'
import type { PedagogicalBlockDefinition, PedagogicalBlockType, PedagogicalFieldDefinition } from './blockTypes'

export const requiredText = z.string().trim().min(1, 'Ce champ est obligatoire.')
export const optionalText = z.string().trim().optional()
export const richTextSchema = z.string().trim().min(1, 'Saisis un contenu.')
export const resourceIdSchema = z.union([
  z.number().int().positive('La ressource est invalide.'),
  z.string().trim().min(1, 'La ressource est obligatoire.'),
])
export const referenceSchema = z.object({
  type: z.enum(['lesson', 'block'], { error: 'Choisis une référence valide.' }),
  id: z.string().trim().min(1, 'La référence est obligatoire.'),
  label: optionalText,
})
export const formulaItemSchema = z.object({
  type: z.enum(['text', 'formula']),
  value: z.string().trim().min(1, 'Saisis un texte ou une formule.'),
})

export function field(
  name: string,
  label: string,
  input: PedagogicalFieldDefinition['input'],
  schema: PedagogicalFieldDefinition['schema'],
  optional = false,
): PedagogicalFieldDefinition {
  return { name, label, input, schema, optional }
}

export function block(config: PedagogicalBlockDefinition): PedagogicalBlockDefinition {
  return config
}

export function legacyBlock(
  type: PedagogicalBlockType,
  label: string,
  icon: PedagogicalBlockDefinition['icon'],
  color: PedagogicalBlockDefinition['color'],
) {
  return block({
    type,
    label,
    icon,
    color,
    subjects: 'all',
    fields: [field('content', 'Contenu', 'richText', richTextSchema)],
    schema: z.object({ content: richTextSchema }),
    editorRenderer: 'richText',
    previewRenderer: 'richText',
    legacy: true,
  })
}
