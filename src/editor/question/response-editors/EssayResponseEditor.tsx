import type { QuestionDraft } from '../types'

export function EssayResponseEditor({ value }: { value: QuestionDraft }) {
  const hasCorrectionDocument = Array.isArray(value.correction.document.blocks)
    ? value.correction.document.blocks.length > 0
    : Boolean(value.correction.document.content)
  return <section className="qv2-essay-editor" aria-label="Réponse rédigée">
    <p>La réponse est évaluée à partir d’une correction rédigée ou de critères. Aucune réponse exacte n’est attendue pour une démonstration ou un raisonnement.</p>
    {value.evaluation.method === 'auto' && <p className="qv2-validation-alert" role="alert">Choisis une correction par critères ou manuelle pour noter cette réponse rédigée.</p>}
    {value.feedback_policy === 'after_submission' && !value.correction.markdown.trim() && !hasCorrectionDocument && <p className="qv2-validation-alert">L’auto-correction élève exige une correction rédigée avant activation et publication.</p>}
  </section>
}
