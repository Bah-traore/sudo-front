import { getJSON, postJSON } from './client'

export type PlatformRole = 'superadmin' | 'admin' | 'editeur' | 'enseignant'

export interface AdminSession {
  id: number
  email: string
  full_name: string
  role: PlatformRole
  permissions: string[]
}

export function getAdminSession() {
  return getJSON<AdminSession>('/api/superadmin/auth/me/')
}

export function loginAdmin(username: string, password: string) {
  return postJSON<{ message: string }>('/api/superadmin/auth/login/', { username, password })
}

export function logoutAdmin() {
  return postJSON<{ message: string }>('/api/superadmin/auth/logout/', {})
}
