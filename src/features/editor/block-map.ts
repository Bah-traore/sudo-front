import { Map } from 'lucide-react'
import { z } from 'zod'
import { block, field, optionalText, resourceIdSchema } from './blockConfig'
export const mapBlock = block({ type: 'map', label: 'Carte', icon: Map, color: 'teal', subjects: ['histoire-geographie'], fields: [field('resource_id', 'Ressource GEST', 'resource', resourceIdSchema), field('legend', 'Légende', 'text', optionalText, true)], schema: z.object({ resource_id: resourceIdSchema, legend: optionalText }), editorRenderer: 'resource', previewRenderer: 'resource' })
