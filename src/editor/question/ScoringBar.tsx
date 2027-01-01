import { decimalCents, type QuestionDraft, type ScoreKind } from './types'

const options: Array<{ value: ScoreKind; label: string; note: string }> = [
  { value: 'standard', label: 'Standard', note: 'Compte dans le score de base' },
  { value: 'diagnostic', label: 'Diagnostique', note: '0 point · hors note' },
  { value: 'bonus', label: 'Bonus', note: 'Points affichés séparément' },
]

export function ScoringBar({ value, onChange }: { value: QuestionDraft; onChange: (next: QuestionDraft) => void }) {
  const kind: ScoreKind = value.scoring.kind
  function setKind(nextKind: ScoreKind) {
    onChange({
      ...value,
      scoring: { kind: nextKind, points: nextKind === 'diagnostic' ? '0' : (decimalCents(value.scoring.points) > 0 ? value.scoring.points : '1') },
    })
  }
  return <section className="qv2-scoring" aria-label="Barème">
    <div className="qv2-score-options" role="group" aria-label="Rôle du barème">
      {options.map((option) => <button key={option.value} type="button" aria-pressed={kind === option.value} onClick={() => setKind(option.value)}>
        <strong>{option.label}</strong><small>{option.note}</small>
      </button>)}
    </div>
    {kind !== 'diagnostic' && <label className="qv2-inline-field qv2-points-field">
      <span>{kind === 'bonus' ? 'Points bonus' : 'Points de base'}</span>
      <input type="number" min="0.01" max="999.99" step="0.01" value={value.scoring.points} onChange={(event) => onChange({
        ...value, scoring: { ...value.scoring, points: event.target.value },
      })} />
    </label>}
  </section>
}
