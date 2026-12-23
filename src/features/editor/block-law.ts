import { Scale } from 'lucide-react'
import { z } from 'zod'
import { block, field, richTextSchema, requiredText } from './blockConfig'
export const lawBlock = block({ type: 'law', label: 'Loi', icon: Scale, color: 'blue', subjects: ['physique-chimie'], fields: [field('name', 'Nom de la loi', 'text', requiredText), field('content', 'Énoncé et formule', 'richText', richTextSchema)], schema: z.object({ name: requiredText, content: richTextSchema }), editorRenderer: 'fields', previewRenderer: 'fields' })
