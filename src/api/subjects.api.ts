import { getJSON } from './client'
import type { Curriculum, CurriculumPage } from '../features/lessons/types/learning'

const CURRICULUMS_URL = '/superadmin/apprentissage/api/curriculums/'

export function getCurriculums(query = '', page = 1) {
  const params = new URLSearchParams({ page: String(page) })
  if (query.trim()) params.set('q', query.trim())
  return getJSON<CurriculumPage>(CURRICULUMS_URL + '?' + params.toString())
}

export function getCurriculum(curriculumId: number) {
  return getJSON<Curriculum>(`${CURRICULUMS_URL}${curriculumId}/`)
}
