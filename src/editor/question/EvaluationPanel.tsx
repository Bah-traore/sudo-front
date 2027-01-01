import { decimalCents, type EvaluationMethod, type QuestionDraft } from './types'

const methods: Array<{ value: EvaluationMethod; title: string; description: string }> = [
  { value: 'auto', title: 'Automatique', description: 'Réponse attendue et règles de comparaison.' },
  { value: 'criteria', title: 'Par critères', description: 'Le budget des critères égale le barème.' },
  { value: 'manual', title: 'Manuelle', description: 'Correction rédigée ou critères de notation.' },
  { value: 'mixed', title: 'Automatique + critères', description: 'Vérification automatique, puis revue manuelle si nécessaire.' },
]

export function EvaluationPanel({ value, onChange }: { value: QuestionDraft; onChange: (next: QuestionDraft) => void }) {
  const budget = decimalCents(value.scoring.points)
  const criteriaBudget = value.evaluation.criteria.reduce((total, criterion) => total + decimalCents(criterion.points), 0)
  const budgetIsExact = budget === criteriaBudget
  const hasCorrectionDocument = Array.isArray(value.correction.document.blocks)
    ? value.correction.document.blocks.length > 0
    : Boolean(value.correction.document.content)
  const needsCriteria = value.evaluation.method === 'criteria' || value.evaluation.method === 'mixed' || value.evaluation.method === 'manual'
  function setMethod(method: EvaluationMethod) { onChange({ ...value, evaluation: { ...value.evaluation, method, auto_check: method === 'mixed' } }) }
  return <section className="qv2-evaluation" aria-labelledby="qv2-evaluation-heading">
    <div className="qv2-section-heading"><h3 id="qv2-evaluation-heading">Évaluation et correction</h3><span>{value.evaluation.method}</span></div>
    <div className="qv2-method-cards" role="radiogroup" aria-label="Méthode d’évaluation">
      {methods.map((method) => <button key={method.value} type="button" role="radio" aria-checked={value.evaluation.method === method.value} onClick={() => setMethod(method.value)}>
        <strong>{method.title}</strong><small>{method.description}</small>
      </button>)}
    </div>
    <label className="qv2-inline-field"><span>Visibilité de la correction</span><select value={value.feedback_policy} onChange={(event) => onChange({ ...value, feedback_policy: event.target.value as QuestionDraft['feedback_policy'] })}>
      <option value="inherit">Hériter de l’exercice</option><option value="after_submission">Après soumission</option><option value="teacher_only">Enseignant uniquement</option>
    </select></label>
    {needsCriteria && <div className="qv2-criteria-budget">
      <div className="qv2-section-heading"><strong>Repères de notation</strong><span className={budgetIsExact ? 'is-valid' : 'is-invalid'}>{(criteriaBudget / 100).toFixed(2)} / {(budget / 100).toFixed(2)} pt</span></div>
      {value.evaluation.criteria.map((criterion, index) => <div className="qv2-criterion-row" key={index}>
        <label><span className="sr-only">Libellé du critère {index + 1}</span><input value={criterion.label} placeholder={`Critère ${index + 1}`} onChange={(event) => onChange({ ...value, evaluation: { ...value.evaluation, criteria: value.evaluation.criteria.map((item, itemIndex) => itemIndex === index ? { ...item, label: event.target.value } : item) } })} /></label>
        <label><span className="sr-only">Points du critère {index + 1}</span><input type="number" min="0" max="999.99" step="0.01" value={criterion.points} onChange={(event) => onChange({ ...value, evaluation: { ...value.evaluation, criteria: value.evaluation.criteria.map((item, itemIndex) => itemIndex === index ? { ...item, points: event.target.value } : item) } })} /></label>
        <label><span className="sr-only">Repère du critère {index + 1}</span><input value={criterion.guidance} placeholder="Repère de correction" onChange={(event) => onChange({ ...value, evaluation: { ...value.evaluation, criteria: value.evaluation.criteria.map((item, itemIndex) => itemIndex === index ? { ...item, guidance: event.target.value } : item) } })} /></label>
        <button type="button" aria-label={`Supprimer le critère ${index + 1}`} onClick={() => onChange({ ...value, evaluation: { ...value.evaluation, criteria: value.evaluation.criteria.filter((_item, itemIndex) => itemIndex !== index) } })}>×</button>
      </div>)}
      <button type="button" className="qv2-add-choice" onClick={() => onChange({ ...value, evaluation: { ...value.evaluation, criteria: [...value.evaluation.criteria, { label: '', points: '0', guidance: '' }] } })}>＋ Ajouter un critère</button>
      {(value.evaluation.method === 'criteria' || value.evaluation.method === 'mixed') && value.evaluation.criteria.length > 0 && !budgetIsExact && <p role="alert" className="qv2-validation-alert">Le total des critères doit égaler exactement le barème.</p>}
      {value.evaluation.method === 'manual' && value.evaluation.criteria.length === 0 && !value.correction.markdown.trim() && <p className="qv2-hint">Ajoute des critères ou une correction détaillée avant publication.</p>}
    </div>}
    {value.feedback_policy === 'after_submission' && !value.correction.markdown.trim() && !hasCorrectionDocument && <p className="qv2-validation-alert">La correction doit être renseignée avant d’activer l’auto-correction élève et de publier.</p>}
  </section>
}
