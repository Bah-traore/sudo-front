import { AnimationSceneSchema, type AnimationScene } from './sceneSchema'

export const sceneExampleOptions = [
  { value: 'coupe_strates', label: 'Géologie · coupe de strates' },
  { value: 'cellule_annotee', label: 'Biologie · cellule annotée' },
  { value: 'cycle_processus', label: 'Sciences · cycle par étapes' },
] as const

export type SceneExampleTemplate = (typeof sceneExampleOptions)[number]['value']

export function createSceneExample(template: SceneExampleTemplate): AnimationScene {
  if (template === 'cellule_annotee') return AnimationSceneSchema.parse(cellScene)
  if (template === 'cycle_processus') return AnimationSceneSchema.parse(cycleScene)
  return AnimationSceneSchema.parse(geologyScene)
}

const geologyScene = {
  kind: 'scene',
  schema_version: 2,
  id: '52ee8ca8-c0a6-4d37-8f35-4fb5df11b9c2',
  titre: 'Explorer une coupe géologique',
  consigne: 'Déplace le repère en profondeur, puis sélectionne une strate pour lire sa fiche.',
  observation: [{ type: 'text', text: 'Le repère indique la profondeur sélectionnée dans la coupe.' }],
  texte_alternatif: 'Trois strates géologiques superposées, avec un repère mobile qui indique la profondeur.',
  repli_statique: { description: 'Le calcaire est en surface, l’argile au milieu et le grès en profondeur.' },
  repere: { ratio: 1.5 },
  controles: [{ type: 'curseur', id: 'profondeur', label: 'Profondeur', min: 0, max: 100, pas: 5, valeur_init: 35, unite: 'm' }],
  variables: { profondeur_lue: 'profondeur' },
  calques: [{
    id: 'coupe', label: 'Strates', visible: true,
    elements: [
      { type: 'rect', id: 'calcaire', x: 8, y: 8, largeur: 70, hauteur: 27, style: { fill: '#E8C875', stroke: '#735B31', strokeWidth: 1 }, zone: { fiche_id: 'fiche_calcaire' } },
      { type: 'rect', id: 'argile', x: 8, y: 35, largeur: 70, hauteur: 30, style: { fill: '#B78C70', stroke: '#735B31', strokeWidth: 1 }, zone: { fiche_id: 'fiche_argile' } },
      { type: 'rect', id: 'gres', x: 8, y: 65, largeur: 70, hauteur: 27, style: { fill: '#C77755', stroke: '#735B31', strokeWidth: 1 }, zone: { fiche_id: 'fiche_gres' } },
      { type: 'ligne', id: 'repere_profondeur', x1: 4, y1: 'profondeur', x2: 88, y2: 'profondeur', style: { stroke: '#176D62', strokeWidth: 2 } },
      { type: 'cercle', id: 'point_profondeur', cx: 88, cy: 'profondeur', r: 3, style: { fill: '#176D62', stroke: '#FFFFFF', strokeWidth: 1 } },
      { type: 'texte', id: 'etiquette_profondeur', x: 78, y: 15, contenu: '{{valeur}} m', valeurs: { valeur: 'profondeur_lue' }, decimales: 0, style: { fill: '#203746' } },
    ],
  }],
  fiches: [
    { id: 'fiche_calcaire', titre: 'Calcaire', contenu: [{ type: 'text', text: 'Roche sédimentaire souvent formée à partir de débris ou de sédiments riches en carbonate.' }] },
    { id: 'fiche_argile', titre: 'Argile', contenu: [{ type: 'text', text: 'Couche fine et souvent peu perméable, constituée de minéraux argileux.' }] },
    { id: 'fiche_gres', titre: 'Grès', contenu: [{ type: 'text', text: 'Roche sédimentaire composée de grains de sable consolidés.' }] },
  ],
} satisfies AnimationScene

const cellScene = {
  kind: 'scene',
  schema_version: 2,
  id: '4a9367c4-d8a8-4ed0-b320-6372e6add32e',
  titre: 'Repérer les parties d’une cellule',
  consigne: 'Sélectionne une zone de la cellule ou son nom pour lire sa fonction.',
  observation: [{ type: 'text', text: 'La cellule est organisée en compartiments qui assurent des fonctions différentes.' }],
  texte_alternatif: 'Cellule simplifiée avec une membrane, un cytoplasme, un noyau et une mitochondrie repérables.',
  repli_statique: { description: 'La membrane délimite la cellule, le cytoplasme occupe l’intérieur et les organites assurent des fonctions spécialisées.' },
  repere: { ratio: 1.45 },
  controles: [{ type: 'bascule', id: 'montrer_noms', label: 'Afficher les noms dans le schéma', valeur_init: true }],
  variables: { noms_visibles: 'montrer_noms == 1' },
  calques: [{ id: 'cellule', label: 'Cellule', visible: true, elements: [
    { type: 'ellipse', id: 'membrane', cx: 49, cy: 51, rx: 39, ry: 35, style: { fill: '#EAF5EE', stroke: '#398B75', strokeWidth: 2 }, zone: { fiche_id: 'fiche_membrane' } },
    { type: 'ellipse', id: 'cytoplasme', cx: 49, cy: 51, rx: 31, ry: 27, style: { fill: '#C6E5D6', stroke: '#79B69F', strokeWidth: 1 }, zone: { fiche_id: 'fiche_cytoplasme' } },
    { type: 'ellipse', id: 'noyau', cx: 47, cy: 50, rx: 11, ry: 12, style: { fill: '#E9A96E', stroke: '#A65F3B', strokeWidth: 1 }, zone: { fiche_id: 'fiche_noyau' } },
    { type: 'cercle', id: 'mitochondrie', cx: 67, cy: 60, r: 5, style: { fill: '#E8C875', stroke: '#95743A', strokeWidth: 1 }, zone: { fiche_id: 'fiche_mitochondrie' } },
    { type: 'texte', id: 'nom_membrane', x: 2, y: 14, contenu: 'Membrane', valeurs: {}, decimales: 0, style: { fill: '#203746', opacite: 'si(noms_visibles, 1, 0)' } },
    { type: 'texte', id: 'nom_noyau', x: 42, y: 74, contenu: 'Noyau', valeurs: {}, decimales: 0, style: { fill: '#203746', opacite: 'si(noms_visibles, 1, 0)' } },
  ] }],
  fiches: [
    { id: 'fiche_membrane', titre: 'Membrane', contenu: [{ type: 'text', text: 'Elle délimite la cellule et régule les échanges avec son milieu.' }] },
    { id: 'fiche_cytoplasme', titre: 'Cytoplasme', contenu: [{ type: 'text', text: 'Ce milieu aqueux contient les organites et accueille de nombreuses réactions cellulaires.' }] },
    { id: 'fiche_noyau', titre: 'Noyau', contenu: [{ type: 'text', text: 'Il contient l’essentiel de l’information génétique de la cellule.' }] },
    { id: 'fiche_mitochondrie', titre: 'Mitochondrie', contenu: [{ type: 'text', text: 'Elle participe à la production d’énergie utilisable par la cellule.' }] },
  ],
} satisfies AnimationScene

const cycleScene = {
  kind: 'scene',
  schema_version: 2,
  id: '81005b45-119d-4616-963c-d0ae149e6060',
  titre: 'Suivre les étapes de la mitose',
  consigne: 'Choisis une phase pour observer ce qui se passe dans la cellule.',
  observation: [{ type: 'text', text: 'La mitose répartit les chromosomes dupliqués dans deux cellules filles.' }],
  texte_alternatif: 'Quatre phases de la mitose peuvent être sélectionnées : prophase, métaphase, anaphase et télophase.',
  repli_statique: { description: 'La mitose comprend la prophase, la métaphase, l’anaphase et la télophase, puis la séparation du cytoplasme.' },
  repere: { ratio: 1.5 },
  controles: [{ type: 'boutons', id: 'phase', label: 'Phase de la mitose', options: [
    { valeur: 0, label: 'Prophase' }, { valeur: 1, label: 'Métaphase' }, { valeur: 2, label: 'Anaphase' }, { valeur: 3, label: 'Télophase' },
  ], valeur_init: 0 }],
  variables: { numero_etape: 'phase + 1' },
  calques: [
    { id: 'prophase', label: 'Prophase', visible: 'phase == 0', elements: [
      { type: 'cercle', id: 'cellule_prophase', cx: 50, cy: 50, r: 34, style: { fill: '#EAF5EE', stroke: '#398B75', strokeWidth: 2 }, zone: { fiche_id: 'fiche_prophase' } },
      { type: 'trace', id: 'chromosomes_prophase', path: 'M 40 43 L 45 50 L 40 57 M 58 42 L 53 50 L 60 58', style: { stroke: '#A65569', strokeWidth: 3 }, zone: { fiche_id: 'fiche_prophase' } },
    ] },
    { id: 'metaphase', label: 'Métaphase', visible: 'phase == 1', elements: [
      { type: 'cercle', id: 'cellule_metaphase', cx: 50, cy: 50, r: 34, style: { fill: '#EAF5EE', stroke: '#398B75', strokeWidth: 2 }, zone: { fiche_id: 'fiche_metaphase' } },
      { type: 'ligne', id: 'plaque_metaphase', x1: 50, y1: 24, x2: 50, y2: 76, style: { stroke: '#A65569', strokeWidth: 3 }, zone: { fiche_id: 'fiche_metaphase' } },
    ] },
    { id: 'anaphase', label: 'Anaphase', visible: 'phase == 2', elements: [
      { type: 'cercle', id: 'cellule_anaphase', cx: 50, cy: 50, r: 34, style: { fill: '#EAF5EE', stroke: '#398B75', strokeWidth: 2 }, zone: { fiche_id: 'fiche_anaphase' } },
      { type: 'polygone', id: 'chromosomes_anaphase', points: [{ x: 34, y: 42 }, { x: 38, y: 50 }, { x: 34, y: 58 }, { x: 42, y: 50 }], style: { fill: '#A65569' }, zone: { fiche_id: 'fiche_anaphase' } },
      { type: 'polygone', id: 'chromosomes_anaphase_droite', points: [{ x: 66, y: 42 }, { x: 62, y: 50 }, { x: 66, y: 58 }, { x: 58, y: 50 }], style: { fill: '#A65569' }, zone: { fiche_id: 'fiche_anaphase' } },
    ] },
    { id: 'telophase', label: 'Télophase', visible: 'phase == 3', elements: [
      { type: 'ellipse', id: 'cellule_telophase', cx: 50, cy: 50, rx: 37, ry: 31, style: { fill: '#EAF5EE', stroke: '#398B75', strokeWidth: 2 }, zone: { fiche_id: 'fiche_telophase' } },
      { type: 'cercle', id: 'noyau_telophase_gauche', cx: 36, cy: 50, r: 10, style: { fill: '#D6B2D1', stroke: '#90678C', strokeWidth: 1 }, zone: { fiche_id: 'fiche_telophase' } },
      { type: 'cercle', id: 'noyau_telophase_droit', cx: 64, cy: 50, r: 10, style: { fill: '#D6B2D1', stroke: '#90678C', strokeWidth: 1 }, zone: { fiche_id: 'fiche_telophase' } },
    ] },
  ],
  fiches: [
    { id: 'fiche_prophase', titre: 'Prophase', contenu: [{ type: 'text', text: 'Les chromosomes se condensent et l’enveloppe nucléaire commence à disparaître.' }] },
    { id: 'fiche_metaphase', titre: 'Métaphase', contenu: [{ type: 'text', text: 'Les chromosomes s’alignent au centre de la cellule sur la plaque équatoriale.' }] },
    { id: 'fiche_anaphase', titre: 'Anaphase', contenu: [{ type: 'text', text: 'Les chromatides sœurs se séparent et migrent vers les deux pôles.' }] },
    { id: 'fiche_telophase', titre: 'Télophase', contenu: [{ type: 'text', text: 'Deux enveloppes nucléaires se reforment autour des chromosomes.' }] },
  ],
} satisfies AnimationScene
