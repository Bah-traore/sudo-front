import { cloneElement, isValidElement, useEffect, useId, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core'
import type { DragEndEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { createAnimationSceneSchema, repairLegacySvgPathData, SCENE_SCHEMA_VERSION, SCENE_VECTOR_LAYOUT_DEFAULT, type AnimationScene, type SceneElement, type SceneVectorDocument, type SceneVectorLayout, type SceneVectorNode, type SceneVectorStyle, type SceneVectorTransform } from './sceneSchema'
import { ScenePreview } from './ScenePreview'
import { createSceneExample, sceneExampleOptions, type SceneExampleTemplate } from './sceneExamples'

export interface SceneResourceOption {
  id: string
  label: string
}

interface SceneEditorDialogProps {
  initial?: AnimationScene
  resources?: SceneResourceOption[]
  localResources?: ReadonlyMap<string, string>
  onSave: (scene: AnimationScene) => void
  onCancel: () => void
  onUseReadyTemplate: () => void
}

type EditorTab = 'calques' | 'controles' | 'variables' | 'fiches'
type SceneControl = AnimationScene['controles'][number]
type SceneLayer = AnimationScene['calques'][number]
type SceneFiche = AnimationScene['fiches'][number]
type ElementKind = SceneElement['type']
type ValidationIssue = { path: (string | number)[]; message: string }

const elementKinds: { value: ElementKind; label: string }[] = [
  { value: 'rect', label: 'Rectangle' }, { value: 'cercle', label: 'Cercle' }, { value: 'ellipse', label: 'Ellipse' },
  { value: 'ligne', label: 'Ligne' }, { value: 'polygone', label: 'Polygone' }, { value: 'trace', label: 'Tracé libre (avancé)' },
  { value: 'texte', label: 'Texte' }, { value: 'image', label: 'Image locale' },
]

const controlKinds = [
  { value: 'curseur', label: 'Curseur' }, { value: 'boutons', label: 'Choix par boutons' }, { value: 'bascule', label: 'Bascule' },
] as const

export function SceneEditorDialog({ initial, resources = [], localResources = new Map(), onSave, onCancel, onUseReadyTemplate }: SceneEditorDialogProps) {
  const createEditorInitialScene = () => {
    const scene = repairLegacyScenePaths(initial || createSceneExample('coupe_strates'))
    if (scene.schema_version === 3 && scene.illustration) {
      return { ...scene, schema_version: SCENE_SCHEMA_VERSION, illustration: { ...scene.illustration, layout: scene.illustration.layout || SCENE_VECTOR_LAYOUT_DEFAULT } }
    }
    return scene
  }
  const [draft, setDraft] = useState<unknown>(createEditorInitialScene)
  const [lastValid, setLastValid] = useState<AnimationScene>(createEditorInitialScene)
  const [tab, setTab] = useState<EditorTab>('calques')
  const [savedModels, setSavedModels] = useState<{ name: string; scene: AnimationScene }[]>([])
  const [starter, setStarter] = useState<string>(() => initial ? inferStarter(initial) : 'coupe_strates')
  const [svgImportOpen, setSvgImportOpen] = useState(false)
  const [svgImportText, setSvgImportText] = useState('')
  const svgInputRef = useRef<HTMLTextAreaElement>(null)
  const resourceIds = useMemo(() => new Set(resources.map((resource) => resource.id)), [resources])
  const schema = useMemo(() => createAnimationSceneSchema(resourceIds), [resourceIds])
  const parsed = schema.safeParse(draft)
  const current = draft as AnimationScene
  const previewScene = parsed.success ? parsed.data : lastValid
  const issues: ValidationIssue[] = parsed.success ? [] : parsed.error.issues.map((issue) => ({ path: issue.path.map((part) => typeof part === 'symbol' ? String(part) : part), message: issue.message }))
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  useEffect(() => {
    if (parsed.success) setLastValid(parsed.data)
    else if (draft && typeof draft === 'object' && Array.isArray((draft as AnimationScene).calques)) {
      const repaired = repairLegacyScenePaths(draft as AnimationScene)
      if (repaired !== draft) setDraft(repaired)
    }
  }, [draft, resources])

  function updateScene(next: AnimationScene | ((scene: AnimationScene) => AnimationScene)) {
    setDraft((previous: unknown) => typeof next === 'function' ? next(previous as AnimationScene) : next)
  }

  function loadStarter(template: SceneExampleTemplate) {
    const example = createSceneExample(template)
    setStarter(template)
    setDraft(example)
    setLastValid(example)
    setTab('calques')
  }

  function duplicateScene() {
    const duplicate = { ...structuredClone(previewScene), id: createUuid() }
    setDraft(duplicate)
    setLastValid(duplicate)
  }

  function saveAsModel() {
    if (!parsed.success) return
    const model = { ...structuredClone(parsed.data), id: createUuid() }
    const name = `${model.titre} · ${savedModels.length + 1}`
    setSavedModels((currentModels) => [...currentModels, { name, scene: model }])
    setDraft(model)
    setLastValid(model)
    setStarter(name)
  }

  const handleLayerDrag = (event: DragEndEvent) => {
    if (!event.over || event.active.id === event.over.id) return
    updateScene((scene) => ({ ...scene, calques: reorderById(scene.calques, String(event.active.id), String(event.over?.id)) }))
  }

  const handleElementDrag = (layerId: string, event: DragEndEvent) => {
    if (!event.over || event.active.id === event.over.id) return
    updateScene((scene) => ({
      ...scene,
      calques: scene.calques.map((layer) => layer.id === layerId
        ? { ...layer, elements: reorderById(layer.elements, String(event.active.id), String(event.over?.id)) }
        : layer),
    }))
  }

  const createLayer = () => updateScene((scene) => ({
    ...scene,
    calques: [...scene.calques, { id: nextIdentifier(scene, 'calque'), label: 'Nouveau calque', visible: true, elements: [] }],
  }))

  const createControl = (kind: SceneControl['type']) => updateScene((scene) => {
    const id = nextIdentifier(scene, 'controle')
    const control: SceneControl = kind === 'curseur'
      ? { type: 'curseur', id, label: 'Nouvelle valeur', min: 0, max: 100, pas: 1, valeur_init: 25, unite: '' }
      : kind === 'bascule'
        ? { type: 'bascule', id, label: 'Nouvelle option', valeur_init: true }
        : { type: 'boutons', id, label: 'Choisir une option', options: [{ valeur: 0, label: 'Option 1' }, { valeur: 1, label: 'Option 2' }], valeur_init: 0 }
    return { ...scene, controles: [...scene.controles, control] }
  })

  const createVariable = () => updateScene((scene) => ({ ...scene, variables: { ...scene.variables, [nextIdentifier(scene, 'variable')]: '0' } }))

  const createFiche = () => updateScene((scene) => ({
    ...scene,
    fiches: [...scene.fiches, { id: nextIdentifier(scene, 'fiche'), titre: 'Nouvelle fiche', contenu: [{ type: 'text', text: 'Explique le rôle de cette zone.' }] }],
  }))

  const addElement = (layerId: string, kind: ElementKind) => {
    updateScene((scene) => {
      const element = createElement(kind, scene, resources)
      return { ...scene, calques: scene.calques.map((layer) => layer.id === layerId ? { ...layer, elements: [...layer.elements, element] } : layer) }
    })
  }

  const importSvg = () => {
    if (!svgImportText.trim()) return
    try {
      const parser = new DOMParser()
      const document = parser.parseFromString(svgImportText, 'image/svg+xml')
      if (document.querySelector('parsererror')) throw new Error('Le document SVG contient une erreur de syntaxe.')
      const svgElement = document.querySelector('svg')
      if (!svgElement) throw new Error('Aucun élément <svg> trouvé.')
      const imported = readSvgVectorDocument(svgElement)

      updateScene((scene) => ({
        ...scene,
        schema_version: SCENE_SCHEMA_VERSION,
        repere: { ratio: imported.ratio, viewport: imported.viewport },
        illustration: { ...imported.document, layout: SCENE_VECTOR_LAYOUT_DEFAULT },
        calques: scene.calques.map((layer) => layer.elements.length ? { ...layer, visible: false } : layer),
      }))
      setSvgImportOpen(false)
      setSvgImportText('')
      setTab('calques')
    } catch (error) {
      alert('Import SVG impossible : ' + (error instanceof Error ? error.message : 'SVG invalide'))
    }
  }
  const duplicateLayer = (layerId: string) => updateScene((scene) => {
    if (scene.calques.length >= 12) return scene
    const source = scene.calques.find((layer) => layer.id === layerId)
    if (!source) return scene

    const id = nextIdentifier(scene, 'copie_calque')
    let duplicate: SceneLayer = { ...structuredClone(source), id, label: `${source.label} (copie)`, elements: [] }
    let next = { ...scene, calques: [...scene.calques, duplicate] }
    source.elements.forEach((element) => {
      const copy = { ...structuredClone(element), id: copiedIdentifier(next, element.id) } as SceneElement
      duplicate = { ...duplicate, elements: [...duplicate.elements, copy] }
      next = { ...next, calques: next.calques.map((layer) => layer.id === id ? duplicate : layer) }
    })
    return next
  })

  const duplicateElement = (layerId: string, elementId: string) => updateScene((scene) => {
    const layer = scene.calques.find((item) => item.id === layerId)
    if (!layer || layer.elements.length >= 80) return scene
    const index = layer.elements.findIndex((item) => item.id === elementId)
    if (index < 0) return scene
    const copy = { ...structuredClone(layer.elements[index]), id: copiedIdentifier(scene, elementId) } as SceneElement
    return {
      ...scene,
      calques: scene.calques.map((item) => item.id === layerId
        ? { ...item, elements: [...item.elements.slice(0, index + 1), copy, ...item.elements.slice(index + 1)] }
        : item),
    }
  })

  return (
    <div className="animation-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel() }}>
      <section className="animation-dialog scene-editor-dialog" role="dialog" aria-modal="true" aria-labelledby="scene-editor-title">
        <header className="animation-dialog-header">
          <div><span className="animation-dialog-kicker">SCÈNE LIBRE · JSON V{current.schema_version}</span><h2 id="scene-editor-title">Éditeur de scène</h2><p>Compose les calques à gauche et vérifie le rendu SVG en direct.</p></div>
          <button className="animation-dialog-close" type="button" onClick={onCancel} aria-label="Fermer">×</button>
        </header>
        <div className="scene-editor-topbar">
          <label className="animation-field"><span>Modèle de départ</span><select value={starter} onChange={(event) => {
            const value = event.target.value
            setStarter(value)
            const saved = savedModels.find((model) => model.name === value)
            if (saved) { const copy = { ...structuredClone(saved.scene), id: createUuid() }; setDraft(copy); setLastValid(copy) }
            else loadStarter(value as SceneExampleTemplate)
          }}>
            {!starter && <option value="" disabled>Scène personnalisée</option>}
            {sceneExampleOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            {savedModels.length > 0 && <optgroup label="Mes modèles">{savedModels.map((model) => <option key={model.name} value={model.name}>{model.name}</option>)}</optgroup>}
          </select></label>
          <button className="scene-secondary-action" type="button" onClick={duplicateScene}>Dupliquer la scène</button>
          <button className="scene-secondary-action" type="button" onClick={saveAsModel} disabled={!parsed.success}>Enregistrer comme modèle</button>
          <button className="scene-secondary-action" type="button" onClick={onUseReadyTemplate}>Retour aux modèles existants</button>
        </div>
        {savedModels.length > 0 && <p className="scene-editor-hint" role="status">{savedModels.length} modèle{savedModels.length > 1 ? 's' : ''} disponible{savedModels.length > 1 ? 's' : ''} dans cette session.</p>}

        <div className="animation-dialog-columns scene-editor-columns">
          <div className="animation-authoring scene-editor-authoring">
            <SceneCommonFields scene={current} issues={issues} updateScene={updateScene} />
            {current.illustration && <SceneImageLayoutEditor scene={current} updateScene={updateScene} />}
            <div className="scene-editor-tabs" role="tablist" aria-label="Propriétés de la scène">
              {(['calques', 'controles', 'variables', 'fiches'] as const).map((item) => <button key={item} type="button" role="tab" aria-selected={tab === item} className="scene-editor-tab" onClick={() => setTab(item)}>{tabLabel(item)}</button>)}
            </div>
            <div className="scene-editor-tabpanel" role="tabpanel">
              {tab === 'calques' && <section aria-label="Calques et éléments">
                <div className="scene-editor-section-heading"><div><h3>Calques</h3><p>Du fond vers le premier plan.</p></div><button type="button" className="scene-small-action" onClick={createLayer} disabled={current.calques.length >= 12}>＋ Calque</button><button type="button" className="scene-secondary-action" onClick={() => setSvgImportOpen(true)}>Importer SVG</button></div>
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleLayerDrag}>
                  <SortableContext items={current.calques.map((layer) => layer.id)} strategy={verticalListSortingStrategy}>
                    {current.calques.map((layer, layerIndex) => <SortableRow key={layer.id} id={layer.id} label={layer.label} index={layerIndex} count={current.calques.length} onMove={(from, to) => updateScene((scene) => ({ ...scene, calques: moveItem(scene.calques, from, to) }))}>
                      <LayerEditor layer={layer} layerIndex={layerIndex} scene={current} issues={issues} resources={resources} updateScene={updateScene} addElement={addElement} duplicateLayer={duplicateLayer} duplicateElement={duplicateElement} handleElementDrag={handleElementDrag} sensors={sensors} />
                    </SortableRow>)}
                  </SortableContext>
                </DndContext>
              </section>}
              {tab === 'controles' && <ControlsEditor scene={current} issues={issues} updateScene={updateScene} createControl={createControl} />}
              {tab === 'variables' && <VariablesEditor scene={current} issues={issues} updateScene={updateScene} createVariable={createVariable} />}
              {tab === 'fiches' && <CardsEditor scene={current} issues={issues} updateScene={updateScene} createFiche={createFiche} />}
            </div>
            {issues.length > 0 ? <div className="animation-validation-errors" role="alert"><strong>{issues.length} erreur{issues.length > 1 ? 's' : ''} à corriger.</strong><ul>{issues.slice(0, 8).map((issue, index) => <li key={`${issue.path.join('.')}-${index}`}>{issue.path.join('.') || 'scène'} : {issue.message}</li>)}</ul></div> : <p className="animation-validation-status" role="status">✓ Modèle valide · schema_version {current.schema_version}</p>}
          </div>
          <div className="animation-dialog-preview scene-editor-preview"><ScenePreview scene={previewScene} localResources={localResources} /></div>
        </div>
        <footer className="animation-dialog-actions"><button type="button" className="animation-cancel" onClick={onCancel}>Annuler</button><button type="button" className="animation-insert" disabled={!parsed.success} onClick={() => parsed.success && onSave(parsed.data)}>Insérer dans le cours</button></footer>
      </section>

      {svgImportOpen && (
        <div className="animation-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSvgImportOpen(false) }}>
          <section className="animation-dialog" role="dialog" aria-modal="true" aria-labelledby="svg-import-title">
            <div className="animation-dialog-header">
              <div><span className="animation-dialog-kicker">IMPORT SVG</span><h2 id="svg-import-title">Importer un SVG complet</h2></div>
              <button className="animation-dialog-close" type="button" onClick={() => setSvgImportOpen(false)} aria-label="Fermer">×</button>
            </div>
            <div className="animation-field">
              <span>Colle le code SVG complet ici</span>
              <textarea
                ref={svgInputRef}
                rows={10}
                value={svgImportText}
                onChange={(event) => setSvgImportText(event.target.value)}
                placeholder='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">...'
              />
            </div>
            <p className="scene-editor-hint">Les éléments rect, circle, ellipse, line, polygon, polyline et path seront convertis. Les coordonnées seront mises à l'échelle pour le repère 0–100.</p>
            <div className="animation-dialog-actions">
              <button type="button" className="animation-cancel" onClick={() => setSvgImportOpen(false)}>Annuler</button>
              <button type="button" className="animation-insert" onClick={importSvg}>Importer</button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

function SceneCommonFields({ scene, issues, updateScene }: { scene: AnimationScene; issues: ValidationIssue[]; updateScene: (next: AnimationScene | ((scene: AnimationScene) => AnimationScene)) => void }) {
  const observationText = scene.observation.find((part) => part.type === 'text')?.text || ''
  const formula = scene.observation.find((part) => part.type === 'math')
  const updateObservation = (text: string, tex: string) => updateScene((current) => ({
    ...current,
    observation: [
      { type: 'text', text },
      ...(tex.trim() ? [{ type: 'math' as const, tex: tex.trim() }] : []),
    ],
  }))
  return <div className="scene-common-fields">
    <Field label="Titre" error={errorAt(issues, ['titre'])}><input value={scene.titre} aria-invalid={Boolean(errorAt(issues, ['titre']))} onChange={(event) => updateScene((current) => ({ ...current, titre: event.target.value }))} /></Field>
    <Field label="Consigne" error={errorAt(issues, ['consigne'])}><textarea rows={2} value={scene.consigne} aria-invalid={Boolean(errorAt(issues, ['consigne']))} onChange={(event) => updateScene((current) => ({ ...current, consigne: event.target.value }))} /></Field>
    <Field label="Texte alternatif" error={errorAt(issues, ['texte_alternatif'])}><textarea rows={2} value={scene.texte_alternatif} aria-invalid={Boolean(errorAt(issues, ['texte_alternatif']))} onChange={(event) => updateScene((current) => ({ ...current, texte_alternatif: event.target.value }))} /></Field>
    <Field label="Repli statique" error={errorAt(issues, ['repli_statique', 'description'])}><textarea rows={2} value={scene.repli_statique.description} aria-invalid={Boolean(errorAt(issues, ['repli_statique', 'description']))} onChange={(event) => updateScene((current) => ({ ...current, repli_statique: { description: event.target.value } }))} /></Field>
    <Field label="Observation" error={errorAt(issues, ['observation'])}><textarea rows={2} value={observationText} aria-invalid={Boolean(errorAt(issues, ['observation']))} onChange={(event) => updateObservation(event.target.value, formula?.type === 'math' ? formula.tex : '')} /></Field>
    <Field label="Formule KaTeX (facultatif)" error={errorAt(issues, ['observation', 1, 'tex'])}><input value={formula?.type === 'math' ? formula.tex : ''} placeholder="ex. d = 2h" onChange={(event) => updateObservation(observationText, event.target.value)} /></Field>
    <Field label="Proportions du schéma" error={errorAt(issues, ['repere', 'ratio'])}><input type="number" min="0.1" max="10" step="0.1" value={scene.repere.ratio} onChange={(event) => updateScene((current) => ({ ...current, repere: { ...current.repere, ratio: numeric(event.target.value) } }))} /></Field>
  </div>
}

function SceneImageLayoutEditor({ scene, updateScene }: { scene: AnimationScene; updateScene: (next: AnimationScene | ((scene: AnimationScene) => AnimationScene)) => void }) {
  if (!scene.illustration) return null
  const layout = scene.illustration.layout || SCENE_VECTOR_LAYOUT_DEFAULT
  const viewport = scene.repere.viewport || { width: 100, height: 100 }
  const imageRatio = scene.illustration.viewBox.width / scene.illustration.viewBox.height
  const widthToHeight = viewport.width / (viewport.height * imageRatio)
  const patchLayout = (patch: Partial<SceneVectorLayout>) => updateScene((current) => updateSceneImageLayout(current, patch))
  const setWidth = (value: number) => patchLayout({ width: value, ...(layout.lockAspectRatio ? { height: clampValue(value * widthToHeight, 10, 100) } : {}) })
  const setHeight = (value: number) => patchLayout({ height: value, ...(layout.lockAspectRatio ? { width: clampValue(value / widthToHeight, 10, 100) } : {}) })

  return <section className="scene-image-layout" aria-label="Taille et disposition de l’illustration">
    <div className="scene-editor-section-heading"><div><h3>Taille et disposition de l’image</h3><p>Réglages appliqués à l’aperçu et enregistrés avec la scène.</p></div><button className="scene-small-action" type="button" onClick={() => patchLayout(SCENE_VECTOR_LAYOUT_DEFAULT)}>Réinitialiser</button></div>
    <div className="scene-image-layout-grid">
      <Field label="Largeur (% de la zone)"><input type="number" min="10" max="100" step="1" value={layout.width} onChange={(event) => setWidth(numeric(event.target.value))} /></Field>
      <Field label="Hauteur (% de la zone)"><input type="number" min="10" max="100" step="1" value={layout.height} onChange={(event) => setHeight(numeric(event.target.value))} /></Field>
      <Field label="Alignement horizontal"><select value={layout.horizontal} onChange={(event) => patchLayout({ horizontal: event.target.value as SceneVectorLayout['horizontal'] })}><option value="left">À gauche</option><option value="center">Centré</option><option value="right">À droite</option></select></Field>
      <Field label="Alignement vertical"><select value={layout.vertical} onChange={(event) => patchLayout({ vertical: event.target.value as SceneVectorLayout['vertical'] })}><option value="top">En haut</option><option value="center">Centré</option><option value="bottom">En bas</option></select></Field>
      <Field label="Ajustement"><select value={layout.fit} onChange={(event) => patchLayout({ fit: event.target.value as SceneVectorLayout['fit'] })}><option value="contain">Tout afficher</option><option value="cover">Remplir la zone (rogner)</option><option value="stretch">Étirer</option></select></Field>
      <Field label="Conserver les proportions"><input type="checkbox" checked={layout.lockAspectRatio} onChange={(event) => patchLayout({ lockAspectRatio: event.target.checked })} /></Field>
    </div>
    <p className="scene-image-layout-help">L’alignement positionne l’image dans la zone de dessin. Il ne modifie pas l’habillage du texte du cours.</p>
  </section>
}

function updateSceneImageLayout(scene: AnimationScene, patch: Partial<SceneVectorLayout>): AnimationScene {
  if (!scene.illustration) return scene
  const layout: SceneVectorLayout = { ...SCENE_VECTOR_LAYOUT_DEFAULT, ...scene.illustration.layout, ...patch }
  return { ...scene, schema_version: SCENE_SCHEMA_VERSION, illustration: { ...scene.illustration, layout } }
}

function LayerEditor({ layer, layerIndex, scene, issues, resources, updateScene, addElement, duplicateLayer, duplicateElement, handleElementDrag, sensors }: {
  layer: SceneLayer; layerIndex: number; scene: AnimationScene; issues: ValidationIssue[]; resources: SceneResourceOption[]
  updateScene: (next: AnimationScene | ((scene: AnimationScene) => AnimationScene)) => void
  addElement: (layerId: string, kind: ElementKind) => void
  duplicateLayer: (layerId: string) => void
  duplicateElement: (layerId: string, elementId: string) => void
  handleElementDrag: (layerId: string, event: DragEndEvent) => void
  sensors: ReturnType<typeof useSensors>
}) {
  const patchLayer = (patch: Partial<SceneLayer>) => updateScene((current) => ({ ...current, calques: current.calques.map((item) => item.id === layer.id ? { ...item, ...patch } : item) }))
  const [newElementKind, setNewElementKind] = useState<ElementKind>('rect')
  const removeLayer = () => updateScene((current) => current.calques.length <= 1 ? current : ({ ...current, calques: current.calques.filter((item) => item.id !== layer.id) }))
  return <div className="scene-layer-card">
    <div className="scene-layer-heading"><span className="scene-layer-index">{layerIndex + 1}</span><Field label="Nom du calque" error={errorAt(issues, ['calques', layerIndex, 'label'])}><input value={layer.label} onChange={(event) => patchLayer({ label: event.target.value })} /></Field><button className="scene-small-action" type="button" onClick={() => duplicateLayer(layer.id)} disabled={scene.calques.length >= 12} aria-label={`Dupliquer le calque ${layer.label}`}>Dupliquer</button><button className="scene-remove-action" type="button" onClick={removeLayer} disabled={scene.calques.length <= 1} aria-label={`Supprimer le calque ${layer.label}`}>Supprimer</button></div>
    <div className="scene-layer-options">
      <Field label="Visibilité (true/false ou expression)" error={errorAt(issues, ['calques', layerIndex, 'visible'])}><input value={typeof layer.visible === 'boolean' ? String(layer.visible) : layer.visible} onChange={(event) => patchLayer({ visible: parseVisibility(event.target.value) })} /></Field>
      <Field label="Translation X" error={errorAt(issues, ['calques', layerIndex, 'transform', 'tx'])}><input value={String(layer.transform?.tx ?? 0)} onChange={(event) => patchLayer({ transform: { ...layer.transform, tx: numericOrExpression(event.target.value) } })} /></Field>
      <Field label="Translation Y" error={errorAt(issues, ['calques', layerIndex, 'transform', 'ty'])}><input value={String(layer.transform?.ty ?? 0)} onChange={(event) => patchLayer({ transform: { ...layer.transform, ty: numericOrExpression(event.target.value) } })} /></Field>
      <Field label="Rotation (°)" error={errorAt(issues, ['calques', layerIndex, 'transform', 'rotation'])}><input value={String(layer.transform?.rotation ?? 0)} onChange={(event) => patchLayer({ transform: { ...layer.transform, rotation: numericOrExpression(event.target.value) } })} /></Field>
      <Field label="Échelle" error={errorAt(issues, ['calques', layerIndex, 'transform', 'echelle'])}><input value={String(layer.transform?.echelle ?? 1)} onChange={(event) => patchLayer({ transform: { ...layer.transform, echelle: numericOrExpression(event.target.value) } })} /></Field>
    </div>
    <div className="scene-editor-section-heading scene-element-heading"><div><h4>Éléments ({layer.elements.length}/80)</h4></div><div className="scene-add-element"><select aria-label="Type du nouvel élément" value={newElementKind} onChange={(event) => setNewElementKind(event.target.value as ElementKind)}>{elementKinds.map((kind) => <option key={kind.value} value={kind.value} disabled={kind.value === 'image' && resources.length === 0}>{kind.label}</option>)}</select><button type="button" className="scene-small-action" onClick={() => addElement(layer.id, newElementKind)} disabled={layer.elements.length >= 80 || (newElementKind === 'image' && resources.length === 0)}>＋ Ajouter</button></div></div>
    {errorAt(issues, ['calques', layerIndex, 'elements']) && <FieldError message={errorAt(issues, ['calques', layerIndex, 'elements']) || ''} />}
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={(event) => handleElementDrag(layer.id, event)}>
      <SortableContext items={layer.elements.map((element) => element.id)} strategy={verticalListSortingStrategy}>
        {layer.elements.map((element, elementIndex) => <SortableRow key={element.id} id={element.id} label={element.id} index={elementIndex} count={layer.elements.length} onMove={(from, to) => updateScene((current) => ({ ...current, calques: current.calques.map((item) => item.id === layer.id ? { ...item, elements: moveItem(item.elements, from, to) } : item) }))}>
          <SceneElementEditor element={element} layer={layer} layerIndex={layerIndex} elementIndex={elementIndex} scene={scene} issues={issues} resources={resources} updateScene={updateScene} duplicateElement={duplicateElement} />
        </SortableRow>)}
      </SortableContext>
    </DndContext>
  </div>
}

function SceneElementEditor({ element, layer, layerIndex, elementIndex, scene, issues, resources, updateScene, duplicateElement }: {
  element: SceneElement; layer: SceneLayer; layerIndex: number; elementIndex: number; scene: AnimationScene; issues: ValidationIssue[]; resources: SceneResourceOption[]
  updateScene: (next: AnimationScene | ((scene: AnimationScene) => AnimationScene)) => void
  duplicateElement: (layerId: string, elementId: string) => void
}) {
  const path = ['calques', layerIndex, 'elements', elementIndex] as (string | number)[]
  const patchElement = (patch: Partial<SceneElement>) => updateScene((current) => ({
    ...current,
    calques: current.calques.map((layer, currentLayer) => currentLayer === layerIndex
      ? { ...layer, elements: layer.elements.map((item, currentElement) => currentElement === elementIndex ? { ...item, ...patch } as SceneElement : item) }
      : layer),
  }))
  const removeElement = () => updateScene((current) => ({ ...current, calques: current.calques.map((layer, currentLayer) => currentLayer === layerIndex ? { ...layer, elements: layer.elements.filter((_item, currentElement) => currentElement !== elementIndex) } : layer) }))
  const changeType = (kind: ElementKind) => {
    updateScene((current) => replaceSceneElementType(current, layer.id, element.id, kind, resources))
  }
  const field = (label: string, key: string, type: 'text' | 'number' = 'text', placeholder?: string) => {
    const value = (element as unknown as Record<string, unknown>)[key]
    return <Field key={key} label={label} error={errorAt(issues, [...path, key])}><input type={type} value={String(value ?? '')} placeholder={placeholder} aria-invalid={Boolean(errorAt(issues, [...path, key]))} onChange={(event) => patchElement({ [key]: type === 'number' ? numeric(event.target.value) : numericOrExpression(event.target.value) } as Partial<SceneElement>)} /></Field>
  }
  const geometryFields: Record<Exclude<ElementKind, 'polygone' | 'trace' | 'texte' | 'image'>, string[]> = {
    rect: ['x', 'y', 'largeur', 'hauteur'], cercle: ['cx', 'cy', 'r'], ellipse: ['cx', 'cy', 'rx', 'ry'], ligne: ['x1', 'y1', 'x2', 'y2'],
  }
  const fieldsForElement = element.type in geometryFields ? geometryFields[element.type as keyof typeof geometryFields] : []
  const style = element.style
  const updateStyle = (key: 'fill' | 'stroke' | 'strokeWidth' | 'opacite', value: unknown) => patchElement({ style: { ...element.style, [key]: value === '' ? undefined : value } } as Partial<SceneElement>)
  const zoneValue = element.zone?.fiche_id || ''
  return <div className="scene-element-editor">
    <div className="scene-element-title"><Field label="Identifiant" error={errorAt(issues, [...path, 'id'])}><input value={element.id} onChange={(event) => patchElement({ id: event.target.value })} /></Field><Field label="Forme"><select value={element.type} onChange={(event) => changeType(event.target.value as ElementKind)}>{elementKinds.map((kind) => <option key={kind.value} value={kind.value} disabled={kind.value === 'image' && resources.length === 0}>{kind.label}</option>)}</select></Field><button className="scene-small-action" type="button" onClick={() => duplicateElement(layer.id, element.id)} disabled={layer.elements.length >= 80} aria-label={`Dupliquer l’élément ${element.id}`}>Dupliquer</button><button className="scene-remove-action" type="button" onClick={removeElement} aria-label={`Supprimer l’élément ${element.id}`}>Supprimer</button></div>
    <div className="scene-element-grid">{fieldsForElement.map((key) => field(`${key} · valeur ou expression`, key))}</div>
    {element.type === 'polygone' && <div className="scene-point-list">
      <strong>Sommets (coordonnées 0–100)</strong>
      {element.points.map((point, pointIndex) => <div className="scene-point-row" key={`${pointIndex}`}>
        <Field label={`Point ${pointIndex + 1} · x`} error={errorAt(issues, [...path, 'points', pointIndex, 'x'])}>
          <input type="number" value={point.x} onChange={(event) => patchElement({ points: element.points.map((item, index) => index === pointIndex ? { ...item, x: numeric(event.target.value) } : item) })} />
        </Field>
        <Field label="y" error={errorAt(issues, [...path, 'points', pointIndex, 'y'])}>
          <input type="number" value={point.y} onChange={(event) => patchElement({ points: element.points.map((item, index) => index === pointIndex ? { ...item, y: numeric(event.target.value) } : item) })} />
        </Field>
        <button className="scene-remove-action" type="button" disabled={element.points.length <= 3} onClick={() => patchElement({ points: element.points.filter((_item, index) => index !== pointIndex) })}>−</button>
      </div>)}
      <button className="scene-small-action" type="button" disabled={element.points.length >= 40} onClick={() => patchElement({ points: [...element.points, { x: 50, y: 50 }] })}>＋ Sommet</button>
    </div>}
    {element.type === 'trace' && <Field label="Commandes de tracé SVG" error={errorAt(issues, [...path, 'path'])} help="Commandes prises en charge : M, L, H, V, C, S, Q, T, A et Z (majuscules ou minuscules). Q reçoit 4 valeurs par courbe : contrôle x/y puis arrivée x/y ; plusieurs courbes s’enchaînent avec 8, 12… valeurs. Coordonnées absolues : 0–100 ; écarts relatifs : −100 à 100. Exemple : M 10 10 Q 20 20 30 30 40 40 50 50 Z."><textarea rows={2} placeholder="M 10 10 Q 20 20 30 30 40 40 50 50 Z" value={element.path} onChange={(event) => patchElement({ path: event.target.value })} /></Field>}
    {element.type === 'texte' && <>
      <div className="scene-element-grid">{field('x · valeur ou expression', 'x')}{field('y · valeur ou expression', 'y')}</div>
      <Field label="Texte (emplacements {{nom}})" error={errorAt(issues, [...path, 'contenu'])}><input value={element.contenu} onChange={(event) => patchElement({ contenu: event.target.value })} /></Field>
      <div className="scene-inline-fields"><strong>Valeurs interpolées</strong>{Object.entries(element.valeurs).map(([name, expression]) => <div className="scene-variable-row" key={name}><Field label="Nom"><input value={name} onChange={(event) => renameObjectKey(element.valeurs, name, event.target.value, (values) => patchElement({ valeurs: values }))} /></Field><Field label="Expression"><input value={expression} onChange={(event) => patchElement({ valeurs: { ...element.valeurs, [name]: event.target.value } })} /></Field><button className="scene-remove-action" type="button" onClick={() => { const values = { ...element.valeurs }; delete values[name]; patchElement({ valeurs: values }) }}>−</button></div>)}<button className="scene-small-action" type="button" onClick={() => patchElement({ valeurs: { ...element.valeurs, [nextIdentifier(scene, 'valeur')]: '0' } })}>＋ Valeur</button></div>
      <Field label="Décimales"><input type="number" min="0" max="6" value={element.decimales} onChange={(event) => patchElement({ decimales: numeric(event.target.value) })} /></Field>
    </>}
    {element.type === 'image' && <><Field label="Ressource locale GEST" error={errorAt(issues, [...path, 'ressource_id'])}><select value={String(element.ressource_id)} onChange={(event) => patchElement({ ressource_id: event.target.value })}>{resources.map((resource) => <option key={resource.id} value={resource.id}>{resource.label}</option>)}</select></Field><div className="scene-element-grid">{field('x · valeur ou expression', 'x')}{field('y · valeur ou expression', 'y')}{field('largeur', 'largeur')}{field('hauteur', 'hauteur')}</div></>}
    <div className="scene-element-grid scene-style-grid">
      <Field label="Remplissage" error={errorAt(issues, [...path, 'style', 'fill'])}><input type="color" value={typeof style.fill === 'string' ? style.fill : '#ffffff'} onChange={(event) => updateStyle('fill', event.target.value)} /></Field>
      <Field label="Contour" error={errorAt(issues, [...path, 'style', 'stroke'])}><input type="color" value={typeof style.stroke === 'string' ? style.stroke : '#203746'} onChange={(event) => updateStyle('stroke', event.target.value)} /></Field>
      <Field label="Épaisseur du contour" error={errorAt(issues, [...path, 'style', 'strokeWidth'])}><input value={String(style.strokeWidth ?? 1)} onChange={(event) => updateStyle('strokeWidth', numericOrExpression(event.target.value))} /></Field>
      <Field label="Opacité 0–1" error={errorAt(issues, [...path, 'style', 'opacite'])}><input value={String(style.opacite ?? 1)} onChange={(event) => updateStyle('opacite', numericOrExpression(event.target.value))} /></Field>
    </div>
    <Field label="Fiche liée (facultatif)" error={errorAt(issues, [...path, 'zone', 'fiche_id'])}><select value={zoneValue} onChange={(event) => patchElement({ zone: event.target.value ? { fiche_id: event.target.value } : undefined })}><option value="">Aucune fiche</option>{scene.fiches.map((fiche) => <option key={fiche.id} value={fiche.id}>{fiche.titre}</option>)}</select></Field>
  </div>
}

function ControlsEditor({ scene, issues, updateScene, createControl }: { scene: AnimationScene; issues: ValidationIssue[]; updateScene: (next: AnimationScene | ((scene: AnimationScene) => AnimationScene)) => void; createControl: (kind: SceneControl['type']) => void }) {
  const [newKind, setNewKind] = useState<SceneControl['type']>('curseur')
  const patchControl = (index: number, control: SceneControl) => updateScene((current) => ({ ...current, controles: current.controles.map((item, itemIndex) => itemIndex === index ? control : item) }))
  return <section aria-label="Contrôles de la scène"><div className="scene-editor-section-heading"><div><h3>Contrôles</h3><p>Ils pilotent curseurs, choix et bascules du rendu.</p></div><div className="scene-add-element"><select aria-label="Type du nouveau contrôle" value={newKind} onChange={(event) => setNewKind(event.target.value as SceneControl['type'])}>{controlKinds.map((kind) => <option key={kind.value} value={kind.value}>{kind.label}</option>)}</select><button type="button" className="scene-small-action" disabled={scene.controles.length >= 6} onClick={() => createControl(newKind)}>＋ Ajouter</button></div></div>
    {errorAt(issues, ['controles']) && <FieldError message={errorAt(issues, ['controles']) || ''} />}
    {scene.controles.map((control, index) => {
      const path = ['controles', index] as (string | number)[]
      const set = (patch: Partial<SceneControl>) => patchControl(index, { ...control, ...patch } as SceneControl)
      return <div className="scene-control-card" key={control.id}>
        <div className="scene-element-title"><Field label="Identifiant" error={errorAt(issues, [...path, 'id'])}><input value={control.id} onChange={(event) => set({ id: event.target.value })} /></Field><Field label="Type"><select value={control.type} onChange={(event) => {
          const kind = event.target.value as SceneControl['type']
          const replacement: SceneControl = kind === 'curseur' ? { type: kind, id: control.id, label: control.label, min: 0, max: 100, pas: 1, valeur_init: 25, unite: '' }
            : kind === 'bascule' ? { type: kind, id: control.id, label: control.label, valeur_init: true }
              : { type: kind, id: control.id, label: control.label, options: [{ valeur: 0, label: 'Option 1' }, { valeur: 1, label: 'Option 2' }], valeur_init: 0 }
          patchControl(index, replacement)
        }}>{controlKinds.map((kind) => <option key={kind.value} value={kind.value}>{kind.label}</option>)}</select></Field><button type="button" className="scene-remove-action" onClick={() => updateScene((current) => ({ ...current, controles: current.controles.filter((_item, itemIndex) => itemIndex !== index) }))}>Supprimer</button></div>
        <div className="scene-element-grid"><Field label="Libellé" error={errorAt(issues, [...path, 'label'])}><input value={control.label} onChange={(event) => set({ label: event.target.value })} /></Field>
          {control.type === 'curseur' && <>
            <Field label="Minimum" error={errorAt(issues, [...path, 'min'])}><input type="number" value={control.min} onChange={(event) => set({ min: numeric(event.target.value) })} /></Field>
            <Field label="Maximum" error={errorAt(issues, [...path, 'max'])}><input type="number" value={control.max} onChange={(event) => set({ max: numeric(event.target.value) })} /></Field>
            <Field label="Pas" error={errorAt(issues, [...path, 'pas'])}><input type="number" min="0.001" value={control.pas} onChange={(event) => set({ pas: numeric(event.target.value) })} /></Field>
            <Field label="Valeur initiale" error={errorAt(issues, [...path, 'valeur_init'])}><input type="number" value={control.valeur_init} onChange={(event) => set({ valeur_init: numeric(event.target.value) })} /></Field>
            <Field label="Unité"><input value={control.unite} onChange={(event) => set({ unite: event.target.value })} /></Field>
          </>}
          {control.type === 'bascule' && <Field label="Valeur initiale"><input type="checkbox" checked={control.valeur_init} onChange={(event) => set({ valeur_init: event.target.checked })} /></Field>}
        </div>
        {control.type === 'boutons' && <div className="scene-control-options-editor"><strong>Options</strong>{control.options.map((option, optionIndex) => <div className="scene-variable-row" key={`${index}-${optionIndex}`}><Field label="Valeur"><input type="number" value={option.valeur} onChange={(event) => set({ options: control.options.map((item, currentIndex) => currentIndex === optionIndex ? { ...item, valeur: numeric(event.target.value) } : item) })} /></Field><Field label="Texte"><input value={option.label} onChange={(event) => set({ options: control.options.map((item, currentIndex) => currentIndex === optionIndex ? { ...item, label: event.target.value } : item) })} /></Field><button className="scene-remove-action" type="button" disabled={control.options.length <= 2} onClick={() => set({ options: control.options.filter((_item, currentIndex) => currentIndex !== optionIndex) })}>−</button></div>)}<button type="button" className="scene-small-action" disabled={control.options.length >= 12} onClick={() => set({ options: [...control.options, { valeur: control.options.length, label: `Option ${control.options.length + 1}` }] })}>＋ Option</button><Field label="Valeur initiale" error={errorAt(issues, [...path, 'valeur_init'])}><select value={control.valeur_init} onChange={(event) => set({ valeur_init: numeric(event.target.value) })}>{control.options.map((option, optionIndex) => <option key={`${option.valeur}-${optionIndex}`} value={option.valeur}>{option.label} ({option.valeur})</option>)}</select></Field></div>}
      </div>
    })}
  </section>
}

function VariablesEditor({ scene, issues, updateScene, createVariable }: { scene: AnimationScene; issues: ValidationIssue[]; updateScene: (next: AnimationScene | ((scene: AnimationScene) => AnimationScene)) => void; createVariable: () => void }) {
  return <section aria-label="Variables"><div className="scene-editor-section-heading"><div><h3>Variables</h3><p>Expressions simples utilisant les identifiants des contrôles.</p></div><button type="button" className="scene-small-action" disabled={Object.keys(scene.variables).length >= 40} onClick={createVariable}>＋ Variable</button></div>
    {Object.entries(scene.variables).map(([name, expression]) => <div className="scene-variable-row" key={name}><Field label="Nom" error={errorAt(issues, ['variables', name])}><input value={name} onChange={(event) => updateScene((current) => renameVariable(current, name, event.target.value))} /></Field><Field label="Expression" error={errorAt(issues, ['variables', name])}><input value={expression} onChange={(event) => updateScene((current) => ({ ...current, variables: { ...current.variables, [name]: event.target.value } }))} /></Field><button type="button" className="scene-remove-action" aria-label={`Supprimer la variable ${name}`} onClick={() => updateScene((current) => { const variables = { ...current.variables }; delete variables[name]; return { ...current, variables } })}>Supprimer</button></div>)}
    {errorAt(issues, ['variables']) && <FieldError message={errorAt(issues, ['variables']) || ''} />}
    {Object.keys(scene.variables).length === 0 && <p className="scene-editor-empty">Aucune variable. Tu peux utiliser directement les contrôles dans les expressions des éléments.</p>}
  </section>
}

function CardsEditor({ scene, issues, updateScene, createFiche }: { scene: AnimationScene; issues: ValidationIssue[]; updateScene: (next: AnimationScene | ((scene: AnimationScene) => AnimationScene)) => void; createFiche: () => void }) {
  return <section aria-label="Fiches explicatives"><div className="scene-editor-section-heading"><div><h3>Fiches explicatives</h3><p>Associe chaque fiche à une zone ou un élément.</p></div><button type="button" className="scene-small-action" disabled={scene.fiches.length >= 40} onClick={createFiche}>＋ Fiche</button></div>
    {scene.fiches.map((fiche, index) => <div className="scene-card-editor" key={fiche.id}><div className="scene-element-title"><Field label="Identifiant" error={errorAt(issues, ['fiches', index, 'id'])}><input value={fiche.id} onChange={(event) => updateScene((current) => renameFiche(current, fiche.id, event.target.value))} /></Field><Field label="Titre" error={errorAt(issues, ['fiches', index, 'titre'])}><input value={fiche.titre} onChange={(event) => patchFiche(updateScene, index, { titre: event.target.value })} /></Field><button className="scene-remove-action" type="button" onClick={() => updateScene((current) => removeFiche(current, index))}>Supprimer</button></div><Field label="Explication" error={errorAt(issues, ['fiches', index, 'contenu'])}><textarea rows={3} value={fiche.contenu.filter((part) => part.type === 'text').map((part) => part.text).join(' ')} onChange={(event) => patchFiche(updateScene, index, { contenu: [{ type: 'text', text: event.target.value }] })} /></Field></div>)}
    {errorAt(issues, ['fiches']) && <FieldError message={errorAt(issues, ['fiches']) || ''} />}
  </section>
}

function SortableRow({ id, label, index, count, onMove, children }: { id: string; label: string; index: number; count: number; onMove: (from: number, to: number) => void; children: ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id })
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.55 : 1 }
  return <div className="scene-sortable-row" ref={setNodeRef} style={style}>
    <div className="scene-sort-controls"><button type="button" className="scene-drag-handle" {...attributes} {...listeners} aria-label={`Déplacer ${label}`}>⠿</button><button type="button" className="scene-move-button" disabled={index === 0} aria-label={`Monter ${label}`} onClick={() => onMove(index, index - 1)}>↑</button><button type="button" className="scene-move-button" disabled={index === count - 1} aria-label={`Descendre ${label}`} onClick={() => onMove(index, index + 1)}>↓</button></div>
    {children}
  </div>
}

function Field({ label, error, help, children }: { label: string; error?: string; help?: string; children: ReactNode }) {
  const fieldId = useId().replace(/:/g, '')
  const errorId = error ? `${fieldId}-error` : undefined
  const helpId = help ? `${fieldId}-help` : undefined
  const describedBy = [helpId, errorId].filter(Boolean).join(' ') || undefined
  const control = isValidElement(children)
    ? cloneElement(children, {
      'aria-invalid': error ? true : undefined,
      'aria-describedby': describedBy,
    } as Record<string, unknown>)
    : children
  return <label className="animation-field scene-field"><span>{label}</span>{control}{help && <span className="scene-field-help" id={helpId}>{help}</span>}{error && <span className="scene-field-error" id={errorId}>{error}</span>}</label>
}

function FieldError({ message }: { message: string }) { return <p className="scene-field-error scene-field-error-summary" role="alert">{message}</p> }

function tabLabel(tab: EditorTab) { return ({ calques: 'Calques', controles: 'Contrôles', variables: 'Variables', fiches: 'Fiches' })[tab] }

function inferStarter(scene: AnimationScene) {
  return sceneExampleOptions.find((option) => createSceneExample(option.value).id === scene.id)?.value || ''
}

function errorAt(issues: ValidationIssue[], path: (string | number)[]) {
  return issues.find((issue) => issue.path.length >= path.length && path.every((part, index) => issue.path[index] === part))?.message
}

function numeric(value: string) { return value.trim() === '' ? Number.NaN : Number(value) }
function numericOrExpression(value: string): number | string { const trimmed = value.trim(); if (!trimmed) return Number.NaN; const parsed = Number(trimmed); return Number.isFinite(parsed) ? parsed : trimmed }
function parseVisibility(value: string): boolean | string { if (value === 'true') return true; if (value === 'false') return false; return value }
function createElement(kind: ElementKind, scene: AnimationScene, resources: SceneResourceOption[], existingId?: string): SceneElement {
  const id = existingId || nextIdentifier(scene, 'element')
  const style = { fill: '#C6E5D6', stroke: '#398B75', strokeWidth: 1 }
  if (kind === 'rect') return { type: kind, id, x: 10, y: 10, largeur: 30, hauteur: 20, style }
  if (kind === 'cercle') return { type: kind, id, cx: 50, cy: 50, r: 15, style }
  if (kind === 'ellipse') return { type: kind, id, cx: 50, cy: 50, rx: 25, ry: 15, style }
  if (kind === 'ligne') return { type: kind, id, x1: 10, y1: 10, x2: 90, y2: 90, style: { ...style, fill: undefined } }
  if (kind === 'polygone') return { type: kind, id, points: [{ x: 30, y: 20 }, { x: 70, y: 20 }, { x: 50, y: 70 }], style }
  if (kind === 'trace') return { type: kind, id, path: 'M 10 10 L 90 90', style: { ...style, fill: undefined } }
  if (kind === 'texte') return { type: kind, id, x: 10, y: 20, contenu: 'Texte', valeurs: {}, decimales: 0, style: { fill: '#203746' } }
  return { type: kind, id, ressource_id: resources[0]?.id || 'ressource_locale', x: 10, y: 10, largeur: 30, hauteur: 20, style: {} }
}

export function replaceSceneElementType(scene: AnimationScene, layerId: string, elementId: string, kind: ElementKind, resources: SceneResourceOption[] = []): AnimationScene {
  const previous = scene.calques.find((layer) => layer.id === layerId)?.elements.find((element) => element.id === elementId)
  if (!previous || previous.type === kind) return scene
  const replacement = {
    ...createElement(kind, scene, resources, elementId),
    style: previous.style,
    ...(previous.zone ? { zone: previous.zone } : {}),
  } as SceneElement
  return {
    ...scene,
    calques: scene.calques.map((layer) => layer.id === layerId
      ? { ...layer, elements: layer.elements.map((element) => element.id === elementId ? replacement : element) }
      : layer),
  }
}

function repairLegacyScenePaths(scene: AnimationScene): AnimationScene {
  if (!Array.isArray(scene.calques)) return scene
  let changed = false
  const calques = scene.calques.map((layer) => {
    if (!layer || !Array.isArray(layer.elements)) return layer
    const elements = layer.elements.map((element) => {
      if (!element || element.type !== 'trace' || typeof element.path !== 'string') return element
      const path = repairLegacySvgPathData(element.path)
      if (path === element.path) return element
      changed = true
      return { ...element, path }
    })
    return elements.some((element, index) => element !== layer.elements[index]) ? { ...layer, elements } : layer
  })
  return changed ? { ...scene, calques } : scene
}

function readSvgVectorDocument(svg: SVGSVGElement): { document: SceneVectorDocument; viewport: { width: number; height: number }; ratio: number } {
  const viewBoxSource = svg.getAttribute('viewBox')
  const viewBoxValues = viewBoxSource?.trim().split(/[\s,]+/).map(Number)
  const widthAttribute = Number.parseFloat(svg.getAttribute('width') || '')
  const heightAttribute = Number.parseFloat(svg.getAttribute('height') || '')
  const viewBox = viewBoxValues?.length === 4 && viewBoxValues.every(Number.isFinite) && viewBoxValues[2] > 0 && viewBoxValues[3] > 0
    ? { x: viewBoxValues[0], y: viewBoxValues[1], width: viewBoxValues[2], height: viewBoxValues[3] }
    : { x: 0, y: 0, width: Number.isFinite(widthAttribute) && widthAttribute > 0 ? widthAttribute : 900, height: Number.isFinite(heightAttribute) && heightAttribute > 0 ? heightAttribute : 700 }
  const scale = 100 / Math.max(viewBox.width, viewBox.height)
  const viewport = { width: viewBox.width * scale, height: viewBox.height * scale }
  const gradients = Array.from(svg.querySelectorAll('defs linearGradient')).map((gradient) => readSvgGradient(gradient, viewBox))
  const nodes = Array.from(svg.children).flatMap((child) => {
    const node = readSvgNode(child)
    return node ? [node] : []
  })
  if (!nodes.length) throw new Error('Le SVG ne contient aucune forme vectorielle prise en charge.')
  const fontFamily = readSvgStyle(svg)
  return {
    document: { viewBox, ...(Object.keys(fontFamily).length ? { style: fontFamily } : {}), gradients, nodes },
    viewport,
    ratio: viewBox.width / viewBox.height,
  }
}

function readSvgGradient(element: Element, viewBox: SceneVectorDocument['viewBox']): SceneVectorDocument['gradients'][number] {
  const id = element.getAttribute('id') || ''
  if (!/^[A-Za-z_][A-Za-z0-9_-]{0,39}$/.test(id)) throw new Error('Un dégradé SVG doit avoir un identifiant simple.')
  const units = element.getAttribute('gradientUnits') === 'userSpaceOnUse' ? 'userSpaceOnUse' : 'objectBoundingBox'
  const coordinate = (name: string, fallback: number, axis: 'x' | 'y') => {
    const source = element.getAttribute(name)
    if (!source) return fallback
    if (source.endsWith('%')) {
      const percent = Number.parseFloat(source) / 100
      return units === 'objectBoundingBox' ? percent : (axis === 'x' ? viewBox.x + viewBox.width * percent : viewBox.y + viewBox.height * percent)
    }
    const value = Number.parseFloat(source)
    if (!Number.isFinite(value)) throw new Error(`Coordonnée de dégradé « ${name} » invalide.`)
    return value
  }
  const stops = Array.from(element.querySelectorAll(':scope > stop')).map((stop) => {
    const rawOffset = stop.getAttribute('offset') || '0'
    const offset = rawOffset.endsWith('%') ? Number.parseFloat(rawOffset) / 100 : Number.parseFloat(rawOffset)
    const color = safeSvgColor(readSvgAttribute(stop, 'stop-color') || '#000000')
    const rawOpacity = Number.parseFloat(readSvgAttribute(stop, 'stop-opacity') || '1')
    return { offset: clampValue(offset, 0, 1), color, opacity: Number.isFinite(rawOpacity) ? clampValue(rawOpacity, 0, 1) : 1 }
  })
  if (stops.length < 2) throw new Error(`Le dégradé « ${id} » doit avoir au moins deux arrêts.`)
  return {
    id,
    x1: coordinate('x1', 0, 'x'),
    y1: coordinate('y1', 0, 'y'),
    x2: coordinate('x2', units === 'objectBoundingBox' ? 1 : viewBox.x + viewBox.width, 'x'),
    y2: coordinate('y2', 0, 'y'),
    units,
    stops,
  }
}

function readSvgNode(element: Element): SceneVectorNode | null {
  const type = element.tagName.toLowerCase()
  if (type === 'defs' || type === 'lineargradient' || type === 'stop') return null
  const style = readSvgStyle(element)
  const transform = readSvgTransform(element.getAttribute('transform') || '')
  let node: SceneVectorNode | null = null
  if (type === 'g') {
    const children = Array.from(element.children).flatMap((child) => {
      const parsed = readSvgNode(child)
      return parsed ? [parsed] : []
    })
    node = children.length ? { type: 'group', ...(Object.keys(style).length ? { style } : {}), ...(transform.length ? { transform } : {}), children } : null
  } else if (type === 'rect') {
    node = { type, x: svgNumber(element, 'x'), y: svgNumber(element, 'y'), width: svgNumber(element, 'width'), height: svgNumber(element, 'height'), ...(svgHas(element, 'rx') ? { rx: svgNumber(element, 'rx') } : {}), ...(svgHas(element, 'ry') ? { ry: svgNumber(element, 'ry') } : {}), ...(Object.keys(style).length ? { style } : {}) }
  } else if (type === 'circle') {
    node = { type, cx: svgNumber(element, 'cx'), cy: svgNumber(element, 'cy'), r: svgNumber(element, 'r'), ...(Object.keys(style).length ? { style } : {}) }
  } else if (type === 'ellipse') {
    node = { type, cx: svgNumber(element, 'cx'), cy: svgNumber(element, 'cy'), rx: svgNumber(element, 'rx'), ry: svgNumber(element, 'ry'), ...(Object.keys(style).length ? { style } : {}) }
  } else if (type === 'line') {
    node = { type, x1: svgNumber(element, 'x1'), y1: svgNumber(element, 'y1'), x2: svgNumber(element, 'x2'), y2: svgNumber(element, 'y2'), ...(Object.keys(style).length ? { style } : {}) }
  } else if (type === 'polygon' || type === 'polyline') {
    const coordinates = (element.getAttribute('points') || '').trim().split(/[\s,]+/).filter(Boolean).map(Number)
    if (coordinates.length % 2 !== 0 || coordinates.some((value) => !Number.isFinite(value))) throw new Error('La liste de points d’un polygone SVG est invalide.')
    const points = Array.from({ length: coordinates.length / 2 }, (_unused, index) => ({ x: coordinates[index * 2], y: coordinates[index * 2 + 1] }))
    node = { type, points, ...(Object.keys(style).length ? { style } : {}) }
  } else if (type === 'path') {
    const d = element.getAttribute('d') || ''
    if (!d) throw new Error('Un tracé SVG ne contient pas de données d.')
    node = { type, d, ...(Object.keys(style).length ? { style } : {}) }
  } else if (type === 'text') {
    node = { type, x: svgNumber(element, 'x'), y: svgNumber(element, 'y'), text: element.textContent || '', ...(Object.keys(style).length ? { style } : {}) }
  }
  if (!node || type === 'g' || transform.length === 0) return node
  return { type: 'group', transform, children: [node] }
}

function readSvgStyle(element: Element): SceneVectorStyle {
  const style: SceneVectorStyle = {}
  const fill = readSvgAttribute(element, 'fill')
  const stroke = readSvgAttribute(element, 'stroke')
  const strokeWidth = readSvgAttribute(element, 'stroke-width')
  const opacity = readSvgAttribute(element, 'opacity')
  const strokeLinecap = readSvgAttribute(element, 'stroke-linecap')
  const strokeLinejoin = readSvgAttribute(element, 'stroke-linejoin')
  const fontSize = readSvgAttribute(element, 'font-size')
  const fontFamily = readSvgAttribute(element, 'font-family')
  const fontWeight = readSvgAttribute(element, 'font-weight')
  const textAnchor = readSvgAttribute(element, 'text-anchor')
  if (fill) style.fill = safeSvgPaint(fill)
  if (stroke) style.stroke = safeSvgPaint(stroke)
  if (strokeWidth) style.strokeWidth = finiteSvgNumber(strokeWidth, 'épaisseur de contour')
  if (opacity) style.opacity = parseSvgOpacity(opacity)
  if (strokeLinecap && ['butt', 'round', 'square'].includes(strokeLinecap)) style.strokeLinecap = strokeLinecap as SceneVectorStyle['strokeLinecap']
  if (strokeLinejoin && ['miter', 'round', 'bevel'].includes(strokeLinejoin)) style.strokeLinejoin = strokeLinejoin as SceneVectorStyle['strokeLinejoin']
  if (fontSize) style.fontSize = finiteSvgNumber(fontSize, 'taille de police')
  if (fontFamily) {
    if (!/^[A-Za-z0-9 ,'-]{1,120}$/.test(fontFamily)) throw new Error('La famille de police SVG contient une valeur non prise en charge.')
    style.fontFamily = fontFamily
  }
  if (fontWeight && /^(normal|bold|[1-9]00)$/.test(fontWeight)) style.fontWeight = fontWeight
  if (textAnchor && ['start', 'middle', 'end'].includes(textAnchor)) style.textAnchor = textAnchor as SceneVectorStyle['textAnchor']
  return style
}

function readSvgTransform(source: string): SceneVectorTransform[] {
  if (!source.trim()) return []
  const pattern = /([A-Za-z]+)\s*\(([^)]*)\)/g
  const matches = [...source.matchAll(pattern)]
  if (source.replace(pattern, '').replace(/[\s,]+/g, '')) throw new Error(`Transformation SVG non prise en charge : ${source}`)
  return matches.map((match) => {
    const name = match[1]
    const values = match[2].trim().split(/[\s,]+/).filter(Boolean).map(Number)
    if (values.some((value) => !Number.isFinite(value))) throw new Error('Une transformation SVG contient une valeur numérique invalide.')
    if (name === 'translate' && values.length >= 1 && values.length <= 2) return { type: 'translate', x: values[0], y: values[1] ?? 0 }
    if (name === 'scale' && values.length >= 1 && values.length <= 2) return { type: 'scale', x: values[0], y: values[1] ?? values[0] }
    if (name === 'rotate' && (values.length === 1 || values.length === 3)) return { type: 'rotate', angle: values[0], ...(values.length === 3 ? { x: values[1], y: values[2] } : {}) }
    if (name === 'matrix' && values.length === 6) return { type: 'matrix', a: values[0], b: values[1], c: values[2], d: values[3], e: values[4], f: values[5] }
    throw new Error(`Transformation SVG « ${name} » non prise en charge.`)
  })
}

function readSvgAttribute(element: Element, name: string): string | null {
  const direct = element.getAttribute(name)
  if (direct !== null) return direct.trim()
  const style = element.getAttribute('style')
  if (!style) return null
  for (const declaration of style.split(';')) {
    const separator = declaration.indexOf(':')
    if (separator > 0 && declaration.slice(0, separator).trim() === name) return declaration.slice(separator + 1).trim()
  }
  return null
}

function safeSvgPaint(value: string): SceneVectorStyle['fill'] {
  const paint = value.trim()
  if (paint === 'none') return paint
  if (/^url\(#[A-Za-z_][A-Za-z0-9_-]{0,39}\)$/.test(paint)) return paint
  return safeSvgColor(paint)
}

function safeSvgColor(value: string): string {
  const color = value.trim()
  if (/^#[0-9a-f]{6}$/i.test(color)) return color.toLowerCase()
  if (/^#[0-9a-f]{3}$/i.test(color)) return `#${color[1]}${color[1]}${color[2]}${color[2]}${color[3]}${color[3]}`.toLowerCase()
  const namedColors: Record<string, string> = { black: '#000000', white: '#ffffff', red: '#ff0000', blue: '#0000ff', yellow: '#ffff00', green: '#008000', gray: '#808080', grey: '#808080' }
  if (namedColors[color.toLowerCase()]) return namedColors[color.toLowerCase()]
  throw new Error(`Couleur SVG « ${color} » non prise en charge ; utilise un hexadécimal ou un dégradé local.`)
}

function parseSvgOpacity(source: string): number {
  const value = Number.parseFloat(source)
  if (!Number.isFinite(value)) throw new Error('Opacité SVG invalide.')
  return clampValue(source.endsWith('%') ? value / 100 : value, 0, 1)
}

function finiteSvgNumber(source: string, label: string): number {
  const value = Number.parseFloat(source)
  if (!Number.isFinite(value)) throw new Error(`Valeur SVG invalide : ${label}.`)
  return value
}

function svgNumber(element: Element, name: string, fallback = 0): number {
  const source = element.getAttribute(name)
  return source === null ? fallback : finiteSvgNumber(source, name)
}

function svgHas(element: Element, name: string): boolean { return element.hasAttribute(name) }
function clampValue(value: number, min: number, max: number): number { return Math.max(min, Math.min(max, value)) }

function moveItem<T>(items: T[], from: number, to: number) {
  return from < 0 || to < 0 || from >= items.length || to >= items.length ? items : arrayMove(items, from, to)
}

function reorderById<T extends { id: string }>(items: T[], activeId: string, overId: string) {
  return moveItem(items, items.findIndex((item) => item.id === activeId), items.findIndex((item) => item.id === overId))
}

function nextIdentifier(scene: AnimationScene, prefix: string) {
  const used = new Set([
    ...scene.controles.map((item) => item.id), ...scene.calques.map((item) => item.id),
    ...scene.calques.flatMap((layer) => layer.elements.map((item) => item.id)), ...scene.fiches.map((item) => item.id),
    ...Object.keys(scene.variables),
  ])
  let index = 1
  while (used.has(`${prefix}_${index}`)) index += 1
  return `${prefix}_${index}`
}

function copiedIdentifier(scene: AnimationScene, sourceId: string) {
  const safeSource = sourceId.replace(/[^A-Za-z0-9_]/g, '_').slice(0, 28) || 'element'
  return nextIdentifier(scene, `copie_${safeSource}`)
}

function renameObjectKey<T>(object: Record<string, T>, oldKey: string, newKey: string, update: (next: Record<string, T>) => void) {
  if (oldKey === newKey) return
  const copy = { ...object }
  const value = copy[oldKey]
  delete copy[oldKey]
  copy[newKey] = value
  update(copy)
}

function renameVariable(scene: AnimationScene, oldName: string, newName: string): AnimationScene {
  const variables: Record<string, string> = {}
  Object.entries(scene.variables).forEach(([key, value]) => { variables[key === oldName ? newName : key] = value })
  return { ...scene, variables }
}

function renameFiche(scene: AnimationScene, oldId: string, newId: string): AnimationScene {
  return {
    ...scene,
    fiches: scene.fiches.map((fiche) => fiche.id === oldId ? { ...fiche, id: newId } : fiche),
    calques: scene.calques.map((layer) => ({ ...layer, elements: layer.elements.map((element) => element.zone?.fiche_id === oldId ? { ...element, zone: { fiche_id: newId } } as SceneElement : element) })),
  }
}

function removeFiche(scene: AnimationScene, index: number): AnimationScene {
  const fiche = scene.fiches[index]
  return {
    ...scene,
    fiches: scene.fiches.filter((_item, itemIndex) => itemIndex !== index),
    calques: scene.calques.map((layer) => ({ ...layer, elements: layer.elements.map((element) => element.zone?.fiche_id === fiche?.id ? omitZone(element) : element) })),
  }
}

function omitZone(element: SceneElement): SceneElement { const copy = { ...element } as SceneElement & { zone?: { fiche_id: string } }; delete copy.zone; return copy }

function patchFiche(updateScene: (next: AnimationScene | ((scene: AnimationScene) => AnimationScene)) => void, index: number, patch: Partial<SceneFiche>) {
  updateScene((scene) => ({ ...scene, fiches: scene.fiches.map((fiche, itemIndex) => itemIndex === index ? { ...fiche, ...patch } : fiche) }))
}

function createUuid() {
  return typeof globalThis.crypto?.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => { const random = Math.floor(Math.random() * 16); return (character === 'x' ? random : (random & 0x3) | 0x8).toString(16) })
}
