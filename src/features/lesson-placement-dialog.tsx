import { useEffect, useMemo, useState } from 'react'
import { deleteLessonPlacement, getLessonPlacements, saveLessonPlacement } from '../api/lessons.api'
import type { LessonPlacement, LessonPlacementChoice } from '../api/lessons.api'

export function LessonPlacementDialog({ lessonId, onClose, onSaved }: {
  lessonId: number
  onClose: () => void
  onSaved: (message: string, kind?: 'success' | 'error') => void
}) {
  const [data, setData] = useState<Awaited<ReturnType<typeof getLessonPlacements>> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [placementId, setPlacementId] = useState<number | null>(null)
  const [curriculumSubjectId, setCurriculumSubjectId] = useState('')
  const [chapterId, setChapterId] = useState('')
  const [objectiveId, setObjectiveId] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    getLessonPlacements(lessonId).then((response) => {
      if (active) setData(response)
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Les rattachements ne peuvent pas être chargés.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [lessonId])

  const currentChoice = useMemo(
    () => data?.curriculum_subjects.find((item) => String(item.id) === curriculumSubjectId),
    [data?.curriculum_subjects, curriculumSubjectId],
  )
  const chapters = currentChoice?.chapters || []
  const currentChapter = chapters.find((item) => String(item.id) === chapterId)
  const objectives = currentChapter?.objectives || []

  function choosePlacement(placement: LessonPlacement) {
    setPlacementId(placement.id)
    setCurriculumSubjectId(String(placement.curriculum_subject_id))
    setChapterId(String(placement.chapter_id))
    setObjectiveId(String(placement.objective_id))
    setError('')
  }

  function startNew() {
    const firstChoice = data?.curriculum_subjects[0]
    const firstChapter = firstChoice?.chapters[0]
    setPlacementId(null)
    setCurriculumSubjectId(firstChoice ? String(firstChoice.id) : '')
    setChapterId(firstChapter ? String(firstChapter.id) : '')
    setObjectiveId(firstChapter?.objectives[0] ? String(firstChapter.objectives[0].id) : '')
    setError('')
  }

  async function save() {
    if (!currentChoice || !chapterId || !objectiveId || saving) {
      setError('Choisissez un programme, un chapitre et un objectif.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const result = await saveLessonPlacement(lessonId, {
        placement_id: placementId || undefined,
        curriculum_subject_id: currentChoice.id,
        chapter_id: Number(chapterId),
        objective_id: Number(objectiveId),
      })
      onSaved(result.message)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Le rattachement n’a pas pu être enregistré.')
    } finally {
      setSaving(false)
    }
  }

  async function remove(placement: LessonPlacement) {
    if (!window.confirm(`Retirer « ${placement.label} » de ce programme ? La leçon elle-même sera conservée.`)) return
    setSaving(true)
    setError('')
    try {
      await deleteLessonPlacement(lessonId, placement.id)
      onSaved('Le rattachement a été retiré. La leçon est conservée.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Le rattachement n’a pas pu être retiré.')
    } finally {
      setSaving(false)
    }
  }

  const formOpen = placementId !== null || curriculumSubjectId !== ''
  return <div className="admin-list-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose() }}>
    <section className="admin-list-dialog lesson-placement-dialog" role="dialog" aria-modal="true" aria-labelledby="lesson-placement-title">
      <button className="admin-list-dialog-close" type="button" onClick={onClose} disabled={saving} aria-label="Fermer">×</button>
      <span className="admin-list-eyebrow">PROGRAMMES PÉDAGOGIQUES</span>
      <h2 id="lesson-placement-title">Rattachements de la leçon</h2>
      <p>{data?.lesson.title || 'Chargement de la leçon…'}</p>
      {error && <div className="admin-model-form-error" role="alert">{error}</div>}
      {loading ? <div role="status">Chargement des rattachements…</div> : data && <>
        <div className="lesson-placement-list">
          {data.placements.map((placement) => <div className="lesson-placement-row" key={placement.id}>
            <span>{placement.label}</span>
            <div><button className="admin-list-button is-secondary" type="button" disabled={saving} onClick={() => choosePlacement(placement)}>Modifier</button><button className="admin-list-button is-danger" type="button" disabled={saving} onClick={() => void remove(placement)}>Retirer</button></div>
          </div>)}
          {!data.placements.length && <p>Aucun rattachement enregistré.</p>}
        </div>
        {!formOpen && <button className="admin-list-button is-secondary" type="button" disabled={!data.curriculum_subjects.length || saving} onClick={startNew}>＋ Ajouter un rattachement</button>}
        {formOpen && <div className="lesson-placement-form">
          <h3>{placementId ? 'Modifier le rattachement' : 'Nouveau rattachement'}</h3>
          <label>Programme et matière<select value={curriculumSubjectId} onChange={(event) => {
            const nextChoice = data.curriculum_subjects.find((item) => String(item.id) === event.target.value)
            const nextChapter = nextChoice?.chapters[0]
            setCurriculumSubjectId(event.target.value)
            setChapterId(nextChapter ? String(nextChapter.id) : '')
            setObjectiveId(nextChapter?.objectives[0] ? String(nextChapter.objectives[0].id) : '')
          }}>{data.curriculum_subjects.map((item: LessonPlacementChoice) => <option key={item.id} value={item.id}>{item.curriculum_label} · {item.subject_label}</option>)}</select></label>
          <label>Chapitre<select value={chapterId} onChange={(event) => {
            const nextChapter = chapters.find((item) => String(item.id) === event.target.value)
            setChapterId(event.target.value)
            setObjectiveId(nextChapter?.objectives[0] ? String(nextChapter.objectives[0].id) : '')
          }}>{chapters.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
          <label>Objectif<select value={objectiveId} onChange={(event) => setObjectiveId(event.target.value)}>{objectives.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
          {!data.curriculum_subjects.length && <p>Aucun programme actif ne contient une matière compatible avec cette leçon.</p>}
          <div className="admin-model-form-actions"><button className="admin-list-button is-secondary" type="button" disabled={saving} onClick={() => { setPlacementId(null); setCurriculumSubjectId(''); setChapterId(''); setObjectiveId('') }}>Annuler</button><button className="admin-list-button is-primary" type="button" disabled={saving || !data.curriculum_subjects.length} onClick={() => void save()}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button></div>
        </div>}
      </>}
      <footer className="admin-model-form-actions"><button className="admin-list-button is-secondary" type="button" disabled={saving} onClick={onClose}>Fermer</button></footer>
    </section>
  </div>
}
