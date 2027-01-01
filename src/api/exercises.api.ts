import { getJSON, postJSON } from './client'
import type { ExerciseEditorData, ExerciseQuestion } from '../features/exercises/types/exercise'

const EXERCISE_V2_URL = '/superadmin/apprentissage/api/v2/exercices/'
const pendingSaveKeys = new Map<number, { hash: string; key: string }>()
const pendingCloneKeys = new Map<number, string>()

type V2Node = Record<string, any> & { kind: 'part' | 'question' }
type V2Exercise = Record<string, any> & {
  contract_version: 2
  id: number
  metadata: Record<string, any>
  context: { markdown: string; document: Record<string, unknown> }
  structure: V2Node[]
}

function qTypeToResponse(questionType: string) {
  const map: Record<string, [string, string]> = {
    numeric: ['numeric', 'real'], decimal: ['numeric', 'decimal'], fraction: ['math_expression', 'fraction'],
    complex_algebraic: ['math_expression', 'complex'], algebraic_expr: ['math_expression', 'algebraic_expression'],
    mcq_single: ['single_choice', 'choice'], mcq_multiple: ['multiple_choice', 'choice_set'],
    fill_blanks: ['fill_blanks', 'text'], matching: ['matching', 'table_data'],
    ordering: ['ordering', 'ordered_list'], editable_table: ['table', 'table_data'],
    diagram_labeling: ['interactive_diagram', 'diagram_data'], essay_dissertation: ['written_work', 'text'],
    open_demonstration: ['written_work', 'text'], document_analysis: ['written_work', 'text'],
  }
  return map[questionType] || ['written_work', 'text']
}

function responseToQType(mode: string, expectedType: string) {
  const map: Record<string, string> = {
    'numeric:real': 'numeric', 'numeric:integer': 'numeric', 'numeric:decimal': 'decimal',
    'numeric:fraction': 'fraction', 'math_expression:fraction': 'fraction',
    'numeric:complex': 'complex_algebraic', 'math_expression:complex': 'complex_algebraic',
    'math_expression:algebraic_expression': 'algebraic_expr', 'single_choice:choice': 'mcq_single',
    'multiple_choice:choice_set': 'mcq_multiple', 'fill_blanks:text': 'fill_blanks',
    'matching:table_data': 'matching', 'ordering:ordered_list': 'ordering', 'table:table_data': 'editable_table',
    'interactive_diagram:diagram_data': 'diagram_labeling', 'written_work:text': 'open_demonstration',
  }
  return map[`${mode}:${expectedType}`] || 'open_demonstration'
}

function fromV2Node(node: V2Node): ExerciseQuestion {
  const context = node.kind === 'part' ? node.context : node.prompt
  if (node.kind === 'part') {
    return {
      id: node.id,
      logical_id: node.logical_id,
      client_key: node.client_key,
      node_kind: 'part',
      label: node.title || node.label || '',
      statement_markdown: context?.markdown || '',
      statement_document: context?.document || {},
      question_type: 'structured_group',
      correction_mode: 'manual',
      points: '0',
      config: {},
      hints: [],
      expected_answers: [],
      criteria: [],
      correction: { detailed_steps_markdown: '', pedagogical_tip: '', solution_document: {} },
      sub_questions: (node.children || []).map(fromV2Node),
    }
  }

  const evaluation = node.evaluation || {}
  const response = node.response || {}
  const mixed = evaluation.method === 'criteria' && Boolean(evaluation.auto_check?.enabled)
  const mode = mixed ? 'mixed' : (evaluation.method || 'manual')
  return {
    id: node.id,
    logical_id: node.logical_id,
    client_key: node.client_key,
    node_kind: 'question',
    response_mode: response.mode,
    expected_data_type: response.expected_data_type,
    evaluation_rules: evaluation.rules || {},
    diagnostic: Boolean(node.diagnostic),
    bonus: Boolean(node.bonus),
    feedback_policy: node.feedback_policy || 'inherit',
    label: node.label || '',
    statement_markdown: context?.markdown || '',
    statement_document: context?.document || {},
    question_type: responseToQType(response.mode, response.expected_data_type),
    correction_mode: mode,
    points: String(evaluation.points ?? '1'),
    config: node.content?.config || {},
    hints: node.content?.hints || [],
    expected_answers: (evaluation.answers || []).map((answer: any) => ({
      answer_payload: answer.value || {},
      accepted_variants: answer.variants || [],
    })),
    criteria: (evaluation.criteria || []).map((criterion: any) => ({
      label: criterion.label || '', max_points: String(criterion.points ?? '0'), guidance: criterion.guidance || '',
    })),
    correction: {
      detailed_steps_markdown: node.correction?.markdown || '',
      pedagogical_tip: node.correction?.pedagogical_tip || '',
      solution_document: node.correction?.document || {},
      visual_explanation_config: node.correction?.visual_explanation_config || null,
    },
    sub_questions: [],
  }
}

function toV2Node(question: ExerciseQuestion): V2Node {
  const base = {
    ...(question.id ? { id: question.id } : {}),
    ...(question.logical_id ? { logical_id: question.logical_id } : {}),
    ...(question.client_key ? { client_key: question.client_key } : {}),
    label: question.label || '',
  }
  const document = question.statement_document || { schema_version: 1, blocks: [] }
  if (question.question_type === 'structured_group') {
    return {
      ...base,
      kind: 'part',
      title: question.label || 'Partie',
      context: { markdown: question.statement_markdown || '', document },
      children: (question.sub_questions || []).map(toV2Node),
    }
  }
  const [defaultResponseMode, defaultDataType] = qTypeToResponse(question.question_type)
  const correctionMode = question.correction_mode || 'manual'
  return {
    ...base,
    kind: 'question',
    prompt: { markdown: question.statement_markdown || '', document },
    response: {
      mode: question.response_mode || defaultResponseMode,
      expected_data_type: question.expected_data_type || defaultDataType,
    },
    evaluation: {
      method: correctionMode === 'mixed' ? 'criteria' : correctionMode,
      ...(correctionMode === 'mixed' ? { auto_check: { enabled: true } } : {}),
      points: question.points,
      rules: question.evaluation_rules || {},
      answers: (question.expected_answers || []).map((answer) => ({ value: answer.answer_payload, variants: answer.accepted_variants })),
      criteria: (question.criteria || []).map((criterion) => ({ label: criterion.label, points: criterion.max_points, guidance: criterion.guidance })),
    },
    diagnostic: Boolean(question.diagnostic),
    bonus: Boolean(question.bonus),
    feedback_policy: question.feedback_policy || 'inherit',
    content: { config: question.config || {}, hints: question.hints || [] },
    correction: {
      markdown: question.correction?.detailed_steps_markdown || '',
      document: question.correction?.solution_document || {},
      pedagogical_tip: question.correction?.pedagogical_tip || '',
      visual_explanation_config: question.correction?.visual_explanation_config || null,
    },
  }
}

function fromV2(payload: V2Exercise): ExerciseEditorData {
  const metadata = payload.metadata || {}
  return {
    id: payload.id,
    contract_version: 2,
    version_family_id: payload.version_family_id,
    version_number: payload.version_number,
    parent_exercise_id: payload.parent_exercise_id ?? null,
    locked: Boolean(payload.locked),
    context_markdown: payload.context?.markdown || '',
    context_document: payload.context?.document || { schema_version: 1, blocks: [] },
    general_correction_expected_answer: payload.general_correction?.expected_answer || '',
    general_correction_markdown: payload.general_correction?.markdown || '',
    general_correction_document: payload.general_correction?.document || { schema_version: 1, blocks: [] },
    feedback_policy: metadata.feedback_policy || 'teacher_only',
    name: metadata.name || '',
    description: metadata.description || '',
    difficulty: metadata.difficulty || '',
    difficulty_label: payload.difficulty_label || metadata.difficulty || '',
    source_type: metadata.source_type || '',
    source_type_label: payload.source_type_label || metadata.source_type || '',
    source_reference: metadata.source_reference || '',
    duration_minutes: Number(metadata.duration_minutes || 10),
    premium_required: Boolean(metadata.premium_required),
    published: Boolean(payload.published),
    difficulties: payload.difficulties || [],
    sources: payload.sources || [],
    question_types: payload.question_types || [],
    correction_modes: payload.correction_modes || [],
    questions: (payload.structure || []).map(fromV2Node),
  }
}

function toV2(exercise: ExerciseEditorData) {
  return {
    contract_version: 2,
    publication_intent: Boolean(exercise.published),
    context: { markdown: exercise.context_markdown || '', document: exercise.context_document || {} },
    general_correction: {
      expected_answer: exercise.general_correction_expected_answer || '',
      markdown: exercise.general_correction_markdown || '',
      document: exercise.general_correction_document || {},
    },
    metadata: {
      name: exercise.name,
      description: exercise.description,
      difficulty: exercise.difficulty,
      source_type: exercise.source_type,
      source_reference: exercise.source_reference,
      duration_minutes: exercise.duration_minutes,
      premium_required: exercise.premium_required,
      feedback_policy: exercise.feedback_policy || 'teacher_only',
    },
    structure: (exercise.questions || []).map(toV2Node),
  }
}

function newIdempotencyKey() {
  return globalThis.crypto?.randomUUID?.() || 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16)
    return (character === 'x' ? random : (random & 0x3) | 0x8).toString(16)
  })
}

function readSessionValue(key: string) {
  try { return globalThis.sessionStorage?.getItem(key) || '' } catch { return '' }
}

function writeSessionValue(key: string, value: string | null) {
  try {
    if (value === null) globalThis.sessionStorage?.removeItem(key)
    else globalThis.sessionStorage?.setItem(key, value)
  } catch { /* The in-memory key still protects retries in this page session. */ }
}

export async function getExercise(exerciseId: string, curriculumId: string) {
  const params = new URLSearchParams({ curriculum_id: curriculumId })
  const payload = await getJSON<V2Exercise>(`${EXERCISE_V2_URL}${encodeURIComponent(exerciseId)}/?${params}`)
  return fromV2(payload)
}

export async function saveExercise(exercise: ExerciseEditorData, curriculumId: string) {
  const params = new URLSearchParams({ curriculum_id: curriculumId })
  const payload = toV2(exercise)
  const hash = JSON.stringify(payload)
  const storageKey = `exercise-v2-save:${exercise.id}`
  let previous = pendingSaveKeys.get(exercise.id)
  if (!previous) {
    try {
      const stored = JSON.parse(readSessionValue(storageKey)) as { hash?: string; key?: string }
      if (stored.hash && stored.key) previous = { hash: stored.hash, key: stored.key }
    } catch { /* A malformed retry token is replaced with a fresh one. */ }
  }
  const key = previous?.hash === hash ? previous.key : newIdempotencyKey()
  pendingSaveKeys.set(exercise.id, { hash, key })
  writeSessionValue(storageKey, JSON.stringify({ hash, key }))
  const response = await postJSON<{ success: boolean; exercise: V2Exercise; client_key_to_id: Record<string, number>; publication_ready: boolean }>(
    `${EXERCISE_V2_URL}${encodeURIComponent(exercise.id)}/?${params}`,
    payload,
    { 'Idempotency-Key': key },
  )
  if (pendingSaveKeys.get(exercise.id)?.key === key) pendingSaveKeys.delete(exercise.id)
  writeSessionValue(storageKey, null)
  return { ...response, exercise: fromV2(response.exercise) }
}

export async function cloneExerciseVersion(exerciseId: number, curriculumId: string) {
  const params = new URLSearchParams({ curriculum_id: curriculumId })
  const storageKey = `exercise-v2-clone:${exerciseId}`
  const key = pendingCloneKeys.get(exerciseId) || readSessionValue(storageKey) || newIdempotencyKey()
  pendingCloneKeys.set(exerciseId, key)
  writeSessionValue(storageKey, key)
  const response = await postJSON<{ success: boolean; exercise: V2Exercise }>(
    `${EXERCISE_V2_URL}${encodeURIComponent(exerciseId)}/versions/?${params}`,
    {},
    { 'Idempotency-Key': key },
  )
  if (pendingCloneKeys.get(exerciseId) === key) pendingCloneKeys.delete(exerciseId)
  writeSessionValue(storageKey, null)
  return fromV2(response.exercise)
}
