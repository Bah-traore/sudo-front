import { CalendarDays } from 'lucide-react'
import { z } from 'zod'
import { block, field, optionalText, requiredText } from './blockConfig'
export const historyMarkerBlock = block({ type: 'historical_marker', label: 'Repère', icon: CalendarDays, color: 'teal', subjects: ['histoire-geographie'], fields: [field('date_or_fact', 'Date ou fait', 'text', requiredText), field('explanation', 'Explication', 'richText', optionalText, true)], schema: z.object({ date_or_fact: requiredText, explanation: optionalText }), editorRenderer: 'fields', previewRenderer: 'fields' })
