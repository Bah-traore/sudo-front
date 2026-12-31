import { useState } from 'react'
import type { FormEvent } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { ApiError } from '../../../api/client'
import { useAuthStore } from '../store/auth.store'

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Saisis ton nom d’utilisateur.'),
  password: z.string().min(1, 'Saisis ton mot de passe.'),
})

type LoginFormValues = z.infer<typeof loginSchema>

function loginErrorMessage(reason: unknown) {
  if (reason instanceof ApiError && reason.status === 401) {
    return 'Nom d’utilisateur ou mot de passe incorrect.'
  }
  if (reason instanceof ApiError) return reason.message
  return 'Le serveur ne répond pas. Vérifie ta connexion, puis réessaie.'
}

export function LoginForm() {
  const login = useAuthStore((state) => state.login)
  const verifyTotp = useAuthStore((state) => state.verifyTotp)
  const clearSession = useAuthStore((state) => state.clearSession)
  const totpChallenge = useAuthStore((state) => state.totpChallenge)
  const [totpCode, setTotpCode] = useState('')
  const [totpBusy, setTotpBusy] = useState(false)
  const {
    register,
    handleSubmit,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: '', password: '' },
  })

  async function submit(values: LoginFormValues) {
    clearErrors('root')
    try {
      await login(values)
    } catch (reason) {
      setError('root.server', {
        type: 'server',
        message: loginErrorMessage(reason),
      })
    }
  }

  async function submitTotp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    clearErrors('root')
    setTotpBusy(true)
    try {
      await verifyTotp(totpCode)
      setTotpCode('')
    } catch (reason) {
      setError('root.server', {
        type: 'server',
        message: reason instanceof ApiError ? reason.message : 'Le code TOTP est invalide.',
      })
    } finally {
      setTotpBusy(false)
    }
  }

  return (
    <div className="auth-screen">
      <section className="auth-card" aria-labelledby="auth-title" aria-busy={isSubmitting}>
        <span className="auth-mark" aria-hidden="true">G</span>
        <div className="eyebrow">GESTSCOLAIRE · SUPERADMIN</div>
        <h1 id="auth-title">{totpChallenge ? 'Vérifie ta connexion' : 'Connecte-toi pour continuer'}</h1>
        <p>{totpChallenge
          ? 'Saisis le code courant de ton application d’authentification.'
          : 'La session est sécurisée par des cookies HttpOnly. Les jetons ne sont pas accessibles au navigateur.'}</p>
        {totpChallenge ? (
          <form className="auth-form" onSubmit={(event) => void submitTotp(event)}>
            <label htmlFor="auth-totp-code">Code à 6 chiffres</label>
            <input
              id="auth-totp-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              value={totpCode}
              onChange={(event) => setTotpCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
            />
            {errors.root?.server?.message && <div className="auth-form-error" role="alert">{errors.root.server.message}</div>}
            <button className="button button-primary auth-login" type="submit" disabled={totpBusy || totpCode.length !== 6}>
              {totpBusy ? 'Vérification…' : 'Vérifier et se connecter'}
            </button>
            <button className="auth-retry" type="button" onClick={() => { clearSession(); setTotpCode(''); clearErrors('root') }}>
              Recommencer la connexion
            </button>
          </form>
        ) : (
        <form className="auth-form" onSubmit={handleSubmit(submit)} noValidate>
          <label htmlFor="auth-username">Nom d’utilisateur</label>
          <input
            id="auth-username"
            autoComplete="username"
            aria-invalid={Boolean(errors.username)}
            aria-describedby={errors.username ? 'auth-username-error' : undefined}
            {...register('username')}
          />
          {errors.username && (
            <span className="auth-field-error" id="auth-username-error" role="alert">
              {errors.username.message}
            </span>
          )}

          <label htmlFor="auth-password">Mot de passe</label>
          <input
            id="auth-password"
            type="password"
            autoComplete="current-password"
            aria-invalid={Boolean(errors.password)}
            aria-describedby={errors.password ? 'auth-password-error' : undefined}
            {...register('password')}
          />
          {errors.password && (
            <span className="auth-field-error" id="auth-password-error" role="alert">
              {errors.password.message}
            </span>
          )}

          {errors.root?.server?.message && (
            <div className="auth-form-error" role="alert">{errors.root.server.message}</div>
          )}
          <button className="button button-primary auth-login" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Connexion…' : 'Se connecter'}
          </button>
        </form>
        )}
        <a className="auth-retry" href="/superadmin/login/" target="_blank" rel="noreferrer">
          Ouvrir aussi l’interface Django actuelle ↗
        </a>
      </section>
    </div>
  )
}
