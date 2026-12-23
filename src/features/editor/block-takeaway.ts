import { BookmarkCheck } from 'lucide-react'
import { z } from 'zod'
import { block, field, formulaItemSchema } from './blockConfig'
const itemsSchema = z.array(formulaItemSchema).min(1, 'Ajoute au moins un élément.')
export const takeawayBlock = block({ type: 'takeaway', label: 'À retenir', icon: BookmarkCheck, color: 'blue', subjects: 'all', fields: [field('items', 'Éléments à retenir', 'items', itemsSchema)], schema: z.object({ items: itemsSchema }), editorRenderer: 'fields', previewRenderer: 'fields' })
