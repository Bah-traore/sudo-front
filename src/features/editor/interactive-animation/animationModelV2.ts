import { z } from 'zod'
import { AnimationInteractiveSchema, type AnimationInteractive } from './schema'
import { AnimationSceneSchema, RichContentSchema } from './sceneSchema'

const text = (max = 2000) => z.string().trim().min(1).max(max)
const finite = z.number().finite()
const identifier = z.string().regex(/^[A-Za-z_][A-Za-z0-9_]{0,39}$/)
const common = {
  kind: z.literal('template'),
  schema_version: z.literal(2),
  id: z.string().uuid(),
  titre: text(160),
  consigne: text(1000),
  observation: RichContentSchema,
  texte_alternatif: text(),
  repli_statique: z.object({ description: text(4000) }).strict(),
}

const functionTemplate = z.object({
  template: z.literal('fonction_curseur'),
  discipline: z.enum(['mathematiques', 'physique', 'chimie']),
  axe_x: z.object({ min: finite, max: finite, pas: z.number().positive().finite(), unite: z.string().max(20) }).strict(),
  axe_y: z.object({ min: finite, max: finite, unite: z.string().max(20) }).strict(),
  expression: z.object({ forme: z.literal('lineaire'), ordonnee_origine: finite, pente: finite }).strict(),
  curseur_initial: finite,
}).strict().superRefine((value, ctx) => {
  if (value.axe_x.min >= value.axe_x.max) ctx.addIssue({ code: 'custom', path: ['axe_x'], message: 'L’intervalle de x est invalide.' })
  if (value.axe_y.min >= value.axe_y.max) ctx.addIssue({ code: 'custom', path: ['axe_y'], message: 'L’intervalle de y est invalide.' })
  const low = value.expression.ordonnee_origine + value.expression.pente * value.axe_x.min
  const high = value.expression.ordonnee_origine + value.expression.pente * value.axe_x.max
  if (!Number.isFinite(low) || !Number.isFinite(high) || Math.min(low, high) < value.axe_y.min || Math.max(low, high) > value.axe_y.max) {
    ctx.addIssue({ code: 'custom', path: ['expression'], message: 'La droite doit rester dans les limites de l’axe y.' })
  }
  if (value.curseur_initial < value.axe_x.min || value.curseur_initial > value.axe_x.max) ctx.addIssue({ code: 'custom', path: ['curseur_initial'], message: 'Le curseur initial est hors de l’intervalle.' })
})

const circleTemplate = z.object({
  template: z.literal('cercle_trigo'),
  discipline: z.literal('mathematiques'),
  angle: z.object({ min: finite, max: finite, pas: z.number().positive().finite(), unite: z.enum(['degre', 'radian']) }).strict(),
  angle_initial: finite,
}).strict().superRefine((value, ctx) => {
  if (value.angle.min >= value.angle.max) ctx.addIssue({ code: 'custom', path: ['angle'], message: 'L’intervalle angulaire est invalide.' })
  if (value.angle_initial < value.angle.min || value.angle_initial > value.angle.max) ctx.addIssue({ code: 'custom', path: ['angle_initial'], message: 'L’angle initial est hors intervalle.' })
})

const complexTemplate = z.object({
  template: z.literal('plan_complexe'),
  discipline: z.literal('mathematiques'),
  axe_x: z.object({ min: finite, max: finite, unite: z.string().max(20) }).strict(),
  axe_y: z.object({ min: finite, max: finite, unite: z.string().max(20) }).strict(),
  points: z.array(z.object({ id: identifier, libelle: text(100), partie_reelle: finite, partie_imaginaire: finite, explication: text() }).strict()).min(1).max(40),
  point_initial_id: identifier,
}).strict().superRefine((value, ctx) => {
  if (value.axe_x.min >= value.axe_x.max) ctx.addIssue({ code: 'custom', path: ['axe_x'], message: 'L’intervalle réel est invalide.' })
  if (value.axe_y.min >= value.axe_y.max) ctx.addIssue({ code: 'custom', path: ['axe_y'], message: 'L’intervalle imaginaire est invalide.' })
  const ids = value.points.map((point) => point.id)
  if (new Set(ids).size !== ids.length) ctx.addIssue({ code: 'custom', path: ['points'], message: 'Les identifiants doivent être uniques.' })
  if (!ids.includes(value.point_initial_id)) ctx.addIssue({ code: 'custom', path: ['point_initial_id'], message: 'Le point initial doit exister.' })
  if (value.points.some((point) => point.partie_reelle < value.axe_x.min || point.partie_reelle > value.axe_x.max || point.partie_imaginaire < value.axe_y.min || point.partie_imaginaire > value.axe_y.max)) {
    ctx.addIssue({ code: 'custom', path: ['points'], message: 'Un point est hors des bornes des axes.' })
  }
})

const biologyTemplate = z.object({
  template: z.literal('schema_legende'),
  discipline: z.literal('biologie'),
  diagramme_local: z.literal('cellule_simplifiee'),
  zones: z.array(z.object({
    id: identifier,
    libelle: text(100),
    explication: text(),
    sommets: z.array(z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) }).strict()).min(3).max(40),
  }).strict()).min(1).max(20),
  zone_initiale_id: identifier,
}).strict().superRefine((value, ctx) => {
  const ids = value.zones.map((zone) => zone.id)
  if (new Set(ids).size !== ids.length) ctx.addIssue({ code: 'custom', path: ['zones'], message: 'Les identifiants doivent être uniques.' })
  if (!ids.includes(value.zone_initiale_id)) ctx.addIssue({ code: 'custom', path: ['zone_initiale_id'], message: 'La zone initiale doit exister.' })
})

const geologyTemplate = z.object({
  template: z.literal('coupe_strates'),
  discipline: z.literal('geologie'),
  couches: z.array(z.object({
    id: identifier,
    libelle: text(100),
    epaisseur_m: z.number().positive().finite(),
    description: text(),
    couleur: z.enum(['sable', 'argile', 'gres', 'calcaire']),
  }).strict()).min(2).max(20),
  profondeur_initiale_m: z.number().min(0).finite(),
}).strict().superRefine((value, ctx) => {
  const ids = value.couches.map((layer) => layer.id)
  if (new Set(ids).size !== ids.length) ctx.addIssue({ code: 'custom', path: ['couches'], message: 'Les identifiants doivent être uniques.' })
  if (value.profondeur_initiale_m > value.couches.reduce((sum, layer) => sum + layer.epaisseur_m, 0)) ctx.addIssue({ code: 'custom', path: ['profondeur_initiale_m'], message: 'La profondeur initiale dépasse la coupe.' })
})

const templatePayload = z.discriminatedUnion('template', [functionTemplate, circleTemplate, complexTemplate, biologyTemplate, geologyTemplate])
const templateModel = z.object({ ...common, modele: templatePayload }).strict()

export const AnimationModelV2Schema = z.discriminatedUnion('kind', [templateModel, AnimationSceneSchema])
export type AnimationModelV2 = z.infer<typeof AnimationModelV2Schema>

export function migrateAnimationModel(
  input: unknown,
  options: { createId?: () => string } = {},
): AnimationModelV2 {
  const current = AnimationModelV2Schema.safeParse(input)
  if (current.success) return current.data

  const legacy = AnimationInteractiveSchema.parse(input)
  const { schema_version: _version, titre, texte_alternatif, repli_statique, observation, ...payload } = legacy
  void _version
  const id = options.createId?.() || createUuid()
  return AnimationModelV2Schema.parse({
    kind: 'template',
    schema_version: 2,
    id,
    titre,
    consigne: observation.texte,
    observation: [
      { type: 'text', text: observation.texte },
      ...(observation.formule_tex ? [{ type: 'math' as const, tex: observation.formule_tex, ...(observation.lecture_formule ? { lecture: observation.lecture_formule } : {}) }] : []),
    ],
    texte_alternatif,
    repli_statique,
    modele: payload,
  })
}

export function migrateAnimationModelsInDocument(document: unknown, options: { createId?: () => string } = {}): unknown {
  function visit(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(visit)
    if (!value || typeof value !== 'object') return value
    const record = value as Record<string, unknown>
    const next: Record<string, unknown> = {}
    for (const [key, child] of Object.entries(record)) next[key] = visit(child)
    if (record.type === 'interactiveAnimation' && record.attrs && typeof record.attrs === 'object' && !Array.isArray(record.attrs)) {
      const attrs = record.attrs as Record<string, unknown>
      if (attrs.model !== undefined) next.attrs = { ...attrs, model: migrateAnimationModel(attrs.model, options) }
    }
    return next
  }
  return visit(document)
}

function createUuid(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16)
    return (character === 'x' ? random : (random & 0x3) | 0x8).toString(16)
  })
}

export type LegacyAnimationModelV1 = AnimationInteractive
