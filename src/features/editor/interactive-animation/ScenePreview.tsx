import { useEffect, useId, useMemo, useState } from 'react'
import type { KeyboardEvent, ReactNode, SVGProps } from 'react'
import katex from 'katex'
import { SCENE_VECTOR_LAYOUT_DEFAULT, type AnimationScene, type SceneVectorDocument, type SceneVectorNode, type SceneVectorStyle } from './sceneSchema'
import { createInitialSceneControlState, evaluateScene, formatSceneValue, type RenderedSceneElement, type SceneControlState, type SceneGeometry } from './sceneRuntime'
import 'katex/dist/katex.min.css'

interface ScenePreviewProps {
  scene: AnimationScene
  localResources?: ReadonlyMap<string, string>
  onControlChange?: (values: SceneControlState) => void
}

const emptyResourceMap: ReadonlyMap<string, string> = new Map()

export function ScenePreview({ scene, localResources = emptyResourceMap, onControlChange }: ScenePreviewProps) {
  const instanceId = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const controlSignature = JSON.stringify(scene.controles)
  const [controlValues, setControlValues] = useState(() => createInitialSceneControlState(scene))
  const [selectedFicheId, setSelectedFicheId] = useState<string | null>(null)
  const [reduceMotion, setReduceMotion] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)

  useEffect(() => {
    setControlValues(createInitialSceneControlState(scene))
    setSelectedFicheId(null)
  }, [scene.id, controlSignature])

  const rendering = useMemo(() => {
    try { return { scene: evaluateScene(scene, controlValues, localResources), error: null as string | null } }
    catch (error) { return { scene: null, error: error instanceof Error ? error.message : 'La scène ne peut pas être dessinée.' } }
  }, [scene, controlValues, localResources])

  const selectedFiche = scene.fiches.find((fiche) => fiche.id === selectedFicheId)
  const viewport = scene.repere.viewport || { width: 100, height: 100 }
  const updateControl = (id: string, value: number | boolean) => {
    const next = { ...controlValues, [id]: value }
    setControlValues(next)
    onControlChange?.(next)
  }
  const reset = () => {
    const initial = createInitialSceneControlState(scene)
    setControlValues(initial)
    setSelectedFicheId(null)
    onControlChange?.(initial)
  }

  return (
    <article className={`animation-preview scene-preview${reduceMotion ? ' animation-preview-reduced' : ''}`} aria-label={scene.texte_alternatif}>
      <header className="animation-preview-heading">
        <div><span className="animation-preview-kicker">SCÈNE · SCHÉMA V{scene.schema_version}</span><h3>{scene.titre}</h3><p>{scene.consigne}</p></div>
        <button className="animation-reset" type="button" onClick={reset}>Réinitialiser</button>
      </header>

      <div className="scene-control-list" aria-label="Contrôles de la scène">
        {scene.controles.map((control, index) => {
          const inputId = `${instanceId}-control-${index}`
          const value = controlValues[control.id]
          if (control.type === 'curseur') {
            const current = typeof value === 'number' ? value : control.valeur_init
            return <div className="scene-control" key={control.id}>
              <label className="animation-range-label" htmlFor={inputId}><span>{control.label}</span><output>{formatSceneValue(current, decimalPlaces(control.pas))} {control.unite}</output></label>
              <input id={inputId} className="animation-range" type="range" min={control.min} max={control.max} step={control.pas} value={current} onChange={(event) => updateControl(control.id, Number(event.target.value))} />
            </div>
          }
          if (control.type === 'boutons') {
            const current = typeof value === 'number' ? value : control.valeur_init
            return <div className="scene-control" key={control.id}>
              <span className="scene-control-label" id={`${inputId}-label`}>{control.label}</span>
              <div className="scene-control-options" role="group" aria-labelledby={`${inputId}-label`}>
                {control.options.map((option, optionIndex) => <button key={`${option.valeur}-${optionIndex}`} className="animation-zone-button" type="button" aria-pressed={option.valeur === current} onClick={() => updateControl(control.id, option.valeur)}>{option.label}</button>)}
              </div>
            </div>
          }
          return <label className="scene-toggle-control" key={control.id}>
            <input id={inputId} type="checkbox" checked={typeof value === 'boolean' ? value : control.valeur_init} onChange={(event) => updateControl(control.id, event.target.checked)} />
            <span>{control.label}</span>
          </label>
        })}
      </div>

      {rendering.scene ? (
        <div className="scene-svg-wrap">
          <svg className="scene-svg" viewBox={`0 0 ${viewport.width} ${viewport.height}`} preserveAspectRatio="xMidYMid meet" role="group" aria-label={scene.texte_alternatif} style={{ aspectRatio: String(rendering.scene.ratio) }}>
            {scene.illustration && <SceneVectorDocumentView document={scene.illustration} viewport={viewport} prefix={`${instanceId}-svg`} />}
            {rendering.scene.layers.map((layer) => <g key={layer.id} aria-label={layer.label}>
              <g transform={`translate(50 50) scale(${layer.transform.scale}) translate(-50 -50)`}>
                <g transform={`rotate(${layer.transform.rotation} 50 50)`}>
                  <g transform={`translate(${layer.transform.tx} ${layer.transform.ty})`}>
                    {layer.elements.map((element) => <RenderedElementView key={element.id} element={element} scene={scene} selectedFicheId={selectedFicheId} onSelectFiche={setSelectedFicheId} />)}
                  </g>
                </g>
              </g>
            </g>)}
          </svg>
        </div>
      ) : (
        <div className="scene-render-fallback" role="status">
          <strong>Aperçu statique</strong>
          <p>{scene.repli_statique.description}</p>
          {rendering.error && <span className="scene-render-error">{rendering.error}</span>}
        </div>
      )}

      {scene.fiches.length > 0 && <div className="scene-card-list" role="group" aria-label="Fiches explicatives">
        {scene.fiches.map((fiche) => <button key={fiche.id} className="animation-zone-button" type="button" aria-pressed={selectedFicheId === fiche.id} onClick={() => setSelectedFicheId(fiche.id)}>{fiche.titre}</button>)}
      </div>}
      <section className="animation-selected-note scene-card-content" aria-live="polite">
        {selectedFiche
          ? <><strong>{selectedFiche.titre}</strong><RichContent content={selectedFiche.contenu} /></>
          : <p>{scene.fiches.length ? 'Sélectionne une zone ou une fiche pour afficher son explication.' : 'Cette scène ne contient pas de fiche interactive.'}</p>}
      </section>

      <section className="animation-observation" aria-live="polite"><strong>Observation</strong><RichContent content={scene.observation} /></section>
      <section className="animation-fallback"><strong>Sans interaction</strong><p>{scene.repli_statique.description}</p></section>
      <label className="animation-reduce"><input type="checkbox" checked={reduceMotion} onChange={(event) => setReduceMotion(event.target.checked)} /> Réduire les animations</label>
    </article>
  )
}

function SceneVectorDocumentView({ document, viewport, prefix }: { document: SceneVectorDocument; viewport: { width: number; height: number }; prefix: string }) {
  const layout = document.layout || SCENE_VECTOR_LAYOUT_DEFAULT
  const width = viewport.width * layout.width / 100
  const height = viewport.height * layout.height / 100
  const x = layout.horizontal === 'left' ? 0 : layout.horizontal === 'right' ? viewport.width - width : (viewport.width - width) / 2
  const y = layout.vertical === 'top' ? 0 : layout.vertical === 'bottom' ? viewport.height - height : (viewport.height - height) / 2
  const preserveAspectRatio = layout.fit === 'stretch' ? 'none' : `xMidYMid ${layout.fit === 'cover' ? 'slice' : 'meet'}`
  return <svg x={x} y={y} width={width} height={height} viewBox={`${document.viewBox.x} ${document.viewBox.y} ${document.viewBox.width} ${document.viewBox.height}`} preserveAspectRatio={preserveAspectRatio} overflow="hidden" {...vectorStyleProps(document.style, prefix)}>
    <defs>{document.gradients.map((gradient) => <linearGradient key={gradient.id} id={`${prefix}-${gradient.id}`} x1={gradient.x1} y1={gradient.y1} x2={gradient.x2} y2={gradient.y2} gradientUnits={gradient.units}>
      {gradient.stops.map((stop, index) => <stop key={`${gradient.id}-${index}`} offset={`${stop.offset * 100}%`} stopColor={stop.color} stopOpacity={stop.opacity} />)}
    </linearGradient>)}</defs>
    {document.nodes.map((node, index) => <SceneVectorNodeView key={`${node.type}-${index}`} node={node} prefix={prefix} />)}
  </svg>
}

function SceneVectorNodeView({ node, prefix }: { node: SceneVectorNode; prefix: string }) {
  const style = vectorStyleProps(node.style, prefix)
  if (node.type === 'group') {
    const transform = node.transform?.map((item) => {
      if (item.type === 'translate') return `translate(${item.x} ${item.y})`
      if (item.type === 'scale') return `scale(${item.x} ${item.y})`
      if (item.type === 'rotate') return `rotate(${item.angle}${item.x === undefined ? '' : ` ${item.x} ${item.y}`})`
      return `matrix(${item.a} ${item.b} ${item.c} ${item.d} ${item.e} ${item.f})`
    }).join(' ')
    return <g {...style} transform={transform}>{node.children.map((child, index) => <SceneVectorNodeView key={`${child.type}-${index}`} node={child} prefix={prefix} />)}</g>
  }
  if (node.type === 'rect') return <rect x={node.x} y={node.y} width={node.width} height={node.height} rx={node.rx} ry={node.ry} {...style} />
  if (node.type === 'circle') return <circle cx={node.cx} cy={node.cy} r={node.r} {...style} />
  if (node.type === 'ellipse') return <ellipse cx={node.cx} cy={node.cy} rx={node.rx} ry={node.ry} {...style} />
  if (node.type === 'line') return <line x1={node.x1} y1={node.y1} x2={node.x2} y2={node.y2} {...style} />
  if (node.type === 'polygon' || node.type === 'polyline') {
    const points = node.points.map((point) => `${point.x},${point.y}`).join(' ')
    return node.type === 'polygon' ? <polygon points={points} {...style} /> : <polyline points={points} {...style} />
  }
  if (node.type === 'path') return <path d={node.d} {...style} />
  return <text x={node.x} y={node.y} {...style}>{node.text}</text>
}

function vectorStyleProps(style: SceneVectorStyle | undefined, prefix: string): Pick<SVGProps<SVGElement>, 'fill' | 'stroke' | 'strokeWidth' | 'opacity' | 'strokeLinecap' | 'strokeLinejoin' | 'fontSize' | 'fontFamily' | 'fontWeight' | 'textAnchor'> {
  const paint = (value: string | undefined) => value?.startsWith('url(#') ? `url(#${prefix}-${value.slice(5, -1)})` : value
  return {
    fill: paint(style?.fill),
    stroke: paint(style?.stroke),
    strokeWidth: style?.strokeWidth,
    opacity: style?.opacity,
    strokeLinecap: style?.strokeLinecap,
    strokeLinejoin: style?.strokeLinejoin,
    fontSize: style?.fontSize,
    fontFamily: style?.fontFamily,
    fontWeight: style?.fontWeight,
    textAnchor: style?.textAnchor,
  }
}

function RenderedElementView({ element, scene, selectedFicheId, onSelectFiche }: {
  element: RenderedSceneElement
  scene: AnimationScene
  selectedFicheId: string | null
  onSelectFiche: (id: string) => void
}) {
  const fiche = element.ficheId ? scene.fiches.find((item) => item.id === element.ficheId) : undefined
  const selected = element.ficheId === selectedFicheId
  const activate = () => { if (fiche) onSelectFiche(fiche.id) }
  const onKeyDown = (event: KeyboardEvent<SVGGElement>) => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); activate() }
  }
  const props = {
    fill: element.style.fill,
    stroke: element.style.stroke,
    strokeWidth: element.style.strokeWidth,
    opacity: element.style.opacity,
    pointerEvents: fiche ? 'all' as const : undefined,
  }
  const shape = renderGeometry(element.geometry, props)
  if (!fiche) return <g>{shape}</g>
  return <g className="scene-svg-zone" role="button" tabIndex={0} aria-label={`Afficher la fiche ${fiche.titre}`} aria-pressed={selected} onClick={activate} onKeyDown={onKeyDown} data-selected={selected}>{shape}</g>
}

function renderGeometry(geometry: SceneGeometry, props: {
  fill: string
  stroke: string
  strokeWidth: number
  opacity: number
  pointerEvents?: 'all'
}) {
  if (geometry.type === 'rect') return <rect x={geometry.x} y={geometry.y} width={geometry.width} height={geometry.height} {...props} />
  if (geometry.type === 'cercle') return <circle cx={geometry.cx} cy={geometry.cy} r={geometry.r} {...props} />
  if (geometry.type === 'ellipse') return <ellipse cx={geometry.cx} cy={geometry.cy} rx={geometry.rx} ry={geometry.ry} {...props} />
  if (geometry.type === 'ligne') return <line x1={geometry.x1} y1={geometry.y1} x2={geometry.x2} y2={geometry.y2} {...props} />
  if (geometry.type === 'polygone') return <polygon points={geometry.points.map((point) => `${point.x},${point.y}`).join(' ')} {...props} />
  if (geometry.type === 'trace') return <path d={geometry.path} {...props} />
  if (geometry.type === 'texte') return <text x={geometry.x} y={geometry.y} {...props}>{geometry.text}</text>
  return <image href={geometry.src} x={geometry.x} y={geometry.y} width={geometry.width} height={geometry.height} preserveAspectRatio="xMidYMid meet" {...props} />
}

function RichContent({ content }: { content: AnimationScene['observation'] }) {
  return <p className="scene-rich-content">{content.map((part, index) => {
    if (part.type === 'math') {
      const html = katex.renderToString(part.tex, { throwOnError: false, strict: 'ignore', trust: false })
      return <span key={`math-${index}`}><span aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />{part.lecture && <span className="animation-sr-only">{part.lecture}</span>}</span>
    }
    let text: ReactNode = part.text
    part.marks?.forEach((mark) => {
      text = mark === 'bold' ? <strong>{text}</strong> : mark === 'italic' ? <em>{text}</em> : <u>{text}</u>
    })
    return <span key={`text-${index}`}>{text}</span>
  })}</p>
}

function decimalPlaces(step: number) {
  const decimalPart = String(step).split('.')[1] || ''
  return Math.min(3, decimalPart.length)
}
