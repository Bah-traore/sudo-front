import { deleteJSON, getJSON, postForm } from './client'
import type {
  ContentNode,
  ContentSearchPage,
  ContentTreePage,
  Curriculum,
  SubjectChoice,
} from '../features/lessons/types/learning'

const CONTENT_URL = '/superadmin/apprentissage/api/contenus/'
const RETURN_PATH = import.meta.env.VITE_ADMIN_RETURN_PATH || '/'

export interface LessonPlacementObjective {
  id: number
  label: string
}

export interface LessonPlacementChapter {
  id: number
  label: string
  objectives: LessonPlacementObjective[]
}

export interface LessonPlacementChoice {
  id: number
  curriculum_label: string
  subject_label: string
  chapters: LessonPlacementChapter[]
}

export interface LessonPlacement {
  id: number
  curriculum_subject_id: number
  curriculum_label: string
  chapter_id: number
  objective_id: number
  label: string
  order: number
}

export interface LessonPlacementData {
  lesson: { id: number; title: string }
  placements: LessonPlacement[]
  curriculum_subjects: LessonPlacementChoice[]
}

function lessonPlacementsUrl(lessonId: number) {
  return `/superadmin/apprentissage/api/lecons/${lessonId}/placements/`
}

export function getLessonPlacements(lessonId: number) {
  return getJSON<LessonPlacementData>(lessonPlacementsUrl(lessonId))
}

export function saveLessonPlacement(lessonId: number, values: {
  placement_id?: number
  curriculum_subject_id: number
  chapter_id: number
  objective_id: number
}) {
  const formData: Record<string, string> = {
    curriculum_subject_id: String(values.curriculum_subject_id),
    chapter_id: String(values.chapter_id),
    objective_id: String(values.objective_id),
  }
  if (values.placement_id !== undefined) {
    formData.placement_id = String(values.placement_id)
  }
  return postForm<{ success: boolean; id: number; message: string }>(
    lessonPlacementsUrl(lessonId),
    formData,
  )
}

export function deleteLessonPlacement(lessonId: number, placementId: number) {
  return deleteJSON<{ success: boolean; id: number }>(`${lessonPlacementsUrl(lessonId)}?placement_id=${placementId}`)
}

export interface ExerciseLessonChoice {
  lesson_id: number
  curriculum_subject_id: number
  label: string
  current: boolean
}

export function getExerciseLessonChoices(exerciseId: number, query = '') {
  const params = new URLSearchParams()
  if (query.trim()) params.set('q', query.trim())
  return getJSON<{ exercise: { id: number; name: string }; current_lesson_id: number | null; choices: ExerciseLessonChoice[] }>(
    `/superadmin/apprentissage/api/exercices/${exerciseId}/placement/${params.size ? `?${params}` : ''}`,
  )
}

export function saveExerciseLesson(exerciseId: number, lessonId: number, curriculumSubjectId: number) {
  return postForm<{ success: boolean; message: string; lesson_id: number }>(
    `/superadmin/apprentissage/api/exercices/${exerciseId}/placement/`,
    { lesson_id: String(lessonId), curriculum_subject_id: String(curriculumSubjectId) },
  )
}

export function getContentChildren(
  curriculumId: number,
  nodeType = 'root',
  nodeId = '',
  page = 1,
) {
  const params = new URLSearchParams({
    curriculum_id: String(curriculumId),
    node_type: nodeType,
    page: String(page),
    next: RETURN_PATH,
  })
  if (nodeId) params.set('node_id', nodeId)
  return getJSON<ContentTreePage>(CONTENT_URL + 'children/?' + params.toString())
}

export function getContentPath(curriculumId: number, nodeType: string, nodeId: string) {
  const params = new URLSearchParams({
    curriculum_id: String(curriculumId),
    node_type: nodeType,
    node_id: nodeId,
    next: RETURN_PATH,
  })
  return getJSON<{ curriculum: Curriculum; path: Array<{ id: string; type: string; type_label: string; label: string }>; nodes: ContentNode[] }>(
    CONTENT_URL + 'path/?' + params.toString(),
  )
}

export function searchContent(curriculumId: number, query: string, page = 1) {
  const params = new URLSearchParams({
    curriculum_id: String(curriculumId),
    q: query,
    page: String(page),
    next: RETURN_PATH,
  })
  return getJSON<ContentSearchPage>(CONTENT_URL + 'search/?' + params.toString())
}

export function changeContentStatus(
  curriculumId: number,
  node: ContentNode,
  value: boolean,
) {
  return postForm<{ success: boolean; status: string }>(
    CONTENT_URL + 'mutate/',
    {
      curriculum_id: String(curriculumId),
      action: 'status',
      node_type: node.type,
      node_id: node.id,
      value: value ? '1' : '0',
    },
  )
}

export function publishLesson(lessonId: string) {
  return postForm<{ success: boolean; message: string }>(
    `/superadmin/apprentissage/lecons/${encodeURIComponent(lessonId)}/publier/`,
    { next: window.location.pathname },
    { 'X-Requested-With': 'XMLHttpRequest' },
  )
}

export function addContent(
  curriculumId: number,
  node: ContentNode,
  name = '',
) {
  return postForm<{ success: boolean; created: ContentNode; error?: string }>(
    CONTENT_URL + 'mutate/',
    {
      curriculum_id: String(curriculumId),
      action: 'add',
      node_type: node.type,
      node_id: node.id,
      create_type: node.add_action?.kind || '',
      nom: name,
    },
  )
}

export function updateContent(
  curriculumId: number,
  node: ContentNode,
  name: string,
  description: string,
) {
  return postForm<{ success: boolean; label: string; description: string; error?: string }>(
    CONTENT_URL + 'mutate/',
    {
      curriculum_id: String(curriculumId),
      action: 'update',
      node_type: node.type,
      node_id: node.id,
      nom: name,
      description,
    },
  )
}

export function reorderContent(curriculumId: number, node: ContentNode, direction: 'up' | 'down') {
  return postForm<{ success: boolean; id: string; direction: string; error?: string }>(
    CONTENT_URL + 'mutate/',
    {
      curriculum_id: String(curriculumId),
      action: 'reorder',
      node_type: node.type,
      node_id: node.id,
      direction,
    },
  )
}

export function getAvailableSubjects(curriculumId: number) {
  const params = new URLSearchParams({ curriculum_id: String(curriculumId) })
  return getJSON<{ results: SubjectChoice[] }>(CONTENT_URL + 'subjects/?' + params.toString())
}

export function attachSubject(curriculumId: number, subjectId: number) {
  return postForm<{ success: boolean; already_attached: boolean; created: ContentNode; error?: string }>(
    CONTENT_URL + 'mutate/',
    {
      curriculum_id: String(curriculumId),
      action: 'attach_subject',
      subject_id: String(subjectId),
    },
  )
}
