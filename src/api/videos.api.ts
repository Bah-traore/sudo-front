import { deleteJSON, getJSON, patchJSON, patchMultipart, postJSON, postMultipart } from './client'

export type VideoStatus = 'BROUILLON' | 'PUBLIE' | 'ARCHIVE'
export type VideoTargetType = 'lecon' | 'bloc' | 'exercice' | 'quiz' | 'sujet'
export type VideoOwnerType = 'lecon' | 'exercice' | 'question' | 'correction'

export interface VideoRow {
  id: number
  titre: string
  description: string
  chapitre: number
  chapitre_nom: string
  matiere_id: number
  fichier_url: string
  source_url: string
  duree_s: number
  statut: VideoStatus
  nombre_liens: number
  types_liens: VideoTargetType[]
  date_creation: string
  date_modification: string
}

export interface VideoListPayload {
  count: number
  page: number
  page_size: number
  has_more: boolean
  results: VideoRow[]
}

export interface VideoChapterChoice {
  id: number
  nom: string
  domaine_id: number
  domaine_nom: string
  matiere_id: number
  matiere_nom: string
  matiere_publie: boolean
  domaine_publie: boolean
  chapitre_publie: boolean
  hierarchie_publiee: boolean
}

export interface VideoTargetChoice {
  target_type: VideoTargetType
  target_id: string
  document_owner_type?: VideoOwnerType
  document_owner_id?: number
  title: string
  status: 'published' | 'draft'
}

export interface VideoLinkPayload {
  id?: number
  target_type: VideoTargetType
  target_id: string
  document_owner_type?: VideoOwnerType
  document_owner_id?: number
  debut_s: number | null
  fin_s: number | null
  cible_est_brouillon?: boolean
  cible_introuvable?: boolean
  target_label?: string
}

export interface CreateVideoValues {
  titre: string
  description: string
  chapitre: number
  duree_s: number
  statut: VideoStatus
  fichier: File | null
  source_url: string
}

export interface UpdateVideoValues {
  titre?: string
  description?: string
  chapitre?: number
  duree_s?: number
  statut?: VideoStatus
  source_url?: string
  fichier?: File
  supprimer_fichier?: boolean
}

const VIDEO_URL = '/api/superadmin/videos/'

function queryString(values: Record<string, string | number | boolean | undefined>) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && String(value).trim()) params.set(key, String(value))
  }
  return params.size ? `?${params.toString()}` : ''
}

export function getVideos(values: {
  q?: string
  statut?: VideoStatus | ''
  matiere_id?: number | ''
  chapitre_id?: number | ''
  page?: number
  page_size?: number
  sans_source?: boolean
} = {}) {
  return getJSON<VideoListPayload>(VIDEO_URL + queryString({
    ...values,
    page: values.page ?? 1,
    page_size: values.page_size ?? 25,
  }))
}

export function getVideoChapters(search = '') {
  return getJSON<{ count: number; results: VideoChapterChoice[] }>(
    VIDEO_URL + 'structure/' + queryString({ q: search }),
  )
}

export function getVideoTargetChoices(chapterId: number, search = '') {
  return getJSON<{ chapter_id: number; results: VideoTargetChoice[] }>(
    VIDEO_URL + 'cibles/' + queryString({ chapitre_id: chapterId, q: search }),
  )
}

export function createVideo(values: CreateVideoValues) {
  if (values.fichier) {
    const payload = new FormData()
    payload.set('titre', values.titre)
    payload.set('description', values.description)
    payload.set('chapitre', String(values.chapitre))
    payload.set('duree_s', String(values.duree_s))
    payload.set('statut', values.statut)
    payload.set('fichier', values.fichier)
    return postMultipart<VideoRow>(VIDEO_URL, payload)
  }
  return postJSON<VideoRow>(VIDEO_URL, {
    titre: values.titre,
    description: values.description,
    chapitre: values.chapitre,
    duree_s: values.duree_s,
    statut: values.statut,
    source_url: values.source_url,
  })
}

export function createVideoLink(videoId: number, values: VideoLinkPayload) {
  return postJSON<VideoLinkPayload>(`${VIDEO_URL}${videoId}/liens/`, values)
}

export function getVideoLinks(videoId: number) {
  return getJSON<VideoLinkPayload[]>(`${VIDEO_URL}${videoId}/liens/`)
}

export function setVideoStatus(videoId: number, statut: VideoStatus) {
  return patchJSON<VideoRow>(`${VIDEO_URL}${videoId}/`, { statut })
}

export function updateVideo(videoId: number, values: UpdateVideoValues) {
  const path = `${VIDEO_URL}${videoId}/`
  if (values.fichier) {
    const payload = new FormData()
    for (const [key, value] of Object.entries(values)) {
      if (value !== undefined && key !== 'fichier') payload.set(key, String(value))
    }
    payload.set('fichier', values.fichier)
    return patchMultipart<VideoRow>(path, payload)
  }
  return patchJSON<VideoRow>(path, values)
}

export function deleteVideo(videoId: number) {
  return deleteJSON<void>(`${VIDEO_URL}${videoId}/`)
}

export function updateVideoLink(videoId: number, linkId: number, values: Partial<VideoLinkPayload>) {
  return patchJSON<VideoLinkPayload>(`${VIDEO_URL}${videoId}/liens/${linkId}/`, values)
}

export function deleteVideoLink(videoId: number, linkId: number) {
  return deleteJSON<void>(`${VIDEO_URL}${videoId}/liens/${linkId}/`)
}
