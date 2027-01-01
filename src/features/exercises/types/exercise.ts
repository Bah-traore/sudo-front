export interface ExerciseChoice {
  value: string
  label: string
}

export interface ExpectedAnswer {
  answer_payload: Record<string, unknown>
  accepted_variants: Array<string | number>
}

export interface ExerciseCriterion {
  label: string
  max_points: string
  guidance: string
}

export interface ExerciseQuestion {
  id?: number
  logical_id?: string
  client_key?: string
  node_kind?: 'part' | 'question'
  response_mode?: string
  expected_data_type?: string
  evaluation_rules?: Record<string, unknown>
  diagnostic?: boolean
  bonus?: boolean
  feedback_policy?: 'inherit' | 'after_submission' | 'teacher_only'
  label: string
  statement_markdown: string
  statement_document?: Record<string, unknown>
  question_type: string
  correction_mode: string
  points: string
  config: Record<string, unknown>
  hints: Array<{ text: string }>
  expected_answers: ExpectedAnswer[]
  criteria: ExerciseCriterion[]
  correction: {
    detailed_steps_markdown: string
    pedagogical_tip: string
    solution_document: Record<string, unknown>
    visual_explanation_config?: Record<string, unknown> | null
  }
  sub_questions: ExerciseQuestion[]
}

export interface ExerciseEditorData {
  id: number
  contract_version?: 2
  version_family_id?: string
  version_number?: number
  parent_exercise_id?: number | null
  locked?: boolean
  context_markdown: string
  context_document: Record<string, unknown>
  general_correction_expected_answer: string
  general_correction_markdown: string
  general_correction_document: Record<string, unknown>
  feedback_policy: 'after_submission' | 'teacher_only'
  name: string
  description: string
  difficulty: string
  difficulty_label: string
  source_type: string
  source_type_label: string
  source_reference: string
  duration_minutes: number
  premium_required: boolean
  published: boolean
  difficulties: ExerciseChoice[]
  sources: ExerciseChoice[]
  question_types: ExerciseChoice[]
  correction_modes: ExerciseChoice[]
  questions: ExerciseQuestion[]
}
