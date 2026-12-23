import { RotateCcw } from 'lucide-react'
import { z } from 'zod'
import { block, field, referenceSchema, richTextSchema } from './blockConfig'
export const reminderBlock = block({ type: 'reminder', label: 'Rappel', icon: RotateCcw, color: 'teal', subjects: 'all', fields: [field('content', 'Contenu', 'richText', richTextSchema), field('link', 'Référence (facultatif)', 'reference', referenceSchema, true)], schema: z.object({ content: richTextSchema, link: referenceSchema.optional() }), editorRenderer: 'richText', previewRenderer: 'richText' })
