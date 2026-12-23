import { CircleHelp } from 'lucide-react'
import { z } from 'zod'
import { block, field, optionalText, richTextSchema } from './blockConfig'
export const flashQuestionBlock = block({ type: 'flash_question', label: 'Question flash', icon: CircleHelp, color: 'amber', subjects: 'all', fields: [field('question', 'Question', 'richText', richTextSchema), field('answer', 'Réponse (masquée par défaut)', 'richText', richTextSchema), field('explanation', 'Explication (facultatif)', 'richText', optionalText, true)], schema: z.object({ question: richTextSchema, answer: richTextSchema, explanation: optionalText }), editorRenderer: 'question', previewRenderer: 'question' })
