import { useEffect, useState } from 'react'
import { getExerciseLessonChoices, saveExerciseLesson } from '../api/lessons.api'
import type { ExerciseLessonChoice } from '../api/lessons.api'

function choiceKey(choice: ExerciseLessonChoice) {
  return `${choice.lesson_id}:${choice.curriculum_subject_id}`
}

export function ExercisePlacementDialog({ exerciseId, onClose, onSaved }: {
  exerciseId: number
  onClose: () => void
  onSaved: (message: string, kind?: 'success' | 'error') => void
}) {
  const [exerciseName, setExerciseName] = useState('')
  const [query, setQuery] = useState('')
  const [choices, setChoices] = useState<ExerciseLessonChoice[]>([])
  const [selected, setSelected] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(() => {
      setLoading(true)
      getExerciseLessonChoices(exerciseId, query).then((response) => {
        if (!active) return
        setExerciseName(response.exercise.name)
        setChoices(response.choices)
        setSelected((current) => response.choices.some((choice) => choiceKey(choice) === current)
          ? current
          : choiceKey(response.choices.find((choice) => choice.current) || response.choices[0] || { lesson_id: 0, curriculum_subject_id: 0 }))
        setError('')
      }).catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Les leçons disponibles ne peuvent pas être chargées.')
      }).finally(() => { if (active) setLoading(false) })
    }, query ? 180 : 0)
    return () => { active = false; window.clearTimeout(timer) }
  }, [exerciseId, query])

  async function submit() {
    const [lessonId, curriculumSubjectId] = selected.split(':').map(Number)
    if (!lessonId || !curriculumSubjectId || saving) {
      setError('Choisissez une leçon et un programme.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const result = await saveExerciseLesson(exerciseId, lessonId, curriculumSubjectId)
      onSaved(result.message)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Le rattachement de l’exercice a échoué.')
    } finally {
      setSaving(false)
    }
  }

  return <div className="admin-list-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose() }}>
    <section className="admin-list-dialog exercise-placement-dialog" role="dialog" aria-modal="true" aria-labelledby="exercise-placement-title">
      <button className="admin-list-dialog-close" type="button" onClick={onClose} disabled={saving} aria-label="Fermer">×</button>
      <span className="admin-list-eyebrow">PROGRAMMES PÉDAGOGIQUES</span>
      <h2 id="exercise-placement-title">Rattacher l’exercice à une leçon</h2>
      <p>{exerciseName || 'Chargement de l’exercice…'}</p>
      <label className="exercise-placement-search">Rechercher une leçon<input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Titre de la leçon" /></label>
      {error && <div className="admin-model-form-error" role="alert">{error}</div>}
      {loading ? <div role="status">Recherche des leçons…</div> : choices.length ? <label className="exercise-placement-select">Leçon et programme<select value={selected} onChange={(event) => setSelected(event.target.value)}>{choices.map((choice) => <option value={choiceKey(choice)} key={choiceKey(choice)}>{choice.label}{choice.current ? ' · rattachement actuel' : ''}</option>)}</select></label> : <p>Aucune leçon placée dans un programme actif ne correspond à cette matière.</p>}
      <footer className="admin-model-form-actions"><button className="admin-list-button is-secondary" type="button" onClick={onClose} disabled={saving}>Annuler</button><button className="admin-list-button is-primary" type="button" onClick={() => void submit()} disabled={saving || loading || choices.length === 0}>{saving ? 'Enregistrement…' : 'Enregistrer le rattachement'}</button></footer>
    </section>
  </div>
}
