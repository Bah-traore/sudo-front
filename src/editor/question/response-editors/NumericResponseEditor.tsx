import type { QuestionDraft } from '../types'

export function NumericResponseEditor({ value, onChange }: { value: QuestionDraft; onChange: (next: QuestionDraft) => void }) {
  const first = value.evaluation.answers[0] || { value: {}, variants: [] }
  const variants = first.variants.map(String)
  const rules = value.evaluation.rules
  function updateAnswer(nextValue: Record<string, unknown>, nextVariants = first.variants) {
    onChange({ ...value, evaluation: { ...value.evaluation, answers: [{ value: nextValue, variants: nextVariants }, ...value.evaluation.answers.slice(1)] } })
  }
  return <section className="qv2-response-editor" aria-label="Réponse numérique attendue">
    <label className="qv2-inline-field"><span>Valeur cible</span><input inputMode="decimal" value={String(first.value.value ?? '')} onChange={(event) => updateAnswer({ ...first.value, value: event.target.value })} placeholder="Ex. 3,14" /></label>
    <label className="qv2-inline-field"><span>Unité (facultative)</span><input value={String(first.value.unit ?? '')} onChange={(event) => updateAnswer({ ...first.value, unit: event.target.value })} placeholder="m, s, kg…" /></label>
    <div className="qv2-tolerance-row">
      <label className="qv2-inline-field"><span>Tolérance</span><input inputMode="decimal" value={rules.tolerance || '0'} onChange={(event) => onChange({ ...value, evaluation: { ...value.evaluation, rules: { ...rules, tolerance: event.target.value } } })} /></label>
      <label className="qv2-inline-field"><span>Interprétation</span><select value={rules.tolerance_mode || 'absolute'} onChange={(event) => onChange({ ...value, evaluation: { ...value.evaluation, rules: { ...rules, tolerance_mode: event.target.value as 'absolute' | 'relative' } } })}><option value="absolute">Absolue</option><option value="relative">Relative · %</option></select></label>
      <label className="qv2-inline-field"><span>Unité</span><select value={rules.unit_policy || 'exact'} onChange={(event) => onChange({ ...value, evaluation: { ...value.evaluation, rules: { ...rules, unit_policy: event.target.value as 'exact' | 'convertible' | 'ignore' } } })}><option value="exact">Identique</option><option value="convertible">Conversion autorisée</option><option value="ignore">Ignorée</option></select></label>
    </div>
    <label className="qv2-inline-field"><span>Variantes acceptées · une par ligne</span><textarea rows={2} value={variants.join('\n')} onChange={(event) => updateAnswer(first.value, event.target.value.split('\n').map((item) => item.trim()).filter(Boolean))} placeholder={'3.14\n22/7'} /></label>
    <div className="qv2-variant-chips" aria-label="Variantes configurées">{variants.map((variant, index) => <span className="qv2-chip" key={`${variant}-${index}`}>{variant}</span>)}</div>
  </section>
}
