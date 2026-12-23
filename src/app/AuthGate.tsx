import type { ReactNode } from 'react'
import { LoginForm } from '../features/auth/components/LoginForm'
import { useAuthInitialization } from '../features/auth/hooks/useAuth'
import { useAuthStore } from '../features/auth/store/auth.store'

export { useAdminLogout, useAdminSession } from '../features/auth/hooks/useAuth'

export function AuthGate({ children }: { children: ReactNode }) {
  useAuthInitialization()
  const status = useAuthStore((state) => state.status)
  const message = useAuthStore((state) => state.message)
  const initialize = useAuthStore((state) => state.initialize)
  const logout = useAuthStore((state) => state.logout)

  if (status === 'loading') {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <span className="loading-indicator" />
          <strong>Vérification de la session</strong>
          <p>Connexion sécurisée à l’espace superadmin…</p>
        </div>
      </div>
    )
  }

  if (status === 'anonymous') {
    return <LoginForm />
  }

  if (status === 'forbidden') {
    return (
      <div className="auth-screen">
        <section className="auth-card" aria-labelledby="auth-forbidden-title">
          <span className="auth-mark auth-mark-error" aria-hidden="true">!</span>
          <div className="eyebrow">GESTSCOLAIRE · SUPERADMIN</div>
          <h1 id="auth-forbidden-title">Accès refusé</h1>
          <p>Le compte connecté ne dispose pas des permissions nécessaires.</p>
          <button className="button button-primary auth-login" type="button" onClick={() => void logout()}>
            Se déconnecter
          </button>
        </section>
      </div>
    )
  }

  if (status === 'error') {
    return (
      <div className="auth-screen">
        <section className="auth-card" aria-labelledby="auth-error-title">
          <span className="auth-mark auth-mark-error" aria-hidden="true">!</span>
          <div className="eyebrow">CONNEXION AU SERVEUR</div>
          <h1 id="auth-error-title">Serveur ne répond pas</h1>
          <p>{message || 'Le serveur Django est injoignable.'}</p>
          <button className="button button-primary auth-login" type="button" onClick={() => void initialize()}>
            Réessayer
          </button>
        </section>
      </div>
    )
  }

  return <>{children}</>
}
