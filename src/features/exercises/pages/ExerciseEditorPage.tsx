import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { JSONContent } from '@tiptap/core'
import { getExercise, saveExercise } from '../../../api/exercises.api'
import { useAppToast } from '../../../app/providers'
import { PedagogicalEditor } from '../../editor/components/PedagogicalEditor'
import { contentToText, createDocumentEnvelope, toEditorContent } from '../../editor/lib/editorDocument'
import { useOfflineAutosave } from '../../editor/lib/useOfflineAutosave'
import { FangaPublicationDialog } from '../../fanga-publication-dialog'
import { FangaSource as FangaSourceBadge } from '../../fanga-source'
import { getFangaSources } from '../../../api/fanga.api'
import type { FangaSource } from '../../../api/fanga.api'
import type {
  ExerciseChoice,
  ExerciseEditorData,
  ExerciseQuestion,
  ExpectedAnswer,
} from '../types/exercise'
import './exercise-editor.css'

interface ExerciseEditorPageProps {
  exerciseId: string
  curriculumId: string
}

function blankQuestion(index: number): ExerciseQuestion {
  return {
    label: `${index}.`,
    statement_markdown: '',
    statement_document: { schema_version: 1, blocks: [] },
    question_type: 'essay_dissertation',
    correction_mode: 'manual',
    points: '1',
    config: {},
    hints: [],
    expected_answers: [],
    criteria: [],
    correction: {
      detailed_steps_markdown: '',
      pedagogical_tip: '',
      solution_document: { schema_version: 1, blocks: [] },
    },
    sub_questions: [],
  }
}

function updateQuestionAtPath(
  questions: ExerciseQuestion[],
  path: number[],
  update: (question: ExerciseQuestion) => ExerciseQuestion,
): ExerciseQuestion[] {
  const [index, ...rest] = path
  return questions.map((question, itemIndex) => {
    if (itemIndex !== index) return question
    if (!rest.length) return update(question)
    return {
      ...question,
      sub_questions: updateQuestionAtPath(question.sub_questions || [], rest, update),
    }
  })
}

function readAnswer(question: ExerciseQuestion) {
  const payload = question.expected_answers?.[0]?.answer_payload || {}
  const values = payload.values
  if (Array.isArray(values)) return values.map(String).join('\n')
  if (payload.value !== undefined && payload.value !== null) return String(payload.value)
  return Object.keys(payload).length ? JSON.stringify(payload, null, 2) || '' : ''
}

function writeAnswer(question: ExerciseQuestion, raw: string): ExerciseQuestion {
  const answers: ExpectedAnswer[] = [...(question.expected_answers || [])]
  const values = raw.split('\n').map((value) => value.trim()).filter(Boolean)
  if (!values.length) {
    return { ...question, expected_answers: [] }
  }
  let answer_payload: Record<string, unknown>
  if (question.question_type === 'mcq_multiple') {
    answer_payload = { values }
  } else if (question.question_type === 'mcq_single' || ['numeric', 'decimal', 'fraction', 'complex_algebraic', 'algebraic_expr'].includes(question.question_type)) {
    answer_payload = { value: values[0] }
  } else {
    try {
      const parsed: unknown = JSON.parse(raw)
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Réponse JSON invalide')
      answer_payload = parsed as Record<string, unknown>
    } catch {
      answer_payload = { value: raw }
    }
  }
  const next = {
    answer_payload,
    accepted_variants: question.question_type === 'mcq_multiple'
      ? []
      : ['mcq_single', 'numeric', 'decimal', 'fraction', 'complex_algebraic', 'algebraic_expr'].includes(question.question_type)
        ? values.slice(1)
        : answers[0]?.accepted_variants || [],
  }
  if (answers.length) answers[0] = { ...answers[0], ...next }
  else answers.push(next)
  return { ...question, expected_answers: answers }
}

function questionNumber(path: number[]) {
  return path.map((index) => index + 1).join('.')
}

export function ExerciseEditorPage({ exerciseId, curriculumId }: ExerciseEditorPageProps) {
  const showToast = useAppToast()
  const [exercise, setExercise] = useState<ExerciseEditorData | null>(null)
  const [fangaSources, setFangaSources] = useState<Record<string, FangaSource | null>>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [dirty, setDirty] = useState(false)
  const [loadedKey, setLoadedKey] = useState('')
  const [recoveryDraft, setRecoveryDraft] = useState<ExerciseEditorData | null>(null)
  const [fangaPublication, setFangaPublication] = useState(false)
  const recoveryKey = `${curriculumId}:${exerciseId}`
  const recoveryChecked = useRef('')
  const saveRemote = useCallback(async (value: ExerciseEditorData | null) => {
    if (value) await saveExercise(value, curriculumId)
  }, [curriculumId])
  const markSaved = useCallback(() => setDirty(false), [])
  const autosave = useOfflineAutosave({
    key: `exercise:${recoveryKey}`,
    value: exercise,
    saveRemote,
    onRemoteSaved: markSaved,
    enabled: Boolean(exercise && !exercise.published && dirty && loadedKey === recoveryKey),
    debounceMs: 1400,
  })

  useEffect(() => {
    let current = true
    setLoading(true)
    setError('')
    setLoadedKey('')
    setDirty(false)
    getExercise(exerciseId, curriculumId)
      .then((payload) => {
        if (current) {
          setExercise(payload)
          setLoadedKey(`${curriculumId}:${exerciseId}`)
        }
      })
      .catch((reason: unknown) => {
        if (current) setError(reason instanceof Error ? reason.message : 'Impossible de charger cet exercice.')
      })
      .finally(() => {
        if (current) setLoading(false)
      })
    return () => {
      current = false
    }
  }, [exerciseId, curriculumId])

  useEffect(() => {
    let active = true
    if (!exercise) { setFangaSources({}); return () => { active = false } }
    getFangaSources([
      { type: 'exercice', id: exercise.id },
      { type: 'correction_exercice', id: exercise.id },
    ]).then((response) => { if (active) setFangaSources(response.sources) })
      .catch(() => { if (active) setFangaSources({}) })
    return () => { active = false }
  }, [exercise?.id])

  useEffect(() => {
    if (!exercise || loadedKey !== recoveryKey || recoveryChecked.current === recoveryKey) return
    recoveryChecked.current = recoveryKey
    let active = true
    void autosave.restoreDraft().then((draft) => {
      if (!active || !draft || draft.id !== exercise.id) return
      if (JSON.stringify(draft) !== JSON.stringify(exercise)) setRecoveryDraft(draft)
    }).catch(() => undefined)
    return () => { active = false }
  }, [autosave.restoreDraft, exercise, loadedKey, recoveryKey])

  function updateField<K extends keyof ExerciseEditorData>(key: K, value: ExerciseEditorData[K]) {
    setDirty(true)
    setExercise((current) => current ? { ...current, [key]: value } as ExerciseEditorData : current)
  }

  function updateQuestion(path: number[], update: (question: ExerciseQuestion) => ExerciseQuestion) {
    setDirty(true)
    setExercise((current) => current
      ? { ...current, questions: updateQuestionAtPath(current.questions, path, update) }
      : current)
  }

  function addQuestion(parentPath?: number[]) {
    setDirty(true)
    setExercise((current) => {
      if (!current) return current
      if (!parentPath) return { ...current, questions: [...current.questions, blankQuestion(current.questions.length + 1)] }
      return {
        ...current,
        questions: updateQuestionAtPath(current.questions, parentPath, (question) => ({
          ...question,
          question_type: 'structured_group',
          correction_mode: 'manual',
          sub_questions: [...(question.sub_questions || []), blankQuestion((question.sub_questions || []).length + 1)],
        })),
      }
    })
  }

  function removeQuestion(path: number[]) {
    setDirty(true)
    setExercise((current) => {
      if (!current) return current
      const parentPath = path.slice(0, -1)
      const indexToRemove = path[path.length - 1]
      if (!parentPath.length) {
        const next = current.questions.filter((_question, index) => index !== indexToRemove)
        return { ...current, questions: next.length ? next : [blankQuestion(1)] }
      }
      return {
        ...current,
        questions: updateQuestionAtPath(current.questions, parentPath, (question) => ({
          ...question,
          sub_questions: question.sub_questions.filter((_child, index) => index !== indexToRemove),
        })),
      }
    })
  }

  async function handleSave() {
    if (!exercise || saving) return
    const requestedPublication = exercise.published
    setSaving(true)
    setError('')
    try {
      const response = await saveExercise({ ...exercise, published: false }, curriculumId)
      setExercise(response.exercise)
      setDirty(false)
      void autosave.discardDraft()
      if (requestedPublication) setFangaPublication(true)
      else showToast('Exercice et corrections enregistrés.')
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'L’enregistrement a échoué.'
      setError(message)
      showToast(message, 'error')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div className="exercise-editor-loading"><span className="loading-indicator" /> Chargement de l’exercice…</div>
  if (error && !exercise) {
    return (
      <section className="exercise-editor-error" role="alert">
        <div className="eyebrow">EXERCICE PÉDAGOGIQUE</div>
        <h1>Impossible d’ouvrir cet exercice</h1>
        <p>{error}</p>
        <a className="button button-secondary" href={`#/apprentissage/programmes/${curriculumId}`}>Retour au programme</a>
      </section>
    )
  }
  if (!exercise) return null

  const catalogueUrl = `#/apprentissage/programmes/${curriculumId}`

  return (
    <div className="exercise-editor-page">
      <header className="exercise-editor-heading">
        <div>
          <a className="editor-back-link" href={catalogueUrl}>← Retour au catalogue</a>
          <div className="eyebrow">EXERCICES ET CORRECTIONS</div>
          <h1>{exercise.name || 'Nouvel exercice'}</h1>
          <p>Les changements sont validés par Django avant d’être enregistrés. Les outils complets gardent l’édition Word, les formules et les médias.</p>
        </div>
        <div className="exercise-editor-heading-actions">
          <span className={'exercise-publish-pill' + (exercise.published ? ' is-published' : '')}>
            {exercise.published ? 'Publié' : 'Brouillon'}
          </span>
          <span className="exercise-autosave-status" aria-live="polite">{autosaveLabel(autosave.status)}</span>
          <button className="button button-primary" type="button" onClick={() => void handleSave()} disabled={saving}>
            {saving ? 'Enregistrement…' : 'Enregistrer'}
          </button>
        </div>
      </header>

      <section className="exercise-fanga-source-panel" aria-label="Source Fanga"><div><span>Source de l’exercice</span><FangaSourceBadge source={fangaSources[`exercice:${exercise.id}`]} /></div><div><span>Source de la correction</span><FangaSourceBadge source={fangaSources[`correction_exercice:${exercise.id}`]} /></div></section>

      {error && <div className="exercise-editor-alert" role="alert">{error}</div>}
      {fangaPublication && exercise && <FangaPublicationDialog
        type="exercice"
        id={exercise.id}
        title={exercise.name}
        onClose={() => setFangaPublication(false)}
        onPublished={(message) => {
          setFangaPublication(false)
          setExercise((current) => current ? { ...current, published: true } : current)
          showToast(message)
        }}
      />}

      {recoveryDraft && (
        <aside className="exercise-recovery-banner" role="status">
          <div><strong>Brouillon local disponible</strong><p>Une version enregistrée sur cet appareil est plus récente. Tu peux la restaurer.</p></div>
          <div className="exercise-recovery-actions">
            <button className="button button-secondary" type="button" onClick={() => {
              setExercise(recoveryDraft)
              setDirty(true)
              setRecoveryDraft(null)
            }}>Restaurer</button>
            <button className="button button-secondary" type="button" onClick={() => {
              setRecoveryDraft(null)
              void autosave.discardDraft()
            }}>Ignorer</button>
          </div>
        </aside>
      )}
      {autosave.status === 'error' && <div className="exercise-editor-alert" role="alert">{autosave.error} Le brouillon local est conservé.</div>}

      <section className="exercise-editor-panel" aria-labelledby="exercise-details-title">
        <div className="exercise-panel-heading">
          <div><span className="eyebrow">PRÉSENTATION</span><h2 id="exercise-details-title">Informations générales</h2></div>
          <span className="exercise-context">ID {exercise.id}</span>
        </div>
        <div className="exercise-metadata-grid">
          <label className="exercise-field exercise-field-wide">
            <span>Nom de l’exercice</span>
            <input maxLength={180} value={exercise.name} onChange={(event) => updateField('name', event.target.value)} />
          </label>
          <label className="exercise-field exercise-field-wide">
            <span>Description</span>
            <textarea rows={2} value={exercise.description} onChange={(event) => updateField('description', event.target.value)} />
          </label>
          <ChoiceField label="Difficulté" value={exercise.difficulty} choices={exercise.difficulties} onChange={(value) => updateField('difficulty', value)} />
          <ChoiceField label="Origine" value={exercise.source_type} choices={exercise.sources} onChange={(value) => updateField('source_type', value)} />
          <label className="exercise-field">
            <span>Durée estimée · minutes</span>
            <input min={1} max={600} type="number" value={exercise.duration_minutes} onChange={(event) => updateField('duration_minutes', Number(event.target.value))} />
          </label>
          <label className="exercise-field">
            <span>Référence de la source</span>
            <input maxLength={240} value={exercise.source_reference} onChange={(event) => updateField('source_reference', event.target.value)} />
          </label>
          <label className="exercise-checkbox">
            <input type="checkbox" checked={exercise.premium_required} onChange={(event) => updateField('premium_required', event.target.checked)} />
            <span>Réserver aux abonnés Premium</span>
          </label>
          <label className="exercise-checkbox">
            <input type="checkbox" checked={exercise.published} onChange={(event) => updateField('published', event.target.checked)} />
            <span>Publier après validation de la correction</span>
          </label>
        </div>
      </section>

      <section className="exercise-editor-panel" aria-labelledby="questions-title">
        <div className="exercise-panel-heading">
          <div><span className="eyebrow">ÉNONCÉS ET RÉPONSES</span><h2 id="questions-title">Questions et corrections</h2></div>
          <button className="button button-secondary" type="button" onClick={() => addQuestion()}>＋ Ajouter une question</button>
        </div>
        <div className="exercise-question-list">
          {exercise.questions.map((question, index) => (
            <QuestionCard
              key={index}
              question={question}
              path={[index]}
              questionTypes={exercise.question_types}
              correctionModes={exercise.correction_modes}
              updateQuestion={updateQuestion}
              addQuestion={addQuestion}
              removeQuestion={removeQuestion}
            />
          ))}
        </div>
      </section>
      <div className="exercise-editor-footer">
        <span className="footer-check">✓</span>
        Django valide chaque énoncé et correction avant publication.
      </div>
    </div>
  )
}

function autosaveLabel(status: ReturnType<typeof useOfflineAutosave>['status']) {
  switch (status) {
    case 'saving-local': return 'Sauvegarde locale…'
    case 'saved-local': return 'Brouillon sur cet appareil'
    case 'saving-server': return 'Synchronisation…'
    case 'saved-server': return 'Enregistré'
    case 'offline': return 'Hors ligne · brouillon conservé'
    case 'error': return 'Synchronisation interrompue'
    default: return ''
  }
}

function ChoiceField({
  label,
  value,
  choices,
  onChange,
}: {
  label: string
  value: string
  choices: ExerciseChoice[]
  onChange: (value: string) => void
}) {
  return (
    <label className="exercise-field">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {choices.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
      </select>
    </label>
  )
}

function QuestionCard({
  question,
  path,
  questionTypes,
  correctionModes,
  updateQuestion,
  addQuestion,
  removeQuestion,
}: {
  question: ExerciseQuestion
  path: number[]
  questionTypes: ExerciseChoice[]
  correctionModes: ExerciseChoice[]
  updateQuestion: (path: number[], update: (question: ExerciseQuestion) => ExerciseQuestion) => void
  addQuestion: (parentPath?: number[]) => void
  removeQuestion: (path: number[]) => void
}) {
  const number = questionNumber(path)
  const isGroup = question.question_type === 'structured_group'
  const multipleChoice = question.question_type === 'mcq_single' || question.question_type === 'mcq_multiple'
  const configChoices = question.config?.choices
  const choices = Array.isArray(configChoices) ? configChoices.map(String) : []
  const statementContent = useMemo(
    () => toEditorContent(question.statement_document, question.statement_markdown),
    [question.statement_document, question.statement_markdown],
  )
  const correctionContent = useMemo(
    () => toEditorContent(question.correction?.solution_document, question.correction?.detailed_steps_markdown || ''),
    [question.correction?.solution_document, question.correction?.detailed_steps_markdown],
  )

  function changeType(value: string) {
    updateQuestion(path, (current) => ({
      ...current,
      question_type: value,
      correction_mode: value === 'structured_group' ? 'manual' : current.correction_mode,
      sub_questions: value === 'structured_group' && !current.sub_questions.length
        ? [blankQuestion(1)]
        : value === 'structured_group'
          ? current.sub_questions
          : [],
      config: value === 'mcq_single' || value === 'mcq_multiple'
        ? { ...current.config, choices: choices.length ? choices : ['', ''] }
        : current.config,
    }))
  }

  return (
    <article className={'exercise-question-card' + (isGroup ? ' is-group' : '')}>
      <div className="exercise-question-top">
        <span className="exercise-question-number">{isGroup ? 'GROUPE' : `QUESTION ${number}`}</span>
        <div className="exercise-question-tools">
          {isGroup && <button type="button" className="exercise-small-action" onClick={() => addQuestion(path)}>＋ Sous-question</button>}
          <button type="button" className="exercise-remove-action" onClick={() => removeQuestion(path)} aria-label={`Supprimer la question ${number}`}>Supprimer</button>
        </div>
      </div>
      <div className="exercise-question-grid">
        <label className="exercise-field">
          <span>Type</span>
          <select value={question.question_type} onChange={(event) => changeType(event.target.value)}>
            {questionTypes.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
          </select>
        </label>
        <ChoiceField
          label="Mode de correction"
          value={question.correction_mode}
          choices={correctionModes}
          onChange={(value) => updateQuestion(path, (current) => ({ ...current, correction_mode: value }))}
        />
        <label className="exercise-field">
          <span>Points</span>
          <input min={0} max={999.99} step="0.01" type="number" value={question.points} onChange={(event) => updateQuestion(path, (current) => ({ ...current, points: event.target.value }))} />
        </label>
        <div className="exercise-field exercise-field-wide">
          <span>{isGroup ? 'Consigne commune' : 'Énoncé'}</span>
          <PedagogicalEditor
            context="exercise"
            documentKey={`${number}:${question.label}:${question.question_type}:statement`}
            initialContent={statementContent}
            onContentChange={(content: JSONContent) => updateQuestion(path, (current) => ({
              ...current,
              statement_markdown: contentToText(content),
              statement_document: createDocumentEnvelope('exercise', `Question ${number}`, content, current.statement_document),
            }))}
          />
        </div>
        {multipleChoice && (
          <label className="exercise-field exercise-field-wide">
            <span>Choix proposés · un par ligne</span>
            <textarea
              rows={3}
              value={choices.join('\n')}
              onChange={(event) => {
                const nextChoices = event.target.value.split('\n')
                updateQuestion(path, (current) => ({ ...current, config: { ...current.config, choices: nextChoices } }))
              }}
              placeholder={'Proposition A\nProposition B'}
            />
          </label>
        )}
        {!isGroup && question.correction_mode !== 'manual' && (
          <label className="exercise-field exercise-field-wide">
            <span>{multipleChoice ? 'Réponse(s) attendue(s) · une par ligne' : 'Réponse attendue · variantes sur les lignes suivantes'}</span>
            <textarea
              rows={2}
              value={readAnswer(question)}
              onChange={(event) => updateQuestion(path, (current) => writeAnswer(current, event.target.value))}
              placeholder="Saisir la réponse attendue…"
            />
          </label>
        )}
        {(question.correction_mode === 'criteria' || question.correction_mode === 'mixed') && (
          <div className="exercise-criteria-list exercise-field-wide">
            <div className="exercise-criteria-heading">
              <span>Critères de correction</span>
              <button
                className="exercise-small-action"
                type="button"
                onClick={() => updateQuestion(path, (current) => ({
                  ...current,
                  criteria: [...current.criteria, { label: '', max_points: '0', guidance: '' }],
                }))}
              >＋ Ajouter un critère</button>
            </div>
            {question.criteria.map((criterion, index) => (
              <div className="exercise-criterion-row" key={index}>
                <label className="exercise-field">
                  <span>Critère</span>
                  <input value={criterion.label} onChange={(event) => updateQuestion(path, (current) => ({
                    ...current,
                    criteria: current.criteria.map((item, itemIndex) => itemIndex === index ? { ...item, label: event.target.value } : item),
                  }))} />
                </label>
                <label className="exercise-field">
                  <span>Points</span>
                  <input min={0} max={999.99} step="0.01" type="number" value={criterion.max_points} onChange={(event) => updateQuestion(path, (current) => ({
                    ...current,
                    criteria: current.criteria.map((item, itemIndex) => itemIndex === index ? { ...item, max_points: event.target.value } : item),
                  }))} />
                </label>
                <label className="exercise-field">
                  <span>Consigne d’évaluation</span>
                  <input value={criterion.guidance} onChange={(event) => updateQuestion(path, (current) => ({
                    ...current,
                    criteria: current.criteria.map((item, itemIndex) => itemIndex === index ? { ...item, guidance: event.target.value } : item),
                  }))} />
                </label>
                <button
                  className="exercise-remove-action"
                  type="button"
                  aria-label="Supprimer le critère"
                  onClick={() => updateQuestion(path, (current) => ({
                    ...current,
                    criteria: current.criteria.filter((_item, itemIndex) => itemIndex !== index),
                  }))}
                >×</button>
              </div>
            ))}
          </div>
        )}
        <div className="exercise-field exercise-field-wide">
          <span>Correction détaillée · étapes, formules et explications</span>
          <PedagogicalEditor
            context="correction"
            documentKey={`${number}:${question.label}:${question.question_type}:correction`}
            initialContent={correctionContent}
            onContentChange={(content: JSONContent) => updateQuestion(path, (current) => ({
              ...current,
              correction: {
                ...current.correction,
                detailed_steps_markdown: contentToText(content),
                solution_document: createDocumentEnvelope('correction', `Correction ${number}`, content, current.correction?.solution_document),
              },
            }))}
          />
        </div>
        <label className="exercise-field exercise-field-wide">
          <span>Conseil pédagogique</span>
          <textarea
            rows={2}
            value={question.correction?.pedagogical_tip || ''}
            onChange={(event) => updateQuestion(path, (current) => ({
              ...current,
              correction: { ...current.correction, pedagogical_tip: event.target.value },
            }))}
            placeholder="Ajouter un indice ou une explication complémentaire…"
          />
        </label>
      </div>
      {question.sub_questions?.length > 0 && (
        <div className="exercise-subquestions">
          {question.sub_questions.map((child, index) => (
            <QuestionCard
              key={index}
              question={child}
              path={[...path, index]}
              questionTypes={questionTypes}
              correctionModes={correctionModes}
              updateQuestion={updateQuestion}
              addQuestion={addQuestion}
              removeQuestion={removeQuestion}
            />
          ))}
        </div>
      )}
    </article>
  )
}
