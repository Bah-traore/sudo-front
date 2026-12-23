import { getJSON, postJSON } from './client'
import type { ExerciseEditorData } from '../features/exercises/types/exercise'

const EXERCISE_URL = '/superadmin/apprentissage/api/exercices/'

export function getExercise(exerciseId: string, curriculumId: string) {
  const params = new URLSearchParams({ curriculum_id: curriculumId })
  return getJSON<ExerciseEditorData>(`${EXERCISE_URL}${encodeURIComponent(exerciseId)}/?${params}`)
}

export function saveExercise(exercise: ExerciseEditorData, curriculumId: string) {
  const params = new URLSearchParams({ curriculum_id: curriculumId })
  return postJSON<{ success: boolean; exercise: ExerciseEditorData; error?: string }>(
    `${EXERCISE_URL}${encodeURIComponent(exercise.id)}/?${params}`,
    exercise,
  )
}
