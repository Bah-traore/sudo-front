import { describe, expect, it } from 'vitest'
import { contentToText, createDocumentEnvelope, normalizeLatexSource, toEditorContent } from './editorDocument'

const latex = String.raw`\Delta=b^2-4ac`

describe('adaptation des documents pédagogiques', () => {
  it('importe une ancienne formule en conservant sa source LaTeX', () => {
    const content = toEditorContent({
      schema_version: 2,
      title: 'Discriminant',
      blocks: [{ type: 'equation', data: { expression: latex, expressionFormat: 'latex' } }],
    })
    expect(content.content?.[0]).toEqual({ type: 'blockMath', attrs: { latex } })
  })

  it('préserve les UUID valides des anciens blocs lors de leur conversion vers Tiptap', () => {
    const ids = [
      '10000000-0000-4000-8000-000000000001',
      '20000000-0000-4000-8000-000000000002',
      '30000000-0000-4000-8000-000000000003',
      '40000000-0000-4000-8000-000000000004',
      '50000000-0000-4000-8000-000000000005',
      '60000000-0000-4000-8000-000000000006',
    ]
    const content = toEditorContent({
      schema_version: 2,
      blocks: [
        { id: ids[0], type: 'heading', data: { text: 'Titre', level: 2 } },
        { id: ids[1], type: 'paragraph', data: { html: 'Texte historique' } },
        { id: ids[2], type: 'equation', data: { expression: latex, expressionFormat: 'latex' } },
        { id: ids[3], type: 'image', data: { src: '/image.png', alt: 'Image' } },
        { id: ids[4], type: 'table', data: { headers: ['A', 'B'], rows: [['1', '2']] } },
        { id: ids[5], type: 'callout', data: { title: 'Exemple', html: 'Contenu' } },
      ],
    })

    expect(content.content?.map((node) => node.attrs?.id)).toEqual(ids)
  })

  it('conserve l’UUID quand un ancien paragraphe est normalisé en titre Markdown', () => {
    const id = '70000000-0000-4000-8000-000000000007'
    const content = toEditorContent({
      schema_version: 2,
      blocks: [{ id, type: 'paragraph', data: { html: '# Titre importé' } }],
    })

    expect(content.content?.[0].type).toBe('heading')
    expect(content.content?.[0].attrs?.id).toBe(id)
  })

  it('retire les délimiteurs mathématiques sans modifier l’expression', () => {
    expect(normalizeLatexSource(String.raw`\(z\overline z=\|z\|^2\)`))
      .toBe(String.raw`z\overline z=\|z\|^2`)
    expect(normalizeLatexSource(String.raw`\[x^2+1\]`)).toBe('x^2+1')
    expect(normalizeLatexSource('$$x^2+1$$')).toBe('x^2+1')
    expect(normalizeLatexSource(String.raw` \(z\overline z=\|z\|^2\\)`))
      .toBe(String.raw`z\overline z=\|z\|^2`)
  })

  it('normalise aussi les formules déjà enregistrées au format v3', () => {
    const content = toEditorContent({
      schema_version: 3,
      format: 'gest-pedagogical-editor',
      context: 'lesson',
      title: 'Équation',
      metadata: {},
      blocks: [],
      content: { type: 'doc', content: [{ type: 'inlineMath', attrs: { latex: String.raw`\(a+b\)` } }] },
    })
    expect(content.content?.[0].attrs?.latex).toBe('a+b')
  })

  it('convertit les délimiteurs échappés dans le texte d’un document v3', () => {
    const content = toEditorContent({
      schema_version: 3,
      format: 'gest-pedagogical-editor',
      context: 'lesson',
      title: 'Tableau',
      metadata: {},
      blocks: [],
      content: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: String.raw`Produit | \\(z\\overline z=\\|z\\|^2\\)` }] }],
      },
    })
    expect(content.content?.[0].content?.some((node) => node.type === 'inlineMath')).toBe(true)
  })

  it('convertit les formules délimitées dans les textes historiques en nœuds éditables', () => {
    const content = toEditorContent(null, String.raw`Module | Formule
Produit | \(z\overline z=\|z\|^2\\)`)
    const row = content.content?.[1]
    expect(row?.type).toBe('paragraph')
    expect(row?.content?.some((node) => node.type === 'inlineMath' && node.attrs?.latex === String.raw`z\overline z=\|z\|^2`)).toBe(true)
  })

  it('conserve le JSON historique lors de la création du document version 3', () => {
    const previous = { schema_version: 2, title: 'Ancien titre', blocks: [{ type: 'legacy', text: 'à vérifier' }] }
    const content = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Étape 1' }] }] }
    const document = createDocumentEnvelope('correction', 'Correction', content, previous)
    expect(document.schema_version).toBe(3)
    expect(document.metadata.legacy_source).toEqual(previous)
    expect(document.content).toEqual(content)
  })

  it('produit un texte de repli avec les formules encore lisibles', () => {
    const text = contentToText({
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'On calcule ' }, { type: 'inlineMath', attrs: { latex } }] },
        { type: 'blockMath', attrs: { latex } },
      ],
    })
    expect(text).toBe(`On calcule $${latex}$\n$$${latex}$$`)
  })
})
