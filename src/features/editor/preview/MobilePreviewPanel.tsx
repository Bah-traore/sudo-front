import { useMemo, useRef, useState } from 'react'
import type { JSONContent } from '@tiptap/core'
import { EditorContent, useEditor } from '@tiptap/react'
import { useDebouncedValue } from '../../../hooks/useDebouncedValue'
import { usePreviewStore, deviceSizes } from './previewStore'
import { createLessonExtensions } from '../extensions/lessonExtensions'
import { PhoneFrame } from './PhoneFrame'
import './mobile-preview-panel.css'

interface MobilePreviewPanelProps {
  content: JSONContent
}

export function MobilePreviewPanel({ content }: MobilePreviewPanelProps) {
  const { isOpen, deviceKey, textScale, theme, close } = usePreviewStore()
  const containerRef = useRef<HTMLDivElement>(null)
  const [scale] = useState(1)

  const device = deviceSizes[deviceKey]
  const debouncedContent = useDebouncedValue(content, 250)

  const extensions = useMemo(() => createLessonExtensions(), [])

  const editor = useEditor({
    extensions,
    content: debouncedContent,
    editable: false,
    immediatelyRender: false,
  })

  const textStyle = useMemo(() => {
    const fontSize = (textScale / 100) * 16
    return { fontSize: `${fontSize}px` }
  }, [textScale])

  const themeClass = theme === 'dark' ? 'phone-preview-dark' : 'phone-preview-light'

  return (
    <aside
      ref={containerRef}
      className={`mobile-preview-panel ${isOpen ? 'mobile-preview-panel-open' : ''} ${themeClass}`}
      aria-label="Aperçu mobile"
    >
      <div className="mobile-preview-header">
        <h2 className="mobile-preview-title">Aperçu mobile</h2>
        <button
          className="mobile-preview-close"
          type="button"
          onClick={close}
          aria-label="Fermer l'aperçu"
        >
          ×
        </button>
      </div>

      <div className="mobile-preview-viewport">
        <div
          className="mobile-preview-scale-wrapper"
          style={{ transform: `scale(${scale})` }}
        >
          <PhoneFrame device={device}>
            <div
              className="phone-preview-content"
              style={textStyle}
            >
              {editor && <EditorContent editor={editor} />}
            </div>
          </PhoneFrame>
        </div>
      </div>
    </aside>
  )
}
