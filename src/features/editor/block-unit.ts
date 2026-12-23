import { Ruler } from 'lucide-react'
import { z } from 'zod'
import { block, field, optionalText, requiredText } from './blockConfig'
export const unitBlock = block({ type: 'unit', label: 'Unité', icon: Ruler, color: 'purple', subjects: ['physique-chimie'], fields: [field('quantity', 'Grandeur', 'text', requiredText), field('symbol', 'Symbole', 'text', requiredText), field('equivalence', 'Équivalence (facultatif)', 'text', optionalText, true)], schema: z.object({ quantity: requiredText, symbol: requiredText, equivalence: optionalText }), editorRenderer: 'fields', previewRenderer: 'fields' })
