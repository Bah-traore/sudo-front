import { create } from 'zustand'
import { ApiError } from '../../../api/client'
import { getAdminSession, loginAdmin, logoutAdmin } from '../../../api/auth.api'
import type { AuthStatus, AuthUser, LoginCredentials } from '../types/auth'

interface AuthStore {
  status: AuthStatus
  user: AuthUser | null
  message: string | null
  initialize: () => Promise<void>
  login: (credentials: LoginCredentials) => Promise<void>
  logout: () => Promise<void>
  clearSession: () => void
}

let initializationPromise: Promise<void> | null = null

function errorMessage(reason: unknown) {
  if (reason instanceof ApiError) return reason.message
  return 'Le serveur ne répond pas. Vérifie ta connexion, puis réessaie.'
}

function statusForError(reason: unknown): AuthStatus {
  if (reason instanceof ApiError && reason.status === 403) return 'forbidden'
  if (reason instanceof ApiError && reason.status === 401) return 'anonymous'
  return 'error'
}

export const useAuthStore = create<AuthStore>((set) => ({
  status: 'loading',
  user: null,
  message: null,

  initialize: () => {
    if (initializationPromise) return initializationPromise

    set({ status: 'loading', message: null })
    initializationPromise = getAdminSession()
      .then((user) => {
        set({ status: 'authenticated', user, message: null })
      })
      .catch((reason: unknown) => {
        const status = statusForError(reason)
        set({
          status,
          user: null,
          message: status === 'error' ? errorMessage(reason) : null,
        })
      })
      .finally(() => {
        initializationPromise = null
      })

    return initializationPromise
  },

  login: async ({ username, password }) => {
    try {
      await loginAdmin(username.trim(), password)
      const user = await getAdminSession()
      set({ status: 'authenticated', user, message: null })
    } catch (reason) {
      set({ status: 'anonymous', user: null, message: null })
      throw reason
    }
  },

  logout: async () => {
    await logoutAdmin()
    set({ status: 'anonymous', user: null, message: null })
  },

  clearSession: () => set({ status: 'anonymous', user: null, message: null }),
}))
