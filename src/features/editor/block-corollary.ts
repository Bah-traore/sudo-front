import { BadgeCheck } from 'lucide-react'
import { z } from 'zod'
import { block, field, richTextSchema } from './blockConfig'
export const corollaryBlock = block({ type: 'corollary', label: 'Corollaire', icon: BadgeCheck, color: 'blue', subjects: 'all', fields: [field('content', 'Contenu', 'richText', richTextSchema)], schema: z.object({ content: richTextSchema }), editorRenderer: 'richText', previewRenderer: 'richText' })
