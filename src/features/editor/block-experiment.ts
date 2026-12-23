import { FlaskConical } from 'lucide-react'
import { z } from 'zod'
import { block, field, richTextSchema } from './blockConfig'
export const experimentBlock = block({ type: 'experiment', label: 'Expérience', icon: FlaskConical, color: 'amber', subjects: ['physique-chimie'], fields: [field('materials', 'Matériel', 'richText', richTextSchema), field('protocol', 'Protocole', 'richText', richTextSchema), field('observation', 'Observation', 'richText', richTextSchema)], schema: z.object({ materials: richTextSchema, protocol: richTextSchema, observation: richTextSchema }), editorRenderer: 'fields', previewRenderer: 'fields' })
