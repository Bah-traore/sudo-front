import { Sigma } from 'lucide-react'
import { z } from 'zod'
import { block, field, requiredText } from './blockConfig'
export const formulaBlock = block({ type: 'formula', label: 'Formule', icon: Sigma, color: 'blue', subjects: 'all', fields: [field('expression', 'Expression LaTeX', 'text', requiredText)], schema: z.object({ expression: requiredText }), editorRenderer: 'formula', previewRenderer: 'formula' })
