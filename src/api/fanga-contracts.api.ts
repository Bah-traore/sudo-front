import { getJSON, postForm, postMultipart } from './client'

export type FangaContract = {
  id: number
  version: string
  titre: string
  contenu: string
  document_url: string
  statut: 'BROUILLON' | 'PUBLIE' | 'ARCHIVE'
  statut_label: string
  applicable: boolean
  renouvellement_obligatoire: boolean
  cree_le: string
  cree_par: string | null
  publie_le: string | null
  publie_par: string | null
  archive_le: string | null
  archive_par: string | null
  acceptations: number
  contributeurs_total: number | null
  sans_acceptation: number | null
}

export type FangaContractDetail = FangaContract & {
  contributors: Array<{
    id: number
    name: string
    email: string | null
    status: string
    accepted: boolean
    accepted_at: string | null
    proof_id: string | null
  }>
}

export type FangaContractsList = {
  results: FangaContract[]
  count: number
  page: number
  page_count: number
  has_previous: boolean
  has_next: boolean
  accounts: number
  applicable_id: number | null
}

const base = '/superadmin/apprentissage/api/fanga/contrats/'

export function getFangaContracts() {
  return getJSON<FangaContractsList>(base)
}

export function getFangaContract(id: number) {
  return getJSON<FangaContractDetail>(`${base}${id}/`)
}

export function saveFangaContract(values: {
  id?: number
  version: string
  titre: string
  contenu: string
  renouvellement_obligatoire: boolean
  document?: File | null
}) {
  const form = new FormData()
  form.set('version', values.version)
  form.set('titre', values.titre)
  form.set('contenu', values.contenu)
  form.set('renouvellement_obligatoire', values.renouvellement_obligatoire ? '1' : '0')
  if (values.document) form.set('document', values.document)
  return postMultipart<FangaContract>(values.id ? `${base}${values.id}/` : base, form)
}

export function publishFangaContract(id: number) {
  return postForm<FangaContract>(`${base}${id}/`, { action: 'publish' })
}

export function archiveFangaContract(id: number) {
  return postForm<FangaContract>(`${base}${id}/`, { action: 'archive' })
}
