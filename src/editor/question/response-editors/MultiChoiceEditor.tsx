import type { QuestionDraft } from '../types'

export function MultiChoiceEditor({ value, onChange }: { value: QuestionDraft; onChange: (next: QuestionDraft) => void }) {
  const choices = Array.isArray(value.content.config.choices) ? value.content.config.choices.map(String) : ['', '']
  const multiple = value.response.mode === 'multiple_choice'
  const first = value.evaluation.answers[0] || { value: multiple ? { values: [] } : {}, variants: [] }
  const selected = multiple
    ? (Array.isArray(first.value.values) ? first.value.values.map(String) : [])
    : (first.value.value === undefined ? [] : [String(first.value.value)])
  function updateChoices(next: string[]) { onChange({ ...value, content: { ...value.content, config: { ...value.content.config, choices: next } } }) }
  function toggleChoice(choice: string) {
    const nextSelected = selected.includes(choice) ? selected.filter((item) => item !== choice) : multiple ? [...selected, choice] : [choice]
    onChange({ ...value, evaluation: { ...value.evaluation, answers: [{ value: multiple ? { values: nextSelected } : { value: nextSelected[0] }, variants: [] }, ...value.evaluation.answers.slice(1)] } })
  }
  function importChoices(raw: string) {
    const next = [...new Set(raw.split(/\r?\n/).map((item) => item.trim()).filter(Boolean))]
    updateChoices(next.length >= 2 ? next : ['', ''])
  }
  return <section className="qv2-response-editor" aria-label="Options et réponses du QCM">
    <label className="qv2-inline-field"><span>Importer les options · une par ligne</span><textarea rows={3} value={choices.join('\n')} onChange={(event) => importChoices(event.target.value)} placeholder={'Proposition A\nProposition B'} /></label>
    <div className="qv2-choice-cards" role={multiple ? 'group' : 'radiogroup'} aria-label="Options proposées">
      {choices.map((choice, index) => <div className="qv2-choice-card" key={`${index}-${choice}`}>
        <input aria-label={`Option ${index + 1}`} value={choice} onChange={(event) => updateChoices(choices.map((item, itemIndex) => itemIndex === index ? event.target.value : item))} />
        <label><input type={multiple ? 'checkbox' : 'radio'} name={`qv2-answer-${value.client_key || value.id || value.label}`} checked={selected.includes(choice) && Boolean(choice)} onChange={() => toggleChoice(choice)} /><span>Réponse attendue</span></label>
        <button type="button" className="qv2-delete-choice" aria-label={`Retirer l’option ${index + 1}`} disabled={choices.length <= 2} onClick={() => updateChoices(choices.filter((_item, itemIndex) => itemIndex !== index))}>×</button>
      </div>)}
      <button type="button" className="qv2-add-choice" onClick={() => updateChoices([...choices, ''])}>＋ Ajouter une option</button>
    </div>
    {multiple && <label className="qv2-inline-field"><span>Notation</span><select value={value.evaluation.rules.partial_credit ? 'partial' : 'all'} onChange={(event) => onChange({ ...value, evaluation: { ...value.evaluation, rules: { ...value.evaluation.rules, partial_credit: event.target.value === 'partial' } } })}><option value="all">Tout ou rien</option><option value="partial">Crédit partiel</option></select></label>}
    {multiple && value.evaluation.rules.partial_credit && <label className="qv2-inline-field"><span>Pénalité par option incorrecte</span><input type="number" min="0" step="0.01" value={value.evaluation.rules.wrong_choice_penalty || '0'} onChange={(event) => onChange({ ...value, evaluation: { ...value.evaluation, rules: { ...value.evaluation.rules, wrong_choice_penalty: event.target.value } } })} /></label>}
  </section>
}
