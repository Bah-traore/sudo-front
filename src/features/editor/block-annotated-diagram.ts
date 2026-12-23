import { Dna } from 'lucide-react'
import { z } from 'zod'
import { block, field, resourceIdSchema } from './blockConfig'
const annotationsSchema = z.array(z.object({ label: z.string().trim().min(1, 'Saisis un repère.'), description: z.string().trim().optional() })).min(1, 'Ajoute au moins un repère.')
export const annotatedDiagramBlock = block({ type: 'annotated_diagram', label: 'Schéma annoté', icon: Dna, color: 'green', subjects: ['svt'], fields: [field('resource_id', 'Ressource GEST', 'resource', resourceIdSchema), field('annotations', 'Annotations', 'annotations', annotationsSchema)], schema: z.object({ resource_id: resourceIdSchema, annotations: annotationsSchema }), editorRenderer: 'resource', previewRenderer: 'resource' })
