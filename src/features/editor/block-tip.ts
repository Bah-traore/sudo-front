import { Sparkles } from 'lucide-react'
import { z } from 'zod'
import { block, field, richTextSchema } from './blockConfig'
export const tipBlock = block({ type: 'tip', label: 'Astuce', icon: Sparkles, color: 'amber', subjects: 'all', fields: [field('content', 'Contenu', 'richText', richTextSchema)], schema: z.object({ content: richTextSchema }), editorRenderer: 'richText', previewRenderer: 'richText' })
