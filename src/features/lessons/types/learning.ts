export interface Curriculum {
  id: number
  label: string
  code: string
  status: string
  status_value: string
  school_class: string
  series: string
  programme: string
  system: string
  country: string
  subject_count: number
  lesson_count: number
  published_lesson_count: number
  exercise_count: number
  published_exercise_count: number
}

export interface CurriculumPage {
  results: Curriculum[]
  page: number
  has_more: boolean
  total: number
}

export type ContentNodeType =
  | 'subject'
  | 'domaine'
  | 'chapitre'
  | 'competence'
  | 'objectif'
  | 'lecon'
  | 'exercice'

export interface AddAction {
  kind: string
  label: string
  placeholder?: string
  url?: string
  curriculum_id?: number
  curriculum_subject_id?: number
  objectif_id?: number
}

export interface ContentNode {
  id: string
  type: ContentNodeType
  type_label: string
  label: string
  context: string
  description: string
  status: {
    kind: 'actif' | 'publie'
    value: boolean
    label: string
  }
  children_count: number
  has_children: boolean
  add_action: AddAction | null
  children?: ContentNode[]
  children_page?: number
  children_has_more?: boolean
}

export interface ContentTreePage {
  results: ContentNode[]
  parent: ContentNode | null
  page: number
  pages?: number
  has_more: boolean
  total: number
  curriculum?: {
    id: number
    label: string
    programme: string
  }
}

export interface SubjectChoice {
  id: number
  code: string
  nom: string
}

export interface ContentSearchHit extends ContentNode {
  path: Array<{
    id?: string
    type?: string
    label: string
  }>
}

export interface ContentSearchPage {
  results: ContentSearchHit[]
  page: number
  has_more: boolean
  total: number
}
