import { Fragment, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  createCleSignatureServeur,
  listCleSignatureServeur,
  revokeCleSignatureServeur,
  updateCleSignatureServeur,
} from '../../api/cle-signature.api'
import type { CleSignatureServeur } from '../../api/cle-signature.api'
import { ApiError } from '../../api/client'
import { useAppToast } from '../../app/providers'
import './cle-signature.css'

const PUBLIC_KEY_PATTERN = /^[A-Za-z0-9_-]{43}=?$/

type KeyStatus = 'active' | 'inactive' | 'expired' | 'revoked'

const STATUS_LABELS: Record<KeyStatus, string> = {
  active: 'Active',
  inactive: 'Inactive',
  expired: 'Expirée',
  revoked: 'Révoquée',
}

function getStatus(cle: CleSignatureServeur): KeyStatus {
  if (cle.revoquee_le) return 'revoked'
  if (!cle.actif) return 'inactive'
  if (cle.expire_le && new Date(cle.expire_le) < new Date()) return 'expired'
  return 'active'
}

function formatDate(value: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(date)
}

function maskPublicKey(value: string) {
  if (!value) return ''
  if (value.length <= 24) return value
  return `${value.slice(0, 12)}…${value.slice(-8)}`
}

async function deriveKeyId(publicKeyB64: string): Promise<string> {
  const normalized = publicKeyB64.trim().replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')
  const binary = atob(padded)
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  const prefix = Array.from(new Uint8Array(digest).slice(0, 16), (byte) => String.fromCharCode(byte)).join('')
  return 'serv-' + btoa(prefix).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function toDateTimeLocalValue(value: string | null) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const offset = date.getTimezoneOffset()
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 16)
}

function fromDateTimeLocalValue(value: string | null) {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

function errorMessage(reason: unknown, fallback: string) {
  if (reason instanceof ApiError) {
    const error = reason.details?.error
    if (error && typeof error === 'object' && 'details' in error) {
      const fieldErrors = (error as { details?: unknown }).details
      if (fieldErrors && typeof fieldErrors === 'object') {
        const messages = Object.entries(fieldErrors as Record<string, unknown>).flatMap(
          ([field, value]) => Array.isArray(value)
            ? value.map((item) => `${field} : ${String(item)}`)
            : [`${field} : ${String(value)}`],
        )
        if (messages.length) return messages.join(' · ')
      }
    }
    return reason.message
  }
  return reason instanceof Error ? reason.message : fallback
}

export function CleSignaturePage() {
  const showToast = useAppToast()
  const [cles, setCles] = useState<CleSignatureServeur[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [creating, setCreating] = useState(false)
  const [publicKey, setPublicKey] = useState('')
  const [derivedKeyId, setDerivedKeyId] = useState('')
  const [active, setActive] = useState(true)
  const [expireLe, setExpireLe] = useState('')
  const [busyPk, setBusyPk] = useState<string | null>(null)
  const [editingPk, setEditingPk] = useState<string | null>(null)
  const [editingExpiration, setEditingExpiration] = useState('')
  const [confirmingRevokePk, setConfirmingRevokePk] = useState<string | null>(null)

  useEffect(() => {
    let current = true
    setLoading(true)
    setError('')
    listCleSignatureServeur()
      .then((data) => {
        if (current) setCles(data)
      })
      .catch((reason: unknown) => {
        if (current) setError(errorMessage(reason, 'Impossible de charger les clés de signature.'))
      })
      .finally(() => {
        if (current) setLoading(false)
      })
    return () => { current = false }
  }, [refreshKey])

  const publicKeyValid = PUBLIC_KEY_PATTERN.test(publicKey.trim())
  const activeCount = cles.filter((cle) => getStatus(cle) === 'active').length

  useEffect(() => {
    let current = true
    if (!publicKeyValid) {
      setDerivedKeyId('')
      return () => { current = false }
    }
    deriveKeyId(publicKey.trim())
      .then((value) => { if (current) setDerivedKeyId(value) })
      .catch(() => { if (current) setDerivedKeyId('') })
    return () => { current = false }
  }, [publicKey, publicKeyValid])

  async function handleCreate(event: FormEvent) {
    event.preventDefault()
    if (!publicKeyValid) {
      showToast('La clé publique doit contenir 43 caractères en base64url (32 octets).', 'error')
      return
    }
    setCreating(true)
    try {
      await createCleSignatureServeur({
        cle_publique_encodee: publicKey.trim(),
        actif: active,
        expire_le: fromDateTimeLocalValue(expireLe),
      })
      setPublicKey('')
      setActive(true)
      setExpireLe('')
      setRefreshKey((value) => value + 1)
      showToast('Clé publique enregistrée.')
    } catch (reason: unknown) {
      showToast(errorMessage(reason, 'Impossible de créer la clé de signature.'), 'error')
    } finally {
      setCreating(false)
    }
  }

  async function handleToggleActif(cle: CleSignatureServeur) {
    setBusyPk(cle.id)
    try {
      await updateCleSignatureServeur(cle.id, { actif: !cle.actif })
      setRefreshKey((value) => value + 1)
      showToast(cle.actif ? 'Clé désactivée.' : 'Clé activée.')
    } catch (reason: unknown) {
      showToast(errorMessage(reason, 'Impossible de modifier la clé.'), 'error')
    } finally {
      setBusyPk(null)
    }
  }

  async function handleSaveExpiration(pk: string) {
    setBusyPk(pk)
    try {
      await updateCleSignatureServeur(pk, {
        expire_le: fromDateTimeLocalValue(editingExpiration),
      })
      setEditingPk(null)
      setEditingExpiration('')
      setRefreshKey((value) => value + 1)
      showToast('Date d’expiration mise à jour.')
    } catch (reason: unknown) {
      showToast(errorMessage(reason, 'Impossible de modifier la date d’expiration.'), 'error')
    } finally {
      setBusyPk(null)
    }
  }

  async function handleRevoke(pk: string) {
    setBusyPk(pk)
    try {
      await revokeCleSignatureServeur(pk)
      setConfirmingRevokePk(null)
      setEditingPk(null)
      setRefreshKey((value) => value + 1)
      showToast('Clé révoquée.')
    } catch (reason: unknown) {
      showToast(errorMessage(reason, 'Impossible de révoquer la clé.'), 'error')
    } finally {
      setBusyPk(null)
    }
  }

  return (
    <div className="cle-page">
      <header className="page-heading">
        <div>
          <div className="eyebrow">SÉCURITÉ · AUTORISATIONS HORS LIGNE</div>
          <h1>Clés de signature serveur</h1>
          <p>Publiez et administrez les clés publiques Ed25519 qui vérifient les autorisations de lecture hors ligne.</p>
        </div>
        <div className="cle-heading-meta">
          <span className="cle-algo-pill">Ed25519</span>
          <span className="cle-summary-pill">
            <i className="cle-summary-dot" />
            {activeCount} active{activeCount > 1 ? 's' : ''} / {cles.length}
          </span>
        </div>
      </header>

      <div className="cle-notice" role="note">
        <span className="cle-notice-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="10" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>
        </span>
        <div className="cle-notice-copy">
          <strong>La clé privée ne transite jamais par cette interface</strong>
          <p>
            Elle reste exclusivement sur le serveur dans la variable d’environnement{' '}
            <code>APPRENTISSAGE_OFFLINE_SIGNING_KEY</code>. La clé publique enregistrée ici est globale au serveur et n’est associée à aucun compte.
          </p>
        </div>
      </div>

      {error && (
        <div className="cle-alert cle-alert-error" role="alert">
          <span>{error}</span>
          <button className="button button-secondary cle-button-sm" type="button" onClick={() => setRefreshKey((value) => value + 1)}>
            Réessayer
          </button>
        </div>
      )}

      <div className="cle-layout">
        <section className="cle-panel cle-form-panel" aria-labelledby="cle-form-title">
          <div className="cle-panel-head">
            <span className="cle-panel-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24"><circle cx="8" cy="15" r="4" /><path d="M11 12l8-8M16 7l2 2M14 9l2 2" /></svg>
            </span>
            <div>
              <h2 id="cle-form-title">Nouvelle clé publique</h2>
              <p>Enregistrez la clé publique associée à la clé privée du serveur.</p>
            </div>
          </div>

          <form className="cle-form" onSubmit={handleCreate}>
            <label className="cle-field">
              <span className="cle-field-label">Clé publique Ed25519</span>
              <textarea
                className="cle-input cle-textarea cle-mono"
                required
                rows={3}
                spellCheck={false}
                placeholder="23Epv35-SMD-E0ZqSjVOO_7cLLsgLYduFuEUJlkvJ_Y"
                value={publicKey}
                onChange={(event) => setPublicKey(event.target.value)}
                disabled={creating}
              />
              <span className={'cle-field-hint cle-field-counter' + (publicKey.trim() && !publicKeyValid ? ' cle-field-counter-error' : '')}>
                <span>Base64url sans padding · 32 octets</span>
                <span>{publicKey.trim().length} / 43</span>
              </span>
            </label>

            <div className="cle-field">
              <span className="cle-field-label">Identifiant de clé <em>key_id · calculé</em></span>
              <div className="cle-derived-box cle-mono" aria-live="polite">
                {derivedKeyId || 'serv-…'}
              </div>
              <small className="cle-field-hint">
                Dérivé automatiquement de la clé publique (SHA-256). Aucune saisie, aucun compte à associer.
              </small>
            </div>

            <label className="cle-checkbox">
              <input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} disabled={creating} />
              <span>
                <strong>Clé active</strong>
                <small>Autorise la signature de nouvelles autorisations hors ligne.</small>
              </span>
            </label>

            <label className="cle-field">
              <span className="cle-field-label">Expiration <em>optionnelle</em></span>
              <input
                className="cle-input"
                type="datetime-local"
                value={expireLe}
                onChange={(event) => setExpireLe(event.target.value)}
                disabled={creating}
              />
              <small className="cle-field-hint">Après cette date, la clé ne pourra plus signer.</small>
            </label>

            <button type="submit" className="button button-primary cle-submit" disabled={creating || !publicKeyValid}>
              <span aria-hidden="true">＋</span> {creating ? 'Enregistrement…' : 'Ajouter la clé publique'}
            </button>
          </form>
        </section>

        <section className="cle-panel cle-keys-panel" aria-labelledby="cle-list-title">
          <div className="cle-panel-head cle-list-head">
            <span className="cle-panel-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="M12 3 20 6v5c0 5-3.3 8.5-8 10-4.7-1.5-8-5-8-10V6z" /><path d="M9 12l2 2 4-4" /></svg>
            </span>
            <div>
              <h2 id="cle-list-title">
                Clés enregistrées <span className="cle-panel-badge">{cles.length}</span>
              </h2>
              <p>Statut, expiration et révocation des clés de signature.</p>
            </div>
            <button
              className="icon-button cle-refresh"
              type="button"
              onClick={() => setRefreshKey((value) => value + 1)}
              aria-label="Actualiser les clés"
              title="Actualiser"
            >
              <svg viewBox="0 0 24 24"><path d="M20 7v5h-5M4 17v-5h5" /><path d="M6.1 9a6.5 6.5 0 0 1 11-2L20 12M4 12l2.9 5a6.5 6.5 0 0 0 11-2" /></svg>
            </button>
          </div>

          {loading ? (
            <div className="cle-empty">Chargement des clés…</div>
          ) : cles.length === 0 ? (
            <div className="cle-empty">
              <span className="cle-empty-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24"><circle cx="8" cy="15" r="4" /><path d="M11 12l8-8M16 7l2 2M14 9l2 2" /></svg>
              </span>
              <strong>Aucune clé de signature enregistrée</strong>
              <p>Ajoutez la clé publique correspondant à la clé privée configurée sur le serveur.</p>
            </div>
          ) : (
            <div className="cle-table-wrap">
              <table className="cle-table">
                <thead>
                  <tr>
                    <th scope="col">Clé</th>
                    <th scope="col">Statut</th>
                    <th scope="col">Créée le</th>
                    <th scope="col">Expire le</th>
                    <th scope="col">Révoquée le</th>
                    <th scope="col" className="cle-col-actions">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {cles.map((cle) => {
                    const status = getStatus(cle)
                    const editing = editingPk === cle.id
                    const confirming = confirmingRevokePk === cle.id
                    return (
                      <Fragment key={cle.id}>
                        <tr className={editing ? 'cle-row-editing' : undefined}>
                          <td>
                            <div className="cle-identity">
                              <span className={`cle-avatar cle-avatar-${status}`} aria-hidden="true">
                                <svg viewBox="0 0 24 24"><circle cx="8" cy="15" r="3.5" /><path d="M11 12l7-7M15 8l2 2" /></svg>
                              </span>
                              <span className="cle-identity-copy">
                                <strong title={cle.key_id}>{cle.key_id}</strong>
                                <small className="cle-mono" title={cle.cle_publique_encodee}>
                                  {maskPublicKey(cle.cle_publique_encodee)}
                                </small>
                              </span>
                            </div>
                          </td>
                          <td>
                            <span className={`cle-status cle-status-${status}`}><i />{STATUS_LABELS[status]}</span>
                          </td>
                          <td className="cle-date">{formatDate(cle.cree_le)}</td>
                          <td className="cle-date">{formatDate(cle.expire_le)}</td>
                          <td className="cle-date">{formatDate(cle.revoquee_le)}</td>
                          <td>
                            <div className="cle-actions">
                              {cle.revoquee_le ? (
                                <span className="cle-muted">—</span>
                              ) : confirming ? (
                                <>
                                  <button
                                    type="button"
                                    className="cle-action cle-action-confirm"
                                    disabled={busyPk !== null}
                                    onClick={() => void handleRevoke(cle.id)}
                                  >
                                    {busyPk === cle.id ? '…' : 'Confirmer'}
                                  </button>
                                  <button
                                    type="button"
                                    className="cle-action"
                                    disabled={busyPk !== null}
                                    onClick={() => setConfirmingRevokePk(null)}
                                  >
                                    Annuler
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    className="cle-action"
                                    disabled={busyPk !== null}
                                    onClick={() => void handleToggleActif(cle)}
                                  >
                                    {busyPk === cle.id ? '…' : cle.actif ? 'Désactiver' : 'Activer'}
                                  </button>
                                  <button
                                    type="button"
                                    className={`cle-action${editing ? ' cle-action-selected' : ''}`}
                                    disabled={busyPk !== null}
                                    onClick={() => {
                                      setConfirmingRevokePk(null)
                                      setEditingPk(editing ? null : cle.id)
                                      setEditingExpiration(toDateTimeLocalValue(cle.expire_le))
                                    }}
                                  >
                                    Expiration
                                  </button>
                                  <button
                                    type="button"
                                    className="cle-action cle-action-danger"
                                    disabled={busyPk !== null}
                                    onClick={() => {
                                      setEditingPk(null)
                                      setConfirmingRevokePk(cle.id)
                                    }}
                                  >
                                    Révoquer
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                        {editing && (
                          <tr className="cle-edit-row">
                            <td colSpan={6}>
                              <div className="cle-edit-bar">
                                <span className="cle-edit-label">
                                  Expiration de <strong className="cle-mono">{cle.key_id}</strong>
                                </span>
                                <input
                                  className="cle-input cle-input-sm"
                                  type="datetime-local"
                                  value={editingExpiration}
                                  onChange={(event) => setEditingExpiration(event.target.value)}
                                />
                                <button
                                  type="button"
                                  className="button button-primary cle-button-sm"
                                  disabled={busyPk === cle.id}
                                  onClick={() => void handleSaveExpiration(cle.id)}
                                >
                                  Enregistrer
                                </button>
                                <button
                                  type="button"
                                  className="button button-secondary cle-button-sm"
                                  disabled={busyPk === cle.id}
                                  onClick={() => {
                                    setEditingPk(null)
                                    setEditingExpiration('')
                                  }}
                                >
                                  Annuler
                                </button>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
