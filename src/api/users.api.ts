import { getJSON, patchJSON, postJSON } from './client'
import type { PlatformRole } from './auth.api'

export interface PlatformUser {
  id: number
  username: string
  email: string
  first_name: string
  last_name: string
  full_name: string
  role: PlatformRole | null
  is_active: boolean
  date_joined: string
  last_login: string | null
  totp: { state: 'DISABLED' | 'PENDING' | 'ACTIVE'; enabled: boolean; verified: boolean; confirmed_at: string | null } | null
}

export interface PlatformUsersPage {
  count: number
  next: string | null
  previous: string | null
  results: PlatformUser[]
}

export interface PlatformUserWrite {
  username?: string
  email?: string
  first_name?: string
  last_name?: string
  password?: string
  role?: PlatformRole
}

const USERS_URL = '/api/superadmin/users/'

export function getPlatformUsers(options: {
  search?: string
  role?: PlatformRole | ''
  page?: number
  pageSize?: number
} = {}) {
  const query = new URLSearchParams({
    page: String(options.page ?? 1),
    page_size: String(options.pageSize ?? 20),
  })
  if (options.search?.trim()) query.set('search', options.search.trim())
  if (options.role) query.set('role', options.role)
  return getJSON<PlatformUsersPage>(USERS_URL + '?' + query.toString())
}

export function createPlatformUser(payload: PlatformUserWrite) {
  return postJSON<PlatformUser>(USERS_URL, payload)
}

export function updatePlatformUser(userId: number, payload: PlatformUserWrite) {
  return patchJSON<PlatformUser>(USERS_URL + userId + '/', payload)
}

export function setPlatformUserActive(userId: number, isActive: boolean) {
  return patchJSON<PlatformUser>(USERS_URL + userId + '/activation/', { is_active: isActive })
}

export function resetPlatformUserTotp(userId: number) {
  return patchJSON<PlatformUser>(USERS_URL + userId + '/totp/', { action: 'reset' })
}
