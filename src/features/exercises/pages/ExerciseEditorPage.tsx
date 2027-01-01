import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { JSONContent } from '@tiptap/core'
import { cloneExerciseVersion, getExercise, saveExercise } from '../../../api/exercises.api'
import { useAppToast } from '../../../app/providers'
import { PedagogicalEditor } from '../../editor/components/PedagogicalEditor'
import { contentToText, createDocumentEnvelope, toEditorContent } from '../../editor/lib/editorDocument'
import { useOfflineAutosave } from '../../editor/lib/useOfflineAutosave'
import { FangaPublicationDialog } from '../../fanga-publication-dialog'
import { FangaSource as FangaSourceBadge } from '../../fanga-source'
import { getFangaSources } from '../../../api/fanga.api'
import type { FangaSource } from '../../../api/fanga.api'
import { QuestionEditorPanel } from '../../../editor/question/QuestionEditorPanel'
import { decimalCents, defaultDataType, questionTypeForMode, type QuestionDraft, type ResponseMode, type ExpectedDataType } from '../../../editor/question/types'
import type {
  ExerciseChoice,
  ExerciseEditorData,
  ExerciseQuestion,
} from '../types/exercise'
import './exercise-editor.css'

interface ExerciseEditorPageProps {
  exerciseId: string
  curriculumId: string
}

class DocumentPreviewBoundary extends Component<{
  children: ReactNode
  fallback: ReactNode
}, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

function safePreviewContent(document: unknown, markdown: string): JSONContent {
  try {
    return toEditorContent(document, markdown)
  } catch {
    return plainTextDocument(markdown)
  }
}

function plainTextDocument(text: string): JSONContent {
  const lines = text.split(/\r?\n/)
  return {
    type: 'doc',
    content: lines.length ? lines.map((line) => ({
      type: 'paragraph',
      content: line ? [{ type: 'text', text: line }] : [],
    })) : [{ type: 'paragraph' }],
  }
}

function blankQuestion(index: number): ExerciseQuestion {
  return {
    client_key: globalThis.crypto?.randomUUID?.() || `question-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    node_kind: 'question',
    response_mode: 'written_work',
    expected_data_type: 'text',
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

function blankPart(index: number): ExerciseQuestion {
  return {
    client_key: globalThis.crypto?.randomUUID?.() || `part-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    node_kind: 'part',
    label: `Partie ${index}`,
    statement_markdown: '',
    statement_document: { schema_version: 1, blocks: [] },
    question_type: 'structured_group',
    correction_mode: 'manual',
    points: '0',
    config: {}, hints: [], expected_answers: [], criteria: [],
    correction: {
      detailed_steps_markdown: '', pedagogical_tip: '',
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

function toQuestionDraft(question: ExerciseQuestion): QuestionDraft {
  const mode = (question.response_mode || (question.question_type.startsWith('mcq_') ? (question.question_type === 'mcq_multiple' ? 'multiple_choice' : 'single_choice') : question.question_type === 'numeric' || question.question_type === 'decimal' ? 'numeric' : question.question_type === 'algebraic_expr' || question.question_type === 'fraction' || question.question_type === 'complex_algebraic' ? 'math_expression' : question.question_type === 'fill_blanks' ? 'fill_blanks' : question.question_type === 'matching' ? 'matching' : question.question_type === 'ordering' ? 'ordering' : question.question_type === 'editable_table' ? 'table' : question.question_type === 'diagram_labeling' ? 'interactive_diagram' : 'written_work')) as ResponseMode
  const dataType = (question.expected_data_type || defaultDataType(mode)) as ExpectedDataType
  return {
    ...(question.id ? { id: question.id } : {}), ...(question.logical_id ? { logical_id: question.logical_id } : {}),
    ...(question.client_key ? { client_key: question.client_key } : {}), kind: 'question', label: question.label,
    prompt: { markdown: question.statement_markdown, document: question.statement_document || { schema_version: 1, blocks: [] } },
    response: { mode, expected_data_type: dataType },
    scoring: { kind: question.diagnostic ? 'diagnostic' : question.bonus ? 'bonus' : 'standard', points: question.points },
    evaluation: {
      method: question.correction_mode as QuestionDraft['evaluation']['method'],
      rules: (question.evaluation_rules || {}) as QuestionDraft['evaluation']['rules'],
      answers: (question.expected_answers || []).map((answer) => ({ value: answer.answer_payload, variants: answer.accepted_variants })),
      criteria: (question.criteria || []).map((criterion) => ({ label: criterion.label, points: criterion.max_points, guidance: criterion.guidance })),
      auto_check: question.correction_mode === 'mixed',
    },
    feedback_policy: question.feedback_policy || 'inherit',
    content: { config: question.config || {}, hints: question.hints || [] },
    correction: { markdown: question.correction?.detailed_steps_markdown || '', document: question.correction?.solution_document || { schema_version: 1, blocks: [] }, pedagogical_tip: question.correction?.pedagogical_tip || '' },
  }
}

function fromQuestionDraft(draft: QuestionDraft, current: ExerciseQuestion): ExerciseQuestion {
  return {
    ...current, id: draft.id, logical_id: draft.logical_id, client_key: draft.client_key,
    node_kind: 'question', label: draft.label, response_mode: draft.response.mode,
    expected_data_type: draft.response.expected_data_type,
    question_type: questionTypeForMode(draft.response.mode, draft.response.expected_data_type),
    statement_markdown: draft.prompt.markdown, statement_document: draft.prompt.document,
    correction_mode: draft.evaluation.method, points: draft.scoring.kind === 'diagnostic' ? '0' : draft.scoring.points,
    diagnostic: draft.scoring.kind === 'diagnostic', bonus: draft.scoring.kind === 'bonus',
    evaluation_rules: draft.evaluation.rules, feedback_policy: draft.feedback_policy,
    expected_answers: draft.evaluation.answers.map((answer) => ({ answer_payload: answer.value, accepted_variants: answer.variants })),
    criteria: draft.evaluation.criteria.map((criterion) => ({ label: criterion.label, max_points: criterion.points, guidance: criterion.guidance })),
    config: draft.content.config, hints: draft.content.hints,
    correction: { ...current.correction, detailed_steps_markdown: draft.correction.markdown, solution_document: draft.correction.document, pedagogical_tip: draft.correction.pedagogical_tip },
  }
}

function questionNumber(path: number[]) {
  return path.map((index) => index + 1).join('.')
}

type ExerciseScore = { base: number; bonus: number }

function exerciseScoreCents(questions: ExerciseQuestion[]): ExerciseScore {
  return questions.reduce<ExerciseScore>((total, question) => {
    if (question.question_type === 'structured_group') {
      const childTotal: ExerciseScore = exerciseScoreCents(question.sub_questions || [])
      return { base: total.base + childTotal.base, bonus: total.bonus + childTotal.bonus }
    }
    if (question.diagnostic) return total
    const points = decimalCents(question.points || '0')
    if (question.bonus) return { ...total, bonus: total.bonus + points }
    return { ...total, base: total.base + points }
  }, { base: 0, bonus: 0 })
}

function questionAtPath(questions: ExerciseQuestion[], path: number[]): ExerciseQuestion | undefined {
  const [index, ...rest] = path
  const question = questions[index]
  if (!question || !rest.length) return question
  return questionAtPath(question.sub_questions || [], rest)
}

function questionListAtPath(questions: ExerciseQuestion[], path: number[]): ExerciseQuestion[] | undefined {
  if (!path.length) return questions
  const [index, ...rest] = path
  const question = questions[index]
  if (!question) return undefined
  return questionListAtPath(question.sub_questions || [], rest)
}

function removeQuestionAtPath(questions: ExerciseQuestion[], path: number[]): ExerciseQuestion[] {
  const parent = questionListAtPath(questions, path.slice(0, -1))
  if (!parent) return questions
  const index = path[path.length - 1]
  const next = parent.filter((_question, itemIndex) => itemIndex !== index)
  if (path.length === 1) return next
  return updateQuestionAtPath(questions, path.slice(0, -1), (question) => ({ ...question, sub_questions: next }))
}

function pathKey(path: number[]) {
  return path.join('.')
}

function pathStartsWith(path: number[], prefix: number[]) {
  return prefix.length <= path.length && prefix.every((index, position) => path[position] === index)
}

function selectedPathAfterRemoval(selected: number[], removed: number[], rootCount: number): number[] {
  if (pathStartsWith(selected, removed)) {
    if (removed.length > 1) return removed.slice(0, -1)
    if (rootCount === 0) return []
    return [Math.max(0, Math.min(removed[0], rootCount - 1))]
  }
  const parent = removed.slice(0, -1)
  if (selected.length > parent.length && pathStartsWith(selected, parent)) {
    const siblingIndex = selected[parent.length]
    if (siblingIndex > removed[removed.length - 1]) {
      const next = [...selected]
      next[parent.length] -= 1
      return next
    }
  }
  return selected
}

function mergeDraftOntoClone(local: ExerciseEditorData, cloned: ExerciseEditorData): ExerciseEditorData {
  const mergeNodes = (localNodes: ExerciseQuestion[], cloneNodes: ExerciseQuestion[]): ExerciseQuestion[] => {
    const cloneByLogicalId = new Map(
      cloneNodes.filter((node) => node.logical_id).map((node) => [node.logical_id as string, node]),
    )
    return localNodes.map((node) => {
      const cloneNode = node.logical_id ? cloneByLogicalId.get(node.logical_id) : undefined
      if (!cloneNode) {
        const newNode = { ...node, id: undefined, logical_id: undefined }
        newNode.sub_questions = mergeNodes(node.sub_questions || [], [])
        return newNode
      }
      return {
        ...cloneNode,
        ...node,
        id: cloneNode.id,
        logical_id: cloneNode.logical_id,
        sub_questions: mergeNodes(node.sub_questions || [], cloneNode.sub_questions || []),
      }
    })
  }
  return {
    ...cloned,
    name: local.name,
    description: local.description,
    difficulty: local.difficulty,
    source_type: local.source_type,
    source_reference: local.source_reference,
    duration_minutes: local.duration_minutes,
    premium_required: local.premium_required,
    feedback_policy: local.feedback_policy,
    context_markdown: local.context_markdown,
    context_document: local.context_document,
    general_correction_expected_answer: local.general_correction_expected_answer,
    general_correction_markdown: local.general_correction_markdown,
    general_correction_document: local.general_correction_document,
    published: false,
    locked: false,
    questions: mergeNodes(local.questions, cloned.questions),
  }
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
  const [selectedPath, setSelectedPath] = useState<number[]>([0])
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(() => new Set())
  const [inspectorOpen, setInspectorOpen] = useState(true)
  const [previewDocument, setPreviewDocument] = useState<'context' | 'statement' | 'correction'>('context')
  const [serverSaved, setServerSaved] = useState(false)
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
          setSelectedPath(payload.questions.length ? [0] : [])
          setExpandedPaths(new Set(payload.questions[0]?.question_type === 'structured_group' ? ['0'] : []))
          setServerSaved(false)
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
    setServerSaved(false)
    setExercise((current) => current ? { ...current, [key]: value } as ExerciseEditorData : current)
  }

  function updateQuestion(path: number[], update: (question: ExerciseQuestion) => ExerciseQuestion) {
    setDirty(true)
    setServerSaved(false)
    setExercise((current) => current
      ? { ...current, questions: updateQuestionAtPath(current.questions, path, update) }
      : current)
  }

  function addQuestion(parentPath?: number[]) {
    if (!exercise) return
    setDirty(true)
    setServerSaved(false)
    if (!parentPath) setSelectedPath([exercise.questions.length])
    else {
      const parent = questionAtPath(exercise.questions, parentPath)
      setSelectedPath([...parentPath, parent?.sub_questions?.length || 0])
      setExpandedPaths((currentPaths) => new Set([...currentPaths, pathKey(parentPath)]))
    }
    setExercise((current) => {
      if (!current) return current
      if (!parentPath) {
        const nextIndex = current.questions.length
        return { ...current, questions: [...current.questions, blankQuestion(nextIndex + 1)] }
      }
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

  function addPart(parentPath?: number[]) {
    if (!exercise) return
    setDirty(true)
    setServerSaved(false)
    if (!parentPath) {
      setSelectedPath([exercise.questions.length])
      setExercise((current) => current ? {
        ...current,
        questions: [...current.questions, blankPart(current.questions.length + 1)],
      } : current)
      return
    }
    const parent = questionAtPath(exercise.questions, parentPath)
    if (!parent || parent.question_type !== 'structured_group') return
    setSelectedPath([...parentPath, parent.sub_questions.length])
    setExpandedPaths((current) => new Set([...current, pathKey(parentPath)]))
    setExercise((current) => current ? {
      ...current,
      questions: updateQuestionAtPath(current.questions, parentPath, (question) => ({
        ...question,
        sub_questions: [...question.sub_questions, blankPart(question.sub_questions.length + 1)],
      })),
    } : current)
  }

  function removeQuestion(path: number[]) {
    if (!exercise) return
    const number = questionNumber(path)
    if (!window.confirm(`Supprimer ${path.length > 1 ? 'la sous-question' : 'la question'} ${number} et son contenu ?`)) return
    setDirty(true)
    setServerSaved(false)
    const nextQuestions = removeQuestionAtPath(exercise.questions, path)
    setSelectedPath(selectedPathAfterRemoval(selectedPath, path, nextQuestions.length))
    setExercise((current) => {
      if (!current) return current
      return { ...current, questions: removeQuestionAtPath(current.questions, path) }
    })
  }

  async function handleSave() {
    if (!exercise || saving) return
    if (exercise.locked) {
      setError('Cette version est publiée ou a déjà reçu une réponse. Crée une nouvelle version pour enregistrer ces changements.')
      return
    }
    const requestedPublication = exercise.published
    setSaving(true)
    setError('')
    try {
      const response = await saveExercise(exercise, curriculumId)
      setExercise(response.exercise)
      setDirty(false)
      setServerSaved(true)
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

  async function handleCloneVersion() {
    if (!exercise || saving) return
    setSaving(true)
    setError('')
    try {
      const cloned = await cloneExerciseVersion(exercise.id, curriculumId)
      const draft = dirty ? mergeDraftOntoClone(exercise, cloned) : cloned
      await saveExercise(draft, curriculumId)
      void autosave.discardDraft()
      window.location.hash = `#/apprentissage/exercices/${encodeURIComponent(String(cloned.id))}/edit?curriculum=${encodeURIComponent(curriculumId)}`
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'La nouvelle version n’a pas pu être préparée.'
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
  const selectedQuestion = questionAtPath(exercise.questions, selectedPath)
  const scoreSummary = exerciseScoreCents(exercise.questions)

  function selectQuestion(path: number[]) {
    setSelectedPath(path)
    setExpandedPaths((current) => {
      const next = new Set(current)
      for (let length = 1; length < path.length; length += 1) next.add(pathKey(path.slice(0, length)))
      return next
    })
  }

  function toggleExpanded(path: number[]) {
    if (expandedPaths.has(pathKey(path)) && pathStartsWith(selectedPath, path) && selectedPath.length > path.length) {
      setSelectedPath(path)
    }
    setExpandedPaths((current) => {
      const next = new Set(current)
      const key = pathKey(path)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  return (
    <div className="exercise-editor-page">
      <header className="exercise-editor-heading">
        <div>
          <a className="editor-back-link" href={catalogueUrl}>← Retour au catalogue</a>
          <div className="eyebrow">EXERCICES ET CORRECTIONS</div>
          <h1>{exercise.name || 'Nouvel exercice'}</h1>
          <p>Poste de travail de l’exercice · {exercise.questions.length} question{exercise.questions.length === 1 ? '' : 's'} · Base {(scoreSummary.base / 100).toFixed(2)} pt{scoreSummary.bonus > 0 ? ` + Bonus ${(scoreSummary.bonus / 100).toFixed(2)} pt` : ''}</p>
        </div>
        <div className="exercise-editor-heading-actions">
          <span className={'exercise-publish-pill' + (exercise.published ? ' is-published' : '')}>
            {exercise.published ? 'Publié' : 'Brouillon'}
          </span>
          {exercise.locked && <span className="exercise-locked-note">Version publiée ou déjà répondue · protégée · v{exercise.version_number}</span>}
          <span className={'exercise-autosave-status' + (dirty ? ' is-dirty' : '')} aria-live="polite">{autosaveLabel(autosave.status, dirty, saving, serverSaved)}</span>
          {exercise.locked && <button className="button button-secondary" type="button" onClick={() => void handleCloneVersion()} disabled={saving}>Créer une nouvelle version</button>}
          <button className="button button-secondary" type="button" onClick={() => setInspectorOpen((open) => !open)} aria-expanded={inspectorOpen}>
            {inspectorOpen ? 'Masquer le panneau' : 'Aperçu et infos'}
          </button>
          <button className="button button-primary" type="button" onClick={() => void handleSave()} disabled={saving}>
            {saving ? 'Enregistrement…' : 'Enregistrer'}
          </button>
        </div>
      </header>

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
              setSelectedPath(recoveryDraft.questions.length ? [0] : [])
              setExpandedPaths(new Set(recoveryDraft.questions[0]?.question_type === 'structured_group' ? ['0'] : []))
              setServerSaved(false)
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
      {autosave.status === 'error' && <div className="exercise-editor-alert" role="alert">Échec de l’enregistrement automatique : {autosave.error}</div>}

      <details className="exercise-metadata-panel">
        <summary>
          <span><span className="eyebrow">PRÉSENTATION</span><strong>Informations générales</strong></span>
          <span className="exercise-context">ID {exercise.id} · {exercise.difficulty_label || exercise.difficulty || 'Difficulté non définie'} · {exercise.source_type_label || exercise.source_type} · {exercise.duration_minutes} min</span>
        </summary>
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
            <span>Vérifier les prérequis avant d’ouvrir la publication Fanga</span>
          </label>
          <ChoiceField
            label="Accès élève à la correction"
            value={exercise.feedback_policy || 'teacher_only'}
            choices={[
              { value: 'teacher_only', label: 'Enseignant uniquement' },
              { value: 'after_submission', label: 'Après soumission de la réponse' },
            ]}
            onChange={(value) => updateField('feedback_policy', value as ExerciseEditorData['feedback_policy'])}
          />
          <div className="exercise-field exercise-field-wide">
            <span>Contexte commun de l’exercice</span>
            <p className="exercise-group-help">Présente les données, notations, figures ou hypothèses partagées par plusieurs parties et questions.</p>
            <PedagogicalEditor
              context="exercise"
              documentKey={`exercise-context:${exercise.id}`}
              initialContent={toEditorContent(exercise.context_document, exercise.context_markdown)}
              onContentChange={(content: JSONContent) => {
                setDirty(true)
                setServerSaved(false)
                setExercise((current) => current ? {
                  ...current,
                  context_markdown: contentToText(content),
                  context_document: createDocumentEnvelope('exercise', current.name || 'Contexte de l’exercice', content, current.context_document),
                } : current)
              }}
            />
          </div>
          <div className="exercise-field exercise-field-wide">
            <span>Réponse de référence générale · facultative</span>
            <textarea
              rows={2}
              value={exercise.general_correction_expected_answer}
              onChange={(event) => updateField('general_correction_expected_answer', event.target.value)}
              placeholder="Synthèse de la réponse ou résultat global…"
            />
          </div>
          <div className="exercise-field exercise-field-wide">
            <span>Correction générale · facultative</span>
            <PedagogicalEditor
              context="correction"
              documentKey={`exercise-general-correction:${exercise.id}`}
              initialContent={toEditorContent(exercise.general_correction_document, exercise.general_correction_markdown)}
              onContentChange={(content: JSONContent) => {
                setDirty(true)
                setServerSaved(false)
                setExercise((current) => current ? {
                  ...current,
                  general_correction_markdown: contentToText(content),
                  general_correction_document: createDocumentEnvelope('correction', 'Correction générale', content, current.general_correction_document),
                } : current)
              }}
            />
          </div>
        </div>
      </details>

      <div className={'exercise-workspace' + (inspectorOpen ? '' : ' inspector-hidden')}>
        <nav className="exercise-outline" aria-label="Navigation des questions">
          <div className="exercise-outline-heading">
            <div><span className="eyebrow">STRUCTURE</span><h2>Parties et questions</h2></div>
            <div className="exercise-outline-actions">
              <button className="exercise-small-action" type="button" onClick={() => addPart()}>＋ Partie</button>
              <button className="exercise-small-action" type="button" onClick={() => addQuestion()}>＋ Question</button>
            </div>
          </div>
          {exercise.questions.length ? (
            <QuestionOutline
              questions={exercise.questions}
              path={[]}
              selectedPath={selectedPath}
              expandedPaths={expandedPaths}
              onSelect={selectQuestion}
              onToggle={toggleExpanded}
            />
          ) : <p className="exercise-outline-empty">Aucune question pour le moment.</p>}
        </nav>

        <main className="exercise-editor-panel exercise-selected-editor" aria-labelledby="questions-title">
          <div className="exercise-panel-heading">
            <div><span className="eyebrow">{selectedQuestion?.question_type === 'structured_group' ? 'PARTIE' : 'QUESTION ÉVALUABLE'}</span><h2 id="questions-title">{selectedQuestion ? `${selectedQuestion.question_type === 'structured_group' ? 'Partie' : 'Question'} ${questionNumber(selectedPath)}` : 'Aucune question sélectionnée'}</h2></div>
            <div className="exercise-outline-actions">
              {selectedQuestion?.question_type === 'structured_group' ? (
                <>
                  <button className="button button-secondary" type="button" onClick={() => addPart(selectedPath)}>＋ Sous-partie</button>
                  <button className="button button-secondary" type="button" onClick={() => addQuestion(selectedPath)}>＋ Question</button>
                </>
              ) : <button className="button button-secondary" type="button" onClick={() => addQuestion()}>＋ Ajouter une question</button>}
            </div>
          </div>
          {selectedQuestion ? (
            <QuestionCard
              key={pathKey(selectedPath)}
              question={selectedQuestion}
              path={selectedPath}
              updateQuestion={updateQuestion}
              addQuestion={addQuestion}
              addPart={addPart}
              removeQuestion={removeQuestion}
            />
          ) : (
            <div className="exercise-empty-selection"><p>Commence par ajouter une question pour construire l’exercice.</p><button className="button button-primary" type="button" onClick={() => addQuestion()}>＋ Ajouter une question</button></div>
          )}
        </main>

        {inspectorOpen && (
          <aside id="exercise-inspector" className="exercise-inspector" aria-label="Aperçu documentaire et informations">
            <div className="exercise-inspector-heading"><span className="eyebrow">DOCUMENT</span><h2>Aperçu et informations</h2></div>
            <div className="exercise-preview-switch" role="group" aria-label="Document à prévisualiser">
              <button type="button" className={previewDocument === 'context' ? 'is-active' : ''} aria-pressed={previewDocument === 'context'} onClick={() => setPreviewDocument('context')}>Contexte</button>
              <button type="button" className={previewDocument === 'statement' ? 'is-active' : ''} aria-pressed={previewDocument === 'statement'} onClick={() => setPreviewDocument('statement')}>Question</button>
              <button type="button" className={previewDocument === 'correction' ? 'is-active' : ''} aria-pressed={previewDocument === 'correction'} onClick={() => setPreviewDocument('correction')}>Correction</button>
            </div>
            <div className="exercise-document-preview">
              {previewDocument === 'context' ? (
                <DocumentPreviewBoundary
                  key={`preview:${exercise.id}:context`}
                  fallback={<PreviewFallback text={exercise.context_markdown} />}
                >
                  <PedagogicalEditor
                    context="exercise"
                    documentKey={`preview:${exercise.id}:context`}
                    initialContent={safePreviewContent(exercise.context_document, exercise.context_markdown)}
                    onContentChange={() => undefined}
                    readOnly
                  />
                </DocumentPreviewBoundary>
              ) : selectedQuestion ? (
                <DocumentPreviewBoundary
                  key={`preview:${pathKey(selectedPath)}:${previewDocument}`}
                  fallback={<PreviewFallback text={previewDocument === 'statement'
                    ? selectedQuestion.statement_markdown
                    : selectedQuestion.correction?.detailed_steps_markdown || ''} />}
                >
                  <PedagogicalEditor
                    context={previewDocument === 'statement' ? 'exercise' : 'correction'}
                    documentKey={`preview:${pathKey(selectedPath)}:${previewDocument}`}
                    initialContent={previewDocument === 'statement'
                      ? safePreviewContent(selectedQuestion.statement_document, selectedQuestion.statement_markdown)
                      : safePreviewContent(selectedQuestion.correction?.solution_document, selectedQuestion.correction?.detailed_steps_markdown || '')}
                    onContentChange={() => undefined}
                    readOnly
                  />
                </DocumentPreviewBoundary>
              ) : <p>Sélectionne une question pour afficher son document.</p>}
            </div>
            {selectedQuestion && <dl className="exercise-question-facts">
              {selectedQuestion.question_type === 'structured_group' ? (
                <div><dt>Éléments contenus</dt><dd>{selectedQuestion.sub_questions?.length || 0}</dd></div>
              ) : <>
                <div><dt>Mode de réponse</dt><dd>{selectedQuestion.response_mode || selectedQuestion.question_type}</dd></div>
                <div><dt>Barème de base</dt><dd>{selectedQuestion.points} pt{selectedQuestion.bonus ? ' · bonus' : ''}</dd></div>
                <div><dt>Méthode</dt><dd>{exercise.correction_modes.find((item) => item.value === selectedQuestion.correction_mode)?.label || selectedQuestion.correction_mode}</dd></div>
              </>}
            </dl>}
            <div className="exercise-fanga-source-panel" aria-label="Sources Fanga">
              <div><span>Source de l’exercice</span><FangaSourceBadge source={fangaSources[`exercice:${exercise.id}`]} /></div>
              <div><span>Source de la correction</span><FangaSourceBadge source={fangaSources[`correction_exercice:${exercise.id}`]} /></div>
            </div>
            <p className="exercise-preview-note">Aperçu documentaire en lecture seule. Les interactions de l’élève ne sont pas simulées ici.</p>
          </aside>
        )}
      </div>
      <div className="exercise-editor-footer">
        <span className="footer-check">✓</span>
        Django valide chaque énoncé et correction avant publication.
      </div>
    </div>
  )
}

function PreviewFallback({ text }: { text: string }) {
  return <div className="exercise-preview-fallback" role="status">
    <strong>Aperçu documentaire indisponible</strong>
    <p>{text || 'Aucun texte de correction n’est renseigné.'}</p>
  </div>
}

function autosaveLabel(
  status: ReturnType<typeof useOfflineAutosave>['status'],
  dirty: boolean,
  saving: boolean,
  serverSaved: boolean,
) {
  if (saving) return 'Enregistrement sur le serveur…'
  if (dirty) {
    switch (status) {
      case 'saving-local': return 'Sauvegarde locale…'
      case 'saved-local': return 'Brouillon local sauvegardé · non synchronisé'
      case 'saving-server': return 'Synchronisation…'
      case 'offline': return 'Hors ligne · brouillon local'
      case 'error': return 'Échec de la sauvegarde automatique'
      default: return 'Modifications non enregistrées'
    }
  }
  if (serverSaved || status === 'saved-server') return 'Enregistré sur le serveur'
  switch (status) {
    case 'offline': return 'Hors ligne'
    case 'error': return 'Échec de la synchronisation'
    default: return 'Aucune modification'
  }
}

function QuestionOutline({
  questions,
  path,
  selectedPath,
  expandedPaths,
  onSelect,
  onToggle,
}: {
  questions: ExerciseQuestion[]
  path: number[]
  selectedPath: number[]
  expandedPaths: Set<string>
  onSelect: (path: number[]) => void
  onToggle: (path: number[]) => void
}) {
  return (
    <ol className="exercise-outline-list">
      {questions.map((question, index) => {
        const itemPath = [...path, index]
        const key = pathKey(itemPath)
        const isGroup = question.question_type === 'structured_group'
        const isExpanded = expandedPaths.has(key)
        const isSelected = itemPath.length === selectedPath.length && itemPath.every((item, position) => item === selectedPath[position])
        const number = questionNumber(itemPath)
        return (
          <li className="exercise-outline-item" key={key}>
            <div className={'exercise-outline-row' + (isSelected ? ' is-selected' : '')}>
              {isGroup ? (
                <button className="exercise-outline-disclosure" type="button" aria-label={`${isExpanded ? 'Replier' : 'Développer'} le groupe ${number}`} aria-expanded={isExpanded} onClick={() => onToggle(itemPath)}>
                  {isExpanded ? '⌄' : '›'}
                </button>
              ) : <span className="exercise-outline-spacer" />}
              <button className="exercise-outline-select" type="button" aria-current={isSelected ? 'location' : undefined} onClick={() => onSelect(itemPath)}>
                <span className="exercise-outline-number">{number}</span>
                <span className="exercise-outline-label">{isGroup ? (question.label || 'Partie') : (question.label && question.label !== `${number}.` ? question.label : 'Question')}</span>
              </button>
            </div>
            {isGroup && isExpanded && question.sub_questions?.length > 0 && (
              <QuestionOutline
                questions={question.sub_questions}
                path={itemPath}
                selectedPath={selectedPath}
                expandedPaths={expandedPaths}
                onSelect={onSelect}
                onToggle={onToggle}
              />
            )}
          </li>
        )
      })}
    </ol>
  )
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
  updateQuestion,
  addQuestion,
  addPart,
  removeQuestion,
}: {
  question: ExerciseQuestion
  path: number[]
  updateQuestion: (path: number[], update: (question: ExerciseQuestion) => ExerciseQuestion) => void
  addQuestion: (parentPath?: number[]) => void
  addPart: (parentPath?: number[]) => void
  removeQuestion: (path: number[]) => void
}) {
  const number = questionNumber(path)
  const isGroup = question.question_type === 'structured_group'
  const statementContent = useMemo(
    () => safePreviewContent(question.statement_document, question.statement_markdown),
    [question.statement_document, question.statement_markdown],
  )
  const correctionContent = useMemo(
    () => safePreviewContent(question.correction?.solution_document, question.correction?.detailed_steps_markdown || ''),
    [question.correction?.solution_document, question.correction?.detailed_steps_markdown],
  )

  return (
    <article className={'exercise-question-card' + (isGroup ? ' is-group' : '')}>
      <div className="exercise-question-top">
        <span className="exercise-question-number">{isGroup ? `PARTIE ${number}` : `QUESTION ${number}`}</span>
        <div className="exercise-question-tools">
          {isGroup && <button type="button" className="exercise-small-action" onClick={() => addPart(path)}>＋ Sous-partie</button>}
          {isGroup && <button type="button" className="exercise-small-action" onClick={() => addQuestion(path)}>＋ Question</button>}
          <button type="button" className="exercise-remove-action" onClick={() => removeQuestion(path)} aria-label={`Supprimer la question ${number}`}>Supprimer</button>
        </div>
      </div>
      {isGroup && <p className="exercise-group-help">Cette partie contient {question.sub_questions.length} élément{question.sub_questions.length === 1 ? '' : 's'}. Une partie organise le travail et ne porte pas de barème.</p>}
      <div className="exercise-question-grid">
        {isGroup ? <>
          <label className="exercise-field exercise-field-wide">
            <span>Nom de la partie</span>
            <input maxLength={80} value={question.label} onChange={(event) => updateQuestion(path, (current) => ({ ...current, label: event.target.value }))} />
          </label>
          <div className="exercise-field exercise-field-wide">
            <span>Contexte de la partie · sans barème</span>
            <PedagogicalEditor
              context="exercise"
              documentKey={`${number}:${question.label}:part-context`}
              initialContent={statementContent}
              onContentChange={(content: JSONContent) => updateQuestion(path, (current) => ({
                ...current,
                statement_markdown: contentToText(content),
                statement_document: createDocumentEnvelope('exercise', `Contexte ${number}`, content, current.statement_document),
              }))}
            />
          </div>
        </> : <QuestionEditorPanel
          value={toQuestionDraft(question)}
          onChange={(draft) => updateQuestion(path, (current) => fromQuestionDraft(draft, current))}
          prompt={<div className="exercise-field">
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
          </div>}
          correction={<details className="exercise-question-detail exercise-field-wide">
            <summary>Correction détaillée et conseil pédagogique</summary>
            <div className="exercise-question-detail-content">
              <div className="exercise-field">
                <span>Étapes, formules et explications</span>
                <DocumentPreviewBoundary
                  key={`${number}:${question.label}:${question.question_type}:correction-edit`}
                  fallback={<label className="exercise-field">
                    <span>Correction en texte brut · éditeur enrichi indisponible</span>
                    <textarea
                      rows={10}
                      value={question.correction?.detailed_steps_markdown || ''}
                      onChange={(event) => updateQuestion(path, (current) => ({
                        ...current,
                        correction: {
                          ...current.correction,
                          detailed_steps_markdown: event.target.value,
                          solution_document: createDocumentEnvelope(
                            'correction', `Correction ${number}`, plainTextDocument(event.target.value),
                          ),
                        },
                      }))}
                    />
                  </label>}
                >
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
                </DocumentPreviewBoundary>
              </div>
              <label className="exercise-field"><span>Conseil pédagogique</span><textarea rows={2} value={question.correction?.pedagogical_tip || ''} onChange={(event) => updateQuestion(path, (current) => ({ ...current, correction: { ...current.correction, pedagogical_tip: event.target.value } }))} placeholder="Ajouter un indice ou une explication complémentaire…" /></label>
            </div>
          </details>}
        />}
      </div>
    </article>
  )
}
