import { useEffect, useRef, useState } from 'react'
import type { Editor as TiptapEditor } from '@tiptap/core'
import { pedagogicalBlockRegistry } from '../blockRegistry'

type ElementType = 'text' | 'image' | 'table' | 'pedagogicalBlock' | 'tableCell' | 'tableRow'

interface EditorContextMenuProps {
  editor: TiptapEditor
  position: { x: number; y: number }
  elementType: ElementType
  onClose: () => void
  onOpenImageSettings: () => void
  onReplaceImage: (imagePosition: number) => void
  onEditBlock: (blockPosition: number) => void
}

export function EditorContextMenu({
  editor,
  position,
  elementType,
  onClose,
  onOpenImageSettings,
  onReplaceImage,
  onEditBlock,
}: EditorContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null)
  const [menuPosition, setMenuPosition] = useState(position)
  const [blockPosition, setBlockPosition] = useState<number | null>(null)

  // Capture the block position when the menu opens for pedagogical blocks
  useEffect(() => {
    if (elementType === 'pedagogicalBlock') {
      for (let depth = editor.state.selection.$from.depth; depth > 0; depth--) {
        const node = editor.state.selection.$from.node(depth)
        if (node?.type.name === 'pedagogicalBlock') {
          setBlockPosition(editor.state.selection.$from.before(depth))
          break
        }
      }
    }
  }, [elementType, editor])

  useEffect(() => {
    const menu = menuRef.current
    if (!menu) return

    const rect = menu.getBoundingClientRect()
    const viewportWidth = window.innerWidth
    const viewportHeight = window.innerHeight

    let adjustedX = position.x
    let adjustedY = position.y

    if (position.x + rect.width > viewportWidth) {
      adjustedX = viewportWidth - rect.width - 10
    }
    if (position.y + rect.height > viewportHeight) {
      adjustedY = viewportHeight - rect.height - 10
    }

    setMenuPosition({ x: adjustedX, y: adjustedY })
  }, [position])

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose()
      }
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleEscape)

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [onClose])

  const handleEditBlock = () => {
    if (blockPosition !== null) {
      onEditBlock(blockPosition)
    }
    onClose()
  }

  const handleImageSettings = () => {
    onOpenImageSettings()
    onClose()
  }

  const handleReplaceImage = () => {
    const { from } = editor.state.selection
    const node = editor.state.doc.nodeAt(from)
    if (node?.type.name === 'image') {
      onReplaceImage(from)
    }
    onClose()
  }

  const handleDelete = () => {
    editor.chain().focus().deleteSelection().run()
    onClose()
  }

  const handleCopy = () => {
    const { from } = editor.state.selection
    const node = editor.state.doc.nodeAt(from)
    if (node) {
      const html = editor.view.nodeDOM(from) as HTMLElement
      if (html) {
        const range = document.createRange()
        range.selectNode(html)
        const selection = window.getSelection()
        selection?.removeAllRanges()
        selection?.addRange(range)
        document.execCommand('copy')
        selection?.removeAllRanges()
      }
    }
    onClose()
  }

  const handleCut = () => {
    handleCopy()
    editor.chain().focus().deleteSelection().run()
  }

  const handleBold = () => {
    editor.chain().focus().toggleBold().run()
    onClose()
  }

  const handleItalic = () => {
    editor.chain().focus().toggleItalic().run()
    onClose()
  }

  const handleUnderline = () => {
    editor.chain().focus().toggleUnderline().run()
    onClose()
  }

  const handleHeading = (level: 1 | 2 | 3) => {
    editor.chain().focus().toggleHeading({ level }).run()
    onClose()
  }

  const handleAlign = (alignment: 'left' | 'center' | 'right') => {
    editor.chain().focus().setTextAlign(alignment).run()
    onClose()
  }

  const handleAddRowAbove = () => {
    editor.chain().focus().addRowBefore().run()
    onClose()
  }

  const handleAddRowBelow = () => {
    editor.chain().focus().addRowAfter().run()
    onClose()
  }

  const handleAddColumnLeft = () => {
    editor.chain().focus().addColumnBefore().run()
    onClose()
  }

  const handleAddColumnRight = () => {
    editor.chain().focus().addColumnAfter().run()
    onClose()
  }

  const handleDeleteRow = () => {
    editor.chain().focus().deleteRow().run()
    onClose()
  }

  const handleDeleteColumn = () => {
    editor.chain().focus().deleteColumn().run()
    onClose()
  }

  const handleDeleteTable = () => {
    editor.chain().focus().deleteTable().run()
    onClose()
  }

  // Get block type for display
  const blockDefinition = elementType === 'pedagogicalBlock'
    ? pedagogicalBlockRegistry.find((def) => def.type === editor.getAttributes('pedagogicalBlock').kind)
    : null

  return (
    <div
      ref={menuRef}
      className="gest-editor-context-menu"
      style={{ left: `${menuPosition.x}px`, top: `${menuPosition.y}px` }}
      role="menu"
      aria-label="Menu contextuel de l'éditeur"
    >
      {elementType === 'pedagogicalBlock' && (
        <>
          <button type="button" onClick={handleEditBlock} role="menuitem">
            <span>✏️</span> Modifier le bloc ({blockDefinition?.label || 'Bloc'})
          </button>
          <div className="gest-editor-context-menu-separator" />
        </>
      )}

      {elementType === 'image' && (
        <>
          <button type="button" onClick={handleImageSettings} role="menuitem">
            <span>⚙️</span> Modifier les paramètres
          </button>
          <button type="button" onClick={handleReplaceImage} role="menuitem">
            <span>🔄</span> Remplacer l'image
          </button>
          <div className="gest-editor-context-menu-separator" />
        </>
      )}

      {elementType === 'text' && (
        <>
          <button type="button" onClick={handleBold} role="menuitem">
            <span>B</span> Gras
          </button>
          <button type="button" onClick={handleItalic} role="menuitem">
            <span>I</span> Italique
          </button>
          <button type="button" onClick={handleUnderline} role="menuitem">
            <span>U</span> Souligné
          </button>
          <div className="gest-editor-context-menu-separator" />
          <button type="button" onClick={() => handleHeading(2)} role="menuitem">
            <span>H2</span> Titre 2
          </button>
          <button type="button" onClick={() => handleHeading(3)} role="menuitem">
            <span>H3</span> Titre 3
          </button>
          <div className="gest-editor-context-menu-separator" />
          <button type="button" onClick={() => handleAlign('left')} role="menuitem">
            <span>⫷</span> Aligner à gauche
          </button>
          <button type="button" onClick={() => handleAlign('center')} role="menuitem">
            <span>≡</span> Centrer
          </button>
          <button type="button" onClick={() => handleAlign('right')} role="menuitem">
            <span>⫸</span> Aligner à droite
          </button>
        </>
      )}

      {elementType === 'table' && (
        <>
          <button type="button" onClick={handleAddRowAbove} role="menuitem">
            <span>+</span> Ajouter une ligne avant
          </button>
          <button type="button" onClick={handleAddRowBelow} role="menuitem">
            <span>+</span> Ajouter une ligne après
          </button>
          <button type="button" onClick={handleAddColumnLeft} role="menuitem">
            <span>+</span> Ajouter une colonne avant
          </button>
          <button type="button" onClick={handleAddColumnRight} role="menuitem">
            <span>+</span> Ajouter une colonne après
          </button>
          <div className="gest-editor-context-menu-separator" />
          <button type="button" onClick={handleDeleteRow} role="menuitem">
            <span>−</span> Supprimer la ligne
          </button>
          <button type="button" onClick={handleDeleteColumn} role="menuitem">
            <span>−</span> Supprimer la colonne
          </button>
          <div className="gest-editor-context-menu-separator" />
          <button type="button" onClick={handleDeleteTable} role="menuitem">
            <span>🗑️</span> Supprimer le tableau
          </button>
        </>
      )}

      {elementType === 'tableCell' && (
        <>
          <button type="button" onClick={handleAddRowAbove} role="menuitem">
            <span>+</span> Ajouter une ligne avant
          </button>
          <button type="button" onClick={handleAddRowBelow} role="menuitem">
            <span>+</span> Ajouter une ligne après
          </button>
          <button type="button" onClick={handleAddColumnLeft} role="menuitem">
            <span>+</span> Ajouter une colonne avant
          </button>
          <button type="button" onClick={handleAddColumnRight} role="menuitem">
            <span>+</span> Ajouter une colonne après
          </button>
          <div className="gest-editor-context-menu-separator" />
          <button type="button" onClick={handleDeleteRow} role="menuitem">
            <span>−</span> Supprimer la ligne
          </button>
          <button type="button" onClick={handleDeleteColumn} role="menuitem">
            <span>−</span> Supprimer la colonne
          </button>
        </>
      )}

      {(elementType === 'text' || elementType === 'image' || elementType === 'pedagogicalBlock') && (
        <>
          <button type="button" onClick={handleCopy} role="menuitem">
            <span>📋</span> Copier
          </button>
          <button type="button" onClick={handleCut} role="menuitem">
            <span>✂️</span> Couper
          </button>
        </>
      )}

      {(elementType === 'text' || elementType === 'image' || elementType === 'pedagogicalBlock' || elementType === 'table') && (
        <>
          <div className="gest-editor-context-menu-separator" />
          <button type="button" onClick={handleDelete} className="gest-editor-context-menu-danger" role="menuitem">
            <span>🗑️</span> Supprimer
          </button>
        </>
      )}
    </div>
  )
}
