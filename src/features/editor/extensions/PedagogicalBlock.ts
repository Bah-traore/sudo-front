import { Node, mergeAttributes } from '@tiptap/core'
import katex from 'katex'
import { pedagogicalBlockRegistry } from '../blockRegistry'
import { inlineContent, normalizeLatexSource } from '../lib/editorDocument'
export { legacyPedagogicalBlockKinds as pedagogicalBlockKinds } from '../blockRegistry'
export type { PedagogicalBlockType as PedagogicalBlockKind } from '../blockTypes'

function renderLatexFormula(latex: string, displayMode = false): string {
  return katex.renderToString(normalizeLatexSource(latex), {
    displayMode,
    throwOnError: false,
    strict: 'ignore',
    macros: {
      "\\boxed": "\\boxed",
    },
  })
}

function renderRichTextToHtml(text: string): HTMLElement {
  const container = document.createElement('span')
  const nodes = inlineContent(text)
  for (const node of nodes) {
    if (node.type === 'text') {
      const span = document.createElement('span')
      span.textContent = node.text || ''
      // Apply marks like bold
      if (node.marks) {
        for (const mark of node.marks) {
          if (mark.type === 'bold') {
            span.style.fontWeight = 'bold'
          }
        }
      }
      container.appendChild(span)
    } else if (node.type === 'inlineMath' && node.attrs?.latex) {
      const mathSpan = document.createElement('span')
      try {
        mathSpan.innerHTML = renderLatexFormula(node.attrs.latex)
      } catch {
        mathSpan.textContent = `$${node.attrs.latex}$`
      }
      container.appendChild(mathSpan)
    }
  }
  return container
}

export const PedagogicalBlock = Node.create({
  name: 'pedagogicalBlock',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      id: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-block-id'),
        renderHTML: (attributes) => typeof attributes.id === 'string' ? { 'data-block-id': attributes.id } : {},
      },
      fields: {
        default: {},
        parseHTML: (element) => {
          const serialized = element.getAttribute('data-fields')
          if (!serialized) return {}
          try { return JSON.parse(serialized) as Record<string, unknown> } catch { return {} }
        },
        renderHTML: (attributes) => attributes.fields && typeof attributes.fields === 'object'
          ? { 'data-fields': JSON.stringify(attributes.fields) }
          : {},
      },
      kind: {
        default: 'definition',
        parseHTML: (element) => element.getAttribute('data-kind') || 'definition',
        renderHTML: (attributes) => ({ 'data-kind': attributes.kind }),
      },
      title: {
        default: 'Définition',
        parseHTML: (element) => element.getAttribute('data-title') || 'Définition',
        renderHTML: (attributes) => ({ 'data-title': attributes.title }),
      },
    }
  },

  addNodeView() {
    return ({ node }) => {
      let current = node
      const dom = document.createElement('section')
      dom.className = 'gest-pedagogical-block'
      dom.dataset.pedagogicalBlock = ''
      const heading = document.createElement('header')
      heading.className = 'gest-pedagogical-block-title'
      const fields = document.createElement('div')
      fields.className = 'gest-pedagogical-block-fields'
      const contentDOM = document.createElement('div')
      contentDOM.className = 'gest-pedagogical-block-content'
      dom.append(heading, fields, contentDOM)

      const updateDOM = (value: typeof current) => {
        current = value
        const kind = String(value.attrs.kind || 'definition')
        const definition = pedagogicalBlockRegistry.find((entry) => entry.type === kind)
        heading.textContent = String(value.attrs.title || definition?.label || 'Bloc pédagogique')
        dom.className = `gest-pedagogical-block gest-pedagogical-block-${kind} gest-pedagogical-block-${definition?.color || 'slate'}`
        if (value.attrs.id) dom.dataset.blockId = String(value.attrs.id)
        fields.replaceChildren()
        if (definition && !definition.legacy && value.attrs.fields && typeof value.attrs.fields === 'object') {
          for (const field of definition.fields) {
            const raw = (value.attrs.fields as Record<string, unknown>)[field.name]
            if (raw === undefined || raw === null || raw === '') continue
            const row = document.createElement('p')
            const label = document.createElement('strong')
            label.textContent = `${field.label.replace(/\s*\(facultatif\)\s*$/i, '')} : `

            if (field.input === 'table' && typeof raw === 'object' && raw !== null) {
              const tableData = raw as { headers?: unknown; rows?: unknown }
              const headers = Array.isArray(tableData.headers) ? tableData.headers : []
              const rows = Array.isArray(tableData.rows) ? tableData.rows : []
              const tableWrap = document.createElement('div')
              tableWrap.className = 'gest-pedagogical-block-table-wrap'
              const table = document.createElement('table')
              if (headers.length) {
                const thead = document.createElement('thead')
                const tr = document.createElement('tr')
                for (const heading of headers) {
                  const th = document.createElement('th')
                  th.textContent = String(heading ?? '')
                  tr.append(th)
                }
                thead.append(tr)
                table.append(thead)
              }
              const tbody = document.createElement('tbody')
              for (const sourceRow of rows) {
                const tr = document.createElement('tr')
                for (const cell of Array.isArray(sourceRow) ? sourceRow : []) {
                  const td = document.createElement('td')
                  if (typeof cell === 'string') {
                    td.appendChild(renderRichTextToHtml(cell))
                  } else {
                    td.textContent = String(cell ?? '')
                  }
                  tr.append(td)
                }
                tbody.append(tr)
              }
              table.append(tbody)
              tableWrap.append(table)
              row.append(label, tableWrap)
              fields.append(row)
              continue
            }

            if ((field.input === 'annotations' || field.input === 'items') && Array.isArray(raw)) {
              const list = document.createElement('ul')
              list.className = 'gest-pedagogical-block-summary-list'
              for (const entry of raw) {
                const li = document.createElement('li')
                if (typeof entry === 'object' && entry !== null) {
                  const item = entry as Record<string, unknown>
                  const primary = String(item.label ?? item.value ?? '')
                  const secondary = String(item.description ?? '')
                  const itemType = String(item.type ?? '')
                  if (primary) {
                    const strong = document.createElement('strong')
                    if (field.input === 'items' && itemType === 'formula') {
                      const math = document.createElement('span')
                      try {
                        math.innerHTML = renderLatexFormula(primary)
                      } catch {
                        math.textContent = primary
                      }
                      strong.appendChild(math)
                    } else {
                      strong.textContent = primary
                    }
                    li.append(strong)
                  }
                  if (secondary) {
                    const detail = document.createElement('span')
                    detail.textContent = secondary
                    li.append(detail)
                  }
                } else {
                  li.textContent = String(entry ?? '')
                }
                list.append(li)
              }
              row.append(label, list)
              fields.append(row)
              continue
            }

            if (field.input === 'resource') {
              const resourceId = String(raw)
              if (/^\d+$/.test(resourceId)) {
                const figure = document.createElement('figure')
                figure.className = 'gest-pedagogical-block-resource'
                const image = document.createElement('img')
                const apiBase = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')
                image.src = `${apiBase}/superadmin/apprentissage/media/${encodeURIComponent(resourceId)}/preview/`
                const blockFields = value.attrs.fields as Record<string, unknown>
                image.alt = String(blockFields.alt_text || blockFields.legend || definition.label)
                image.loading = 'lazy'
                image.onerror = () => {
                  const fallback = document.createElement('span')
                  fallback.className = 'gest-pedagogical-block-resource-error'
                  fallback.textContent = 'Impossible de charger cette ressource.'
                  figure.replaceChildren(fallback)
                }
                figure.append(image)
                const captionText = blockFields.legend || blockFields.alt_text
                if (typeof captionText === 'string' && captionText.trim()) {
                  const caption = document.createElement('figcaption')
                  caption.textContent = captionText
                  figure.append(caption)
                }
                row.append(label, figure)
              } else {
                const content = document.createElement('span')
                content.textContent = 'Ressource sélectionnée'
                row.append(label, content)
              }
              fields.append(row)
              continue
            }

            const content = document.createElement('span')
            if (field.input === 'reference' && typeof raw === 'object') {
              const reference = raw as { label?: unknown; type?: unknown }
              content.textContent = String(reference.label || (reference.type === 'block' ? 'Bloc pédagogique associé' : 'Leçon associée'))
            } else if (field.input === 'richText' && typeof raw === 'string') {
              content.appendChild(renderRichTextToHtml(raw))
            } else if (field.input === 'text' && definition.type === 'formula' && typeof raw === 'string') {
              // For formula blocks, render the text as LaTeX
              try {
                content.innerHTML = renderLatexFormula(raw, true)
              } catch {
                content.textContent = raw
              }
            } else if (typeof raw === 'string' || typeof raw === 'number') {
              content.textContent = String(raw)
            } else {
              content.textContent = 'Contenu structuré'
            }
            row.append(label, content)
            fields.append(row)
          }
        }
      }
      updateDOM(node)
      return {
        dom,
        contentDOM,
        update: (updated) => {
          if (updated.type !== current.type) return false
          // Check if any attrs changed (kind, title, fields, id)
          const oldAttrs = current.attrs
          const newAttrs = updated.attrs
          const attrsChanged =
            oldAttrs.kind !== newAttrs.kind ||
            oldAttrs.title !== newAttrs.title ||
            oldAttrs.id !== newAttrs.id ||
            JSON.stringify(oldAttrs.fields) !== JSON.stringify(newAttrs.fields)
          if (attrsChanged) {
            updateDOM(updated)
          }
          return true
        },
      }
    }
  },

  parseHTML() {
    return [{ tag: 'section[data-pedagogical-block]' }]
  },

  renderHTML({ HTMLAttributes }) {
    const kind = typeof HTMLAttributes['data-kind'] === 'string'
      ? HTMLAttributes['data-kind']
      : 'definition'
    const title = typeof HTMLAttributes['data-title'] === 'string'
      ? HTMLAttributes['data-title']
      : 'Bloc pédagogique'
    const fields = HTMLAttributes['data-fields']
    return [
      'section',
      mergeAttributes(HTMLAttributes, {
        class: `gest-pedagogical-block gest-pedagogical-block-${kind}`,
        'data-pedagogical-block': '',
        'data-kind': kind,
        'data-title': title,
        ...(fields ? { 'data-fields': fields } : {}),
      }),
      ['header', { class: 'gest-pedagogical-block-title' }, title],
      ['div', { class: 'gest-pedagogical-block-content' }, 0],
    ]
  },
})
