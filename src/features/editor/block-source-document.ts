import { FileText } from 'lucide-react'
import { z } from 'zod'
import { block, field, optionalText, richTextSchema, requiredText } from './blockConfig'
export const sourceDocumentBlock = block({ type: 'source_document', label: 'Document', icon: FileText, color: 'slate', subjects: ['histoire-geographie'], fields: [field('source', 'Source', 'text', requiredText), field('excerpt', 'Extrait', 'richText', richTextSchema), field('instruction', 'Consigne', 'richText', optionalText, true)], schema: z.object({ source: requiredText, excerpt: richTextSchema, instruction: optionalText }), editorRenderer: 'document', previewRenderer: 'document' })
