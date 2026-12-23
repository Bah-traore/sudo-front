import { z } from 'zod'
import { evaluateExpression, ExpressionError, parseExpression, resolveSceneVariables, validateExpressionReferences, type ExpressionValue } from './expression'

export const SCENE_SCHEMA_VERSION = 4 as const
export const sceneIdentifierPattern = /^[A-Za-z_][A-Za-z0-9_]{0,39}$/

const identifier = z.string().regex(sceneIdentifierPattern, 'Utilise un identifiant simple de 1 à 40 caractères.')
const label = z.string().trim().min(1, 'Ce champ est obligatoire.').max(120)
const expression = z.string().trim().min(1, 'Expression obligatoire.').max(120, 'Une expression ne peut pas dépasser 120 caractères.')
const number = z.number().finite()
const normalized = number.min(0).max(100)
const positiveNormalized = number.positive().max(100)
const expressionValue = z.union([number, expression])
const normalizedValue = z.union([normalized, expression])
const positiveNormalizedValue = z.union([positiveNormalized, expression])
const opacityValue = z.union([number.min(0).max(1), expression])
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'La couleur doit être au format #RRGGBB.')
const svgPaint = z.union([color, z.literal('none'), z.string().regex(/^url\(#[A-Za-z_][A-Za-z0-9_-]{0,39}\)$/)])
const svgVectorStyleSchema = z.object({
  fill: svgPaint.optional(),
  stroke: svgPaint.optional(),
  strokeWidth: number.min(0).max(1000).optional(),
  opacity: number.min(0).max(1).optional(),
  strokeLinecap: z.enum(['butt', 'round', 'square']).optional(),
  strokeLinejoin: z.enum(['miter', 'round', 'bevel']).optional(),
  fontSize: number.min(0).max(1000).optional(),
  fontFamily: z.string().max(120).regex(/^[A-Za-z0-9 ,'-]*$/).optional(),
  fontWeight: z.string().max(20).regex(/^(normal|bold|[1-9]00)?$/).optional(),
  textAnchor: z.enum(['start', 'middle', 'end']).optional(),
}).strict()
export type SceneVectorStyle = z.infer<typeof svgVectorStyleSchema>

const svgVectorTransformSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('translate'), x: number, y: number }).strict(),
  z.object({ type: z.literal('scale'), x: number, y: number }).strict(),
  z.object({ type: z.literal('rotate'), angle: number, x: number.optional(), y: number.optional() }).strict(),
  z.object({ type: z.literal('matrix'), a: number, b: number, c: number, d: number, e: number, f: number }).strict(),
])
export type SceneVectorTransform = z.infer<typeof svgVectorTransformSchema>
const svgVectorPointSchema = z.object({ x: number, y: number }).strict()
const svgPathDataSchema = z.string().min(1).max(10000).refine((path) => validateSvgPathData(path, { min: -100000, max: 100000, relativeMin: -100000 }).length === 0, 'Données de tracé SVG invalides.')

export const SCENE_VECTOR_LAYOUT_DEFAULT = {
  width: 100,
  height: 100,
  lockAspectRatio: true,
  horizontal: 'center',
  vertical: 'center',
  fit: 'contain',
} as const
const SceneVectorLayoutSchema = z.object({
  width: number.min(10).max(100),
  height: number.min(10).max(100),
  lockAspectRatio: z.boolean(),
  horizontal: z.enum(['left', 'center', 'right']),
  vertical: z.enum(['top', 'center', 'bottom']),
  fit: z.enum(['contain', 'cover', 'stretch']),
}).strict()
export type SceneVectorLayout = z.infer<typeof SceneVectorLayoutSchema>

export type SceneVectorNode =
  | { type: 'group'; style?: SceneVectorStyle; transform?: SceneVectorTransform[]; children: SceneVectorNode[] }
  | { type: 'rect'; x: number; y: number; width: number; height: number; rx?: number; ry?: number; style?: SceneVectorStyle }
  | { type: 'circle'; cx: number; cy: number; r: number; style?: SceneVectorStyle }
  | { type: 'ellipse'; cx: number; cy: number; rx: number; ry: number; style?: SceneVectorStyle }
  | { type: 'line'; x1: number; y1: number; x2: number; y2: number; style?: SceneVectorStyle }
  | { type: 'polygon'; points: { x: number; y: number }[]; style?: SceneVectorStyle }
  | { type: 'polyline'; points: { x: number; y: number }[]; style?: SceneVectorStyle }
  | { type: 'path'; d: string; style?: SceneVectorStyle }
  | { type: 'text'; x: number; y: number; text: string; style?: SceneVectorStyle }

const SceneVectorNodeSchema: z.ZodType<SceneVectorNode> = z.lazy(() => z.discriminatedUnion('type', [
  z.object({ type: z.literal('group'), style: svgVectorStyleSchema.optional(), transform: z.array(svgVectorTransformSchema).max(12).optional(), children: z.array(SceneVectorNodeSchema).max(200) }).strict(),
  z.object({ type: z.literal('rect'), x: number, y: number, width: number, height: number, rx: number.optional(), ry: number.optional(), style: svgVectorStyleSchema.optional() }).strict(),
  z.object({ type: z.literal('circle'), cx: number, cy: number, r: number, style: svgVectorStyleSchema.optional() }).strict(),
  z.object({ type: z.literal('ellipse'), cx: number, cy: number, rx: number, ry: number, style: svgVectorStyleSchema.optional() }).strict(),
  z.object({ type: z.literal('line'), x1: number, y1: number, x2: number, y2: number, style: svgVectorStyleSchema.optional() }).strict(),
  z.object({ type: z.literal('polygon'), points: z.array(svgVectorPointSchema).min(3).max(400), style: svgVectorStyleSchema.optional() }).strict(),
  z.object({ type: z.literal('polyline'), points: z.array(svgVectorPointSchema).min(2).max(400), style: svgVectorStyleSchema.optional() }).strict(),
  z.object({ type: z.literal('path'), d: svgPathDataSchema, style: svgVectorStyleSchema.optional() }).strict(),
  z.object({ type: z.literal('text'), x: number, y: number, text: z.string().max(4000), style: svgVectorStyleSchema.optional() }).strict(),
]))

const SceneVectorDocumentSchema = z.object({
  viewBox: z.object({ x: number, y: number, width: number.positive(), height: number.positive() }).strict(),
  layout: SceneVectorLayoutSchema.optional(),
  style: svgVectorStyleSchema.optional(),
  gradients: z.array(z.object({
    id: z.string().regex(sceneIdentifierPattern),
    x1: number, y1: number, x2: number, y2: number,
    units: z.enum(['objectBoundingBox', 'userSpaceOnUse']),
    stops: z.array(z.object({ offset: number.min(0).max(1), color, opacity: number.min(0).max(1) }).strict()).min(2).max(16),
  }).strict()).max(40),
  nodes: z.array(SceneVectorNodeSchema).min(1).max(200),
}).strict().superRefine((document, ctx) => {
  const gradientIds = new Set(document.gradients.map((gradient) => gradient.id))
  const checkNodes = (nodes: SceneVectorNode[], depth: number) => {
    if (depth > 12) {
      ctx.addIssue({ code: 'custom', path: ['nodes'], message: 'Les groupes SVG ne peuvent pas dépasser 12 niveaux.' })
      return
    }
    nodes.forEach((node, index) => {
      const styles = node.style ? [node.style] : []
      styles.forEach((style) => {
        for (const paint of [style.fill, style.stroke]) {
          if (paint?.startsWith('url(#')) {
            const id = paint.slice(5, -1)
            if (!gradientIds.has(id)) ctx.addIssue({ code: 'custom', path: ['nodes', index, 'style'], message: `Dégradé local « ${id} » introuvable.` })
          }
        }
      })
      if (node.type === 'group') checkNodes(node.children, depth + 1)
    })
  }
  checkNodes(document.nodes, 0)
})
export type SceneVectorDocument = z.infer<typeof SceneVectorDocumentSchema>

export const RichContentSchema = z.array(z.discriminatedUnion('type', [
  z.object({
    type: z.literal('text'),
    text: z.string().max(4000),
    marks: z.array(z.enum(['bold', 'italic', 'underline'])).max(3).optional(),
  }).strict(),
  z.object({ type: z.literal('math'), tex: z.string().min(1).max(500), lecture: z.string().max(1000).optional() }).strict(),
])).min(1).max(50)

const SceneCommonSchema = z.object({
  kind: z.literal('scene'),
  schema_version: z.union([z.literal(2), z.literal(3), z.literal(SCENE_SCHEMA_VERSION)]),
  id: z.string().uuid(),
  titre: label,
  consigne: z.string().trim().min(1).max(1000),
  observation: RichContentSchema,
  texte_alternatif: z.string().trim().min(1).max(2000),
  repli_statique: z.object({ description: z.string().trim().min(1).max(4000) }).strict(),
  repere: z.object({
    ratio: number.min(0.1).max(10),
    viewport: z.object({ width: number.positive().max(100), height: number.positive().max(100) }).strict().optional(),
  }).strict(),
  controles: z.array(z.discriminatedUnion('type', [
    z.object({ type: z.literal('curseur'), id: identifier, label, min: number, max: number, pas: number.positive(), valeur_init: number, unite: z.string().max(20) }).strict(),
    z.object({ type: z.literal('boutons'), id: identifier, label, options: z.array(z.object({ valeur: number, label }).strict()).min(2).max(12), valeur_init: number }).strict(),
    z.object({ type: z.literal('bascule'), id: identifier, label, valeur_init: z.boolean() }).strict(),
  ])).max(6),
  variables: z.record(identifier, expression).refine((values) => Object.keys(values).length <= 40, 'Maximum 40 variables.'),
  fiches: z.array(z.object({ id: identifier, titre: label, contenu: RichContentSchema }).strict()).max(40),
}).strict()

const styleSchema = z.object({
  fill: color.optional(),
  stroke: color.optional(),
  strokeWidth: z.union([number.min(0).max(20), expression]).optional(),
  opacite: opacityValue.optional(),
}).strict()

const zoneSchema = z.object({ fiche_id: identifier }).strict()
const pointSchema = z.object({ x: normalizedValue, y: normalizedValue }).strict()
const elementBase = z.object({ id: identifier, style: styleSchema, zone: zoneSchema.optional() })

const rectElement = elementBase.extend({ type: z.literal('rect'), x: normalizedValue, y: normalizedValue, largeur: positiveNormalizedValue, hauteur: positiveNormalizedValue }).strict()
const circleElement = elementBase.extend({ type: z.literal('cercle'), cx: normalizedValue, cy: normalizedValue, r: positiveNormalizedValue }).strict()
const ellipseElement = elementBase.extend({ type: z.literal('ellipse'), cx: normalizedValue, cy: normalizedValue, rx: positiveNormalizedValue, ry: positiveNormalizedValue }).strict()
const lineElement = elementBase.extend({ type: z.literal('ligne'), x1: normalizedValue, y1: normalizedValue, x2: normalizedValue, y2: normalizedValue }).strict()
const polygonElement = elementBase.extend({ type: z.literal('polygone'), points: z.array(pointSchema).min(3).max(40) }).strict()
const pathElement = elementBase.extend({ type: z.literal('trace'), path: z.string().min(1).max(10000) }).strict()
const textElement = elementBase.extend({
  type: z.literal('texte'),
  x: normalizedValue,
  y: normalizedValue,
  contenu: z.string().max(600),
  valeurs: z.record(identifier, expression).refine((values) => Object.keys(values).length <= 12, 'Maximum 12 interpolations.'),
  decimales: z.number().int().min(0).max(6),
}).strict()
const imageElement = elementBase.extend({
  type: z.literal('image'),
  ressource_id: z.union([z.string().trim().min(1).max(100), z.number().int().positive().max(Number.MAX_SAFE_INTEGER)]),
  x: normalizedValue,
  y: normalizedValue,
  largeur: positiveNormalizedValue,
  hauteur: positiveNormalizedValue,
}).strict()

export const SceneElementSchema = z.discriminatedUnion('type', [rectElement, circleElement, ellipseElement, lineElement, polygonElement, pathElement, textElement, imageElement])
export type SceneElement = z.infer<typeof SceneElementSchema>

const LayerSchema = z.object({
  id: identifier,
  label,
  visible: z.union([z.boolean(), expression]),
  transform: z.object({
    tx: expressionValue.optional(),
    ty: expressionValue.optional(),
    rotation: expressionValue.optional(),
    echelle: z.union([number.positive().max(10), expression]).optional(),
  }).strict().optional(),
  elements: z.array(SceneElementSchema).max(80),
}).strict()

export const AnimationSceneSchema = z.object({ ...SceneCommonSchema.shape, calques: z.array(LayerSchema).min(1).max(12), illustration: SceneVectorDocumentSchema.optional() }).strict().superRefine((scene, ctx) => {
  if (scene.schema_version === 2 && (scene.illustration || scene.repere.viewport)) {
    ctx.addIssue({ code: 'custom', path: ['schema_version'], message: 'Les illustrations SVG typées nécessitent schema_version 3.' })
  }
  if (scene.schema_version < 4 && scene.illustration?.layout) {
    ctx.addIssue({ code: 'custom', path: ['illustration', 'layout'], message: 'Les réglages de taille et de disposition nécessitent schema_version 4.' })
  }
  if (scene.schema_version >= 3 && scene.illustration && !scene.repere.viewport) {
    ctx.addIssue({ code: 'custom', path: ['repere', 'viewport'], message: 'Une illustration SVG nécessite les dimensions de son repère.' })
  }
  if (new TextEncoder().encode(JSON.stringify(scene)).length > 200_000) {
    ctx.addIssue({ code: 'custom', path: [], message: 'La scène dépasse 200 Ko.' })
  }

  const allIds: { id: string; path: (string | number)[] }[] = [
    ...scene.controles.map((control, index) => ({ id: control.id, path: ['controles', index, 'id'] })),
    ...scene.calques.map((layer, index) => ({ id: layer.id, path: ['calques', index, 'id'] })),
    ...scene.calques.flatMap((layer, layerIndex) => layer.elements.map((element, elementIndex) => ({ id: element.id, path: ['calques', layerIndex, 'elements', elementIndex, 'id'] }))),
    ...scene.fiches.map((card, index) => ({ id: card.id, path: ['fiches', index, 'id'] })),
  ]
  const seen = new Set<string>()
  allIds.forEach(({ id, path }) => {
    if (seen.has(id)) ctx.addIssue({ code: 'custom', path, message: `L’identifiant « ${id} » existe déjà dans la scène.` })
    seen.add(id)
  })

  const cardIds = new Set(scene.fiches.map((card) => card.id))
  scene.calques.forEach((layer, layerIndex) => layer.elements.forEach((element, elementIndex) => {
    if (element.zone && !cardIds.has(element.zone.fiche_id)) {
      ctx.addIssue({ code: 'custom', path: ['calques', layerIndex, 'elements', elementIndex, 'zone', 'fiche_id'], message: 'Cette fiche explicative n’existe pas.' })
    }
  }))

  scene.controles.forEach((control, index) => {
    if (control.type === 'curseur') {
      if (control.min >= control.max) ctx.addIssue({ code: 'custom', path: ['controles', index, 'max'], message: 'La valeur maximale doit dépasser la valeur minimale.' })
      if (control.valeur_init < control.min || control.valeur_init > control.max) ctx.addIssue({ code: 'custom', path: ['controles', index, 'valeur_init'], message: 'La valeur initiale doit rester entre min et max.' })
      if (control.pas > control.max - control.min) ctx.addIssue({ code: 'custom', path: ['controles', index, 'pas'], message: 'Le pas ne peut pas dépasser l’intervalle.' })
    } else if (control.type === 'boutons') {
      const values = control.options.map((option) => option.valeur)
      if (new Set(values).size !== values.length) ctx.addIssue({ code: 'custom', path: ['controles', index, 'options'], message: 'Les valeurs des boutons doivent être uniques.' })
      if (!values.includes(control.valeur_init)) ctx.addIssue({ code: 'custom', path: ['controles', index, 'valeur_init'], message: 'La valeur initiale doit correspondre à une option.' })
    }
  })

  const knownNames = new Set([...Object.keys(scene.variables), ...scene.controles.map((control) => control.id)])
  const controlNames = new Set(scene.controles.map((control) => control.id))
  Object.keys(scene.variables).forEach((name) => {
    if (controlNames.has(name)) ctx.addIssue({ code: 'custom', path: ['variables', name], message: 'Une variable ne peut pas reprendre l’identifiant d’un contrôle.' })
  })
  const initialControls: Record<string, ExpressionValue> = {}
  scene.controles.forEach((control) => {
    initialControls[control.id] = control.type === 'bascule' ? (control.valeur_init ? 1 : 0) : control.valeur_init
  })

  Object.entries(scene.variables).forEach(([name, source]) => checkExpression(source, ['variables', name], knownNames, ctx))
  let initialEnvironment: Record<string, ExpressionValue> = { ...initialControls }
  try { initialEnvironment = resolveSceneVariables(scene.variables, initialControls) } catch (error) {
    const expressionError = error instanceof ExpressionError ? error : new ExpressionError('Graphe de variables invalide.')
    ctx.addIssue({ code: 'custom', path: ['variables', expressionError.subject || ''], message: expressionError.message })
  }

  scene.calques.forEach((layer, layerIndex) => {
    if (typeof layer.visible === 'string') checkExpression(layer.visible, ['calques', layerIndex, 'visible'], knownNames, ctx, initialEnvironment, 'any')
    if (layer.transform) Object.entries(layer.transform).forEach(([key, value]) => {
      if (typeof value === 'string') checkExpression(value, ['calques', layerIndex, 'transform', key], knownNames, ctx, initialEnvironment, 'number')
    })
    layer.elements.forEach((element, elementIndex) => {
      const path = ['calques', layerIndex, 'elements', elementIndex]
      if (element.type === 'trace') {
        const pathErrors = validateSvgPathData(element.path)
        pathErrors.forEach((message) => ctx.addIssue({ code: 'custom', path: [...path, 'path'], message }))
      }
      const dynamicFields = elementExpressionFields(element)
      dynamicFields.forEach(({ path: fieldPath, source, expected }) => checkExpression(source, [...path, ...fieldPath], knownNames, ctx, initialEnvironment, expected))
      if (element.type === 'texte') {
        const placeholders = [...element.contenu.matchAll(/\{\{([A-Za-z_][A-Za-z0-9_]*)\}\}/g)].map((match) => match[1])
        const interpolationNames = Object.keys(element.valeurs)
        placeholders.forEach((placeholder) => {
          if (!Object.hasOwn(element.valeurs, placeholder)) ctx.addIssue({ code: 'custom', path: [...path, 'valeurs', placeholder], message: `Aucune expression n’est définie pour « {{${placeholder}}} ».` })
        })
        interpolationNames.forEach((name) => {
          if (!placeholders.includes(name)) ctx.addIssue({ code: 'custom', path: [...path, 'valeurs', name], message: 'Cette expression n’est utilisée dans aucun emplacement {{nom}}.' })
          checkExpression(element.valeurs[name], [...path, 'valeurs', name], knownNames, ctx, initialEnvironment, 'any')
        })
        const residue = element.contenu.replace(/\{\{[A-Za-z_][A-Za-z0-9_]*\}\}/g, '')
        if (residue.includes('{{') || residue.includes('}}')) ctx.addIssue({ code: 'custom', path: [...path, 'contenu'], message: 'Utilise les interpolations au format {{nom}}.' })
      }
    })
  })
})

export type AnimationScene = z.infer<typeof AnimationSceneSchema>

export function validateSceneResources(scene: AnimationScene, localResourceIds: ReadonlySet<string>) {
  const issues: { path: (string | number)[]; message: string }[] = []
  scene.calques.forEach((layer, layerIndex) => layer.elements.forEach((element, elementIndex) => {
    if (element.type !== 'image') return
    const path = ['calques', layerIndex, 'elements', elementIndex, 'ressource_id']
    if (!localResourceIds.has(String(element.ressource_id))) issues.push({ path, message: 'Cette ressource n’existe pas dans GEST RESSOURCES ou n’est pas locale.' })
  }))
  return issues
}

export function createAnimationSceneSchema(localResourceIds: ReadonlySet<string>) {
  return AnimationSceneSchema.superRefine((scene, ctx) => {
    validateSceneResources(scene, localResourceIds).forEach(({ path, message }) => {
      ctx.addIssue({ code: 'custom', path, message })
    })
  })
}

function checkExpression(
  source: string,
  path: (string | number)[],
  knownNames: ReadonlySet<string>,
  ctx: z.RefinementCtx,
  initialValues?: Record<string, ExpressionValue>,
  expected: 'number' | 'any' = 'any',
) {
  try {
    const unknown = validateExpressionReferences(source, knownNames)
    unknown.forEach((name) => ctx.addIssue({ code: 'custom', path, message: `Variable inconnue « ${name} ».` }))
    if (unknown.length === 0 && initialValues) {
      const result = evaluateExpression(parseExpression(source), initialValues)
      if (expected === 'number' && typeof result !== 'number') ctx.addIssue({ code: 'custom', path, message: 'Cette propriété attend une expression numérique.' })
    }
  } catch (error) {
    ctx.addIssue({ code: 'custom', path, message: error instanceof Error ? error.message : 'Expression invalide.' })
  }
}

function elementExpressionFields(element: SceneElement): { path: (string | number)[]; source: string; expected: 'number' }[] {
  const fields: { path: (string | number)[]; source: string; expected: 'number' }[] = []
  for (const [key, value] of Object.entries(element)) {
    if (key === 'id' || key === 'type' || key === 'style' || key === 'zone' || key === 'path' || key === 'contenu' || key === 'valeurs' || key === 'ressource_id') continue
    if (typeof value === 'string') fields.push({ path: [key], source: value, expected: 'number' })
    else if (Array.isArray(value)) value.forEach((point, index) => {
      if (!point || typeof point !== 'object') return
      Object.entries(point).forEach(([pointKey, pointValue]) => {
        if (typeof pointValue === 'string') fields.push({ path: [key, index, pointKey], source: pointValue, expected: 'number' })
      })
    })
  }
  Object.entries(element.style).forEach(([key, value]) => {
    if ((key === 'strokeWidth' || key === 'opacite') && typeof value === 'string') fields.push({ path: ['style', key], source: value, expected: 'number' })
  })
  return fields
}

type SvgPathToken = { type: 'command'; value: string; position: number } | { type: 'number'; value: number; position: number }
const svgPathArities: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 }
const svgPathCommands = /^[MmZzLlHhVvCcSsQqTtAa]/

function tokenizeSvgPathData(path: string): { tokens: SvgPathToken[]; errors: string[] } {
  const tokens: SvgPathToken[] = []
  let cursor = 0
  while (cursor < path.length) {
    if (/[\s,]/.test(path[cursor])) { cursor += 1; continue }
    const command = path.slice(cursor).match(svgPathCommands)
    if (command) {
      tokens.push({ type: 'command', value: command[0], position: cursor })
      cursor += command[0].length
      continue
    }
    const numberToken = path.slice(cursor).match(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/)
    if (numberToken && Number.isFinite(Number(numberToken[0]))) {
      tokens.push({ type: 'number', value: Number(numberToken[0]), position: cursor })
      cursor += numberToken[0].length
      continue
    }
    return { tokens, errors: [`Caractère de tracé interdit à la position ${cursor}.`] }
  }
  return { tokens, errors: [] }
}

function svgPathCommandGroups(path: string): { command: string; values: number[] }[] {
  const { tokens, errors } = tokenizeSvgPathData(path)
  if (errors.length) throw new Error(errors[0])
  if (tokens[0]?.type !== 'command' || tokens[0].value.toUpperCase() !== 'M') throw new Error('Le tracé doit commencer par M ou m.')

  const groups: { command: string; values: number[] }[] = []
  let index = 0
  let segmentCount = 0
  while (index < tokens.length) {
    const commandToken = tokens[index]
    if (commandToken.type !== 'command') throw new Error(`Commande attendue à la position ${commandToken.position}.`)
    index += 1
    const command = commandToken.value
    const upperCommand = command.toUpperCase()
    const values: number[] = []
    while (index < tokens.length && tokens[index].type === 'number') {
      const token = tokens[index++]
      if (token.type === 'number') values.push(token.value)
    }

    const arity = svgPathArities[upperCommand]
    if (arity === 0) {
      if (values.length) throw new Error(`La commande ${command} ne prend aucune valeur.`)
      segmentCount += 1
    } else {
      if (values.length === 0 || values.length % arity !== 0) {
        throw new Error(`La commande ${command} attend un multiple de ${arity} valeurs${upperCommand === 'Q' ? ' (4, 8, 12… valeurs, un segment par groupe de 4)' : ''}.`)
      }
      segmentCount += values.length / arity
    }
    if (segmentCount > 80) throw new Error('Le tracé dépasse 80 segments.')
    groups.push({ command, values })
  }
  return groups
}

/** Repairs traces saved by the old importer, which dropped T/S command letters. */
export function repairLegacySvgPathData(path: string): string {
  const { tokens, errors } = tokenizeSvgPathData(path)
  if (errors.length || tokens[0]?.type !== 'command' || tokens[0].value.toUpperCase() !== 'M') return path

  const repaired: string[] = []
  let index = 0
  let changed = false
  while (index < tokens.length) {
    const commandToken = tokens[index]
    if (commandToken.type !== 'command') return path
    index += 1
    const values: number[] = []
    while (index < tokens.length && tokens[index].type === 'number') {
      const token = tokens[index++]
      if (token.type === 'number') values.push(token.value)
    }

    const upperCommand = commandToken.value.toUpperCase()
    const missingCommand = upperCommand === 'Q' && values.length >= 6 && values.length % 4 === 2
      ? commandToken.value === 'q' ? 't' : 'T'
      : upperCommand === 'C' && values.length >= 10 && values.length % 6 === 4
        ? commandToken.value === 'c' ? 's' : 'S'
        : undefined

    if (missingCommand) {
      const splitAt = values.length - (upperCommand === 'Q' ? 2 : 4)
      repaired.push(commandToken.value, ...values.slice(0, splitAt).map(String), missingCommand, ...values.slice(splitAt).map(String))
      changed = true
    } else {
      repaired.push(commandToken.value, ...values.map(String))
    }
  }
  return changed ? repaired.join(' ') : path
}

export function validateSvgPathData(path: string, bounds: { min: number; max: number; relativeMin: number } = { min: 0, max: 100, relativeMin: -100 }): string[] {
  let groups: { command: string; values: number[] }[]
  try {
    groups = svgPathCommandGroups(path)
  } catch (error) {
    return [error instanceof Error ? error.message : 'Tracé SVG invalide.']
  }

  const errors: string[] = []
  groups.forEach(({ command, values }) => {
    const upperCommand = command.toUpperCase()
    const isRelative = command !== upperCommand
    const arity = svgPathArities[upperCommand]
    if (upperCommand === 'A') {
      for (let offset = 0; offset < values.length; offset += arity) {
        const [rx, ry, rotation, largeArcFlag, sweepFlag, x, y] = values.slice(offset, offset + arity)
        if (rx < 0 || rx > bounds.max || ry < 0 || ry > bounds.max || rotation < -360 || rotation > 360 || ![0, 1].includes(largeArcFlag) || ![0, 1].includes(sweepFlag)) {
          errors.push('Les paramètres de l’arc A sont hors limites.')
          break
        }
        const min = isRelative ? bounds.relativeMin : bounds.min
        if (x < min || x > bounds.max || y < min || y > bounds.max) {
          errors.push(`Les coordonnées de ${command} doivent rester dans le repère 0–100${isRelative ? ' (écarts relatifs : −100 à 100)' : ''}.`)
          break
        }
      }
      return
    }

    const coordinateValues = upperCommand === 'Z' ? [] : values
    const min = isRelative ? bounds.relativeMin : bounds.min
    if (coordinateValues.some((value) => value < min || value > bounds.max)) {
      errors.push(`Les coordonnées de ${command} doivent rester dans le repère 0–100${isRelative ? ' (écarts relatifs : −100 à 100)' : ''}.`)
    }
  })
  return errors
}

export function normalizeSvgPathData(path: string, viewBox: { x: number; y: number; width: number; height: number }): string {
  if (!Number.isFinite(viewBox.width) || !Number.isFinite(viewBox.height) || viewBox.width <= 0 || viewBox.height <= 0) {
    throw new Error('Le viewBox SVG doit avoir une largeur et une hauteur positives.')
  }

  const groups = svgPathCommandGroups(path)
  const normalized: string[] = []
  groups.forEach(({ command, values }) => {
    const upperCommand = command.toUpperCase()
    const isRelative = command !== upperCommand
    const arity = svgPathArities[upperCommand]
    normalized.push(command)

    values.forEach((value, index) => {
      const slot = index % arity
      let scaled = value
      if (upperCommand === 'A') {
        if (slot === 0) scaled = (value / viewBox.width) * 100
        else if (slot === 1) scaled = (value / viewBox.height) * 100
        else if (slot === 5) scaled = isRelative ? (value / viewBox.width) * 100 : ((value - viewBox.x) / viewBox.width) * 100
        else if (slot === 6) scaled = isRelative ? (value / viewBox.height) * 100 : ((value - viewBox.y) / viewBox.height) * 100
      } else if (upperCommand === 'H') {
        scaled = isRelative ? (value / viewBox.width) * 100 : ((value - viewBox.x) / viewBox.width) * 100
      } else if (upperCommand === 'V') {
        scaled = isRelative ? (value / viewBox.height) * 100 : ((value - viewBox.y) / viewBox.height) * 100
      } else {
        const isX = slot % 2 === 0
        const origin = isX ? viewBox.x : viewBox.y
        const size = isX ? viewBox.width : viewBox.height
        scaled = isRelative ? (value / size) * 100 : ((value - origin) / size) * 100
      }
      normalized.push(Number(scaled.toFixed(2)).toString())
    })
  })
  const normalizedPath = normalized.join(' ')
  const errors = validateSvgPathData(normalizedPath)
  if (errors.length) throw new Error(errors[0])
  return normalizedPath
}
