import { useState } from 'react'
import type { Editor as TiptapEditor } from '@tiptap/core'
import { wrappingStyles, type WrappingStyle } from '../extensions/createPedagogicalExtensions'

interface ImageSettingsDialogProps {
  editor: TiptapEditor
  onClose: () => void
}

export function ImageSettingsDialog({ editor, onClose }: ImageSettingsDialogProps) {
  const attributes = editor.getAttributes('image')

  const [width, setWidth] = useState(attributes.width ?? '')
  const [height, setHeight] = useState(attributes.height ?? '')
  const [opacity, setOpacity] = useState(attributes.opacity ?? 100)
  const [rotation, setRotation] = useState(attributes.rotation ?? 0)
  const [flipHorizontal, setFlipHorizontal] = useState(attributes.flipHorizontal ?? false)
  const [flipVertical, setFlipVertical] = useState(attributes.flipVertical ?? false)
  const [wrappingStyle, setWrappingStyle] = useState<WrappingStyle>(attributes.wrappingStyle ?? 'inline')
  const [textDistanceTop, setTextDistanceTop] = useState(attributes.textDistanceTop ?? 0)
  const [textDistanceBottom, setTextDistanceBottom] = useState(attributes.textDistanceBottom ?? 0)
  const [textDistanceLeft, setTextDistanceLeft] = useState(attributes.textDistanceLeft ?? 0)
  const [textDistanceRight, setTextDistanceRight] = useState(attributes.textDistanceRight ?? 0)
  const [altText, setAltText] = useState(attributes.altText ?? '')

  const handleSave = () => {
    const currentAttrs = editor.getAttributes('image')
    editor.chain().focus().updateAttributes('image', {
      width: width ? Number(width) : null,
      height: height ? Number(height) : null,
      layout: currentAttrs.layout,
      lockAspectRatio: currentAttrs.lockAspectRatio,
      opacity,
      rotation,
      flipHorizontal,
      flipVertical,
      wrappingStyle,
      textDistanceTop,
      textDistanceBottom,
      textDistanceLeft,
      textDistanceRight,
      textMargins: {
        top: textDistanceTop,
        bottom: textDistanceBottom,
        left: textDistanceLeft,
        right: textDistanceRight,
      },
      altText,
    }).run()
    onClose()
  }

  const rotateLeft = () => setRotation((prev: number) => (prev - 90 + 360) % 360)
  const rotateRight = () => setRotation((prev: number) => (prev + 90) % 360)

  return (
    <div className="gest-editor-dialog-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section className="gest-editor-image-settings-dialog" role="dialog" aria-modal="true" aria-labelledby="gest-image-settings-title">
        <div className="gest-editor-dialog-heading">
          <div><span className="gest-editor-eyebrow">IMAGE</span><h2 id="gest-image-settings-title">Paramètres avancés</h2></div>
          <button className="gest-editor-close" type="button" onClick={onClose} aria-label="Fermer">×</button>
        </div>

        <div className="gest-editor-image-settings-section">
          <h3>Taille</h3>
          <div className="gest-editor-image-size-controls">
            <label>
              <span>Largeur (px)</span>
              <input
                type="number"
                min="1"
                max="5000"
                value={width}
                onChange={(e) => setWidth(e.target.value)}
              />
            </label>
            <label>
              <span>Hauteur (px)</span>
              <input
                type="number"
                min="1"
                max="5000"
                value={height}
                onChange={(e) => setHeight(e.target.value)}
              />
            </label>
          </div>
        </div>

        <div className="gest-editor-image-settings-section">
          <h3>Habillage du texte</h3>
          <div className="gest-editor-wrapping-style">
            <span>Style d'habillage</span>
            <div className="gest-editor-wrapping-options">
              {wrappingStyles.map((style) => (
                <button
                  key={style.value}
                  type="button"
                  className={`gest-editor-wrapping-option ${wrappingStyle === style.value ? 'is-active' : ''}`}
                  onClick={() => setWrappingStyle(style.value)}
                  title={style.label}
                >
                  <WrappingIcon type={style.icon} />
                </button>
              ))}
            </div>
          </div>
          <div className="gest-editor-text-distance">
            <span>Distance du texte</span>
            <div className="gest-editor-distance-inputs">
              <label><span>En haut</span><input type="number" value={textDistanceTop} onChange={(e) => setTextDistanceTop(Number(e.target.value))} /></label>
              <label><span>En bas</span><input type="number" value={textDistanceBottom} onChange={(e) => setTextDistanceBottom(Number(e.target.value))} /></label>
              <label><span>À gauche</span><input type="number" value={textDistanceLeft} onChange={(e) => setTextDistanceLeft(Number(e.target.value))} /></label>
              <label><span>À droite</span><input type="number" value={textDistanceRight} onChange={(e) => setTextDistanceRight(Number(e.target.value))} /></label>
            </div>
          </div>
        </div>

        <div className="gest-editor-image-settings-section">
          <h3>Opacité</h3>
          <div className="gest-editor-opacity-control">
            <input 
              type="range" 
              min="0" 
              max="100" 
              value={opacity} 
              onChange={(e) => setOpacity(Number(e.target.value))}
            />
            <span>{opacity}%</span>
          </div>
        </div>

        <div className="gest-editor-image-settings-section">
          <h3>Rotation</h3>
          <div className="gest-editor-rotation-controls">
            <button type="button" onClick={rotateLeft} title="Pivoter à gauche">↺</button>
            <span>{rotation}°</span>
            <button type="button" onClick={rotateRight} title="Pivoter à droite">↻</button>
          </div>
          <div className="gest-editor-flip-controls">
            <label>
              <input type="checkbox" checked={flipHorizontal} onChange={(e) => setFlipHorizontal(e.target.checked)} />
              <span>Retournement horizontal</span>
            </label>
            <label>
              <input type="checkbox" checked={flipVertical} onChange={(e) => setFlipVertical(e.target.checked)} />
              <span>Retournement vertical</span>
            </label>
          </div>
        </div>

        <div className="gest-editor-image-settings-section">
          <h3>Texte de remplacement</h3>
          <label>
            <span className="gest-editor-sr-only">Texte alternatif pour l'accessibilité</span>
            <input 
              type="text" 
              value={altText} 
              onChange={(e) => setAltText(e.target.value)}
              placeholder="Décrire l'image pour l'accessibilité"
            />
          </label>
        </div>

        <div className="gest-editor-dialog-actions">
          <button className="gest-editor-tool" type="button" onClick={onClose}>Annuler</button>
          <button className="gest-editor-primary" type="button" onClick={handleSave}>Appliquer</button>
        </div>
      </section>
    </div>
  )
}

function WrappingIcon({ type }: { type: string }) {
  const icons: Record<string, React.ReactNode> = {
    inline: <InlineIcon />,
    square: <SquareIcon />,
    tight: <TightIcon />,
    top: <TopIcon />,
    bottom: <BottomIcon />,
    through: <ThroughIcon />,
  }
  return icons[type] || <InlineIcon />
}

function InlineIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="3" width="8" height="8" />
      <line x1="3" y1="14" x2="21" y2="14" />
      <line x1="3" y1="18" x2="21" y2="18" />
      <line x1="3" y1="22" x2="21" y2="22" />
    </svg>
  )
}

function SquareIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="3" width="8" height="8" />
      <line x1="14" y1="3" x2="21" y2="3" />
      <line x1="14" y1="7" x2="21" y2="7" />
      <line x1="14" y1="11" x2="21" y2="11" />
      <line x1="3" y1="14" x2="21" y2="14" />
      <line x1="3" y1="18" x2="21" y2="18" />
      <line x1="3" y1="22" x2="21" y2="22" />
    </svg>
  )
}

function TightIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="3" width="8" height="8" />
      <line x1="13" y1="3" x2="21" y2="3" />
      <line x1="13" y1="7" x2="21" y2="7" />
      <line x1="13" y1="11" x2="21" y2="11" />
      <line x1="3" y1="14" x2="21" y2="14" />
      <line x1="3" y1="18" x2="21" y2="18" />
      <line x1="3" y1="22" x2="21" y2="22" />
    </svg>
  )
}

function TopIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="3" width="8" height="8" />
      <line x1="3" y1="14" x2="21" y2="14" />
      <line x1="3" y1="18" x2="21" y2="18" />
      <line x1="3" y1="22" x2="21" y2="22" />
    </svg>
  )
}

function BottomIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <line x1="3" y1="3" x2="21" y2="3" />
      <line x1="3" y1="7" x2="21" y2="7" />
      <line x1="3" y1="11" x2="21" y2="11" />
      <rect x="3" y="13" width="8" height="8" />
    </svg>
  )
}

function ThroughIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <line x1="3" y1="3" x2="21" y2="3" />
      <rect x="7" y="7" width="8" height="8" />
      <line x1="3" y1="18" x2="21" y2="18" />
      <line x1="3" y1="22" x2="21" y2="22" />
    </svg>
  )
}
