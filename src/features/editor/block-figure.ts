import { Image } from 'lucide-react'
import { z } from 'zod'
import { block, field, optionalText, resourceIdSchema, requiredText } from './blockConfig'
export const figureBlock = block({ type: 'figure', label: 'Figure', icon: Image, color: 'blue', subjects: 'all', fields: [field('resource_id', 'Ressource GEST', 'resource', resourceIdSchema), field('legend', 'Légende', 'text', requiredText), field('alt_text', 'Texte alternatif', 'text', requiredText), field('description', 'Description (facultatif)', 'text', optionalText, true)], schema: z.object({ resource_id: resourceIdSchema, legend: requiredText, alt_text: requiredText, description: optionalText }), editorRenderer: 'resource', previewRenderer: 'resource' })
