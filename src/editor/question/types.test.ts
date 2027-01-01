import { describe, expect, it } from 'vitest'
import { decimalCents, defaultDataType, partNodeSchema, questionDraftSchema, questionTypeForMode } from './types'

const baseQuestion = {
  kind: 'question' as const,
  label: '1.',
  prompt: { markdown: 'Calculer.', document: { schema_version: 1, blocks: [] } },
  response: { mode: 'numeric' as const, expected_data_type: 'real' as const },
  scoring: { kind: 'standard' as const, points: '2' },
  evaluation: { method: 'auto' as const, rules: {}, answers: [{ value: { value: '4' }, variants: ['4.0'] }], criteria: [] },
  feedback_policy: 'teacher_only' as const,
  content: { config: {}, hints: [] },
  correction: { markdown: '', document: { schema_version: 1, blocks: [] }, pedagogical_tip: '' },
}

describe('exercise V2 question editor schema', () => {
  it('derives the initial data type and legacy question type from the response mode', () => {
    expect(defaultDataType('multiple_choice')).toBe('choice_set')
    expect(questionTypeForMode('numeric', 'decimal')).toBe('decimal')
  })

  it('keeps diagnostic and bonus scoring mutually exclusive', () => {
    expect(questionDraftSchema.safeParse({ ...baseQuestion, scoring: { kind: 'diagnostic', points: '0' } }).success).toBe(true)
    expect(questionDraftSchema.safeParse({ ...baseQuestion, scoring: { kind: 'bonus', points: '2' } }).success).toBe(true)
    expect(questionDraftSchema.safeParse({ ...baseQuestion, scoring: { kind: 'diagnostic', points: '2' } }).success).toBe(false)
  })

  it('rejects an automatic exact-answer mode for a written response', () => {
    const result = questionDraftSchema.safeParse({ ...baseQuestion, response: { mode: 'written_work', expected_data_type: 'text' } })
    expect(result.success).toBe(false)
  })

  it('rejects every evaluation field on a part, including an empty points field', () => {
    const part = { kind: 'part', title: 'Variations', context: { markdown: '', document: {} }, children: [], evaluation: {}, points: 0 }
    expect(partNodeSchema.safeParse(part).success).toBe(false)
  })

  it('sums decimal criterion budgets without floating point rounding', () => {
    expect(decimalCents('0.1') + decimalCents('0.2')).toBe(decimalCents('0.3'))
  })
})
