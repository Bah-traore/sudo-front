import { useEffect, useState } from 'react'
import { AnimationInteractiveSchema, createAnimationExample, type AnimationInteractive } from './schema'
import { AnimationSceneSchema, type AnimationScene } from './sceneSchema'
import { AnimationPreview } from './AnimationPreview'
import { SceneEditorDialog, type SceneResourceOption } from './SceneEditorDialog'

export type AnimationEditorModel = AnimationInteractive | AnimationScene

interface AnimationDialogProps {
  initial?: AnimationEditorModel
  resources?: SceneResourceOption[]
  localResources?: ReadonlyMap<string, string>
  onSave: (model: AnimationEditorModel) => void
  onCancel: () => void
}

export function AnimationDialog({ initial, resources, localResources, onSave, onCancel }: AnimationDialogProps) {
  const initialScene = initial && isScene(initial) ? initial : undefined
  const [sceneMode, setSceneMode] = useState(Boolean(initialScene))
  const [sceneInitial, setSceneInitial] = useState<AnimationScene | undefined>(initialScene)

  if (sceneMode) return <SceneEditorDialog
    initial={sceneInitial}
    resources={resources}
    localResources={localResources}
    onCancel={onCancel}
    onSave={onSave}
    onUseReadyTemplate={() => { setSceneInitial(undefined); setSceneMode(false) }}
  />

  return <TemplateAnimationDialog
    initial={initial && !isScene(initial) ? initial : undefined}
    onCancel={onCancel}
    onSave={onSave}
    onSelectScene={() => { setSceneInitial(undefined); setSceneMode(true) }}
  />
}

function TemplateAnimationDialog({ initial, onSave, onCancel, onSelectScene }: {
  initial?: AnimationInteractive
  onSave: (model: AnimationEditorModel) => void
  onCancel: () => void
  onSelectScene: () => void
}) {
  const [draft, setDraft] = useState<unknown>(() => initial || createAnimationExample('fonction_curseur'))
  const [lastValid, setLastValid] = useState<AnimationInteractive>(() => initial || createAnimationExample('fonction_curseur'))
  const parsed = AnimationInteractiveSchema.safeParse(draft)

  useEffect(() => {
    if (parsed.success) setLastValid(parsed.data)
  }, [draft])

  function update(field: string, value: unknown) {
    setDraft((current: unknown) => current && typeof current === 'object' ? { ...current, [field]: value } : current)
  }

  function changeTemplate(template: AnimationInteractive['template']) {
    const next = createAnimationExample(template)
    setDraft(next)
    setLastValid(next)
  }

  const model = parsed.success ? parsed.data : lastValid
  const errors = parsed.success ? [] : parsed.error.issues
  const currentDraft = draft as AnimationInteractive

  return (
    <div className="animation-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel() }}>
      <section className="animation-dialog animation-template-dialog" role="dialog" aria-modal="true" aria-labelledby="animation-dialog-title">
        <header className="animation-dialog-header">
          <div><span className="animation-dialog-kicker">MODÈLE TYPOLOGIÉ · ZOD</span><h2 id="animation-dialog-title">Animation interactive</h2><p>Le même modèle alimente les champs et l’aperçu.</p></div>
          <button className="animation-dialog-close" type="button" onClick={onCancel} aria-label="Fermer">×</button>
        </header>
        <div className="animation-dialog-columns">
          <div className="animation-authoring">
            <label className="animation-field"><span>Template</span><select value={model.template} onChange={(event) => {
              if (event.target.value === 'scene_libre') onSelectScene()
              else changeTemplate(event.target.value as AnimationInteractive['template'])
            }}>
              <option value="fonction_curseur">Maths / physique · fonction avec curseur</option>
              <option value="cercle_trigo">Maths · cercle trigonométrique</option>
              <option value="plan_complexe">Maths · plan complexe</option>
              <option value="schema_legende">Biologie · schéma annotable</option>
              <option value="coupe_strates">Géologie · coupe de strates</option>
              <option value="scene_libre">Scène libre · éditeur SVG</option>
            </select></label>
            <label className="animation-field"><span>Titre</span><input value={String(currentDraft.titre || '')} aria-invalid={errors.some((issue) => issue.path[0] === 'titre')} onChange={(event) => update('titre', event.target.value)} /></label>
            <label className="animation-field"><span>Texte alternatif</span><textarea rows={3} value={String(currentDraft.texte_alternatif || '')} aria-invalid={errors.some((issue) => issue.path[0] === 'texte_alternatif')} onChange={(event) => update('texte_alternatif', event.target.value)} /></label>
            <label className="animation-field"><span>Repli statique</span><textarea rows={3} value={String(currentDraft.repli_statique?.description || '')} aria-invalid={errors.some((issue) => issue.path[0] === 'repli_statique')} onChange={(event) => update('repli_statique', { description: event.target.value })} /></label>
            <label className="animation-field"><span>Observation</span><textarea rows={2} value={String(currentDraft.observation?.texte || '')} aria-invalid={errors.some((issue) => issue.path[0] === 'observation')} onChange={(event) => update('observation', { ...currentDraft.observation, texte: event.target.value })} /></label>
            {model.template === 'fonction_curseur' && <div className="animation-number-row">
              <label className="animation-field"><span>Valeur initiale</span><input type="number" value={model.expression.ordonnee_origine} onChange={(event) => update('expression', { ...model.expression, ordonnee_origine: Number(event.target.value) })} /></label>
              <label className="animation-field"><span>Pente</span><input type="number" value={model.expression.pente} onChange={(event) => update('expression', { ...model.expression, pente: Number(event.target.value) })} /></label>
            </div>}
            {errors.length > 0 && <div className="animation-validation-errors" role="alert"><strong>Corrige les champs signalés pour insérer ce modèle.</strong><ul>{errors.slice(0, 5).map((issue, index) => <li key={`${issue.path.join('.')}-${index}`}>{issue.path.join('.') || 'Modèle'} : {issue.message}</li>)}</ul></div>}
            <p className="animation-validation-status" role="status">{parsed.success ? '✓ Modèle valide · schema_version 1' : 'Aperçu conservé sur la dernière version valide.'}</p>
          </div>
          <div className="animation-dialog-preview"><AnimationPreview model={model} /></div>
        </div>
        <footer className="animation-dialog-actions"><button type="button" className="animation-cancel" onClick={onCancel}>Annuler</button><button type="button" className="animation-insert" disabled={!parsed.success} onClick={() => parsed.success && onSave(parsed.data)}>Insérer dans le cours</button></footer>
      </section>
    </div>
  )
}

function isScene(model: AnimationEditorModel): model is AnimationScene {
  return AnimationSceneSchema.safeParse(model).success
}
