import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  createPlatformUser,
  getPlatformUsers,
  setPlatformUserActive,
  updatePlatformUser,
} from '../../../api/users.api'
import type { PlatformUser, PlatformUserWrite } from '../../../api/users.api'
import type { PlatformRole } from '../../../api/auth.api'
import { useAdminSession } from '../../../app/AuthGate'
import { useAppToast } from '../../../app/providers'
import './users.css'

const PAGE_SIZE = 20
const roleOptions: Array<{ value: PlatformRole; label: string }> = [
  { value: 'superadmin', label: 'Superadmin' },
  { value: 'admin', label: 'Administrateur' },
  { value: 'editeur', label: 'Éditeur' },
  { value: 'enseignant', label: 'Enseignant' },
]
const roleLabels = Object.fromEntries(roleOptions.map((role) => [role.value, role.label])) as Record<PlatformRole, string>

function formatDate(value: string | null) {
  if (!value) return 'Jamais connecté'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' }).format(date)
}

function initials(user: PlatformUser) {
  return (user.full_name || user.username).slice(0, 2).toUpperCase()
}

export function UsersPage() {
  const session = useAdminSession()
  const showToast = useAppToast()
  const [users, setUsers] = useState<PlatformUser[]>([])
  const [count, setCount] = useState(0)
  const [search, setSearch] = useState('')
  const [role, setRole] = useState<PlatformRole | ''>('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [dialogUser, setDialogUser] = useState<PlatformUser | null | undefined>(undefined)
  const [busyUser, setBusyUser] = useState<number | null>(null)

  useEffect(() => {
    let current = true
    const timer = window.setTimeout(() => {
      setLoading(true)
      setError('')
      getPlatformUsers({ search, role, page, pageSize: PAGE_SIZE })
        .then((result) => {
          if (!current) return
          setUsers(result.results)
          setCount(result.count)
        })
        .catch((reason: unknown) => {
          if (!current) return
          setError(reason instanceof Error ? reason.message : 'Impossible de charger les utilisateurs.')
        })
        .finally(() => {
          if (current) setLoading(false)
        })
    }, search ? 220 : 0)

    return () => {
      current = false
      window.clearTimeout(timer)
    }
  }, [search, role, page, refreshKey])

  async function saveComplete() {
    setDialogUser(undefined)
    setRefreshKey((value) => value + 1)
  }

  async function toggleActive(user: PlatformUser) {
    setBusyUser(user.id)
    try {
      await setPlatformUserActive(user.id, !user.is_active)
      showToast(user.is_active ? 'Compte désactivé.' : 'Compte réactivé.')
      setRefreshKey((value) => value + 1)
    } catch (reason) {
      showToast(reason instanceof Error ? reason.message : 'Impossible de modifier le statut.', 'error')
    } finally {
      setBusyUser(null)
    }
  }

  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE))
  const isAdmin = session?.role === 'admin'

  return (
    <div className="users-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">GESTION DES ACCÈS</div>
          <h1>Utilisateurs</h1>
          <p>Gère les comptes de la plateforme et leurs rôles d’accès.</p>
        </div>
        <button className="button button-primary" type="button" onClick={() => setDialogUser(null)}>
          <span aria-hidden="true">＋</span> Nouvel utilisateur
        </button>
      </div>

      <section className="users-panel" aria-label="Liste des utilisateurs">
        <div className="users-toolbar">
          <label className="users-search">
            <span className="sr-only">Rechercher un utilisateur</span>
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.3 4.3" /></svg>
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(1)
              }}
              placeholder="Rechercher par nom, e-mail ou identifiant…"
            />
          </label>
          <label className="users-role-filter">
            <span className="sr-only">Filtrer par rôle</span>
            <select value={role} onChange={(event) => {
              setRole(event.target.value as PlatformRole | '')
              setPage(1)
            }}>
              <option value="">Tous les rôles</option>
              {roleOptions.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}
            </select>
          </label>
          <button
            className="icon-button users-refresh"
            type="button"
            onClick={() => setRefreshKey((value) => value + 1)}
            aria-label="Actualiser les utilisateurs"
            title="Actualiser"
          >
            <svg viewBox="0 0 24 24"><path d="M20 7v5h-5M4 17v-5h5" /><path d="M6.1 9a6.5 6.5 0 0 1 11-2L20 12M4 12l2.9 5a6.5 6.5 0 0 0 11-2" /></svg>
          </button>
        </div>

        {error ? (
          <div className="users-error" role="alert">
            <span>{error}</span>
            <button className="button button-secondary" type="button" onClick={() => setRefreshKey((value) => value + 1)}>Réessayer</button>
          </div>
        ) : (
          <>
            <div className="users-table-wrap">
              <table className="users-table">
                <thead>
                  <tr>
                    <th scope="col">Utilisateur</th>
                    <th scope="col">Rôle</th>
                    <th scope="col">Statut</th>
                    <th scope="col">Dernière connexion</th>
                    <th scope="col"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {loading && users.length === 0 ? (
                    <tr><td className="users-empty" colSpan={5}>Chargement des utilisateurs…</td></tr>
                  ) : users.length === 0 ? (
                    <tr><td className="users-empty" colSpan={5}>Aucun utilisateur ne correspond à cette recherche.</td></tr>
                  ) : users.map((user) => {
                    const protectedUser = isAdmin && user.role === 'superadmin'
                    return (
                      <tr key={user.id}>
                        <td>
                          <div className="user-identity">
                            <span className="user-avatar">{initials(user)}</span>
                            <span className="user-identity-copy">
                              <strong>{user.full_name || user.username}</strong>
                              <small>{user.email || user.username}</small>
                            </span>
                          </div>
                        </td>
                        <td><span className={'user-role user-role-' + (user.role || 'none')}>{user.role ? roleLabels[user.role] : 'Sans rôle'}</span></td>
                        <td><span className={'user-status' + (user.is_active ? ' user-status-active' : ' user-status-inactive')}><i />{user.is_active ? 'Actif' : 'Désactivé'}</span></td>
                        <td className="user-last-login">{formatDate(user.last_login)}</td>
                        <td>
                          <div className="user-actions">
                            <button type="button" className="user-action-edit" disabled={protectedUser} onClick={() => setDialogUser(user)}>Modifier</button>
                            <button
                              type="button"
                              className="user-action-toggle"
                              disabled={protectedUser || busyUser === user.id}
                              onClick={() => void toggleActive(user)}
                            >
                              {busyUser === user.id ? '…' : user.is_active ? 'Désactiver' : 'Activer'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <div className="users-pagination">
              <span>{count.toLocaleString('fr-FR')} compte{count > 1 ? 's' : ''}</span>
              <div>
                <button type="button" className="button button-secondary" disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))}>Précédent</button>
                <span>Page {page} sur {totalPages}</span>
                <button type="button" className="button button-secondary" disabled={page >= totalPages || loading} onClick={() => setPage((value) => Math.min(totalPages, value + 1))}>Suivant</button>
              </div>
            </div>
          </>
        )}
      </section>

      <div className="users-note">
        <span className="footer-check">✓</span>
        Les comptes sont désactivés plutôt que supprimés afin de préserver l’historique.
      </div>

      {dialogUser !== undefined && (
        <UserDialog
          user={dialogUser}
          isAdmin={isAdmin}
          onClose={() => setDialogUser(undefined)}
          onSaved={saveComplete}
        />
      )}
    </div>
  )
}

function UserDialog({
  user,
  isAdmin,
  onClose,
  onSaved,
}: {
  user: PlatformUser | null
  isAdmin: boolean
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const showToast = useAppToast()
  const availableRoles = roleOptions.filter((item) => !isAdmin || item.value !== 'superadmin')
  const initialRole = user?.role && availableRoles.some((item) => item.value === user.role)
    ? user.role
    : isAdmin ? 'enseignant' : 'admin'
  const [username, setUsername] = useState(user?.username || '')
  const [email, setEmail] = useState(user?.email || '')
  const [firstName, setFirstName] = useState(user?.first_name || '')
  const [lastName, setLastName] = useState(user?.last_name || '')
  const [role, setRole] = useState<PlatformRole>(initialRole)
  const [password, setPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    const payload: PlatformUserWrite = {
      username: username.trim(),
      email: email.trim(),
      first_name: firstName.trim(),
      last_name: lastName.trim(),
      role,
    }
    if (!user || password) payload.password = password

    try {
      if (user) await updatePlatformUser(user.id, payload)
      else await createPlatformUser(payload)
      showToast(user ? 'Utilisateur modifié.' : 'Utilisateur créé.')
      await onSaved()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Impossible d’enregistrer cet utilisateur.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="users-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="users-dialog" role="dialog" aria-modal="true" aria-labelledby="user-dialog-title">
        <div className="users-dialog-heading">
          <div>
            <span className="eyebrow">COMPTE GESTSCOLAIRE</span>
            <h2 id="user-dialog-title">{user ? 'Modifier l’utilisateur' : 'Créer un utilisateur'}</h2>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Fermer">×</button>
        </div>
        <form className="users-form" onSubmit={submit}>
          <div className="users-form-grid">
            <label>
              <span>Nom d’utilisateur</span>
              <input value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="off" required />
            </label>
            <label>
              <span>Adresse e-mail</span>
              <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" />
            </label>
            <label>
              <span>Prénom</span>
              <input value={firstName} onChange={(event) => setFirstName(event.target.value)} autoComplete="given-name" />
            </label>
            <label>
              <span>Nom</span>
              <input value={lastName} onChange={(event) => setLastName(event.target.value)} autoComplete="family-name" />
            </label>
            <label>
              <span>Rôle</span>
              <select value={role} onChange={(event) => setRole(event.target.value as PlatformRole)}>
                {availableRoles.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </label>
            <label>
              <span>{user ? 'Nouveau mot de passe' : 'Mot de passe'}</span>
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
                minLength={8}
                required={!user}
                placeholder={user ? 'Laisser vide pour conserver' : '8 caractères minimum'}
              />
            </label>
          </div>
          {error && <div className="users-form-error" role="alert">{error}</div>}
          <div className="users-dialog-actions">
            <button className="button button-secondary" type="button" onClick={onClose} disabled={saving}>Annuler</button>
            <button className="button button-primary" type="submit" disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
          </div>
        </form>
      </section>
    </div>
  )
}
