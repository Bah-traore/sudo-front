import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ScenePreview } from './ScenePreview'
import { evaluateScene, formatSceneValue, type SceneControlState } from './sceneRuntime'
import type { AnimationScene } from './sceneSchema'

const scene: AnimationScene = {
  kind: 'scene',
  schema_version: 2,
  id: '7ca5a723-21b0-4e4b-884c-f0393ab82411',
  titre: 'Mesure de profondeur',
  consigne: 'Déplace le curseur pour suivre le repère.',
  observation: [{ type: 'text', text: 'La profondeur vaut ' }, { type: 'math', tex: 'd = 2h', lecture: 'd égale deux fois h' }],
  texte_alternatif: 'Un rectangle de hauteur variable avec une étiquette de profondeur.',
  repli_statique: { description: 'La couche mesurée vaut vingt mètres.' },
  repere: { ratio: 1.5 },
  controles: [
    { type: 'curseur', id: 'profondeur', label: 'Profondeur', min: 0, max: 100, pas: 10, valeur_init: 20, unite: 'm' },
    { type: 'bascule', id: 'mesures', label: 'Afficher les mesures', valeur_init: true },
  ],
  variables: { double: 'profondeur * 2', afficher: 'mesures == 1' },
  calques: [
    {
      id: 'principal', label: 'Mesure', visible: 'afficher', transform: { tx: 'profondeur / 10', ty: 0, rotation: 0, echelle: 1 },
      elements: [
        { type: 'rect', id: 'coupe', x: 0, y: 0, largeur: 50, hauteur: 'double', style: { fill: '#AACCEE', stroke: '#334455', strokeWidth: 1, opacite: 1 }, zone: { fiche_id: 'fiche_mesure' } },
        { type: 'texte', id: 'etiquette', x: 5, y: 10, contenu: 'd = {{valeur}} m', valeurs: { valeur: 'double' }, decimales: 1, style: { fill: '#112233' } },
        { type: 'image', id: 'carte', ressource_id: 'texture-locale', x: 55, y: 0, largeur: 30, hauteur: 20, style: {} },
      ],
    },
    { id: 'masque', label: 'Calque masqué', visible: false, transform: { tx: '1 / 0' }, elements: [] },
  ],
  fiches: [{ id: 'fiche_mesure', titre: 'Mesure', contenu: [{ type: 'text', text: 'Valeur calculée depuis le curseur.' }] }],
}

describe('moteur déterministe de scène SVG', () => {
  it('évalue les contrôles, variables, couches, transformations et interpolations', () => {
    const values: SceneControlState = { profondeur: 30, mesures: true }
    const rendered = evaluateScene(scene, values, new Map([['texture-locale', '/gest-ressources/texture.svg']]))
    expect(rendered.variables.double).toBe(60)
    expect(rendered.layers).toHaveLength(1)
    expect(rendered.layers[0].transform.tx).toBe(3)
    expect(rendered.layers[0].elements[0].geometry).toMatchObject({ type: 'rect', height: 60 })
    expect(rendered.layers[0].elements[1].geometry).toMatchObject({ type: 'texte', text: 'd = 60,0 m' })
  })

  it('refuse une source d’image distante et garde la ressource locale', () => {
    expect(() => evaluateScene(scene, { profondeur: 20, mesures: true }, new Map([['texture-locale', 'https://cdn.example/texture.svg']]))).toThrow('introuvable ou non autorisée')
    expect(evaluateScene(scene, { profondeur: 20, mesures: true }, new Map([['texture-locale', './assets/texture.svg']])).layers[0].elements[2].geometry.type).toBe('image')
  })

  it('signale une erreur d’expression au lieu de produire un dessin corrompu', () => {
    const dynamicError = structuredClone(scene)
    const rect = dynamicError.calques[0].elements[0]
    if (rect.type !== 'rect') throw new Error('Fixture should start with a rectangle.')
    rect.hauteur = '100 / (profondeur - 20)'
    expect(() => evaluateScene(dynamicError, { profondeur: 20, mesures: true }, new Map([['texture-locale', '/texture.svg']]))).toThrow('Division par zéro')
  })

  it('formate les valeurs avec l’arrondi défini dans le contrat', () => {
    expect(formatSceneValue(1.235, 2)).toBe('1,24')
    expect(formatSceneValue(-1.235, 2)).toBe('-1,24')
    expect(formatSceneValue(false, 0)).toBe('faux')
  })

  it('affiche le repli statique quand le rendu dynamique échoue', () => {
    const html = renderToStaticMarkup(<ScenePreview scene={scene} localResources={new Map()} />)
    expect(html).toContain('Aperçu statique')
    expect(html).toContain('La couche mesurée vaut vingt mètres.')
    expect(html).toContain('<output>20 m</output>')
    expect(html).toContain('Observation')
  })
})
