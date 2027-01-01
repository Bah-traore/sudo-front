import { z } from 'zod'

export const responseModes = [
  'numeric', 'math_expression', 'single_choice', 'multiple_choice', 'fill_blanks',
  'matching', 'ordering', 'table', 'interactive_diagram', 'written_work',
] as const
export type ResponseMode = typeof responseModes[number]
export type ExpectedDataType =
  | 'real' | 'integer' | 'decimal' | 'fraction' | 'complex' | 'algebraic_expression'
  | 'text' | 'choice' | 'choice_set' | 'ordered_list' | 'table_data' | 'diagram_data'
export type EvaluationMethod = 'auto' | 'criteria' | 'manual' | 'mixed'
export type ScoreKind = 'standard' | 'diagnostic' | 'bonus'

export interface ExpectedAnswerDraft {
  value: Record<string, unknown>
  variants: Array<string | number>
}

export interface CriterionDraft { label: string; points: string; guidance: string }

export interface QuestionDraft {
  id?: number
  logical_id?: string
  client_key?: string
  kind: 'question'
  label: string
  prompt: { markdown: string; document: Record<string, unknown> }
  response: { mode: ResponseMode; expected_data_type: ExpectedDataType }
  scoring: { kind: ScoreKind; points: string }
  evaluation: {
    method: EvaluationMethod
    rules: {
      tolerance?: string
      tolerance_mode?: 'absolute' | 'relative'
      unit_policy?: 'exact' | 'convertible' | 'ignore'
      partial_credit?: boolean
      wrong_choice_penalty?: string
      order_matters?: boolean
    }
    answers: ExpectedAnswerDraft[]
    criteria: CriterionDraft[]
    auto_check?: boolean
  }
  feedback_policy: 'inherit' | 'after_submission' | 'teacher_only'
  content: { config: Record<string, unknown>; hints: Array<{ text: string }> }
  correction: { markdown: string; document: Record<string, unknown>; pedagogical_tip: string }
}

export interface PartNode {
  id?: number
  logical_id?: string
  client_key?: string
  kind: 'part'
  title: string
  context: { markdown: string; document: Record<string, unknown> }
  children: ExerciseNode[]
}
export type ExerciseNode = PartNode | QuestionDraft

const jsonObject = z.record(z.string(), z.unknown())
const expectedDataByMode: Record<ResponseMode, ExpectedDataType[]> = {
  numeric: ['real', 'integer', 'decimal', 'fraction', 'complex'],
  math_expression: ['fraction', 'complex', 'algebraic_expression'],
  single_choice: ['choice'], multiple_choice: ['choice_set'], fill_blanks: ['text'],
  matching: ['table_data'], ordering: ['ordered_list'], table: ['table_data'],
  interactive_diagram: ['diagram_data'], written_work: ['text'],
}

const responseSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('numeric'), expected_data_type: z.enum(['real', 'integer', 'decimal', 'fraction', 'complex']) }),
  z.object({ mode: z.literal('math_expression'), expected_data_type: z.enum(['fraction', 'complex', 'algebraic_expression']) }),
  z.object({ mode: z.literal('single_choice'), expected_data_type: z.literal('choice') }),
  z.object({ mode: z.literal('multiple_choice'), expected_data_type: z.literal('choice_set') }),
  z.object({ mode: z.literal('fill_blanks'), expected_data_type: z.literal('text') }),
  z.object({ mode: z.literal('matching'), expected_data_type: z.literal('table_data') }),
  z.object({ mode: z.literal('ordering'), expected_data_type: z.literal('ordered_list') }),
  z.object({ mode: z.literal('table'), expected_data_type: z.literal('table_data') }),
  z.object({ mode: z.literal('interactive_diagram'), expected_data_type: z.literal('diagram_data') }),
  z.object({ mode: z.literal('written_work'), expected_data_type: z.literal('text') }),
])

const answerSchema = z.object({ value: jsonObject, variants: z.array(z.union([z.string(), z.number()])).max(30) })
const criterionSchema = z.object({ label: z.string().max(240), points: z.string(), guidance: z.string().max(4000) })
const questionSchema = z.object({
  id: z.number().int().positive().optional(), logical_id: z.string().uuid().optional(),
  client_key: z.string().min(1).max(100).optional(), kind: z.literal('question'),
  label: z.string().max(80), prompt: z.object({ markdown: z.string().max(20000), document: jsonObject }),
  response: responseSchema,
  scoring: z.object({ kind: z.enum(['standard', 'diagnostic', 'bonus']), points: z.string() }),
  evaluation: z.object({
    method: z.enum(['auto', 'criteria', 'manual', 'mixed']),
    rules: z.object({ tolerance: z.string().optional(), tolerance_mode: z.enum(['absolute', 'relative']).optional(), unit_policy: z.enum(['exact', 'convertible', 'ignore']).optional(), partial_credit: z.boolean().optional(), wrong_choice_penalty: z.string().optional(), order_matters: z.boolean().optional() }),
    answers: z.array(answerSchema).max(20), criteria: z.array(criterionSchema).max(30), auto_check: z.boolean().optional(),
  }),
  feedback_policy: z.enum(['inherit', 'after_submission', 'teacher_only']),
  content: z.object({ config: jsonObject, hints: z.array(z.object({ text: z.string().max(4000) })).max(20) }),
  correction: z.object({ markdown: z.string().max(20000), document: jsonObject, pedagogical_tip: z.string().max(20000) }),
}).superRefine((question, ctx) => {
  const points = Number(question.scoring.points)
  if (!Number.isFinite(points) || points < 0) ctx.addIssue({ code: 'custom', path: ['scoring', 'points'], message: 'Le barème doit être positif ou nul.' })
  if (question.scoring.kind === 'diagnostic' && points !== 0) ctx.addIssue({ code: 'custom', path: ['scoring', 'points'], message: 'Une question diagnostique vaut 0 point.' })
  if (question.scoring.kind === 'bonus' && points <= 0) ctx.addIssue({ code: 'custom', path: ['scoring', 'points'], message: 'Une question bonus doit avoir un barème positif.' })
  if (!expectedDataByMode[question.response.mode].includes(question.response.expected_data_type)) ctx.addIssue({ code: 'custom', path: ['response', 'expected_data_type'], message: 'Mode et donnée attendue incompatibles.' })
  if (question.response.mode === 'written_work' && question.evaluation.method === 'auto') ctx.addIssue({ code: 'custom', path: ['evaluation', 'method'], message: 'Une réponse rédigée ne peut pas être notée automatiquement.' })
  const criteriaTotal = question.evaluation.criteria.reduce((sum, criterion) => sum + decimalCents(criterion.points), 0)
  const criteriaRequired = question.evaluation.method === 'criteria' || question.evaluation.method === 'mixed' || (question.evaluation.method === 'manual' && question.evaluation.criteria.length > 0)
  if ((question.evaluation.method === 'criteria' || question.evaluation.method === 'mixed') && question.evaluation.criteria.length === 0) ctx.addIssue({ code: 'custom', path: ['evaluation', 'criteria'], message: 'Ajoute au moins un critère.' })
  if (criteriaRequired && question.evaluation.criteria.length > 0 && criteriaTotal !== decimalCents(question.scoring.points)) ctx.addIssue({ code: 'custom', path: ['evaluation', 'criteria'], message: 'La somme des critères doit égaler le barème.' })
  if (question.evaluation.rules.tolerance_mode === 'relative' && question.response.mode !== 'numeric') ctx.addIssue({ code: 'custom', path: ['evaluation', 'rules', 'tolerance_mode'], message: 'La tolérance relative ne s’applique qu’aux réponses numériques.' })
})

export const partNodeSchema: z.ZodType<PartNode> = z.object({
  id: z.number().int().positive().optional(), logical_id: z.string().uuid().optional(),
  client_key: z.string().min(1).max(100).optional(), kind: z.literal('part'),
  title: z.string().max(80), context: z.object({ markdown: z.string().max(20000), document: jsonObject }),
  children: z.array(z.lazy(() => exerciseNodeSchema)).max(100),
}).strict()
export const questionNodeSchema: z.ZodType<QuestionDraft> = questionSchema
export const exerciseNodeSchema = z.lazy(() => z.union([partNodeSchema, questionNodeSchema])) as z.ZodType<ExerciseNode>
export const questionDraftSchema = questionSchema

export function defaultDataType(mode: ResponseMode): ExpectedDataType { return expectedDataByMode[mode][0] }

export function questionTypeForMode(mode: ResponseMode, dataType: ExpectedDataType) {
  const mapping: Partial<Record<ResponseMode, Partial<Record<ExpectedDataType, string>>>> = {
    numeric: { real: 'numeric', integer: 'numeric', decimal: 'decimal', fraction: 'fraction', complex: 'complex_algebraic' },
    math_expression: { fraction: 'fraction', complex: 'complex_algebraic', algebraic_expression: 'algebraic_expr' },
    single_choice: { choice: 'mcq_single' }, multiple_choice: { choice_set: 'mcq_multiple' },
    fill_blanks: { text: 'fill_blanks' }, matching: { table_data: 'matching' }, ordering: { ordered_list: 'ordering' },
    table: { table_data: 'editable_table' }, interactive_diagram: { diagram_data: 'diagram_labeling' },
    written_work: { text: 'open_demonstration' },
  }
  return mapping[mode]?.[dataType] || 'open_demonstration'
}

export function decimalCents(value: string | number) {
  const text = String(value).trim()
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(text)) return 0
  const [whole, fraction = ''] = text.split('.')
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
}
