import { getJSON, postJSON, patchJSON, deleteJSON } from './client'

export interface CleSignatureServeur {
  id: string
  key_id: string
  cle_publique_encodee: string
  actif: boolean
  cree_le: string
  expire_le: string | null
  revoquee_le: string | null
}

export interface CleSignatureServeurCreate {
  cle_publique_encodee: string
  actif?: boolean
  expire_le?: string | null
}

export interface CleSignatureServeurUpdate {
  actif?: boolean
  expire_le?: string | null
}

const BASE_PATH = '/api/superadmin/cles-signature/'

export async function listCleSignatureServeur(): Promise<CleSignatureServeur[]> {
  return getJSON<CleSignatureServeur[]>(BASE_PATH)
}

export async function getCleSignatureServeur(pk: string): Promise<CleSignatureServeur> {
  return getJSON<CleSignatureServeur>(`${BASE_PATH}${pk}/`)
}

export async function createCleSignatureServeur(payload: CleSignatureServeurCreate): Promise<CleSignatureServeur> {
  return postJSON<CleSignatureServeur>(BASE_PATH, payload)
}

export async function updateCleSignatureServeur(pk: string, payload: CleSignatureServeurUpdate): Promise<CleSignatureServeur> {
  return patchJSON<CleSignatureServeur>(`${BASE_PATH}${pk}/`, payload)
}

export async function revokeCleSignatureServeur(pk: string): Promise<void> {
  return deleteJSON(`${BASE_PATH}/${pk}/`)
}
