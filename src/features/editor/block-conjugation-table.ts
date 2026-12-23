import { TableProperties } from 'lucide-react'
import { z } from 'zod'
import { block, field } from './blockConfig'
const conjugationSchema = z.object({ headers: z.array(z.string().trim()).min(2, 'Ajoute au moins deux colonnes.'), rows: z.array(z.array(z.string())).min(1, 'Ajoute au moins une ligne.') })
export const conjugationTableBlock = block({ type: 'conjugation_table', label: 'Tableau de conjugaison', icon: TableProperties, color: 'blue', subjects: ['langues'], fields: [field('table', 'Tableau', 'table', conjugationSchema)], schema: conjugationSchema, editorRenderer: 'table', previewRenderer: 'table' })
