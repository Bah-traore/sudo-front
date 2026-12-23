import { Lightbulb } from 'lucide-react'
import { z } from 'zod'
import { block, field, richTextSchema } from './blockConfig'
export const intuitionBlock = block({ type: 'intuition', label: 'Intuition', icon: Lightbulb, color: 'amber', subjects: 'all', fields: [field('content', 'Contenu', 'richText', richTextSchema)], schema: z.object({ content: richTextSchema }), editorRenderer: 'richText', previewRenderer: 'richText' })
