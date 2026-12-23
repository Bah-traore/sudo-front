import { Languages } from 'lucide-react'
import { z } from 'zod'
import { block, field, richTextSchema, requiredText } from './blockConfig'
export const languageRuleBlock = block({ type: 'language_rule', label: 'Règle', icon: Languages, color: 'blue', subjects: ['langues'], fields: [field('name', 'Nom de la règle', 'text', requiredText), field('content', 'Règle', 'richText', richTextSchema)], schema: z.object({ name: requiredText, content: richTextSchema }), editorRenderer: 'fields', previewRenderer: 'fields' })
