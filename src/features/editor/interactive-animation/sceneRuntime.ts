import { evaluateExpression, resolveSceneVariables, roundSceneNumber, type ExpressionValue } from './expression'
import type { AnimationScene, SceneElement } from './sceneSchema'

export type SceneControlState = Record<string, number | boolean>

export type SceneGeometry =
  | { type: 'rect'; x: number; y: number; width: number; height: number }
  | { type: 'cercle'; cx: number; cy: number; r: number }
  | { type: 'ellipse'; cx: number; cy: number; rx: number; ry: number }
  | { type: 'ligne'; x1: number; y1: number; x2: number; y2: number }
  | { type: 'polygone'; points: { x: number; y: number }[] }
  | { type: 'trace'; path: string }
  | { type: 'texte'; x: number; y: number; text: string }
  | { type: 'image'; x: number; y: number; width: number; height: number; src: string }

export interface RenderedSceneElement {
  id: string
  geometry: SceneGeometry
  style: { fill: string; stroke: string; strokeWidth: number; opacity: number }
  ficheId?: string
  accessibleLabel?: string
}

export interface RenderedSceneLayer {
  id: string
  label: string
  transform: { tx: number; ty: number; rotation: number; scale: number }
  elements: RenderedSceneElement[]
}

export interface RenderedScene {
  ratio: number
  layers: RenderedSceneLayer[]
  variables: Record<string, ExpressionValue>
}

export class SceneRenderError extends Error {
  readonly path: (string | number)[]

  constructor(message: string, path: (string | number)[] = []) {
    super(message)
    this.name = 'SceneRenderError'
    this.path = path
  }
}

export function createInitialSceneControlState(scene: AnimationScene): SceneControlState {
  return Object.fromEntries(scene.controles.map((control) => [
    control.id,
    control.valeur_init,
  ]))
}

export function evaluateScene(
  scene: AnimationScene,
  controlState: SceneControlState,
  localResources: ReadonlyMap<string, string> = new Map(),
): RenderedScene {
  const controls: Record<string, ExpressionValue> = {}
  scene.controles.forEach((control) => {
    const current = controlState[control.id]
    if (control.type === 'curseur') {
      const value = typeof current === 'number' && Number.isFinite(current) ? current : control.valeur_init
      controls[control.id] = clamp(value, control.min, control.max)
    } else if (control.type === 'boutons') {
      const values = control.options.map((option) => option.valeur)
      controls[control.id] = typeof current === 'number' && values.includes(current) ? current : control.valeur_init
    } else {
      const value = typeof current === 'boolean' ? current : control.valeur_init
      controls[control.id] = value ? 1 : 0
    }
  })

  let variables: Record<string, ExpressionValue>
  try { variables = resolveSceneVariables(scene.variables, controls) } catch (error) {
    throw asRenderError(error, ['variables'])
  }

  const layers: RenderedSceneLayer[] = []
  scene.calques.forEach((layer, layerIndex) => {
    const layerPath: (string | number)[] = ['calques', layerIndex]
    let isVisible = typeof layer.visible === 'boolean' ? layer.visible : evaluate(layer.visible, variables, [...layerPath, 'visible'])
    if (typeof isVisible === 'number') isVisible = isVisible !== 0
    if (!isVisible) return

    const tx = transformValue(layer.transform?.tx, 0, variables, [...layerPath, 'transform', 'tx'], -100, 100)
    const ty = transformValue(layer.transform?.ty, 0, variables, [...layerPath, 'transform', 'ty'], -100, 100)
    const rotation = transformValue(layer.transform?.rotation, 0, variables, [...layerPath, 'transform', 'rotation'], -360, 360)
    const scale = transformValue(layer.transform?.echelle, 1, variables, [...layerPath, 'transform', 'echelle'], 0.01, 10, true)
    const elements = layer.elements.map((element, elementIndex) => renderElement(
      element,
      variables,
      localResources,
      [...layerPath, 'elements', elementIndex],
    ))
    layers.push({ id: layer.id, label: layer.label, transform: { tx, ty, rotation, scale }, elements })
  })
  return { ratio: scene.repere.ratio, layers, variables }
}

export function formatSceneValue(value: ExpressionValue, decimals: number): string {
  if (typeof value === 'boolean') return value ? 'vrai' : 'faux'
  const rounded = roundSceneNumber(value, decimals)
  return rounded.toFixed(decimals).replace('.', ',')
}

function renderElement(
  element: SceneElement,
  values: Record<string, ExpressionValue>,
  resources: ReadonlyMap<string, string>,
  path: (string | number)[],
): RenderedSceneElement {
  const style = {
    fill: element.style.fill || (element.type === 'texte' ? '#203746' : 'none'),
    stroke: element.style.stroke || 'none',
    strokeWidth: dynamic(element.style.strokeWidth ?? 1, values, [...path, 'style', 'strokeWidth'], 0, 20),
    opacity: dynamic(element.style.opacite ?? 1, values, [...path, 'style', 'opacite'], 0, 1),
  }
  let geometry: SceneGeometry
  if (element.type === 'rect') {
    geometry = {
      type: 'rect',
      x: dynamic(element.x, values, [...path, 'x'], 0, 100),
      y: dynamic(element.y, values, [...path, 'y'], 0, 100),
      width: positiveDynamic(element.largeur, values, [...path, 'largeur']),
      height: positiveDynamic(element.hauteur, values, [...path, 'hauteur']),
    }
  } else if (element.type === 'cercle') {
    geometry = { type: 'cercle', cx: dynamic(element.cx, values, [...path, 'cx'], 0, 100), cy: dynamic(element.cy, values, [...path, 'cy'], 0, 100), r: positiveDynamic(element.r, values, [...path, 'r']) }
  } else if (element.type === 'ellipse') {
    geometry = { type: 'ellipse', cx: dynamic(element.cx, values, [...path, 'cx'], 0, 100), cy: dynamic(element.cy, values, [...path, 'cy'], 0, 100), rx: positiveDynamic(element.rx, values, [...path, 'rx']), ry: positiveDynamic(element.ry, values, [...path, 'ry']) }
  } else if (element.type === 'ligne') {
    geometry = { type: 'ligne', x1: dynamic(element.x1, values, [...path, 'x1'], 0, 100), y1: dynamic(element.y1, values, [...path, 'y1'], 0, 100), x2: dynamic(element.x2, values, [...path, 'x2'], 0, 100), y2: dynamic(element.y2, values, [...path, 'y2'], 0, 100) }
  } else if (element.type === 'polygone') {
    geometry = { type: 'polygone', points: element.points.map((point, index) => ({ x: dynamic(point.x, values, [...path, 'points', index, 'x'], 0, 100), y: dynamic(point.y, values, [...path, 'points', index, 'y'], 0, 100) })) }
  } else if (element.type === 'trace') {
    geometry = { type: 'trace', path: element.path }
  } else if (element.type === 'texte') {
    const text = element.contenu.replace(/\{\{([A-Za-z_][A-Za-z0-9_]*)\}\}/g, (_match, name: string) => {
      const source = element.valeurs[name]
      if (!source) throw new SceneRenderError(`Expression absente pour « ${name} ».`, [...path, 'valeurs', name])
      return formatSceneValue(evaluate(source, values, [...path, 'valeurs', name]), element.decimales)
    })
    geometry = { type: 'texte', x: dynamic(element.x, values, [...path, 'x'], 0, 100), y: dynamic(element.y, values, [...path, 'y'], 0, 100), text }
  } else {
    const source = resources.get(String(element.ressource_id))
    if (!source || !isLocalResourceSource(source)) throw new SceneRenderError('Ressource locale introuvable ou non autorisée.', [...path, 'ressource_id'])
    geometry = { type: 'image', x: dynamic(element.x, values, [...path, 'x'], 0, 100), y: dynamic(element.y, values, [...path, 'y'], 0, 100), width: positiveDynamic(element.largeur, values, [...path, 'largeur']), height: positiveDynamic(element.hauteur, values, [...path, 'hauteur']), src: source }
  }

  return {
    id: element.id,
    geometry,
    style: { ...style, fill: element.style.fill || (geometry.type === 'texte' ? '#203746' : 'none'), stroke: element.style.stroke || 'none' },
    ...(element.zone ? { ficheId: element.zone.fiche_id } : {}),
    ...(geometry.type === 'image' ? { accessibleLabel: element.id } : {}),
  }
}

function transformValue(
  value: number | string | undefined,
  fallback: number,
  variables: Record<string, ExpressionValue>,
  path: (string | number)[],
  min: number,
  max: number,
  mustBePositive = false,
) {
  const result = value === undefined ? fallback : dynamic(value, variables, path, min, max)
  if (mustBePositive && result <= 0) throw new SceneRenderError('L’échelle calculée doit être positive.', path)
  return result
}

function positiveDynamic(value: number | string, variables: Record<string, ExpressionValue>, path: (string | number)[]) {
  const result = dynamic(value, variables, path, 0, 100)
  if (result <= 0) throw new SceneRenderError('Cette dimension calculée doit rester positive.', path)
  return result
}

function dynamic(value: number | string, variables: Record<string, ExpressionValue>, path: (string | number)[], min: number, max: number) {
  const result = typeof value === 'number' ? value : evaluate(value, variables, path)
  if (typeof result !== 'number' || !Number.isFinite(result)) throw new SceneRenderError('Une valeur numérique finie est requise.', path)
  return clamp(result, min, max)
}

function evaluate(source: string, variables: Record<string, ExpressionValue>, path: (string | number)[]): ExpressionValue {
  try { return evaluateExpression(source, variables) } catch (error) { throw asRenderError(error, path) }
}

function asRenderError(error: unknown, path: (string | number)[]) {
  return new SceneRenderError(error instanceof Error ? error.message : 'Impossible d’évaluer cette scène.', path)
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

function isLocalResourceSource(source: string) {
  return (source.startsWith('/') && !source.startsWith('//'))
    || source.startsWith('./')
    || source.startsWith('../')
}
