import { useEffect, useRef, useState } from 'react'
import type { Editor as TiptapEditor } from '@tiptap/core'

interface ImageContextMenuProps {
  editor: TiptapEditor
  position: { x: number; y: number }
  onClose: () => void
  onOpenSettings: () => void
  onReplaceImage: (imagePosition: number) => void
}

export function ImageContextMenu({ editor, position, onClose, onOpenSettings, onReplaceImage }: ImageContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null)
  const [menuPosition, setMenuPosition] = useState(position)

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

  const handleSettings = () => {
    onOpenSettings()
    onClose()
  }

  const handleReplace = () => {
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

  return (
    <div
      ref={menuRef}
      className="gest-editor-context-menu"
      style={{ left: `${menuPosition.x}px`, top: `${menuPosition.y}px` }}
      role="menu"
      aria-label="Menu contextuel de l'image"
    >
      <button type="button" onClick={handleSettings} role="menuitem">
        <span>⚙️</span> Modifier les paramètres
      </button>
      <button type="button" onClick={handleReplace} role="menuitem">
        <span>🔄</span> Remplacer l'image
      </button>
      <button type="button" onClick={handleCopy} role="menuitem">
        <span>📋</span> Copier l'image
      </button>
      <div className="gest-editor-context-menu-separator" />
      <button type="button" onClick={handleDelete} className="gest-editor-context-menu-danger" role="menuitem">
        <span>🗑️</span> Supprimer l'image
      </button>
    </div>
  )
}
