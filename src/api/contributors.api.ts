import { getJSON, postForm } from './client'

export type ContributorStatus = 'EN_ATTENTE' | 'ACTIF' | 'SUSPENDU' | 'DESACTIVE'
export type ContributorRow = {
  id: number
  prenom: string
  nom: string
  name: string
  bio: string
  status: ContributorStatus
  status_label: string
  status_reason: string
  status_changed_at: string | null
  active: boolean
  telephone: string
  email: string
  numero_paiement: string
  titulaire_mobile_money: string
  telephone_confirme: boolean
  telephone_confirme_le: string | null
  email_confirme: boolean
  email_reprise_a_verifier: boolean
  identite: {
    type_piece: string
    numero_masque: string
    expire_le: string | null
    resultat: 'EN_ATTENTE' | 'A_COMPLETER' | 'VALIDE' | 'REJETE'
    verifie_le: string | null
    verificateur: string | null
    motif_rejet: string
    complement_demande: string
    complement_demande_le: string | null
  }
  contrat_version: string
  contrat_accepte_le: string | null
  matiere_ids: number[]
  niveau_ids: number[]
  created_at: string
  contents_count?: number
  program_count?: number
}
export type ContributorList = {
  results: ContributorRow[]
  count: number
  page: number
  page_size: number
  page_count: number
  has_previous: boolean
  has_next: boolean
  subjects: Array<{ id: number; nom: string }>
  levels: Array<{ id: number; nom: string; niveau: number }>
}
export type ContributorDetail = ContributorRow & {
  active_contributors: Array<{ id: number; nom_affiche: string }>
  contents: Array<{
    publication_id: number
    resource_type: string
    resource_id: number
    title: string
    version: number
    role: string
    part: number
    published_at: string
    responsible_id: number | null
  }>
  transfers: Array<{
    id: number; publication_id: number; previous: string; next: string
    reason: string; actor: string; created_at: string
  }>
  actions: Array<{
    id: number; action: string; old_status: string; new_status: string
    reason: string; actor: string; created_at: string
  }>
  mobile_money_requests: Array<{
    id: number; numero_masque: string; titulaire: string; status: string
    requested_at: string; reauthenticated_at: string; verified_by: string | null
    verified_at: string | null; effective_at: string | null; reason: string
  }>
  contract_acceptances: Array<{ version: string; document_url: string; accepted_at: string }>
}
export type ContributorInvitation = { sent: boolean; email: string; expires_in_seconds: number }

const totpEndpoint = '/superadmin/apprentissage/api/fanga/totp/'

export function getFangaTotpStatus() {
  return postForm<{ configured: boolean; state: 'DISABLED' | 'PENDING' | 'ACTIVE'; verified: boolean; confirmed_at: string | null }>(totpEndpoint, { action: 'status' })
}

export function setupFangaTotp(password: string) {
  return postForm<{ secret: string; otpauth_uri: string }>(totpEndpoint, {
    action: 'setup', mot_de_passe: password,
  })
}

export function confirmFangaTotp(code: string) {
  return postForm<{ configured: boolean; state: 'ACTIVE'; verified: boolean }>(totpEndpoint, {
    action: 'confirm', code,
  })
}

export function verifyFangaTotp(code: string) {
  return postForm<{ configured: boolean; state: 'ACTIVE'; verified: boolean }>(totpEndpoint, {
    action: 'verify', code,
  })
}

export function disableFangaTotp(mot_de_passe: string, code: string) {
  return postForm<{ configured: false; state: 'DISABLED'; verified: false }>(totpEndpoint, {
    action: 'disable', mot_de_passe, code,
  })
}

export function resetFangaTotp(mot_de_passe: string, code: string) {
  return postForm<{ configured: false; state: 'DISABLED'; verified: false }>(totpEndpoint, {
    action: 'reset', mot_de_passe, code,
  })
}

const base = '/superadmin/apprentissage/api/fanga/contributeurs/'

export async function getContributors(values: {
  q?: string; statut?: string; matiere?: string; niveau?: string; email_absent?: boolean; page?: number
}) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) if (value) params.set(key, String(value))
  return getJSON<ContributorList>(base + (params.size ? `?${params.toString()}` : ''))
}

export async function getContributor(id: number) {
  return getJSON<ContributorDetail>(base + id + '/')
}

export async function createContributor(values: {
  prenom: string; nom: string; nom_affiche: string; biographie: string;
  telephone: string; email: string; numero_paiement: string; titulaire_mobile_money: string;
  matiere_ids: number[]; niveau_ids: number[]
}) {
  return postForm<ContributorRow & Partial<ContributorInvitation>>(base, {
    ...values,
    matiere_ids: values.matiere_ids.join(','),
    niveau_ids: values.niveau_ids.join(','),
  })
}

export async function updateContributor(id: number, values: {
  prenom: string; nom: string; nom_affiche: string; biographie: string;
  telephone: string; email: string; numero_paiement: string; titulaire_mobile_money: string;
  matiere_ids: number[]; niveau_ids: number[]
}) {
  return postForm<ContributorRow & Partial<ContributorInvitation>>(base + id + '/', {
    action: 'update',
    ...values,
    matiere_ids: values.matiere_ids.join(','),
    niveau_ids: values.niveau_ids.join(','),
  })
}

export async function changeContributorStatus(id: number, statut: ContributorStatus, motif: string) {
  return postForm<ContributorRow>(base + id + '/', { action: 'status', statut, motif })
}

export async function inviteContributor(id: number) {
  return postForm<ContributorInvitation>(base + id + '/', { action: 'invite' })
}

export async function requestContributorEmailChange(id: number, email: string) {
  return postForm<ContributorInvitation>(base + id + '/', { action: 'email', email })
}

export async function resetContributorCredentials(id: number) {
  return postForm<ContributorInvitation>(base + id + '/', { action: 'password_reset' })
}

export async function reviewContributorIdentity(id: number, resultat: 'VALIDE' | 'REJETE', motif: string) {
  return postForm<ContributorRow>(base + id + '/', { action: 'identity_review', resultat, motif })
}

export async function requestContributorIdentityDocuments(id: number, motif: string) {
  return postForm<ContributorRow>(base + id + '/', { action: 'identity_request', motif })
}

export async function confirmContributorPhone(id: number) {
  return postForm<ContributorRow>(base + id + '/', { action: 'confirm_phone' })
}

export async function decideContributorPaymentChange(id: number, demande_id: number, decision: 'VALIDEE' | 'REFUSEE', motif: string) {
  return postForm<{ success: boolean; status: string; effective_at: string | null }>(base + id + '/', {
    action: 'mobile_money_decision', demande_id: String(demande_id), decision, motif,
  })
}

export async function deleteContributorAccount(id: number, motif: string) {
  return postForm<ContributorRow>(base + id + '/', {
    action: 'delete_account', motif,
  })
}
