import { Table2 } from 'lucide-react'
import { z } from 'zod'
import { block, field } from './blockConfig'
const tableSchema = z.object({ headers: z.array(z.string()), rows: z.array(z.array(z.string())) })
export const structuredTableBlock = block({ type: 'structured_table', label: 'Tableau pédagogique', icon: Table2, color: 'blue', subjects: 'all', fields: [field('table', 'Lignes, colonnes et cellules', 'table', tableSchema)], schema: tableSchema, editorRenderer: 'table', previewRenderer: 'table' })
