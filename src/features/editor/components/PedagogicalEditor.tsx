import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Editor as TiptapEditor, JSONContent } from '@tiptap/core'
import { EditorContent, useEditor } from '@tiptap/react'
import { TableMap } from '@tiptap/pm/tables'
import { findWrapping } from '@tiptap/pm/transform'
import { NodeSelection } from '@tiptap/pm/state'
import katex from 'katex'
import { pedagogicalBlockKinds, type PedagogicalBlockKind } from '../extensions/PedagogicalBlock'
import { pedagogicalBlockRegistry } from '../blockRegistry'
import { createStructuredBlock, updateStructuredBlock, type PedagogicalBlockFormValues } from '../blockForm'
import { PedagogicalBlockForm, type PedagogicalResourceOption } from './PedagogicalBlockForm'
import type { PedagogicalBlockDefinition } from '../blockTypes'
import { createLessonExtensions, imageLayouts, type ImageLayout } from '../extensions/lessonExtensions'
import { normalizeLatexSource, parseMarkdownHeadings } from '../lib/editorDocument'
import { uploadImageIntoSession, type ImageUploadSession } from '../lib/imageUploadLifecycle'
import { createPedagogicalBlockId, ensureBlockIds } from '../blockIdentity'
import { AnimationDialog, type AnimationEditorModel } from '../interactive-animation/AnimationDialog'
import { AnimationInteractiveSchema } from '../interactive-animation/schema'
import { AnimationSceneSchema } from '../interactive-animation/sceneSchema'
import { ImageSettingsDialog } from './ImageSettingsDialog'
import { EditorContextMenu } from './EditorContextMenu'
import 'katex/dist/katex.min.css'
import './pedagogical-editor.css'

export type PedagogicalEditorContext = 'lesson' | 'exercise' | 'exam' | 'correction'
type FormulaMode = 'inline' | 'block'
type TableColorScope = 'cell' | 'row' | 'column'

interface PedagogicalEditorProps {
  context: PedagogicalEditorContext
  initialContent?: JSONContent
  documentKey?: string
  imageUpload?: (file: File, alt: string, onProgress: (percent: number) => void) => Promise<{ id: number; src: string; alt: string; title: string }>
  readOnly?: boolean
  onContentChange?: (content: JSONContent) => void
}

const contextLabels: Record<PedagogicalEditorContext, string> = {
  lesson: 'Contenu de la leçon',
  exercise: 'Énoncé de l’exercice',
  exam: 'Contenu du sujet',
  correction: 'Correction détaillée',
}

const MAX_DOCUMENT_BYTES = 200_000

function getDocumentSize(content: JSONContent): number {
  try {
    const encoded = JSON.stringify(content, (_, v) => v ?? undefined)
    return new TextEncoder().encode(encoded).length
  } catch {
    return 0
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`
}

function getActiveTableCell(editor: TiptapEditor) {
  const resolved = editor.state.selection.$anchor
  let cellDepth = resolved.depth
  while (cellDepth > 0 && !['tableCell', 'tableHeader'].includes(resolved.node(cellDepth).type.name)) cellDepth -= 1
  const tableDepth = cellDepth - 2
  if (cellDepth <= 0 || tableDepth < 0 || resolved.node(tableDepth).type.name !== 'table') return null
  const table = resolved.node(tableDepth)
  const tablePosition = resolved.before(tableDepth)
  const cellPosition = resolved.before(cellDepth)
  const mapIndex = TableMap.get(table).map.indexOf(cellPosition - tablePosition - 1)
  if (mapIndex < 0) return null
  return { table, tablePosition, mapIndex }
}

function getImageResources(document: JSONContent): PedagogicalResourceOption[] {
  const resources = new Map<string, PedagogicalResourceOption>()
  const visit = (node: JSONContent) => {
    if (node.type === 'image' && node.attrs?.mediaId) {
      const id = String(node.attrs.mediaId)
      const label = String(node.attrs.alt || node.attrs.title || `Image ${id}`)
      const src = localResourceSource(String(node.attrs.src || ''))
      resources.set(id, { id, label: `${label} · ressource ${id}`, ...(src ? { src } : {}) })
    }
    node.content?.forEach(visit)
  }
  visit(document)
  return [...resources.values()]
}

function localResourceSource(source: string) {
  if ((source.startsWith('/') && !source.startsWith('//')) || source.startsWith('./') || source.startsWith('../')) return source
  if (typeof window === 'undefined') return ''
  try {
    const parsed = new URL(source, window.location.href)
    return parsed.origin === window.location.origin ? `${parsed.pathname}${parsed.search}` : ''
  } catch { return '' }
}

export function PedagogicalEditor({
  context,
  initialContent,
  documentKey,
  imageUpload,
  readOnly = false,
  onContentChange,
}: PedagogicalEditorProps) {
  const changeHandler = useRef(onContentChange)
  const [formulaMode, setFormulaMode] = useState<FormulaMode>('block')
  const [formulaOpen, setFormulaOpen] = useState(false)
  const [formulaSource, setFormulaSource] = useState('')
  const [formulaError, setFormulaError] = useState('')
  const [animationOpen, setAnimationOpen] = useState(false)
  const [animationInitial, setAnimationInitial] = useState<AnimationEditorModel | undefined>()
  const [animationMode, setAnimationMode] = useState<'insert' | 'edit'>('insert')
  const [blockKind, setBlockKind] = useState<PedagogicalBlockKind>('definition')
  const [blockFormDefinition, setBlockFormDefinition] = useState<PedagogicalBlockDefinition | null>(null)
  const [editingBlockPosition, setEditingBlockPosition] = useState<number | null>(null)
  const [initialBlockFormValues, setInitialBlockFormValues] = useState<PedagogicalBlockFormValues>({})
  const [blockResources, setBlockResources] = useState<PedagogicalResourceOption[]>([])
  const [legacyBlockEditOpen, setLegacyBlockEditOpen] = useState(false)
  const [legacyBlockKind, setLegacyBlockKind] = useState<PedagogicalBlockKind>('definition')
  const [legacyBlockTitle, setLegacyBlockTitle] = useState('')
  const [uploadState, setUploadState] = useState('')
  const [tableMenuOpen, setTableMenuOpen] = useState(false)
  const [tableColorScope, setTableColorScope] = useState<TableColorScope>('cell')
  const [tableBackgroundColor, setTableBackgroundColor] = useState('#dbeafe')
  const [documentSize, setDocumentSize] = useState(0)
  const [imageSettingsOpen, setImageSettingsOpen] = useState(false)
  const [contextMenuOpen, setContextMenuOpen] = useState(false)
  const [contextMenuPosition, setContextMenuPosition] = useState({ x: 0, y: 0 })
  const [contextMenuElementType, setContextMenuElementType] = useState<'text' | 'image' | 'table' | 'pedagogicalBlock' | 'tableCell' | 'tableRow' | null>(null)
  const imageInput = useRef<HTMLInputElement>(null)
  const editorRef = useRef<TiptapEditor | null>(null)
  const imageReplacePosition = useRef<number | null>(null)
  const uploadSessionRef = useRef<ImageUploadSession>({
    generation: 0,
    documentKey,
    context,
    editor: null,
    mounted: false,
  })
  const formulaPosition = useRef<number | null>(null)
  const readOnlyRef = useRef(readOnly)
  const isExternalUpdateRef = useRef(false)

  useEffect(() => {
    changeHandler.current = onContentChange
  }, [onContentChange])

  const editor = useEditor({
    extensions: createLessonExtensions((latex, position, mode) => {
      if (readOnlyRef.current) return
      formulaPosition.current = position
      setFormulaSource(latex)
      setFormulaMode(mode)
      setFormulaError('')
      setFormulaOpen(true)
    }),
    content: initialContent || { type: 'doc', content: [{ type: 'paragraph' }] },
    editable: !readOnly,
    immediatelyRender: false,
    editorProps: {
      handlePaste: (_view, event) => {
        if (readOnlyRef.current) return false
        const text = event.clipboardData?.getData('text/plain') || ''
        const parsed = parseMarkdownHeadings(text)
        const currentEditor = editorRef.current
        if (!parsed || !currentEditor) return false
        event.preventDefault()
        currentEditor.commands.insertContent(parsed.content || [])
        return true
      },
    },
    onUpdate: ({ editor: currentEditor }) => {
      // Skip onChange if this is an external update (from initialContent change)
      if (isExternalUpdateRef.current) {
        isExternalUpdateRef.current = false
        return
      }
      const content = currentEditor.getJSON()
      changeHandler.current?.(content)
      setDocumentSize(getDocumentSize(content))
    },
  }, [context])

  useLayoutEffect(() => {
    const session: ImageUploadSession = {
      generation: uploadSessionRef.current.generation + 1,
      documentKey,
      context,
      editor,
      mounted: true,
    }
    uploadSessionRef.current = session
    editorRef.current = editor
    imageReplacePosition.current = null
    return () => {
      if (uploadSessionRef.current.generation === session.generation) {
        uploadSessionRef.current = { ...session, generation: session.generation + 1, mounted: false }
      }
      editorRef.current = null
      imageReplacePosition.current = null
    }
  }, [context, documentKey, editor])

  useEffect(() => {
    readOnlyRef.current = readOnly
    if (!editor) return
    editor.setEditable(!readOnly)
  }, [editor, readOnly])

  useEffect(() => {
    const currentEditor = editorRef.current
    if (!currentEditor) return
    const normalized = ensureBlockIds(initialContent || currentEditor.getJSON())
    currentEditor.commands.setContent(normalized.document, { emitUpdate: false })
    if (normalized.changed) {
      changeHandler.current?.(normalized.document)
    }
    setDocumentSize(getDocumentSize(normalized.document))
  }, [documentKey])

  // Separate effect to handle initialContent changes (like after save)
  useEffect(() => {
    const currentEditor = editorRef.current
    if (!currentEditor || !initialContent) return
    const currentEditorContent = currentEditor.getJSON()
    // Only update if the content is actually different
    if (JSON.stringify(currentEditorContent) !== JSON.stringify(initialContent)) {
      isExternalUpdateRef.current = true
      const normalized = ensureBlockIds(initialContent)
      currentEditor.commands.setContent(normalized.document, { emitUpdate: false })
      setDocumentSize(getDocumentSize(normalized.document))
    }
  }, [initialContent])

  useEffect(() => {
    const handleContextMenu = (event: Event) => {
      const mouseEvent = event as MouseEvent
      const target = mouseEvent.target as HTMLElement
      const img = target.closest('img')
      const block = target.closest('.gest-pedagogical-block')
      const table = target.closest('table')

      if (!readOnlyRef.current && editor) {
        const { view, state } = editor
        const pos = view.posAtCoords({ left: mouseEvent.clientX, top: mouseEvent.clientY })
        if (!pos) return

        const $pos = state.doc.resolve(pos.pos)

        // Detect element type
        let elementType: 'text' | 'image' | 'table' | 'pedagogicalBlock' | 'tableCell' | 'tableRow' | null = null

        // Check for pedagogical block
        if (block) {
          elementType = 'pedagogicalBlock'
        }
        // Check for image
        else if (img) {
          elementType = 'image'
        }
        // Check for table or table cell
        else if (table) {
          for (let depth = $pos.depth; depth >= 0; depth--) {
            const node = $pos.node(depth)
            if (node?.type.name === 'table') {
              elementType = 'table'
              break
            } else if (node?.type.name === 'tableCell' || node?.type.name === 'tableHeader') {
              elementType = 'tableCell'
              break
            } else if (node?.type.name === 'tableRow') {
              elementType = 'tableRow'
              break
            }
          }
        }
        // Default to text if no special element
        else {
          elementType = 'text'
        }

        // Open context menu for all element types
        if (elementType) {
          mouseEvent.preventDefault()
          mouseEvent.stopPropagation()
          setContextMenuPosition({ x: mouseEvent.clientX, y: mouseEvent.clientY })
          setContextMenuElementType(elementType)
          setContextMenuOpen(true)

          // Select the appropriate node
          if (elementType === 'image') {
            for (let depth = $pos.depth; depth >= 0; depth--) {
              const node = $pos.node(depth)
              if (node?.type.name === 'image') {
                const nodePos = $pos.before(depth)
                const nodeSelection = NodeSelection.create(state.doc, nodePos)
                view.dispatch(state.tr.setSelection(nodeSelection))
                break
              }
            }
          } else if (elementType === 'pedagogicalBlock') {
            for (let depth = $pos.depth; depth >= 0; depth--) {
              const node = $pos.node(depth)
              if (node?.type.name === 'pedagogicalBlock') {
                const nodePos = $pos.before(depth)
                const nodeSelection = NodeSelection.create(state.doc, nodePos)
                view.dispatch(state.tr.setSelection(nodeSelection))
                break
              }
            }
          } else if (elementType === 'table') {
            for (let depth = $pos.depth; depth >= 0; depth--) {
              const node = $pos.node(depth)
              if (node?.type.name === 'table') {
                const nodePos = $pos.before(depth)
                const nodeSelection = NodeSelection.create(state.doc, nodePos)
                view.dispatch(state.tr.setSelection(nodeSelection))
                break
              }
            }
          }
          // For text, tableCell, tableRow - use the current text selection
        }
      }
    }

    const handleImageClick = (event: Event) => {
      const mouseEvent = event as MouseEvent
      const target = mouseEvent.target as HTMLElement
      const img = target.closest('img')
      if (img && !readOnlyRef.current && editor) {
        const { view, state } = editor
        const pos = view.posAtCoords({ left: mouseEvent.clientX, top: mouseEvent.clientY })
        if (pos) {
          const $pos = state.doc.resolve(pos.pos)
          // Chercher le nœud image à tous les niveaux
          for (let depth = $pos.depth; depth >= 0; depth--) {
            const node = $pos.node(depth)
            if (node?.type.name === 'image') {
              const nodePos = $pos.before(depth)
              const nodeSelection = NodeSelection.create(state.doc, nodePos)
              view.dispatch(state.tr.setSelection(nodeSelection))
              break
            }
          }
        }
      }
    }

    const editorElement = document.querySelector('.gest-editor-canvas')
    if (editorElement) {
      editorElement.addEventListener('contextmenu', handleContextMenu)
      editorElement.addEventListener('click', handleImageClick)
      return () => {
        editorElement.removeEventListener('contextmenu', handleContextMenu)
        editorElement.removeEventListener('click', handleImageClick)
      }
    }
  }, [editor, readOnly])

  const formulaPreview = useMemo(() => {
    if (!formulaSource.trim()) return ''
    try {
      return katex.renderToString(normalizeLatexSource(formulaSource), {
        displayMode: formulaMode === 'block',
        throwOnError: false,
        strict: 'ignore',
      })
    } catch {
      return ''
    }
  }, [formulaMode, formulaSource])

  if (!editor) return <div className="gest-editor-loading" aria-live="polite">Préparation de l’éditeur…</div>
  const activeEditor = editor
  const selectedImageLayout = imageLayouts.find((layout) => layout.value === editor.getAttributes('image').layout)?.value || 'block'
  const sizePercentage = Math.min((documentSize / MAX_DOCUMENT_BYTES) * 100, 100)
  const isNearLimit = sizePercentage > 80
  const isOverLimit = documentSize > MAX_DOCUMENT_BYTES

  function insertFormula() {
    const latex = normalizeLatexSource(formulaSource)
    if (!latex) {
      setFormulaError('Saisis une formule LaTeX avant de l’insérer.')
      return
    }
    if (formulaMode === 'inline') {
      if (formulaPosition.current !== null) activeEditor.chain().focus().updateInlineMath({ latex, pos: formulaPosition.current }).run()
      else activeEditor.chain().focus().insertInlineMath({ latex }).run()
    } else if (formulaPosition.current !== null) {
      activeEditor.chain().focus().updateBlockMath({ latex, pos: formulaPosition.current }).run()
    } else {
      activeEditor.chain().focus().insertBlockMath({ latex }).run()
    }
    formulaPosition.current = null
    setFormulaOpen(false)
    setFormulaError('')
  }

  function setAlignment(alignment: 'left' | 'center' | 'right') {
    const selection = activeEditor.state.selection
    let position = selection.from
    let selectedNode = activeEditor.state.doc.nodeAt(position)
    if (selectedNode?.type.name !== 'blockMath' && formulaPosition.current !== null) {
      const recentlyEditedNode = activeEditor.state.doc.nodeAt(formulaPosition.current)
      if (recentlyEditedNode?.type.name === 'blockMath') {
        position = formulaPosition.current
        selectedNode = recentlyEditedNode
      }
    }
    if (selectedNode?.type.name === 'blockMath') {
      activeEditor.chain().focus().setNodeSelection(position).updateAttributes('blockMath', { alignment }).run()
      return
    }
    activeEditor.chain().focus().setTextAlign(alignment).run()
  }

  function addPedagogicalBlock() {
    const definition = pedagogicalBlockRegistry.find((entry) => entry.type === blockKind)
    if (!definition) return
    if (!definition.legacy) {
      setEditingBlockPosition(null)
      setInitialBlockFormValues({})
      setBlockResources(getImageResources(activeEditor.state.doc.toJSON()))
      setBlockFormDefinition(definition)
      return
    }
    const attrs = { id: createPedagogicalBlockId(), kind: definition.type, title: definition.label }
    const { state, view } = activeEditor
    const { selection } = state
    if (selection.empty) {
      activeEditor.chain().focus().insertContent({ type: 'pedagogicalBlock', attrs, content: [{ type: 'paragraph' }] }).run()
      return
    }
    const range = selection.$from.blockRange(selection.$to)
    if (!range) return
    const wrapping = findWrapping(range, state.schema.nodes.pedagogicalBlock, attrs)
    if (!wrapping) return
    view.dispatch(state.tr.wrap(range, wrapping).scrollIntoView())
    view.focus()
  }

  function openAnimationDialog() {
    const model = activeEditor.isActive('interactiveAnimation') ? activeEditor.getAttributes('interactiveAnimation').model : undefined
    const currentScene = AnimationSceneSchema.safeParse(model)
    const currentTemplate = AnimationInteractiveSchema.safeParse(model)
    const resources = getImageResources(activeEditor.state.doc.toJSON())
    setBlockResources(resources)
    setAnimationMode(currentScene.success || currentTemplate.success ? 'edit' : 'insert')
    setAnimationInitial(currentScene.success ? currentScene.data : currentTemplate.success ? currentTemplate.data : undefined)
    setAnimationOpen(true)
  }

  function saveAnimation(model: AnimationEditorModel) {
    if (animationMode === 'edit' && activeEditor.isActive('interactiveAnimation')) {
      activeEditor.chain().focus().updateAttributes('interactiveAnimation', { model }).run()
    } else {
      activeEditor.chain().focus().insertContent({ type: 'interactiveAnimation', attrs: { model } }).run()
    }
    setAnimationOpen(false)
  }

  function openStructuredBlockEditor(targetPosition?: number) {
    const { selection, doc } = activeEditor.state
    const position = targetPosition ?? (() => {
      for (let depth = selection.$from.depth; depth > 0; depth -= 1) {
        const node = selection.$from.node(depth)
        if (node.type.name === 'pedagogicalBlock') {
          return selection.$from.before(depth)
        }
      }
      return null
    })()

    if (position === null) return

    const current = doc.nodeAt(position)
    if (!current) return

    const node = current
    const definition = pedagogicalBlockRegistry.find((entry) => entry.type === node.attrs.kind)
    if (!definition) return

    if (definition.legacy) {
      // Legacy block editor
      setLegacyBlockKind(node.attrs.kind as PedagogicalBlockKind)
      setLegacyBlockTitle(node.attrs.title || definition.label)
      setEditingBlockPosition(position)
      setLegacyBlockEditOpen(true)
    } else {
      // Structured block editor
      setEditingBlockPosition(position)
      setInitialBlockFormValues((current.attrs.fields || {}) as PedagogicalBlockFormValues)
      setBlockResources(getImageResources(doc.toJSON()))
      setBlockFormDefinition(definition)
    }
  }

  function saveLegacyBlock() {
    if (editingBlockPosition === null) return
    const current = activeEditor.state.doc.nodeAt(editingBlockPosition)
    if (!current) return

    activeEditor.view.dispatch(
      activeEditor.state.tr.setNodeMarkup(editingBlockPosition, undefined, {
        ...current.attrs,
        kind: legacyBlockKind,
        title: legacyBlockTitle,
      })
    )
    setLegacyBlockEditOpen(false)
    setEditingBlockPosition(null)
  }

  function submitBlockForm(values: PedagogicalBlockFormValues) {
    if (!blockFormDefinition) return
    if (editingBlockPosition === null) {
      const node = createStructuredBlock(blockFormDefinition, values)
      if (node) activeEditor.chain().focus().insertContent(node).run()
    } else {
      const current = activeEditor.state.doc.nodeAt(editingBlockPosition)
      if (!current) return
      const updated = updateStructuredBlock(current.toJSON() as JSONContent, blockFormDefinition, values)
      if (!updated || !updated.attrs) return
      activeEditor.view.dispatch(activeEditor.state.tr.setNodeMarkup(editingBlockPosition, undefined, updated.attrs))
    }
    setBlockFormDefinition(null)
    setEditingBlockPosition(null)
  }

  async function uploadImage(file?: File) {
    if (!file || !imageUpload) return
    const session = uploadSessionRef.current
    if (!session.mounted || session.editor !== activeEditor) return
    const replacementPosition = imageReplacePosition.current
    await uploadImageIntoSession({
      file,
      alt: file.name.replace(/\.[^.]+$/, ''),
      session,
      getCurrentSession: () => uploadSessionRef.current,
      imageUpload,
      replacementPosition,
      clearReplacementPosition: (position) => {
        if (imageReplacePosition.current === position) imageReplacePosition.current = null
      },
      setStatus: setUploadState,
    })
  }

  function applyTableColor(color: string | null) {
    const activeCell = getActiveTableCell(activeEditor)
    if (!activeCell) return
    const tableMap = TableMap.get(activeCell.table)
    const rowIndex = Math.floor(activeCell.mapIndex / tableMap.width)
    const columnIndex = activeCell.mapIndex % tableMap.width
    const positions = tableColorScope === 'cell'
      ? [tableMap.map[activeCell.mapIndex]]
      : tableColorScope === 'row'
        ? tableMap.map.slice(rowIndex * tableMap.width, (rowIndex + 1) * tableMap.width)
        : Array.from({ length: tableMap.height }, (_, index) => tableMap.map[index * tableMap.width + columnIndex])

    let transaction = activeEditor.state.tr
    for (const relativePosition of new Set(positions)) {
      const position = activeCell.tablePosition + 1 + relativePosition
      const node = transaction.doc.nodeAt(position)
      if (!node || !['tableHeader', 'tableCell'].includes(node.type.name)) continue
      transaction = transaction.setNodeMarkup(position, undefined, {
        ...node.attrs,
        backgroundColor: color,
      }, node.marks)
    }
    if (transaction.docChanged) activeEditor.view.dispatch(transaction)
    activeEditor.view.focus()
    setTableMenuOpen(false)
  }

  return (
    <section className={`gest-editor gest-editor-${context}`} aria-label={contextLabels[context]}>
      {!readOnly && (
        <div className="gest-editor-toolbar" role="toolbar" aria-label="Outils de mise en forme">
          <ActionButton label="Gras" active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()}><strong>G</strong></ActionButton>
          <ActionButton label="Italique" active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()}><em>I</em></ActionButton>
          <ActionButton label="Souligné" active={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()}><u>S</u></ActionButton>
          <span className="gest-editor-toolbar-separator" aria-hidden="true" />
          <ActionButton label="Titre 2" active={editor.isActive('heading', { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>T₂</ActionButton>
          <ActionButton label="Titre 3" active={editor.isActive('heading', { level: 3 })} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}>T₃</ActionButton>
          <ActionButton label="Liste à puces" active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()}>• Liste</ActionButton>
          <ActionButton label="Liste numérotée" active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()}>1. Liste</ActionButton>
          <ActionButton label="Aligner à gauche" active={editor.isActive({ textAlign: 'left' }) || (editor.isActive('blockMath') && editor.getAttributes('blockMath').alignment === 'left')} onClick={() => setAlignment('left')}>Gauche</ActionButton>
          <ActionButton label="Centrer" active={editor.isActive({ textAlign: 'center' }) || (editor.isActive('blockMath') && editor.getAttributes('blockMath').alignment === 'center')} onClick={() => setAlignment('center')}>Centrer</ActionButton>
          <ActionButton label="Aligner à droite" active={editor.isActive({ textAlign: 'right' }) || (editor.isActive('blockMath') && editor.getAttributes('blockMath').alignment === 'right')} onClick={() => setAlignment('right')}>Droite</ActionButton>
          <button className="gest-editor-tool" type="button" onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>Tableau</button>
          {editor.isActive('table') && (
            <>
              <span className="gest-editor-toolbar-separator" aria-hidden="true" />
              <button className="gest-editor-tool" type="button" onClick={() => editor.chain().focus().addRowBefore().run()} title="Ajouter une ligne avant">+Ligne avant</button>
              <button className="gest-editor-tool" type="button" onClick={() => editor.chain().focus().addRowAfter().run()} title="Ajouter une ligne après">+Ligne après</button>
              <button className="gest-editor-tool" type="button" onClick={() => editor.chain().focus().deleteRow().run()} title="Supprimer la ligne">-Ligne</button>
              <button className="gest-editor-tool" type="button" onClick={() => editor.chain().focus().addColumnBefore().run()} title="Ajouter une colonne avant">+Col avant</button>
              <button className="gest-editor-tool" type="button" onClick={() => editor.chain().focus().addColumnAfter().run()} title="Ajouter une colonne après">+Col après</button>
              <button className="gest-editor-tool" type="button" onClick={() => editor.chain().focus().deleteColumn().run()} title="Supprimer la colonne">-Col</button>
              <button className="gest-editor-tool" type="button" onClick={() => editor.chain().focus().deleteTable().run()} title="Supprimer le tableau">× Tableau</button>
              <div className="gest-editor-table-settings">
                <button
                  className="gest-editor-tool"
                  type="button"
                  aria-expanded={tableMenuOpen}
                  aria-controls="gest-table-settings-menu"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => setTableMenuOpen((open) => !open)}
                >
                  Paramètres du tableau
                </button>
                {tableMenuOpen && (
                  <div id="gest-table-settings-menu" className="gest-editor-table-settings-menu" role="group" aria-label="Couleur du tableau">
                    <label>
                      <span>Appliquer à</span>
                      <select value={tableColorScope} onChange={(event) => setTableColorScope(event.target.value as TableColorScope)}>
                        <option value="cell">Cellule sélectionnée</option>
                        <option value="row">Ligne sélectionnée</option>
                        <option value="column">Colonne sélectionnée</option>
                      </select>
                    </label>
                    <label>
                      <span>Couleur de fond</span>
                      <input
                        type="color"
                        value={tableBackgroundColor}
                        onChange={(event) => setTableBackgroundColor(event.target.value)}
                        aria-label="Choisir la couleur de fond"
                      />
                    </label>
                    <button className="gest-editor-tool" type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => applyTableColor(tableBackgroundColor)}>Appliquer</button>
                    <button className="gest-editor-tool" type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => applyTableColor(null)}>Retirer la couleur</button>
                  </div>
                )}
              </div>
            </>
          )}
          {editor.isActive('image') && <ImageSettings editor={activeEditor} layout={selectedImageLayout} onOpenAdvanced={() => setImageSettingsOpen(true)} />}
          {imageUpload && (
            <>
              <button className="gest-editor-tool" type="button" onClick={() => { const { selection } = editor.state; imageReplacePosition.current = editor.state.doc.nodeAt(selection.from)?.type.name === 'image' ? selection.from : null; imageInput.current?.click() }}>
                {editor.isActive('image') ? 'Remplacer l’image' : 'Image'}
              </button>
              <input ref={imageInput} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden aria-label="Choisir une image" onChange={(event) => { void uploadImage(event.target.files?.[0]); event.currentTarget.value = '' }} />
              <button className="gest-editor-tool" type="button" disabled={!editor.isActive('image')} onClick={() => editor.chain().focus().deleteSelection().run()}>Retirer l’image</button>
              <span role="status" aria-live="polite">{uploadState}</span>
            </>
          )}
          <label className="gest-editor-block-insert">
            <span className="gest-editor-sr-only">Type de bloc pédagogique</span>
            <select value={blockKind} onChange={(event) => setBlockKind(event.target.value as PedagogicalBlockKind)}>
              {pedagogicalBlockKinds.map((kind) => <option key={kind.value} value={kind.value}>{kind.label}</option>)}
              {pedagogicalBlockRegistry.filter((definition) => !definition.legacy).map((definition) => <option key={definition.type} value={definition.type}>{definition.label}</option>)}
            </select>
          </label>
          <button className="gest-editor-tool" type="button" onMouseDown={(event) => event.preventDefault()} onClick={addPedagogicalBlock}>＋ Bloc</button>
          <button className="gest-editor-tool animation-toolbar-button" type="button" onMouseDown={(event) => event.preventDefault()} onClick={openAnimationDialog}>
            {editor.isActive('interactiveAnimation') ? "Modifier l'animation" : 'Animation interactive'}
          </button>
          {editor.isActive('pedagogicalBlock') && <button className="gest-editor-tool" type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => openStructuredBlockEditor()}>Modifier le bloc</button>}
          <button className="gest-editor-tool" type="button" onClick={() => { formulaPosition.current = null; setFormulaMode('block'); setFormulaSource(''); setFormulaOpen(true) }}>Formule</button>
          <button className="gest-editor-tool" type="button" onClick={() => { formulaPosition.current = null; setFormulaMode('inline'); setFormulaSource(''); setFormulaOpen(true) }}>Formule en ligne</button>
          <span className="gest-editor-toolbar-separator" aria-hidden="true" />
          <ActionButton label="Annuler" onClick={() => editor.chain().focus().undo().run()} disabled={!editor.can().undo()}>↶</ActionButton>
          <ActionButton label="Rétablir" onClick={() => editor.chain().focus().redo().run()} disabled={!editor.can().redo()}>↷</ActionButton>
        </div>
      )}

      <div className={`gest-editor-quota ${isOverLimit ? 'gest-editor-quota-over' : isNearLimit ? 'gest-editor-quota-warning' : ''}`}>
        <div className="gest-editor-quota-bar">
          <div className="gest-editor-quota-fill" style={{ width: `${sizePercentage}%` }} />
        </div>
        <span className="gest-editor-quota-text">
          {formatBytes(documentSize)} / {formatBytes(MAX_DOCUMENT_BYTES)}
          {isOverLimit && <span className="gest-editor-quota-alert"> — Limite dépassée</span>}
          {isNearLimit && !isOverLimit && <span className="gest-editor-quota-warning"> — Presque plein</span>}
        </span>
      </div>

      <EditorContent editor={editor} className="gest-editor-canvas" />

      {animationOpen && <AnimationDialog initial={animationInitial} resources={blockResources} localResources={new Map(blockResources.flatMap((resource) => resource.src ? [[resource.id, resource.src] as const] : []))} onCancel={() => setAnimationOpen(false)} onSave={saveAnimation} />}
      {blockFormDefinition && <PedagogicalBlockForm key={`${blockFormDefinition.type}-${editingBlockPosition ?? 'new'}`} definition={blockFormDefinition} initialValues={initialBlockFormValues} resources={blockResources} imageUpload={imageUpload} onSubmit={submitBlockForm} onCancel={() => { setBlockFormDefinition(null); setEditingBlockPosition(null) }} />}
      {imageSettingsOpen && <ImageSettingsDialog editor={activeEditor} onClose={() => setImageSettingsOpen(false)} />}
      {contextMenuOpen && activeEditor && contextMenuElementType && <EditorContextMenu editor={activeEditor} position={contextMenuPosition} elementType={contextMenuElementType} onClose={() => setContextMenuOpen(false)} onOpenImageSettings={() => setImageSettingsOpen(true)} onReplaceImage={(imagePosition) => { imageReplacePosition.current = imagePosition; imageInput.current?.click(); }} onEditBlock={(blockPosition) => {
        setEditingBlockPosition(blockPosition)
        openStructuredBlockEditor()
      }} />}
      {legacyBlockEditOpen && (
        <div className="gest-editor-dialog-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setLegacyBlockEditOpen(false)
        }}>
          <section className="gest-editor-formula-dialog" role="dialog" aria-modal="true" aria-labelledby="gest-legacy-block-title">
            <div className="gest-editor-dialog-heading">
              <div><span className="gest-editor-eyebrow">BLOC PÉDAGOGIQUE</span><h2 id="gest-legacy-block-title">Modifier le bloc</h2></div>
              <button className="gest-editor-close" type="button" onClick={() => setLegacyBlockEditOpen(false)} aria-label="Fermer">×</button>
            </div>
            <div style={{ display: 'grid', gap: '16px' }}>
              <div>
                <label className="gest-editor-formula-label" htmlFor="gest-legacy-block-kind">Type de bloc</label>
                <select
                  id="gest-legacy-block-kind"
                  value={legacyBlockKind}
                  onChange={(event) => setLegacyBlockKind(event.target.value as PedagogicalBlockKind)}
                  style={{ width: '100%', minHeight: '40px', padding: '8px', border: '1px solid #d9e2ee', borderRadius: '8px', background: 'white', color: '#17324d', font: 'inherit' }}
                >
                  {pedagogicalBlockKinds.map((kind) => <option key={kind.value} value={kind.value}>{kind.label}</option>)}
                </select>
              </div>
              <div>
                <label className="gest-editor-formula-label" htmlFor="gest-legacy-block-title">Titre du bloc</label>
                <input
                  id="gest-legacy-block-title"
                  type="text"
                  value={legacyBlockTitle}
                  onChange={(event) => setLegacyBlockTitle(event.target.value)}
                  style={{ width: '100%', minHeight: '40px', padding: '8px', border: '1px solid #d9e2ee', borderRadius: '8px', color: '#17324d', font: 'inherit' }}
                />
              </div>
            </div>
            <div className="gest-editor-dialog-actions">
              <button className="gest-editor-tool" type="button" onClick={() => setLegacyBlockEditOpen(false)}>Annuler</button>
              <button className="gest-editor-primary" type="button" onClick={saveLegacyBlock}>Enregistrer</button>
            </div>
          </section>
        </div>
      )}

      {formulaOpen && (
        <div className="gest-editor-dialog-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setFormulaOpen(false)
        }}>
          <section className="gest-editor-formula-dialog" role="dialog" aria-modal="true" aria-labelledby="gest-formula-title">
            <div className="gest-editor-dialog-heading">
              <div><span className="gest-editor-eyebrow">ÉDITEUR SCIENTIFIQUE</span><h2 id="gest-formula-title">Insérer une formule</h2></div>
              <button className="gest-editor-close" type="button" onClick={() => setFormulaOpen(false)} aria-label="Fermer">×</button>
            </div>
            <label className="gest-editor-formula-label" htmlFor="gest-formula-source">Expression LaTeX</label>
            <textarea
              autoFocus
              id="gest-formula-source"
              value={formulaSource}
              onChange={(event) => { setFormulaSource(event.target.value); setFormulaError('') }}
              placeholder="Ex. : \\frac{-b \\pm \\sqrt{\\Delta}}{2a}"
              rows={4}
            />
            <div className="gest-editor-formula-preview" aria-label="Aperçu de la formule">
              {formulaPreview
                ? <span dangerouslySetInnerHTML={{ __html: formulaPreview }} />
                : <span className="gest-editor-preview-placeholder">L’aperçu apparaîtra ici.</span>}
            </div>
            {formulaError && <p className="gest-editor-formula-error" role="alert">{formulaError}</p>}
            <div className="gest-editor-dialog-actions">
              <button className="gest-editor-tool" type="button" onClick={() => setFormulaOpen(false)}>Annuler</button>
              <button className="gest-editor-primary" type="button" onClick={insertFormula}>Insérer</button>
            </div>
          </section>
        </div>
      )}
    </section>
  )
}

function ActionButton({
  label,
  active = false,
  disabled = false,
  onClick,
  children,
}: {
  label: string
  active?: boolean
  disabled?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      className={`gest-editor-tool${active ? ' is-active' : ''}`}
      type="button"
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      onMouseDown={(event) => event.preventDefault()}
    >
      {children}
    </button>
  )
}

function ImageSettings({ editor, layout, onOpenAdvanced }: { editor: TiptapEditor; layout: ImageLayout; onOpenAdvanced: () => void }) {
  const attributes = editor.getAttributes('image')
  const position = editor.state.selection.from
  const storedWidth = positiveImageDimension(attributes.width)
  const storedHeight = positiveImageDimension(attributes.height)
  const selectionKey = `${position}:${attributes.src || ''}:${storedWidth || ''}:${storedHeight || ''}:${attributes.lockAspectRatio !== false}`
  const dimensions = readSelectedImageDimensions(editor, storedWidth, storedHeight)
  const [widthInput, setWidthInput] = useState(String(storedWidth || dimensions.width))
  const [heightInput, setHeightInput] = useState(String(storedHeight || dimensions.height))
  const [lockAspectRatio, setLockAspectRatio] = useState(attributes.lockAspectRatio !== false)
  const opacity = attributes.opacity ?? 100
  const rotation = attributes.rotation ?? 0

  useEffect(() => {
    const currentAttributes = editor.getAttributes('image')
    const currentWidth = positiveImageDimension(currentAttributes.width)
    const currentHeight = positiveImageDimension(currentAttributes.height)
    const currentDimensions = readSelectedImageDimensions(editor, currentWidth, currentHeight)
    setWidthInput(String(currentWidth || currentDimensions.width))
    setHeightInput(String(currentHeight || currentDimensions.height))
    setLockAspectRatio(currentAttributes.lockAspectRatio !== false)
  }, [editor, selectionKey])

  const ratio = storedWidth && storedHeight
    ? storedWidth / storedHeight
    : dimensions.ratio
  const updateSize = (dimension: 'width' | 'height', value: string) => {
    if (dimension === 'width') setWidthInput(value)
    else setHeightInput(value)
    const parsed = Number(value)
    if (!Number.isFinite(parsed) || parsed <= 0) return
    const rounded = Math.round(parsed)
    const next = dimension === 'width'
      ? { width: rounded, ...(lockAspectRatio ? { height: Math.max(1, Math.round(rounded / ratio)) } : {}) }
      : { height: rounded, ...(lockAspectRatio ? { width: Math.max(1, Math.round(rounded * ratio)) } : {}) }
    editor.chain().focus().updateAttributes('image', next).run()
  }

  const rotateLeft = () => {
    const newRotation = ((rotation - 90) % 360 + 360) % 360
    editor.chain().focus().updateAttributes('image', { rotation: newRotation }).run()
  }

  const rotateRight = () => {
    const newRotation = (rotation + 90) % 360
    editor.chain().focus().updateAttributes('image', { rotation: newRotation }).run()
  }

  const toggleFlipHorizontal = () => {
    editor.chain().focus().updateAttributes('image', { flipHorizontal: !attributes.flipHorizontal }).run()
  }

  const toggleFlipVertical = () => {
    editor.chain().focus().updateAttributes('image', { flipVertical: !attributes.flipVertical }).run()
  }

  return <>
    <label className="gest-editor-image-layout">
      <span>Disposition de l’image</span>
      <select
        aria-label="Disposition de l’image sélectionnée"
        value={layout}
        onChange={(event) => editor.chain().focus().updateAttributes('image', { layout: event.target.value as ImageLayout }).run()}
      >
        {imageLayouts.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
      </select>
    </label>
    <div className="gest-editor-image-size" role="group" aria-label="Taille de l’image sélectionnée">
      <label><span>Largeur (px)</span><input type="number" min="1" max="5000" value={widthInput} onChange={(event) => updateSize('width', event.target.value)} onBlur={() => { if (!widthInput) setWidthInput(String(storedWidth || dimensions.width)) }} /></label>
      <span className="gest-editor-image-size-times" aria-hidden="true">×</span>
      <label><span>Hauteur (px)</span><input type="number" min="1" max="5000" value={heightInput} onChange={(event) => updateSize('height', event.target.value)} onBlur={() => { if (!heightInput) setHeightInput(String(storedHeight || dimensions.height)) }} /></label>
      <label className="gest-editor-image-ratio"><input type="checkbox" checked={lockAspectRatio} onChange={(event) => {
        const locked = event.target.checked
        setLockAspectRatio(locked)
        const width = positiveImageDimension(widthInput) || dimensions.width
        const height = positiveImageDimension(heightInput) || dimensions.height
        editor.chain().focus().updateAttributes('image', {
          lockAspectRatio: locked,
          ...(locked ? { width, height: Math.max(1, Math.round(width / ratio)) } : { width, height }),
        }).run()
      }} /><span>Proportions</span></label>
    </div>
    <div className="gest-editor-image-opacity" role="group" aria-label="Opacité de l'image">
      <label><span>Opacité</span><input type="range" min="0" max="100" value={opacity} onChange={(event) => editor.chain().focus().updateAttributes('image', { opacity: Number(event.target.value) }).run()} /><span>{opacity}%</span></label>
    </div>
    <div className="gest-editor-image-rotation" role="group" aria-label="Rotation de l'image">
      <button type="button" onClick={rotateLeft} title="Pivoter à gauche">↺</button>
      <span>{rotation}°</span>
      <button type="button" onClick={rotateRight} title="Pivoter à droite">↻</button>
    </div>
    <div className="gest-editor-image-flip" role="group" aria-label="Retournement de l'image">
      <button type="button" onClick={toggleFlipHorizontal} className={attributes.flipHorizontal ? 'is-active' : ''} title="Retournement horizontal">↔</button>
      <button type="button" onClick={toggleFlipVertical} className={attributes.flipVertical ? 'is-active' : ''} title="Retournement vertical">↕</button>
    </div>
    <button className="gest-editor-tool gest-editor-advanced-settings" type="button" onClick={onOpenAdvanced}>Paramètres avancés</button>
  </>
}

function positiveImageDimension(value: unknown): number | null {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : null
}

function readSelectedImageDimensions(editor: TiptapEditor, width: number | null, height: number | null) {
  const nodeDom = editor.view.nodeDOM(editor.state.selection.from)
  const image = nodeDom instanceof HTMLImageElement
    ? nodeDom
    : nodeDom instanceof HTMLElement ? nodeDom.querySelector('img') : null
  const renderedWidth = image?.getBoundingClientRect().width || 0
  const renderedHeight = image?.getBoundingClientRect().height || 0
  const imageWidth = width || (renderedWidth > 0 ? renderedWidth : image?.naturalWidth) || 640
  const imageHeight = height || (renderedHeight > 0 ? renderedHeight : image?.naturalHeight) || 480
  const ratio = image?.naturalWidth && image.naturalHeight
    ? image.naturalWidth / image.naturalHeight
    : imageWidth / imageHeight
  return { width: Math.max(1, Math.round(imageWidth)), height: Math.max(1, Math.round(imageHeight)), ratio: ratio > 0 ? ratio : 4 / 3 }
}
