import { getJSON, postMultipart } from './client'

export interface NationalSystemOption {
  id: number
  country_id: string
  country_name: string
  code: string
  nom: string
  actif: boolean
}

export interface NationalSeriesOption {
  id: number
  code: string
  nom: string
}
export interface NationalClassOption {
  id: number
  cycle_id: number
  code: string
  niveau: number
  nom: string
  description: string
  ordre: number
  actif: boolean
  series: NationalSeriesOption[]
}

export interface NationalSeries extends NationalSeriesOption {
  cycle_id: number
  description: string
  ordre: number
  actif: boolean
  classes: Array<{ id: number; nom: string }>
  subjects: Array<{
    id: number
    subject_id: number
    code: string
    nom: string
    obligatoire: boolean
    ordre: number
  }>
}

export interface NationalCycle {
  id: number
  systeme_educatif_id: number | null
  code: string
  nom: string
  description: string
  ordre: number
  actif: boolean
  classes: NationalClassOption[]
  series: NationalSeries[]
}

export interface OfficialProgram {
  id: number
  systeme_educatif_id: number
  code: string
  nom: string
  description: string
  ordre: number
  publie: boolean
  version: string
  annee_debut: number | null
  annee_fin: number | null
  langue_principale: string
  statut: string
}

export interface CanonicalSubject {
  id: number
  code: string
  nom: string
  description: string
  actif: boolean
}

export interface SeriesSubject {
  id: number
  series_id: number
  series_nom: string
  cycle_nom: string
  subject_id: number
  subject_nom: string
  obligatoire: boolean
  ordre: number
}

export interface CurriculumSubject {
  id: number
  subject_id: number
  subject_nom: string
  obligatoire: boolean
  actif: boolean
  ordre: number
}

export interface NationalCurriculum {
  id: number
  programme_id: number | null
  programme_nom: string
  programme_version: string
  school_class_id: number
  school_class_nom: string
  cycle_nom: string
  series_id: number | null
  series_nom: string
  code: string
  statut: string
  valide_depuis: number | null
  valide_jusqua: number | null
  source_reference: string
  subjects: CurriculumSubject[]
}

export interface NationalReferenceState {
  countries: Array<{ id: string; nom: string }>
  systems: NationalSystemOption[]
  selected_system_id: number | null
  cycles: NationalCycle[]
  official_programs: OfficialProgram[]
  subjects: CanonicalSubject[]
  series_subjects: SeriesSubject[]
  curriculums: NationalCurriculum[]
  contributors: Array<{ id: number; name: string; detail: string; active: boolean; contribution_count: number }>
  contributions: Array<{ id: number; name: string; curriculum_id: number; curriculum: string; role: string; active: boolean }>
  premium_offers: Array<{ id: number; name: string; detail: string; price: string; currency: string; duration: string; active: boolean; published: boolean }>
  counts: {
    cycles: number
    classes: number
    series: number
    official_programs: number
    subjects: number
    series_subjects: number
    curriculums: number
  }
}

export type NationalReferenceKind =
  | 'cycles_reference'
  | 'classes_reference'
  | 'series_reference'
  | 'classes_series'
  | 'programme'
  | 'matieres_reference'
  | 'series_matieres'
  | 'curriculums'
  | 'curriculum_matieres'

export type NationalReferenceFormValues = Record<string, string | boolean>

const REFERENCE_URL = '/superadmin/apprentissage/api/referentiel-national/'

export function getNationalReferenceState(systemId?: number | null) {
  const params = new URLSearchParams()
  if (systemId) params.set('system_id', String(systemId))
  const query = params.size ? `?${params.toString()}` : ''
  return getJSON<NationalReferenceState>(REFERENCE_URL + query)
}

export function saveNationalReferenceEntry(
  kind: NationalReferenceKind,
  id: number | null,
  values: NationalReferenceFormValues,
) {
  const payload = new FormData()
  Object.entries(values).forEach(([key, value]) => {
    if (typeof value === 'boolean') {
      if (value) payload.set(key, 'on')
    } else {
      payload.set(key, value)
    }
  })
  if ('code' in values) payload.set('code_auto', String(values.code_auto ?? '1'))
  const path = REFERENCE_URL + encodeURIComponent(kind) + (id ? `/${id}/` : '/')
  return postMultipart<{ success: boolean; id: number; kind: string; message: string }>(path, payload)
}
