import { create } from 'zustand'
import { ApiError } from '../../../api/client'
import { getAdminLoginTotpStatus, getAdminSession, loginAdmin, logoutAdmin, verifyAdminLoginTotp } from '../../../api/auth.api'
import type { AuthStatus, AuthUser, LoginCredentials } from '../types/auth'

interface AuthStore {
  status: AuthStatus
  user: AuthUser | null
  message: string | null
  totpChallenge: boolean
  initialize: () => Promise<void>
  login: (credentials: LoginCredentials) => Promise<void>
  verifyTotp: (code: string) => Promise<void>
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
  totpChallenge: false,

  initialize: () => {
    if (initializationPromise) return initializationPromise

    set({ status: 'loading', message: null })
    initializationPromise = getAdminSession()
      .then((user) => {
        set({ status: 'authenticated', user, message: null })
      })
      .catch((reason: unknown) => {
        const status = statusForError(reason)
        if (status === 'anonymous') {
          return getAdminLoginTotpStatus().then(({ pending }) => {
            set({ status, user: null, message: null, totpChallenge: pending })
          }).catch(() => {
            set({ status, user: null, message: null, totpChallenge: false })
          })
        }
        set({ status, user: null, message: status === 'error' ? errorMessage(reason) : null, totpChallenge: false })
      })
      .finally(() => {
        initializationPromise = null
      })

    return initializationPromise
  },

  login: async ({ username, password }) => {
    try {
      const result = await loginAdmin(username.trim(), password)
      if (result.totp_required) {
        set({ status: 'anonymous', user: null, message: null, totpChallenge: true })
        return
      }
      const user = await getAdminSession()
      set({ status: 'authenticated', user, message: null, totpChallenge: false })
    } catch (reason) {
      set({ status: 'anonymous', user: null, message: null, totpChallenge: false })
      throw reason
    }
  },

  verifyTotp: async (code) => {
    try {
      await verifyAdminLoginTotp(code)
      const user = await getAdminSession()
      set({ status: 'authenticated', user, message: null, totpChallenge: false })
    } catch (reason) {
      set({ status: 'anonymous', user: null, message: null, totpChallenge: true })
      throw reason
    }
  },

  logout: async () => {
    await logoutAdmin()
    set({ status: 'anonymous', user: null, message: null, totpChallenge: false })
  },

  clearSession: () => set({ status: 'anonymous', user: null, message: null, totpChallenge: false }),
}))
