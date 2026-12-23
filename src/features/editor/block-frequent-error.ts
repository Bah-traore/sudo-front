import { CircleX } from 'lucide-react'
import { z } from 'zod'
import { block, field, optionalText, richTextSchema } from './blockConfig'
export const frequentErrorBlock = block({ type: 'frequent_error', label: 'Erreur fréquente', icon: CircleX, color: 'red', subjects: 'all', fields: [field('faux', 'Faux', 'richText', richTextSchema), field('juste', 'Juste', 'richText', richTextSchema), field('explication', 'Explication (facultatif)', 'richText', optionalText, true)], schema: z.object({ faux: richTextSchema, juste: richTextSchema, explication: optionalText }), editorRenderer: 'fields', previewRenderer: 'fields' })
