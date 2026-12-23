import { useEffect } from 'react'
import { useAuthStore } from '../store/auth.store'

export function useAuthInitialization() {
  const initialize = useAuthStore((state) => state.initialize)
  const clearSession = useAuthStore((state) => state.clearSession)

  useEffect(() => {
    void initialize()
  }, [initialize])

  useEffect(() => {
    const onSessionExpired = () => clearSession()
    window.addEventListener('gestscolaire:auth-expired', onSessionExpired)
    return () => window.removeEventListener('gestscolaire:auth-expired', onSessionExpired)
  }, [clearSession])
}

export function useAdminSession() {
  return useAuthStore((state) => state.user)
}

export function useAdminLogout() {
  return useAuthStore((state) => state.logout)
}
