import { ShieldAlert } from 'lucide-react'
import { z } from 'zod'
import { block, field, richTextSchema, requiredText } from './blockConfig'
export const counterexampleBlock = block({ type: 'counterexample', label: 'Contre-exemple', icon: ShieldAlert, color: 'red', subjects: 'all', fields: [field('rule_targeted', 'Règle visée', 'text', requiredText), field('counterexample', 'Contre-exemple', 'richText', richTextSchema), field('explanation', 'Explication', 'richText', richTextSchema)], schema: z.object({ rule_targeted: requiredText, counterexample: richTextSchema, explanation: richTextSchema }), editorRenderer: 'fields', previewRenderer: 'fields' })
