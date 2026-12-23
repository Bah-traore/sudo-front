import { generateJSON, type JSONContent } from '@tiptap/core'
import { createPedagogicalExtensions } from '../extensions/createPedagogicalExtensions'
import { isBlockId } from '../blockIdentity'
import {
  createEmptyDocument,
  isPedagogicalDocumentV3,
  type DocumentContext,
  type JsonValue,
  type PedagogicalDocumentV3,
  type TiptapNode,
} from '../types/document'

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function isJsonValue(value: unknown): value is JsonValue {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true
  if (typeof value === 'number') return Number.isFinite(value)
  if (Array.isArray(value)) return value.every(isJsonValue)
  return isRecord(value) && Object.values(value).every(isJsonValue)
}

function toJsonSnapshot(value: unknown): JsonValue | undefined {
  try {
    const snapshot: unknown = JSON.parse(JSON.stringify(value))
    return isJsonValue(snapshot) ? snapshot : undefined
  } catch {
    return undefined
  }
}

/** Math nodes store the expression only; delimiters belong to surrounding text formats. */
export function normalizeLatexSource(source: string): string {
  let latex = source.trim()
  if (latex.startsWith('$$') && latex.endsWith('$$') && latex.length >= 4) {
    return latex.slice(2, -2).trim()
  }
  if (latex.startsWith('$') && latex.endsWith('$') && latex.length >= 2) {
    return latex.slice(1, -1).trim()
  }
  for (const [opening, closing] of [['(', ')'], ['[', ']']]) {
    for (const openingSlash of ['\\', '\\\\']) {
      const start = `${openingSlash}${opening}`
      if (!latex.startsWith(start) || !latex.endsWith(closing)) continue
      const body = latex.slice(start.length, -closing.length).replace(/\\+$/, '')
      return body.trim()
    }
  }
  return latex
}

export function inlineContent(text: string): JSONContent[] {
  const nodes: JSONContent[] = []
  const pattern = /(\*\*[^*]+\*\*|\$\$[\s\S]+?\$\$|\$[^$\n]+\$|\\{1,2}\([\s\S]+?\\{1,2}\)|\\{1,2}\[[\s\S]+?\\{1,2}\])/g
  let cursor = 0
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0
    if (index > cursor) nodes.push({ type: 'text', text: text.slice(cursor, index) })
    const token = match[0]
    // Handle bold markdown **text**
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      const boldText = token.slice(2, -2)
      const boldContent = inlineContent(boldText)
      // Apply bold mark to all nodes in the bold content
      for (const node of boldContent) {
        if (node.type === 'text') {
          nodes.push({ ...node, marks: [...(node.marks || []), { type: 'bold' }] })
        } else {
          nodes.push(node)
        }
      }
    } else {
      const latex = normalizeLatexSource(token)
      nodes.push({ type: 'inlineMath', attrs: { latex } })
    }
    cursor = index + token.length
  }
  if (cursor < text.length) nodes.push({ type: 'text', text: text.slice(cursor) })
  return nodes
}

function normalizeMathNodes(node: JSONContent): JSONContent[] {
  if (node.type === 'text' && typeof node.text === 'string') {
    return inlineContent(node.text).map((part) => part.type === 'text' && node.marks
      ? { ...part, marks: node.marks }
      : part)
  }
  let attrs = node.attrs && typeof node.attrs.latex === 'string'
    ? { ...node.attrs, latex: normalizeLatexSource(node.attrs.latex) }
    : node.attrs
  if ((node.type === 'tableHeader' || node.type === 'tableCell') && attrs) {
    attrs = { ...attrs }
    delete attrs.align
  }
  return [{
    ...node,
    ...(attrs ? { attrs } : {}),
    ...(node.content ? { content: node.content.flatMap(normalizeMathNodes) } : {}),
  }]
}

function rawText(node: JSONContent): string {
  if (node.type === 'text') return node.text || ''
  if (node.type === 'hardBreak') return '\n'
  if (node.type === 'inlineMath') {
    const latex = isRecord(node.attrs) && typeof node.attrs.latex === 'string' ? node.attrs.latex : ''
    return String.raw`\(${latex}\)`
  }
  if (node.type === 'blockMath') {
    const latex = isRecord(node.attrs) && typeof node.attrs.latex === 'string' ? node.attrs.latex : ''
    return `$$${latex}$$`
  }
  return (node.content || []).map(rawText).join('')
}

function splitParagraphLines(node: JSONContent): JSONContent[] {
  if (node.type !== 'paragraph' || !node.content?.length) return [node]
  const containsMarks = node.content.some((child) => Boolean(child.marks?.length))
  if (containsMarks) return [node]
  const text = rawText(node)
  if (!text.includes('\n')) return [node]
  return text.split('\n').map((line, index) => ({
    type: 'paragraph',
    ...(index === 0 && node.attrs ? { attrs: node.attrs } : {}),
    content: inlineContent(line),
  }))
}

function markdownTableCells(line: string): string[] | null {
  const source = line.trim()
  if (!source.includes('|')) return null
  const isEscapedPipe = (index: number) => {
    let precedingSlashes = 0
    for (let cursor = index - 1; cursor >= 0 && source[cursor] === '\\'; cursor -= 1) precedingSlashes += 1
    return precedingSlashes % 2 === 1
  }
  const cells: string[] = []
  let current = ''
  let slashCount = 0
  for (const character of source) {
    if (character === '|' && slashCount % 2 === 0) {
      cells.push(current.trim())
      current = ''
    } else {
      current += character
    }
    slashCount = character === '\\' ? slashCount + 1 : 0
  }
  cells.push(current.trim())
  if (source.startsWith('|')) cells.shift()
  if (source.endsWith('|') && !isEscapedPipe(source.length - 1)) cells.pop()
  return cells.length >= 2 ? cells : null
}

function isMarkdownTableSeparator(cells: string[] | null): cells is string[] {
  return Boolean(cells?.length && cells.every((cell) => /^:?-{3,}:?$/.test(cell.replace(/\s/g, ''))))
}

function markdownTable(rows: string[][], attrs?: Record<string, unknown>): JSONContent {
  const columnCount = Math.max(1, ...rows.map((row) => row.length))
  return {
    type: 'table',
    ...(attrs ? { attrs } : {}),
    content: rows.map((row, rowIndex) => ({
      type: 'tableRow',
      content: Array.from({ length: columnCount }, (_, columnIndex) => ({
        type: rowIndex === 0 ? 'tableHeader' : 'tableCell',
        attrs: { colspan: 1, rowspan: 1, colwidth: null },
        content: [{ type: 'paragraph', content: inlineContent(row[columnIndex] || '') }],
      })),
    })),
  }
}

function normalizeDocumentContent(nodes: JSONContent[]): JSONContent[] {
  const expanded = nodes.flatMap(splitParagraphLines)
  const result: JSONContent[] = []
  for (let index = 0; index < expanded.length;) {
    const header = expanded[index]
    const markdownHeading = header.type === 'paragraph'
      ? rawText(header).match(/^\s*(#{1,6})\s+(.+?)\s*#*\s*$/)
      : null
    if (markdownHeading) {
      result.push({
        type: 'heading',
        attrs: { ...(header.attrs || {}), level: Math.min(markdownHeading[1].length, 3) },
        content: inlineContent(markdownHeading[2]),
      })
      index += 1
      continue
    }
    const headerCells = header.type === 'paragraph' ? markdownTableCells(rawText(header)) : null
    const separatorCells = expanded[index + 1]?.type === 'paragraph'
      ? markdownTableCells(rawText(expanded[index + 1]))
      : null
    if (headerCells && isMarkdownTableSeparator(separatorCells) && headerCells.length === separatorCells.length) {
      const rows = [headerCells]
      let cursor = index + 2
      while (cursor < expanded.length) {
        const rowNode = expanded[cursor]
        const row = rowNode.type === 'paragraph' ? markdownTableCells(rawText(rowNode)) : null
        if (!row) break
        rows.push(row)
        cursor += 1
      }
      result.push(markdownTable(rows, header.attrs?.id ? { id: header.attrs.id } : undefined))
      index = cursor
      continue
    }
    result.push(...normalizeMathNodes(header))
    index += 1
  }
  return result
}

function markdownToContent(markdown: string): JSONContent {
  if (/<table\b/i.test(markdown)) {
    const htmlContent = htmlToContent(markdown)
    if (htmlContent.some((node) => node.type === 'table')) return { type: 'doc', content: htmlContent }
  }
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n')
  const content: JSONContent[] = []
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    // Markdown headings are converted to semantic Tiptap headings, so the
    // leading hashes never become visible lesson text. The editor supports
    // levels 1–3; deeper Markdown levels are kept at level 3.
    const heading = line.match(/^\s*(#{1,6})\s+(.+?)\s*#*\s*$/)
    const blockMath = line.match(/^\s*\$\$([\s\S]*?)\$\$\s*$/)
      || line.match(/^\s*\\{1,2}\[([\s\S]*?)\\{1,2}\]\s*$/)
    if (heading) {
      content.push({
        type: 'heading',
        attrs: { level: Math.min(heading[1].length, 3) },
        content: inlineContent(heading[2]),
      })
    } else if (blockMath) {
      content.push({ type: 'blockMath', attrs: { latex: blockMath[1] } })
    } else {
      content.push({ type: 'paragraph', content: inlineContent(line) })
    }
  }
  return { type: 'doc', content: content.length ? content : [{ type: 'paragraph' }] }
}

/** Converts pasted Markdown headings into real editor headings. */
export function parseMarkdownHeadings(text: string): JSONContent | null {
  if (!/^\s*#{1,6}\s+\S/m.test(text)) return null
  return markdownToContent(text)
}

function htmlToContent(html: string): JSONContent[] {
  if (!html.trim() || typeof DOMParser === 'undefined') return []
  try {
    const parsed = generateJSON(html, createPedagogicalExtensions()) as unknown as JSONContent
    return parsed.content || []
  } catch {
    return []
  }
}

function plainTextFromHtml(html: string): string {
  if (typeof DOMParser === 'undefined') return html.replace(/<[^>]*>/g, ' ')
  const parsed = new DOMParser().parseFromString(html, 'text/html')
  return parsed.body.textContent || ''
}

function legacyBlocksToContent(value: Record<string, unknown>): JSONContent | null {
  if (!Array.isArray(value.blocks)) return null
  const content: JSONContent[] = []
  for (const rawBlock of value.blocks) {
    if (!isRecord(rawBlock)) continue
    const data = isRecord(rawBlock.data) ? rawBlock.data : rawBlock
    const type = typeof rawBlock.type === 'string' ? rawBlock.type : ''
    const candidateId = typeof rawBlock.id === 'string' ? rawBlock.id : data.id
    const importedId = isBlockId(candidateId) ? candidateId : undefined
    const withImportedId = (node: JSONContent): JSONContent => importedId
      ? { ...node, attrs: { ...(node.attrs || {}), id: importedId } }
      : node
    if (type === 'equation' || type === 'formule') {
      const expression = typeof data.expression === 'string' ? normalizeLatexSource(data.expression) : ''
      const expressionFormat = data.expressionFormat ?? data.expression_format
      if (expression && ['tex', 'latex'].includes(String(expressionFormat))) {
        content.push(withImportedId({ type: 'blockMath', attrs: { latex: expression } }))
      } else if (expression) {
        content.push(withImportedId({ type: 'paragraph', content: inlineContent(expression) }))
      }
      continue
    }
    if (type === 'image') {
      const src = typeof data.src === 'string' ? data.src : ''
      if (src) content.push({ type: 'image', attrs: {
        ...(importedId ? { id: importedId } : {}),
        src,
        alt: typeof data.alt === 'string' ? data.alt : '',
        title: typeof data.title === 'string' ? data.title : '',
        mediaId: data.media_id ?? data.mediaId ?? null,
        layout: data.layout ?? rawBlock.image_layout ?? 'block',
        width: data.width ?? null,
        height: data.height ?? null,
      } })
      continue
    }
    if (type === 'table') {
      const tableHtml = typeof data.tableHtml === 'string' ? data.tableHtml : ''
      const parsedTable = htmlToContent(tableHtml).find((node) => node.type === 'table')
      if (parsedTable) {
        content.push(withImportedId(parsedTable))
      } else if (Array.isArray(data.headers) && Array.isArray(data.rows)) {
        const values = [data.headers, ...data.rows].filter(Array.isArray)
        content.push({
          type: 'table',
          ...(importedId ? { attrs: { id: importedId } } : {}),
          content: values.map((row, rowIndex) => ({
            type: 'tableRow',
            content: row.map((cell) => ({
              type: rowIndex === 0 ? 'tableHeader' : 'tableCell',
              attrs: { colspan: 1, rowspan: 1, colwidth: null },
              content: [{ type: 'paragraph', content: inlineContent(String(cell ?? '')) }],
            })),
          })),
        })
      }
      continue
    }
    const title = typeof data.title === 'string'
      ? data.title
      : typeof data.text === 'string' && type === 'heading'
        ? data.text
        : typeof data.titre === 'string' ? data.titre : ''
    if (type === 'heading' && title) {
      const html = typeof data.contentHtml === 'string' ? data.contentHtml : ''
      const parsed = htmlToContent(html)
      content.push({
        type: 'heading',
        attrs: { ...(importedId ? { id: importedId } : {}), level: Number(data.level) || 2 },
        content: parsed.flatMap((node) => node.content || []).length
          ? parsed.flatMap((node) => node.content || [])
          : inlineContent(title),
      })
      continue
    }
    const html = typeof data.html === 'string'
      ? data.html
      : typeof data.contentHtml === 'string'
        ? data.contentHtml
        : typeof data.contenu_html === 'string'
          ? data.contenu_html
          : typeof data.contenu === 'string' ? data.contenu : ''
    const parsed = htmlToContent(html)
    if (type === 'callout' || type === 'accordion' || type === 'exercise') {
      const kind = type === 'exercise' ? 'example' : 'note'
      content.push({
        type: 'pedagogicalBlock',
        attrs: {
          ...(importedId ? { id: importedId } : {}),
          kind,
          title: title || (kind === 'example' ? 'Exemple' : 'Remarque'),
        },
        content: parsed.length ? parsed : [{ type: 'paragraph', content: inlineContent(plainTextFromHtml(html)) }],
      })
    } else if (parsed.length) {
      content.push(...(importedId
        ? [withImportedId(parsed[0]), ...parsed.slice(1)]
        : parsed))
    } else {
      const text = [title, plainTextFromHtml(html)].filter(Boolean).join('\n')
      if (text) content.push(withImportedId({ type: 'paragraph', content: inlineContent(text) }))
    }
  }
  return content.length ? { type: 'doc', content } : null
}

export function toEditorContent(document: unknown, fallbackMarkdown = ''): JSONContent {
  if (isPedagogicalDocumentV3(document)) {
    const content = document.content as JSONContent
    return { ...content, content: normalizeDocumentContent(content.content || []) }
  }
  if (isRecord(document)) {
    const fromBlocks = legacyBlocksToContent(document)
    if (fromBlocks) return { ...fromBlocks, content: normalizeDocumentContent(fromBlocks.content || []) }
  }
  const fromMarkdown = markdownToContent(fallbackMarkdown)
  return { ...fromMarkdown, content: normalizeDocumentContent(fromMarkdown.content || []) }
}

export function contentToText(content: JSONContent): string {
  function read(node: JSONContent): string {
    if (node.type === 'text') return node.text || ''
    const attrs = isRecord(node.attrs) ? node.attrs : {}
    if (node.type === 'inlineMath') return `$${String(attrs.latex || '')}$`
    if (node.type === 'blockMath') return `$$${String(attrs.latex || '')}$$`
    const children = (node.content || []).map(read)
    if (node.type === 'listItem') return `• ${children.join('')}`
    if (node.type === 'pedagogicalBlock') {
      const title = typeof attrs.title === 'string' ? attrs.title : ''
      return [title, ...children].filter(Boolean).join('\n')
    }
    const text = children.join('')
    return ['paragraph', 'heading', 'blockquote', 'tableRow', 'listItem'].includes(node.type || '')
      ? `${text}\n`
      : text
  }
  return (content.content || []).map(read).join('').trim()
}

export function createDocumentEnvelope(
  context: DocumentContext,
  title: string,
  content: JSONContent,
  previousDocument?: unknown,
): PedagogicalDocumentV3 {
  const document = createEmptyDocument(context, title)
  const previousIsCurrent = isPedagogicalDocumentV3(previousDocument)
  const oldSnapshot = previousDocument && !previousIsCurrent
    ? toJsonSnapshot(previousDocument)
    : undefined
  return {
    ...document,
    content: content as unknown as TiptapNode,
    blocks: [],
    metadata: oldSnapshot ? { legacy_source: oldSnapshot } : document.metadata,
  }
}
