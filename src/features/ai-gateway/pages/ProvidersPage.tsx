import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Activity, Eye, KeyRound, Pencil, Plus, Search, ShieldCheck, X } from 'lucide-react'
import { GatewayDemoNotice, GatewayPageHeading, GatewayReadStatePanel, GatewayRecordsTable, GatewayStatusBadge } from '../components/GatewayPrimitives'
import type { GatewayPageState } from '../components/GatewayPrimitives'
import { gatewayAdminApi } from '../api'
import { DEMO_PROVIDERS } from '../demo-data'
import type { GatewayDemoStatus, GatewayProviderView } from '../demo-data'
import { gatewaySectionColumns, gatewaySectionDescription } from '../routes'
import type { GatewayListPayload } from '../types'

type ProviderDialog = 'new' | 'edit' | 'detail' | null
interface ProviderDraft { name: string; kind: string; endpoint: string; timeoutSeconds: string; maxConcurrency: string; status: GatewayDemoStatus }
const emptyDraft: ProviderDraft = { name: '', kind: 'API compatible', endpoint: '', timeoutSeconds: '30', maxConcurrency: '8', status: 'draft' }
const providerStatusLabels: Record<GatewayDemoStatus, string> = { active: 'Actif', degraded: 'Dégradé', suspended: 'Suspendu', draft: 'Brouillon' }

function demoProviderPayload(): GatewayListPayload {
  return { rows: DEMO_PROVIDERS.map((provider) => ({ id: provider.id, fields: { identifier: provider.name, type: provider.kind, lifecycle: providerStatusLabels[provider.status], health: provider.health, secretAvailable: provider.secretAvailable } })) }
}

export function GatewayProvidersPage() {
  const [state, setState] = useState<GatewayPageState<GatewayListPayload>>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [localDrafts, setLocalDrafts] = useState<GatewayProviderView[]>([])
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [dialog, setDialog] = useState<ProviderDialog>(null)
  const [selected, setSelected] = useState<GatewayProviderView | null>(null)
  const [draft, setDraft] = useState<ProviderDraft>(emptyDraft)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    gatewayAdminApi.readList('providers')
      .then((result) => { if (active) setState(result.status === 'unavailable' ? { status: 'demo', data: demoProviderPayload() } : result) })
      .catch(() => { if (active) setState({ status: 'error' }) })
    return () => { active = false }
  }, [attempt])

  const isDemo = state.status === 'demo'
  const displayedProviders = useMemo(() => {
    const base = isDemo ? [...DEMO_PROVIDERS] : []
    return [...localDrafts, ...base.filter((provider) => !localDrafts.some((local) => local.id === provider.id))].filter((provider) => {
      const normalized = `${provider.name} ${provider.kind} ${provider.endpoint} ${provider.models.join(' ')}`.toLowerCase()
      return normalized.includes(query.toLowerCase()) && (statusFilter === 'all' || provider.status === statusFilter)
    })
  }, [isDemo, localDrafts, query, statusFilter])

  const filteredBackendRows = state.status === 'ready' ? state.data.rows.filter((row) => {
    const searchable = [row.id, ...Object.values(row.fields).map((value) => String(value ?? ''))].join(' ').toLowerCase()
    const lifecycle = String(row.fields.lifecycle ?? '').toLowerCase()
    const statusMatches = statusFilter === 'all'
      || (statusFilter === 'active' && (lifecycle.includes('actif') || lifecycle.includes('active')))
      || (statusFilter === 'degraded' && (lifecycle.includes('dégrad') || lifecycle.includes('degrad')))
      || (statusFilter === 'suspended' && lifecycle.includes('suspend'))
      || (statusFilter === 'draft' && (lifecycle.includes('brouillon') || lifecycle.includes('draft')))
    return searchable.includes(query.toLowerCase()) && statusMatches
  }) : []

  useEffect(() => {
    if (!dialog) return
    document.querySelector<HTMLInputElement>('.gateway-dialog input')?.focus()
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setDialog(null) }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [dialog])

  function openNew() { setDraft(emptyDraft); setSelected(null); setDialog('new') }
  function openEdit(provider: GatewayProviderView) {
    setSelected(provider)
    setDraft({ name: provider.name, kind: provider.kind, endpoint: provider.endpoint.startsWith('http') ? provider.endpoint : '', timeoutSeconds: String(provider.timeoutSeconds ?? 30), maxConcurrency: String(provider.maxConcurrency ?? 8), status: provider.status === 'degraded' ? 'draft' : provider.status })
    setDialog('edit')
  }
  function saveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const provider: GatewayProviderView = {
      id: selected?.id ?? `local-provider-${Date.now()}`, name: draft.name.trim(), kind: draft.kind, endpoint: draft.endpoint.trim(), status: draft.status,
      health: 'Non testé · brouillon local', secretAvailable: null, models: selected?.models ?? [], updatedAt: 'Brouillon local',
      timeoutSeconds: Number(draft.timeoutSeconds) || 30, maxConcurrency: Number(draft.maxConcurrency) || 8, localDraft: true,
    }
    setLocalDrafts((current) => [provider, ...current.filter((item) => item.id !== provider.id)])
    setNotice('Brouillon enregistré dans cette page uniquement. Aucun changement n’a été envoyé au serveur.')
    setDialog(null)
  }
  function reportTestNotRun() { setNotice('Test non lancé : l’API de test fournisseur n’est pas encore intégrée.') }

  const activeCount = DEMO_PROVIDERS.filter((provider) => provider.status === 'active').length
  const degradedCount = DEMO_PROVIDERS.filter((provider) => provider.status === 'degraded').length
  const suspendedCount = DEMO_PROVIDERS.filter((provider) => provider.status === 'suspended').length

  return (
    <div className="ai-gateway-page">
      <GatewayPageHeading title="Fournisseurs" description={gatewaySectionDescription('providers')} eyebrow="GEST AI GATEWAY · SUPERADMIN" action={<button className="gateway-button gateway-button-primary" type="button" onClick={openNew}><Plus size={15} /> Ajouter un fournisseur</button>} />
      {isDemo && <GatewayDemoNotice />}
      {notice && <div className="gateway-local-action-notice" role="status"><ShieldCheck size={16} /><span>{notice}</span><button type="button" aria-label="Fermer la notification" onClick={() => setNotice('')}>×</button></div>}
      <GatewayReadStatePanel state={state} onRetry={() => { setState({ status: 'loading' }); setAttempt((value) => value + 1) }} />

      {isDemo && <section className="gateway-summary-strip" aria-label="Synthèse des fournisseurs">
        <article className="gateway-summary-tile"><span>Fournisseurs suivis</span><strong>{DEMO_PROVIDERS.length}</strong><small>Configurations de démonstration</small></article>
        <article className="gateway-summary-tile"><span>Actifs</span><strong>{activeCount}</strong><small>Éligibles au routage · démo</small></article>
        <article className="gateway-summary-tile"><span>Dégradés</span><strong>{degradedCount}</strong><small>À surveiller · démo</small></article>
        <article className="gateway-summary-tile"><span>Suspendus</span><strong>{suspendedCount}</strong><small>Hors routage · démo</small></article>
      </section>}

      {(isDemo || state.status === 'ready' || localDrafts.length > 0) && <div className="gateway-catalog-toolbar">
        <label className="gateway-catalog-search"><Search size={15} /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher un fournisseur…" aria-label="Rechercher un fournisseur" /></label>
        <label className="gateway-catalog-filter"><span>État</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">Tous les états</option><option value="active">Actif</option><option value="degraded">Dégradé</option><option value="suspended">Suspendu</option><option value="draft">Brouillon</option></select></label>
        <span className="gateway-catalog-count">{state.status === 'ready' ? `${filteredBackendRows.length} ligne${filteredBackendRows.length === 1 ? '' : 's'} chargée${filteredBackendRows.length === 1 ? '' : 's'}` : `${displayedProviders.length} résultat${displayedProviders.length === 1 ? '' : 's'}`}</span>
      </div>}

      {(isDemo || localDrafts.length > 0) && (displayedProviders.length ? <section className="gateway-entity-grid" aria-label="Liste des fournisseurs">{displayedProviders.map((provider) => (
        <article className={'gateway-entity-card' + (provider.localDraft ? ' is-local-draft' : '')} key={provider.id}>
          <div className="gateway-entity-head"><span className={'gateway-entity-mark provider-mark-' + provider.name.toLowerCase().split(' ')[0]}>{provider.name.slice(0, 1)}</span><div className="gateway-entity-title"><strong>{provider.name}</strong><small>{provider.kind}</small></div><GatewayStatusBadge status={provider.localDraft ? 'Brouillon local' : providerStatusLabels[provider.status]} /></div>
          <dl className="gateway-entity-meta"><div><dt>État de santé</dt><dd>{provider.health}</dd></div><div><dt>Référence de secret</dt><dd>{provider.secretAvailable === true ? 'Référence disponible · valeur masquée' : provider.secretAvailable === false ? 'Non disponible' : 'Non vérifiée'}</dd></div><div className="gateway-entity-meta-wide"><dt>Point de terminaison</dt><dd>{provider.endpoint || 'Endpoint non fourni'}</dd></div><div><dt>Délai</dt><dd>{provider.timeoutSeconds ? `${provider.timeoutSeconds} secondes` : 'Non fourni'}</dd></div><div><dt>Concurrence</dt><dd>{provider.maxConcurrency ?? 'Non fournie'}</dd></div><div className="gateway-entity-meta-wide"><dt>Dernière mise à jour</dt><dd>{provider.updatedAt}</dd></div></dl>
          <div className="gateway-tag-list" aria-label="Modèles associés">{provider.models.length ? provider.models.map((model) => <span className="gateway-tag" key={model}>{model}</span>) : <span className="gateway-tag gateway-tag-muted">Aucun modèle fourni</span>}</div>
          <div className="gateway-entity-actions"><button className="gateway-button gateway-button-secondary" type="button" onClick={() => { setSelected(provider); setDialog('detail') }}><Eye size={14} /> Détails</button><button className="gateway-button gateway-button-secondary" type="button" onClick={() => openEdit(provider)}><Pencil size={14} /> Préparer un changement</button></div>
          {provider.localDraft && <small className="gateway-local-draft-label">Brouillon local · non appliqué</small>}
        </article>
      ))}</section> : <div className="gateway-empty" role="status"><strong>Aucun fournisseur trouvé</strong><p>Modifie la recherche ou le filtre d’état.</p></div>)}

      {state.status === 'ready' && (filteredBackendRows.length === 0 && state.data.rows.length > 0 ? <div className="gateway-empty" role="status"><strong>Aucun fournisseur trouvé</strong><p>Modifie la recherche ou le filtre d’état.</p></div> : <GatewayRecordsTable rows={filteredBackendRows} columns={gatewaySectionColumns('providers')} sectionTitle="Fournisseurs" />)}
      {state.status === 'ready' && localDrafts.length > 0 && <section className="gateway-local-drafts"><h2>Brouillons locaux</h2><p>Ces changements ne sont pas enregistrés côté Gateway.</p>{localDrafts.map((provider) => <div key={provider.id}><strong>{provider.name}</strong><span>{provider.kind} · {provider.endpoint}</span><GatewayStatusBadge status="Brouillon local" /></div>)}</section>}
      <p className="gateway-catalog-footnote"><KeyRound size={14} /> Les clés API ne sont jamais affichées. Leur gestion et les tests de connexion restent côté serveur.</p>

      {dialog && <div className="gateway-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(null) }}><section className="gateway-dialog" role="dialog" aria-modal="true" aria-labelledby="gateway-provider-dialog-title">
        <header><div><span className="gateway-section-kicker">FOURNISSEUR IA</span><h2 id="gateway-provider-dialog-title">{dialog === 'detail' ? selected?.name : dialog === 'edit' ? 'Préparer une modification' : 'Ajouter un fournisseur'}</h2><p>{dialog === 'detail' ? 'Détails de configuration disponibles.' : 'Le formulaire crée un brouillon local. Il ne contacte pas le serveur.'}</p></div><button className="gateway-icon-button" type="button" aria-label="Fermer" onClick={() => setDialog(null)}><X size={18} /></button></header>
        {dialog === 'detail' && selected ? <div className="gateway-dialog-body"><dl className="gateway-dialog-details"><div><dt>Type</dt><dd>{selected.kind}</dd></div><div><dt>État visé</dt><dd>{selected.localDraft ? 'Brouillon local' : providerStatusLabels[selected.status]}</dd></div><div className="wide"><dt>Endpoint</dt><dd>{selected.endpoint || 'Non fourni par le backend'}</dd></div><div><dt>Délai maximal</dt><dd>{selected.timeoutSeconds ? `${selected.timeoutSeconds} secondes` : 'Non fourni'}</dd></div><div><dt>Requêtes simultanées</dt><dd>{selected.maxConcurrency ?? 'Non fourni'}</dd></div><div><dt>Référence de secret</dt><dd>{selected.secretAvailable === true ? 'Présente · valeur masquée' : selected.secretAvailable === false ? 'Absente' : 'Non vérifiée'}</dd></div><div className="wide"><dt>Modèles associés</dt><dd>{selected.models.join(', ') || 'Non fournis'}</dd></div></dl><div className="gateway-secret-note"><KeyRound size={16} />La valeur complète d’une clé reste exclusivement dans le gestionnaire de secrets côté serveur.</div><button className="gateway-button gateway-button-secondary gateway-dialog-full-button" type="button" onClick={reportTestNotRun}><Activity size={14} /> Tester la connexion</button></div> : <form className="gateway-dialog-form" onSubmit={saveDraft}><label>Nom du fournisseur<input required maxLength={100} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Ex. Fournisseur interne" /></label><label>Type d’intégration<select value={draft.kind} onChange={(event) => setDraft({ ...draft, kind: event.target.value })}><option>API compatible</option><option>API native</option><option>Déploiement local</option></select></label><label className="wide">Endpoint autorisé<input required type="url" value={draft.endpoint} onChange={(event) => setDraft({ ...draft, endpoint: event.target.value })} placeholder="https://api.exemple.test/v1" /></label><label>Délai maximal (secondes)<input type="number" min="1" max="300" value={draft.timeoutSeconds} onChange={(event) => setDraft({ ...draft, timeoutSeconds: event.target.value })} /></label><label>Requêtes simultanées<input type="number" min="1" max="500" value={draft.maxConcurrency} onChange={(event) => setDraft({ ...draft, maxConcurrency: event.target.value })} /></label><label>État visé<select value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value as GatewayDemoStatus })}><option value="draft">Brouillon</option><option value="active">Actif</option><option value="suspended">Suspendu</option></select></label><div className="gateway-secret-note wide"><KeyRound size={16} />Aucune clé API n’est saisie ici. Le secret devra être enregistré par le gestionnaire côté serveur.</div><div className="gateway-dialog-actions wide"><button className="gateway-button gateway-button-secondary" type="button" onClick={() => setDialog(null)}>Annuler</button><button className="gateway-button gateway-button-primary" type="submit">Enregistrer brouillon local</button></div></form>}
      </section></div>}
    </div>
  )
}
