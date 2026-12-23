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

  return (
    <div className="auth-screen">
      <section className="auth-card" aria-labelledby="auth-title" aria-busy={isSubmitting}>
        <span className="auth-mark" aria-hidden="true">G</span>
        <div className="eyebrow">GESTSCOLAIRE · SUPERADMIN</div>
        <h1 id="auth-title">Connecte-toi pour continuer</h1>
        <p>La session est sécurisée par des cookies HttpOnly. Les jetons ne sont pas accessibles au navigateur.</p>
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
        <a className="auth-retry" href="/superadmin/login/" target="_blank" rel="noreferrer">
          Ouvrir aussi l’interface Django actuelle ↗
        </a>
      </section>
    </div>
  )
}
