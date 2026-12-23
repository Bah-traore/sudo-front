import { describe, expect, it } from 'vitest'
import { AnimationSceneSchema, createAnimationSceneSchema, validateSvgPathData, type AnimationScene } from './sceneSchema'

const validScene: AnimationScene = {
  kind: 'scene',
  schema_version: 2,
  id: '1b53ec2e-8f45-4fac-8e1e-90da20cb95ab',
  titre: 'Coupe de terrain',
  consigne: 'Déplace le curseur pour lire les couches.',
  observation: [{ type: 'text', text: 'À cette profondeur, la roche est ' }, { type: 'math', tex: 'd = 2h', lecture: 'd égale deux fois h' }],
  texte_alternatif: 'Trois strates de couleurs différentes traversées par un repère de profondeur.',
  repli_statique: { description: 'Le calcaire couvre l’argile et le grès.' },
  repere: { ratio: 1.6 },
  controles: [
    { type: 'curseur', id: 'profondeur', label: 'Profondeur', min: 0, max: 100, pas: 10, valeur_init: 20, unite: 'm' },
    { type: 'boutons', id: 'mode', label: 'Mode', options: [{ valeur: 0, label: 'Coupe' }, { valeur: 1, label: 'Détail' }], valeur_init: 0 },
    { type: 'bascule', id: 'afficher', label: 'Afficher les mesures', valeur_init: true },
  ],
  variables: { double: 'profondeur * 2', visible: 'afficher == 1' },
  calques: [{
    id: 'strates',
    label: 'Couches géologiques',
    visible: 'visible',
    transform: { tx: 0, ty: 0, rotation: 0, echelle: 1 },
    elements: [
      { type: 'rect', id: 'argile', x: 0, y: 0, largeur: 100, hauteur: 'borner(double, 1, 100)', style: { fill: '#AA8866', stroke: '#334455', strokeWidth: 1, opacite: 'si(visible, 1, 0.5)' }, zone: { fiche_id: 'argile_info' } },
      { type: 'texte', id: 'lecture', x: 5, y: 10, contenu: 'Profondeur {{valeur}} m', valeurs: { valeur: 'profondeur' }, decimales: 0, style: { fill: '#112233' } },
      { type: 'trace', id: 'surface', path: 'M 0 10 C 25 5 50 15 75 10 L 100 10', style: { stroke: '#123456', strokeWidth: 1 } },
    ],
  }],
  fiches: [{ id: 'argile_info', titre: 'Argile', contenu: [{ type: 'text', text: 'Roche composée de particules fines.', marks: ['bold'] }] }],
}

describe('schéma Zod de scène', () => {
  it('accepte un modèle borné et typé', () => {
    expect(AnimationSceneSchema.safeParse(validScene).success).toBe(true)
  })

  it('remonte les références de fiche, les expressions et les limites avec leur chemin', () => {
    const invalid = structuredClone(validScene)
    const firstElement = invalid.calques[0].elements[0]
    if (firstElement.type !== 'rect') throw new Error('Fixture should start with a rectangle.')
    firstElement.zone = { fiche_id: 'absente' }
    firstElement.largeur = 'fenetre + 4'
    const result = AnimationSceneSchema.safeParse(invalid)
    expect(result.success).toBe(false)
    if (!result.success) {
      const paths = result.error.issues.map((issue) => issue.path.join('.'))
      expect(paths).toContain('calques.0.elements.0.zone.fiche_id')
      expect(paths).toContain('calques.0.elements.0.largeur')
    }

    const tooManyControls = structuredClone(validScene)
    tooManyControls.controles.push({ type: 'bascule', id: 'c4', label: '4', valeur_init: false }, { type: 'bascule', id: 'c5', label: '5', valeur_init: false }, { type: 'bascule', id: 'c6', label: '6', valeur_init: false }, { type: 'bascule', id: 'c7', label: '7', valeur_init: false })
    const controlResult = AnimationSceneSchema.safeParse(tooManyControls)
    expect(controlResult.success).toBe(false)
    if (!controlResult.success) expect(controlResult.error.issues.map((issue) => issue.path.join('.'))).toContain('controles')
  })

  it('refuse les cycles de variables et les identifiants dupliqués', () => {
    const cycle = structuredClone(validScene)
    cycle.variables = { a: 'b + 1', b: 'a + 1' }
    expect(AnimationSceneSchema.safeParse(cycle).success).toBe(false)

    const duplicate = structuredClone(validScene)
    duplicate.fiches[0].id = 'profondeur'
    expect(AnimationSceneSchema.safeParse(duplicate).success).toBe(false)
  })

  it('n’autorise que les ressources GEST locales fournies par le registre', () => {
    const withImage = structuredClone(validScene)
    withImage.calques[0].elements.push({ type: 'image', id: 'carte', ressource_id: 'carte-mali', x: 0, y: 0, largeur: 30, hauteur: 20, style: {} })
    const parsed = AnimationSceneSchema.parse(withImage)
    const denied = createAnimationSceneSchema(new Set()).safeParse(parsed)
    expect(denied.success).toBe(false)
    if (!denied.success) expect(denied.error.issues.map((issue) => issue.path.join('.'))).toContain('calques.0.elements.3.ressource_id')
    expect(createAnimationSceneSchema(new Set(['carte-mali'])).safeParse(parsed).success).toBe(true)
  })

  it('évalue les expressions à l’état initial et exige un nombre pour la géométrie', () => {
    const invalid = structuredClone(validScene)
    const firstElement = invalid.calques[0].elements[0]
    if (firstElement.type !== 'rect') throw new Error('Fixture should start with a rectangle.')
    firstElement.largeur = '1 / (profondeur - 20)'
    const result = AnimationSceneSchema.safeParse(invalid)
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error.issues.map((issue) => issue.path.join('.'))).toContain('calques.0.elements.0.largeur')
  })

  it('limite le chemin SVG aux commandes géométriques documentées', () => {
    expect(validateSvgPathData('M 0 0 L 10 20 C 20 30 40 30 50 20 Z')).toEqual([])
    expect(validateSvgPathData('M 0 0 <script/>')).not.toEqual([])
    // T is a supported smooth quadratic command with one coordinate pair.
    expect(validateSvgPathData('M 0 0 T 20 30')).toEqual([])
    expect(validateSvgPathData('M 0 0 T 20')).not.toEqual([])
  })
})
