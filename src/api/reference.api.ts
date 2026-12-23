import { getJSON, postForm, postMultipart } from './client'

export interface Country {
  id: string
  code_iso2: string
  code_iso3: string
  code_telephone: string
  nom: string
  nom_officiel: string
  capitale: string
  devise: string
  langue_officielle: string
  flag_url: string
  actif: boolean
  systems_count: number
  programs_count: number
}

export interface EducationSystem {
  id: number
  country_id: string
  country_name: string
  code: string
  nom: string
  description: string
  actif: boolean
  programs_count: number
}

export interface CountryPage {
  count: number
  page: number
  page_size: number
  has_more: boolean
  results: Country[]
}

export interface CountryFormValues {
  code_iso2: string
  code_iso3: string
  code_telephone: string
  nom: string
  nom_officiel: string
  capitale: string
  devise: string
  langue_officielle: string
  actif: boolean
  drapeau?: File | null
}

export interface EducationSystemFormValues {
  code: string
  nom: string
  description: string
  actif: boolean
}

const REFERENCE_URL = '/superadmin/apprentissage/api/referentiel/'
const COUNTRIES_URL = REFERENCE_URL + 'pays/'

export function getCountries(options: { search?: string; status?: 'active' | 'inactive' | ''; page?: number } = {}) {
  const params = new URLSearchParams({ page: String(options.page ?? 1) })
  if (options.search?.trim()) params.set('search', options.search.trim())
  if (options.status) params.set('status', options.status)
  return getJSON<CountryPage>(COUNTRIES_URL + '?' + params.toString())
}

export function saveCountry(countryId: string | null, values: CountryFormValues) {
  const payload = new FormData()
  payload.set('code_iso2', values.code_iso2.trim().toUpperCase())
  payload.set('code_iso3', values.code_iso3.trim().toUpperCase())
  payload.set('code_telephone', values.code_telephone.trim())
  payload.set('nom', values.nom.trim())
  payload.set('nom_officiel', values.nom_officiel.trim())
  payload.set('capitale', values.capitale.trim())
  payload.set('devise', values.devise.trim())
  payload.set('langue_officielle', values.langue_officielle.trim())
  if (values.actif) payload.set('actif', 'on')
  if (values.drapeau) payload.set('drapeau', values.drapeau)
  const path = countryId ? COUNTRIES_URL + encodeURIComponent(countryId) + '/' : COUNTRIES_URL
  return postMultipart<{ result: Country }>(path, payload)
}

export function setCountryActive(countryId: string, active: boolean) {
  return postForm<{ result: Country }>(COUNTRIES_URL + encodeURIComponent(countryId) + '/statut/', {
    actif: active ? '1' : '0',
  })
}

export function getCountrySystems(countryId: string) {
  return getJSON<{ country: Country; results: EducationSystem[]; count: number }>(
    COUNTRIES_URL + encodeURIComponent(countryId) + '/systemes/',
  )
}

export function saveEducationSystem(
  countryId: string,
  systemId: number | null,
  values: EducationSystemFormValues,
) {
  const payload = new FormData()
  payload.set('code', values.code.trim())
  payload.set('nom', values.nom.trim())
  payload.set('description', values.description.trim())
  if (values.actif) payload.set('actif', 'on')
  const path = systemId
    ? REFERENCE_URL + 'systemes/' + systemId + '/'
    : COUNTRIES_URL + encodeURIComponent(countryId) + '/systemes/'
  return postMultipart<{ result: EducationSystem }>(path, payload)
}

export function setEducationSystemActive(systemId: number, active: boolean) {
  return postForm<{ result: EducationSystem }>(REFERENCE_URL + 'systemes/' + systemId + '/statut/', {
    actif: active ? '1' : '0',
  })
}
