import type { ReactNode } from 'react'
import { EvaluationPanel } from './EvaluationPanel'
import { ModeSelector } from './ModeSelector'
import { ScoringBar } from './ScoringBar'
import { EssayResponseEditor } from './response-editors/EssayResponseEditor'
import { MultiChoiceEditor } from './response-editors/MultiChoiceEditor'
import { NumericResponseEditor } from './response-editors/NumericResponseEditor'
import type { QuestionDraft } from './types'
import './question-editor.css'

export function QuestionEditorPanel({ value, onChange, prompt, correction }: {
  value: QuestionDraft
  onChange: (next: QuestionDraft) => void
  prompt: ReactNode
  correction: ReactNode
}) {
  let responseEditor: ReactNode = null
  if (value.response.mode === 'numeric') responseEditor = <NumericResponseEditor value={value} onChange={onChange} />
  else if (value.response.mode === 'single_choice' || value.response.mode === 'multiple_choice') responseEditor = <MultiChoiceEditor value={value} onChange={onChange} />
  else if (value.response.mode === 'written_work') responseEditor = <EssayResponseEditor value={value} />

  return <div className="qv2-question-editor">
    <label className="qv2-inline-field">
      <span>Libellé de la question</span>
      <input
        maxLength={80}
        value={value.label}
        onChange={(event) => onChange({ ...value, label: event.target.value })}
        placeholder="a), b), Question 1…"
      />
      <small className="qv2-hint">Ce libellé apparaît dans l’arborescence à gauche.</small>
    </label>
    <ModeSelector value={value} onChange={onChange} />
    <ScoringBar value={value} onChange={onChange} />
    <section className="qv2-prompt-region"><h3>Énoncé de la question</h3>{prompt}</section>
    {responseEditor && <div className="qv2-response-region">{responseEditor}</div>}
    {correction}
    <EvaluationPanel value={value} onChange={onChange} />
  </div>
}
