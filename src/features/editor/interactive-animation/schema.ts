import { z } from 'zod'

const text = (max = 2000) => z.string().trim().min(1, 'Ce texte est obligatoire.').max(max)
const finite = z.number().finite()
const identifier = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,39}$/i)

const common = {
  schema_version: z.literal(1),
  titre: text(160),
  discipline: z.enum(['mathematiques', 'physique', 'chimie', 'biologie', 'geologie']),
  texte_alternatif: text(),
  repli_statique: z.object({ description: text(4000) }).strict(),
  observation: z.object({
    texte: text(2000),
    formule_tex: z.string().max(500).optional(),
    lecture_formule: z.string().max(1000).optional(),
  }).strict(),
}

const functionCursor = z.object({
  ...common,
  template: z.literal('fonction_curseur'),
  axe_x: z.object({ min: finite, max: finite, pas: z.number().positive().finite(), unite: z.string().max(20) }).strict(),
  axe_y: z.object({ min: finite, max: finite, unite: z.string().max(20) }).strict(),
  expression: z.object({ forme: z.literal('lineaire'), ordonnee_origine: finite, pente: finite }).strict(),
  curseur_initial: finite,
}).strict().superRefine((value, ctx) => {
  if (value.axe_x.min >= value.axe_x.max) ctx.addIssue({ code: 'custom', path: ['axe_x'], message: 'L’intervalle de x est invalide.' })
  if (value.axe_y.min >= value.axe_y.max) ctx.addIssue({ code: 'custom', path: ['axe_y'], message: 'L’intervalle de y est invalide.' })
  const firstValue = value.expression.ordonnee_origine + value.expression.pente * value.axe_x.min
  const lastValue = value.expression.ordonnee_origine + value.expression.pente * value.axe_x.max
  if (!Number.isFinite(firstValue) || !Number.isFinite(lastValue) || Math.min(firstValue, lastValue) < value.axe_y.min || Math.max(firstValue, lastValue) > value.axe_y.max) {
    ctx.addIssue({ code: 'custom', path: ['expression'], message: 'La droite doit rester dans les limites de l’axe y.' })
  }
  if (value.curseur_initial < value.axe_x.min || value.curseur_initial > value.axe_x.max) {
    ctx.addIssue({ code: 'custom', path: ['curseur_initial'], message: 'Le curseur initial doit être dans l’intervalle de x.' })
  }
})

const circleTrigonometry = z.object({
  ...common,
  template: z.literal('cercle_trigo'),
  discipline: z.literal('mathematiques'),
  angle: z.object({ min: finite, max: finite, pas: z.number().positive().finite(), unite: z.enum(['degre', 'radian']) }).strict(),
  angle_initial: finite,
}).strict().superRefine((value, ctx) => {
  if (value.angle.min >= value.angle.max) ctx.addIssue({ code: 'custom', path: ['angle'], message: 'L’intervalle angulaire est invalide.' })
  if (value.angle_initial < value.angle.min || value.angle_initial > value.angle.max) {
    ctx.addIssue({ code: 'custom', path: ['angle_initial'], message: 'L’angle initial doit rester dans l’intervalle.' })
  }
})

const complexPoint = z.object({
  id: identifier,
  libelle: text(100),
  partie_reelle: finite,
  partie_imaginaire: finite,
  explication: text(),
}).strict()

const complexPlane = z.object({
  ...common,
  template: z.literal('plan_complexe'),
  discipline: z.literal('mathematiques'),
  axe_x: z.object({ min: finite, max: finite, unite: z.string().max(20) }).strict(),
  axe_y: z.object({ min: finite, max: finite, unite: z.string().max(20) }).strict(),
  points: z.array(complexPoint).min(1).max(40),
  point_initial_id: identifier,
}).strict().superRefine((value, ctx) => {
  if (value.axe_x.min >= value.axe_x.max) ctx.addIssue({ code: 'custom', path: ['axe_x'], message: 'L’intervalle réel est invalide.' })
  if (value.axe_y.min >= value.axe_y.max) ctx.addIssue({ code: 'custom', path: ['axe_y'], message: 'L’intervalle imaginaire est invalide.' })
  const ids = value.points.map((point) => point.id)
  if (new Set(ids).size !== ids.length) ctx.addIssue({ code: 'custom', path: ['points'], message: 'Les identifiants des points doivent être uniques.' })
  if (!ids.includes(value.point_initial_id)) ctx.addIssue({ code: 'custom', path: ['point_initial_id'], message: 'Choisis un point présent dans le plan.' })
  if (value.points.some((point) => point.partie_reelle < value.axe_x.min || point.partie_reelle > value.axe_x.max || point.partie_imaginaire < value.axe_y.min || point.partie_imaginaire > value.axe_y.max)) {
    ctx.addIssue({ code: 'custom', path: ['points'], message: 'Tous les points doivent rester dans les bornes des axes.' })
  }
})

const normalizedPoint = z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) }).strict()
const diagramZone = z.object({
  id: identifier,
  libelle: text(100),
  explication: text(),
  sommets: z.array(normalizedPoint).min(3).max(40),
}).strict()

const schemaLegende = z.object({
  ...common,
  template: z.literal('schema_legende'),
  diagramme_local: z.literal('cellule_simplifiee'),
  zones: z.array(diagramZone).min(1).max(20),
  zone_initiale_id: identifier,
}).strict().superRefine((value, ctx) => {
  const ids = value.zones.map((zone) => zone.id)
  if (new Set(ids).size !== ids.length) ctx.addIssue({ code: 'custom', path: ['zones'], message: 'Les identifiants des zones doivent être uniques.' })
  if (!ids.includes(value.zone_initiale_id)) ctx.addIssue({ code: 'custom', path: ['zone_initiale_id'], message: 'Choisis une zone présente dans le schéma.' })
})

const strataLayer = z.object({
  id: identifier,
  libelle: text(100),
  epaisseur_m: z.number().positive().finite(),
  description: text(),
  couleur: z.enum(['sable', 'argile', 'gres', 'calcaire']),
}).strict()

const strataCut = z.object({
  ...common,
  template: z.literal('coupe_strates'),
  couches: z.array(strataLayer).min(2).max(20),
  profondeur_initiale_m: z.number().min(0).finite(),
}).strict().superRefine((value, ctx) => {
  const ids = value.couches.map((layer) => layer.id)
  if (new Set(ids).size !== ids.length) ctx.addIssue({ code: 'custom', path: ['couches'], message: 'Les identifiants des couches doivent être uniques.' })
  const total = value.couches.reduce((sum, layer) => sum + layer.epaisseur_m, 0)
  if (value.profondeur_initiale_m > total) ctx.addIssue({ code: 'custom', path: ['profondeur_initiale_m'], message: 'La profondeur initiale dépasse la coupe.' })
})

export const AnimationInteractiveSchema = z.discriminatedUnion('template', [functionCursor, circleTrigonometry, complexPlane, schemaLegende, strataCut])
export type AnimationInteractive = z.infer<typeof AnimationInteractiveSchema>

export function createAnimationExample(template: AnimationInteractive['template']): AnimationInteractive {
  const shared = {
    schema_version: 1 as const,
    texte_alternatif: 'La représentation interactive met en évidence une grandeur scientifique. Les valeurs et explications sont aussi décrites dans le texte.',
    observation: { texte: 'Déplace le curseur ou sélectionne un repère pour observer la relation entre les grandeurs.' },
  }
  if (template === 'fonction_curseur') {
    return {
      ...shared, template, discipline: 'physique', titre: 'Vitesse d’un mobile',
      texte_alternatif: 'Une droite croissante montre la vitesse de 4 à 24 mètres par seconde entre zéro et dix secondes.',
      repli_statique: { description: 'La vitesse initiale est 4 m/s et elle augmente de 2 m/s chaque seconde.' },
      observation: { texte: 'Déplace le curseur pour lire la vitesse à l’instant choisi.', formule_tex: 'v(t)=4+2t', lecture_formule: 'La vitesse est égale à quatre plus deux fois le temps.' },
      axe_x: { min: 0, max: 10, pas: 0.5, unite: 's' }, axe_y: { min: 0, max: 25, unite: 'm/s' },
      expression: { forme: 'lineaire', ordonnee_origine: 4, pente: 2 }, curseur_initial: 2,
    }
  }
  if (template === 'cercle_trigo') {
    return {
      ...shared, template, discipline: 'mathematiques', titre: 'Cosinus et sinus sur le cercle',
      texte_alternatif: 'Un rayon mobile sur le cercle trigonométrique projette le point sur les axes du cosinus et du sinus.',
      repli_statique: { description: 'Pour un angle de 45 degrés, le cosinus et le sinus valent chacun racine de deux sur deux.' },
      observation: { texte: 'Déplace le curseur angulaire pour lire les coordonnées du point.' },
      angle: { min: 0, max: 360, pas: 5, unite: 'degre' }, angle_initial: 45,
    }
  }
  if (template === 'plan_complexe') {
    return {
      ...shared, template, discipline: 'mathematiques', titre: 'Quelques nombres complexes',
      texte_alternatif: 'Le plan complexe place les points A, B et C selon leur partie réelle et leur partie imaginaire.',
      repli_statique: { description: 'A(2+i), B(-1+2i) et C(-2-i) sont repérés par leurs coordonnées réelle et imaginaire.' },
      observation: { texte: 'Sélectionne un point pour lire son affixe et ses coordonnées.' },
      axe_x: { min: -3, max: 3, unite: 'Re(z)' }, axe_y: { min: -3, max: 3, unite: 'Im(z)' }, point_initial_id: 'a',
      points: [
        { id: 'a', libelle: 'A', partie_reelle: 2, partie_imaginaire: 1, explication: 'A a pour affixe 2 + i.' },
        { id: 'b', libelle: 'B', partie_reelle: -1, partie_imaginaire: 2, explication: 'B a pour affixe −1 + 2i.' },
        { id: 'c', libelle: 'C', partie_reelle: -2, partie_imaginaire: -1, explication: 'C a pour affixe −2 − i.' },
      ],
    }
  }
  if (template === 'schema_legende') {
    return {
      ...shared, template, discipline: 'biologie', titre: 'Quelques éléments d’une cellule',
      texte_alternatif: 'Schéma vectoriel de cellule avec repères pour la membrane, le cytoplasme et le noyau.',
      repli_statique: { description: 'La membrane délimite la cellule. Le cytoplasme occupe l’intérieur et le noyau contient l’information génétique.' },
      observation: { texte: 'Sélectionne un repère pour lire son rôle.' }, diagramme_local: 'cellule_simplifiee', zone_initiale_id: 'noyau',
      zones: [
        { id: 'membrane', libelle: 'Membrane', explication: 'Elle délimite la cellule et contrôle les échanges.', sommets: [{ x: 3, y: 18 }, { x: 97, y: 18 }, { x: 97, y: 82 }, { x: 3, y: 82 }] },
        { id: 'cytoplasme', libelle: 'Cytoplasme', explication: 'Ce milieu occupe l’intérieur de la cellule autour des organites.', sommets: [{ x: 15, y: 28 }, { x: 85, y: 28 }, { x: 85, y: 72 }, { x: 15, y: 72 }] },
        { id: 'noyau', libelle: 'Noyau', explication: 'Il contient l’essentiel de l’information génétique de la cellule.', sommets: [{ x: 40, y: 36 }, { x: 60, y: 36 }, { x: 60, y: 62 }, { x: 40, y: 62 }] },
      ],
    }
  }
  return {
    ...shared, template: 'coupe_strates', discipline: 'geologie', titre: 'Lire une coupe de strates',
    texte_alternatif: 'Coupe géologique composée de calcaire en surface, d’argile au milieu et de grès en profondeur.',
    repli_statique: { description: 'Le calcaire est en haut, l’argile au milieu et le grès en profondeur.' },
    observation: { texte: 'Fais varier la profondeur pour identifier la couche traversée.' }, profondeur_initiale_m: 80,
    couches: [
      { id: 'calcaire', libelle: 'Calcaire', epaisseur_m: 120, description: 'Roche sédimentaire souvent riche en carbonate de calcium.', couleur: 'calcaire' },
      { id: 'argile', libelle: 'Argile', epaisseur_m: 180, description: 'Couche fine composée principalement de particules très petites.', couleur: 'argile' },
      { id: 'gres', libelle: 'Grès', epaisseur_m: 300, description: 'Roche sédimentaire formée de grains de sable cimentés.', couleur: 'gres' },
    ],
  }
}
