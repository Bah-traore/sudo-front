import { BookText } from 'lucide-react'
import { z } from 'zod'
import { block, field, richTextSchema, requiredText } from './blockConfig'
export const vocabularyBlock = block({ type: 'vocabulary', label: 'Vocabulaire', icon: BookText, color: 'purple', subjects: 'all', fields: [field('term', 'Terme', 'text', requiredText), field('definition', 'Définition', 'richText', richTextSchema)], schema: z.object({ term: requiredText, definition: richTextSchema }), editorRenderer: 'fields', previewRenderer: 'fields' })
