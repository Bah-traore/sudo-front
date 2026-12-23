import { MessageSquareText } from 'lucide-react'
import { z } from 'zod'
import { block, field, richTextSchema, requiredText } from './blockConfig'
export const exampleSentenceBlock = block({ type: 'example_sentence', label: 'Exemple de phrase', icon: MessageSquareText, color: 'amber', subjects: ['langues'], fields: [field('sentence', 'Phrase', 'richText', richTextSchema), field('translation', 'Traduction', 'richText', requiredText)], schema: z.object({ sentence: richTextSchema, translation: requiredText }), editorRenderer: 'fields', previewRenderer: 'fields' })
