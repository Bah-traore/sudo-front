import type { AdminSession } from '../../../api/auth.api'

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous' | 'forbidden' | 'error'

export interface LoginCredentials {
  username: string
  password: string
}

export type AuthUser = AdminSession
