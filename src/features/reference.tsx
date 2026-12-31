import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import {
  getCountries,
  getCountrySystems,
  saveCountry,
  saveEducationSystem,
  setCountryActive,
  setEducationSystemActive,
} from '../api/reference.api'
import type {
  Country,
  CountryFormValues,
  EducationSystem,
  EducationSystemFormValues,
} from '../api/reference.api'
import { useAppToast } from '../app/providers'
import { PagedList } from '../components/ui/PagedList'
import './reference.css'

const PAGE_SIZE = 20
const SYSTEM_PAGE_SIZE = 8

function countLabel(count: number, singular: string, plural = singular + 's') {
  return `${count.toLocaleString('fr-FR')} ${count > 1 ? plural : singular}`
}

function suggestSystemCode(name: string, systems: EducationSystem[], editingId?: number) {
  const base = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50).replace(/-+$/g, '') || 'systeme-educatif'
  const existingCodes = new Set(systems
    .filter((system) => system.id !== editingId)
    .map((system) => system.code.toLowerCase()))

  let code = base
  let suffix = 2
  while (existingCodes.has(code.toLowerCase())) {
    const ending = `-${suffix}`
    code = `${base.slice(0, 50 - ending.length).replace(/-+$/g, '')}${ending}`
    suffix += 1
  }
  return code
}

function countryFacts(country: Country) {
  return [
    { label: 'Capitale', value: country.capitale || '—' },
    { label: 'Langue officielle', value: country.langue_officielle || '—' },
    { label: 'Devise', value: country.devise || '—' },
    { label: 'Indicatif', value: country.code_telephone || '—' },
  ]
}

export function CountriesSystemsPage() {
  const showToast = useAppToast()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<'active' | 'inactive' | ''>('')
  const [page, setPage] = useState(1)
  const [countries, setCountries] = useState<Country[]>([])
  const [total, setTotal] = useState(0)
  const [selectedId, setSelectedId] = useState('')
  const [systems, setSystems] = useState<EducationSystem[]>([])
  const [loading, setLoading] = useState(true)
  const [systemsLoading, setSystemsLoading] = useState(false)
  const [error, setError] = useState('')
  const [systemsError, setSystemsError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [countryDialog, setCountryDialog] = useState<Country | null | undefined>(undefined)
  const [systemDialog, setSystemDialog] = useState<EducationSystem | null | undefined>(undefined)
  const [busyId, setBusyId] = useState<string | number | null>(null)
  const selectedCountry = countries.find((country) => country.id === selectedId) || null

  useEffect(() => {
    let current = true
    const timer = window.setTimeout(() => {
      setLoading(true)
      setError('')
      getCountries({ search, status, page })
        .then((result) => {
          if (!current) return
          setCountries(result.results)
          setTotal(result.count)
          setSelectedId((selected) => result.results.some((country) => country.id === selected)
            ? selected
            : result.results[0]?.id || '')
        })
        .catch((reason: unknown) => {
          if (current) setError(reason instanceof Error ? reason.message : 'Impossible de charger les pays.')
        })
        .finally(() => { if (current) setLoading(false) })
    }, search ? 220 : 0)
    return () => { current = false; window.clearTimeout(timer) }
  }, [search, status, page, reloadKey])

  useEffect(() => {
    if (!selectedId) { setSystems([]); return }
    let current = true
    setSystemsLoading(true)
    setSystemsError('')
    getCountrySystems(selectedId)
      .then((result) => { if (current) setSystems(result.results) })
      .catch((reason: unknown) => {
        if (current) setSystemsError(reason instanceof Error ? reason.message : 'Impossible de charger les systèmes éducatifs.')
      })
      .finally(() => { if (current) setSystemsLoading(false) })
    return () => { current = false }
  }, [selectedId, reloadKey])

  async function saveCountryForm(values: CountryFormValues) {
    const id = countryDialog?.id || null
    const result = await saveCountry(id, values)
    setCountryDialog(undefined)
    setSelectedId(result.result.id)
    showToast(id ? 'Pays modifié.' : 'Pays créé.')
    setReloadKey((value) => value + 1)
  }

  async function saveSystemForm(values: EducationSystemFormValues) {
    if (!selectedCountry) return
    const id = systemDialog?.id || null
    await saveEducationSystem(selectedCountry.id, id, values)
    setSystemDialog(undefined)
    showToast(id ? 'Système éducatif modifié.' : 'Système éducatif créé.')
    setReloadKey((value) => value + 1)
  }

  async function toggleCountry(country: Country) {
    if (!window.confirm(`${country.actif ? 'Désactiver' : 'Activer'} le pays « ${country.nom} » ?`)) return
    setBusyId(country.id)
    try {
      await setCountryActive(country.id, !country.actif)
      showToast(country.actif ? 'Pays désactivé.' : 'Pays activé.')
      setReloadKey((value) => value + 1)
    } catch (reason) {
      showToast(reason instanceof Error ? reason.message : 'Impossible de modifier le pays.', 'error')
    } finally { setBusyId(null) }
  }

  async function toggleSystem(system: EducationSystem) {
    if (!window.confirm(`${system.actif ? 'Désactiver' : 'Activer'} le système « ${system.nom} » ?`)) return
    setBusyId(system.id)
    try {
      await setEducationSystemActive(system.id, !system.actif)
      showToast(system.actif ? 'Système éducatif désactivé.' : 'Système éducatif activé.')
      setReloadKey((value) => value + 1)
    } catch (reason) {
      showToast(reason instanceof Error ? reason.message : 'Impossible de modifier le système.', 'error')
    } finally { setBusyId(null) }
  }

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const activeSystems = systems.filter((system) => system.actif).length
  const programsTotal = systems.reduce((sum, system) => sum + (system.programs_count || 0), 0)

  return (
    <div className="reference-page">
      <header className="reference-header">
        <div className="reference-header-copy">
          <nav className="reference-crumbs" aria-label="Fil d’Ariane">
            <span>Référentiel</span>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Pays et systèmes éducatifs</span>
          </nav>
          <h1>Pays et systèmes éducatifs</h1>
          <p>Le catalogue des pays et leurs systèmes scolaires servent de socle au référentiel national.</p>
        </div>
        <div className="reference-header-actions">
          <a className="button button-secondary" href="#/apprentissage/referentiel-national?etape=01">
            Ouvrir le référentiel national
          </a>
          <button className="button button-primary" type="button" onClick={() => setCountryDialog(null)}>
            ＋ Ajouter un pays
          </button>
        </div>
      </header>

      <section className="reference-summary" aria-label="Vue d’ensemble du catalogue">
        <div className="reference-summary-cell">
          <span>Pays au catalogue</span>
          <strong>{countLabel(total, 'pays')}</strong>
          <small>{search || status ? 'Filtre actif' : 'Tous les pays enregistrés'}</small>
        </div>
        <div className="reference-summary-cell">
          <span>Système sélectionné</span>
          <strong>{selectedCountry ? selectedCountry.nom : '—'}</strong>
          <small>{selectedCountry ? `${selectedCountry.code_iso2} · ${selectedCountry.code_iso3}` : 'Choisissez un pays'}</small>
        </div>
        <div className="reference-summary-cell">
          <span>Systèmes du pays</span>
          <strong>{systemsLoading ? '…' : countLabel(systems.length, 'système')}</strong>
          <small>{systemsLoading ? 'Chargement…' : `${activeSystems} actif${activeSystems > 1 ? 's' : ''}`}</small>
        </div>
        <div className="reference-summary-cell">
          <span>Programmes rattachés</span>
          <strong>{systemsLoading ? '…' : countLabel(programsTotal, 'programme')}</strong>
          <small>Sur les systèmes du pays</small>
        </div>
      </section>

      <div className="reference-workspace">
        <section className="reference-panel reference-country-panel" aria-label="Catalogue des pays">
          <header className="reference-panel-head">
            <div>
              <h2>Pays</h2>
              <p>{countLabel(total, 'pays')} · page {page} sur {pages}</p>
            </div>
          </header>
          <div className="reference-country-toolbar">
            <label className="reference-country-search">
              <span className="sr-only">Rechercher un pays</span>
              <input
                type="search"
                value={search}
                onChange={(event) => { setSearch(event.target.value); setPage(1) }}
                placeholder="Nom, code ISO ou indicatif…"
              />
            </label>
            <label className="sr-only" htmlFor="country-status-filter">Filtrer les pays</label>
            <select
              id="country-status-filter"
              value={status}
              onChange={(event) => { setStatus(event.target.value as typeof status); setPage(1) }}
            >
              <option value="">Tous</option>
              <option value="active">Actifs</option>
              <option value="inactive">Désactivés</option>
            </select>
          </div>
          {error
            ? <div className="reference-inline-error" role="alert">{error}</div>
            : loading && countries.length === 0
              ? <div className="reference-list-message">Chargement des pays…</div>
              : countries.length === 0
                ? <div className="reference-list-message">Aucun pays ne correspond à cette recherche.</div>
                : (
                  <div className="reference-country-list" role="listbox" aria-label="Pays">
                    {countries.map((country) => (
                      <button
                        className={'reference-country-row' + (selectedId === country.id ? ' is-selected' : '')}
                        key={country.id}
                        type="button"
                        role="option"
                        aria-selected={selectedId === country.id}
                        onClick={() => setSelectedId(country.id)}
                      >
                        <span className="reference-country-flag">
                          {country.flag_url ? <img src={country.flag_url} alt="" /> : country.code_iso2}
                        </span>
                        <span className="reference-country-copy">
                          <strong>{country.nom}</strong>
                          <small>{country.code_iso2} · {country.code_iso3} · {countLabel(country.systems_count, 'système', 'systèmes')}</small>
                        </span>
                        <span className={'reference-state' + (country.actif ? ' is-active' : '')}>
                          {country.actif ? 'Actif' : 'Désactivé'}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
          <footer className="reference-country-pagination">
            <span>{countLabel(total, 'pays')}</span>
            <div className="reference-pagination-controls">
              <button className="button button-secondary" type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))}>Précédent</button>
              <span>{page}/{pages}</span>
              <button className="button button-secondary" type="button" disabled={page >= pages || loading} onClick={() => setPage((value) => Math.min(pages, value + 1))}>Suivant</button>
            </div>
          </footer>
        </section>

        <section className="reference-panel reference-detail-panel" aria-label="Détail du pays sélectionné">
          {!selectedCountry
            ? <div className="reference-list-message">Sélectionne un pays pour voir ses systèmes éducatifs.</div>
            : (
              <>
                <header className="reference-detail-header">
                  <div className="reference-detail-identity">
                    <span className="reference-detail-flag">
                      {selectedCountry.flag_url
                        ? <img src={selectedCountry.flag_url} alt={`Drapeau de ${selectedCountry.nom}`} />
                        : selectedCountry.code_iso2}
                    </span>
                    <div>
                      <span className="reference-kicker">Fiche pays</span>
                      <h2>{selectedCountry.nom}</h2>
                      <p>{selectedCountry.nom_officiel || 'Nom officiel non renseigné'}</p>
                    </div>
                  </div>
                  <div className="reference-detail-actions">
                    <button className="button button-secondary" type="button" onClick={() => setCountryDialog(selectedCountry)}>Modifier</button>
                    <button className="button button-secondary" type="button" disabled={busyId === selectedCountry.id} onClick={() => void toggleCountry(selectedCountry)}>
                      {selectedCountry.actif ? 'Désactiver' : 'Activer'}
                    </button>
                  </div>
                </header>

                <dl className="reference-country-facts">
                  {countryFacts(selectedCountry).map((fact) => (
                    <div key={fact.label}>
                      <dt>{fact.label}</dt>
                      <dd>{fact.value}</dd>
                    </div>
                  ))}
                </dl>

                <div className="reference-system-heading">
                  <div>
                    <span className="reference-kicker">Structure scolaire</span>
                    <h3>Systèmes éducatifs</h3>
                    <p>{countLabel(systems.length, 'système éducatif', 'systèmes éducatifs')} · {activeSystems} actif{activeSystems > 1 ? 's' : ''}</p>
                  </div>
                  <button className="button button-primary" type="button" onClick={() => setSystemDialog(null)}>Ajouter un système</button>
                </div>

                {systemsError
                  ? <div className="reference-inline-error" role="alert">{systemsError}</div>
                  : systemsLoading
                    ? <div className="reference-list-message">Chargement des systèmes…</div>
                    : systems.length === 0
                      ? (
                        <div className="reference-empty">
                          <strong>Aucun système éducatif</strong>
                          <span>Ajoute le système scolaire du pays pour commencer son référentiel.</span>
                        </div>
                      )
                      : (
                        <div className="reference-system-list">
                          <PagedList
                            items={systems}
                            pageSize={SYSTEM_PAGE_SIZE}
                            label={`Systèmes éducatifs — ${selectedCountry.nom}`}
                            renderItem={(system) => (
                              <article className="reference-system-card" key={system.id}>
                                <div className="reference-system-card-main">
                                  <span className="reference-system-icon" aria-hidden="true">SE</span>
                                  <div>
                                    <div className="reference-system-title-row">
                                      <h4>{system.nom}</h4>
                                      <span className={'reference-state' + (system.actif ? ' is-active' : '')}>
                                        {system.actif ? 'Actif' : 'Désactivé'}
                                      </span>
                                    </div>
                                    <p>{system.description || 'Aucune description'}</p>
                                    <small>Code {system.code} · {countLabel(system.programs_count, 'programme')}</small>
                                  </div>
                                </div>
                                <div className="reference-detail-actions">
                                  <button className="reference-text-action" type="button" onClick={() => setSystemDialog(system)}>Modifier</button>
                                  <button className="reference-text-action" type="button" disabled={busyId === system.id} onClick={() => void toggleSystem(system)}>
                                    {system.actif ? 'Désactiver' : 'Activer'}
                                  </button>
                                </div>
                              </article>
                            )}
                          />
                        </div>
                      )}
              </>
            )}
        </section>
      </div>

      {countryDialog !== undefined && <CountryDialog country={countryDialog} onClose={() => setCountryDialog(undefined)} onSave={saveCountryForm} />}
      {systemDialog !== undefined && selectedCountry && <SystemDialog system={systemDialog} systems={systems} countryName={selectedCountry.nom} onClose={() => setSystemDialog(undefined)} onSave={saveSystemForm} />}
    </div>
  )
}

function CountryDialog({ country, onClose, onSave }: { country: Country | null; onClose: () => void; onSave: (values: CountryFormValues) => Promise<void> }) {
  const [values, setValues] = useState<CountryFormValues>({
    code_iso2: country?.code_iso2 || '', code_iso3: country?.code_iso3 || '', code_telephone: country?.code_telephone || '',
    nom: country?.nom || '', nom_officiel: country?.nom_officiel || '', capitale: country?.capitale || '', devise: country?.devise || '',
    langue_officielle: country?.langue_officielle || '', actif: country?.actif ?? true,
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError('')
    try { await onSave(values) } catch (reason) { setError(reason instanceof Error ? reason.message : 'Le pays n’a pas pu être enregistré.') } finally { setSaving(false) }
  }
  function update(field: keyof CountryFormValues, value: string | boolean | File | null) { setValues((current) => ({ ...current, [field]: value })) }
  return (
    <DialogShell title={country ? 'Modifier le pays' : 'Ajouter un pays'} onClose={onClose}>
      <form className="reference-form" onSubmit={submit}>
        <div className="reference-form-grid">
          <label><span>Nom courant *</span><input autoFocus required value={values.nom} onChange={(event) => update('nom', event.target.value)} /></label>
          <label><span>Nom officiel</span><input value={values.nom_officiel} onChange={(event) => update('nom_officiel', event.target.value)} /></label>
          <label><span>Code ISO à 2 lettres *</span><input required maxLength={2} value={values.code_iso2} onChange={(event) => update('code_iso2', event.target.value.toUpperCase())} /></label>
          <label><span>Code ISO à 3 lettres *</span><input required maxLength={3} value={values.code_iso3} onChange={(event) => update('code_iso3', event.target.value.toUpperCase())} /></label>
          <label><span>Capitale</span><input value={values.capitale} onChange={(event) => update('capitale', event.target.value)} /></label>
          <label><span>Indicatif téléphonique</span><input value={values.code_telephone} onChange={(event) => update('code_telephone', event.target.value)} /></label>
          <label><span>Devise</span><input value={values.devise} onChange={(event) => update('devise', event.target.value)} /></label>
          <label><span>Langue officielle</span><input value={values.langue_officielle} onChange={(event) => update('langue_officielle', event.target.value)} /></label>
          <label className="reference-file-field"><span>Drapeau</span><input type="file" accept="image/*" onChange={(event) => update('drapeau', event.target.files?.[0] || null)} /></label>
          <label className="reference-checkbox"><input type="checkbox" checked={values.actif} onChange={(event) => update('actif', event.target.checked)} /><span>Pays actif</span></label>
        </div>
        {error && <div className="reference-inline-error" role="alert">{error}</div>}
        <DialogActions onClose={onClose} saving={saving} />
      </form>
    </DialogShell>
  )
}

function SystemDialog({ system, systems, countryName, onClose, onSave }: { system: EducationSystem | null; systems: EducationSystem[]; countryName: string; onClose: () => void; onSave: (values: EducationSystemFormValues) => Promise<void> }) {
  const [values, setValues] = useState<EducationSystemFormValues>({ code: system?.code || '', nom: system?.nom || '', description: system?.description || '', actif: system?.actif ?? true })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError('')
    try { await onSave({ ...values, code: values.code.trim() }) } catch (reason) { setError(reason instanceof Error ? reason.message : 'Le système n’a pas pu être enregistré.') } finally { setSaving(false) }
  }
  return (
    <DialogShell title={system ? 'Modifier le système éducatif' : 'Ajouter un système éducatif'} onClose={onClose}>
      <form className="reference-form" onSubmit={submit}>
        <p className="reference-dialog-parent">Pays sélectionné : <strong>{countryName}</strong></p>
        <div className="reference-form-grid">
          <label><span>Nom *</span><input autoFocus required value={values.nom} onChange={(event) => {
            const nom = event.target.value
            setValues((current) => ({ ...current, nom, code: suggestSystemCode(nom, systems, system?.id) }))
          }} /></label>
          <label><span>Code généré automatiquement *</span><input required maxLength={50} value={values.code} readOnly aria-describedby="system-code-help" placeholder="Saisissez d’abord le nom" /><small id="system-code-help">Créé à partir du nom. Un suffixe est ajouté si ce code existe déjà dans ce pays.</small></label>
          <label className="reference-form-wide"><span>Description</span><textarea rows={4} value={values.description} onChange={(event) => setValues((current) => ({ ...current, description: event.target.value }))} /></label>
          <label className="reference-checkbox"><input type="checkbox" checked={values.actif} onChange={(event) => setValues((current) => ({ ...current, actif: event.target.checked }))} /><span>Système actif</span></label>
        </div>
        {error && <div className="reference-inline-error" role="alert">{error}</div>}
        <DialogActions onClose={onClose} saving={saving} />
      </form>
    </DialogShell>
  )
}

function DialogShell({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [onClose])
  return (
    <div className="reference-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="reference-dialog" role="dialog" aria-modal="true" aria-labelledby="reference-dialog-title">
        <header className="reference-dialog-header">
          <div><span className="reference-kicker">Référentiel scolaire</span><h2 id="reference-dialog-title">{title}</h2></div>
          <button className="icon-button" type="button" aria-label="Fermer" onClick={onClose}>×</button>
        </header>
        {children}
      </section>
    </div>
  )
}

function DialogActions({ onClose, saving }: { onClose: () => void; saving: boolean }) {
  return (
    <div className="reference-dialog-actions">
      <button className="button button-secondary" type="button" onClick={onClose} disabled={saving}>Annuler</button>
      <button className="button button-primary" type="submit" disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
    </div>
  )
}
