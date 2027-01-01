import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Check, Coins, Cpu, Eye, Pencil, Plus, Search, Sparkles, X } from 'lucide-react'
import { GatewayDemoNotice, GatewayPageHeading, GatewayReadStatePanel, GatewayRecordsTable, GatewayStatusBadge } from '../components/GatewayPrimitives'
import type { GatewayPageState } from '../components/GatewayPrimitives'
import { gatewayAdminApi } from '../api'
import { DEMO_MODELS, DEMO_PROVIDERS } from '../demo-data'
import type { GatewayDemoStatus, GatewayModelView } from '../demo-data'
import { gatewaySectionColumns, gatewaySectionDescription } from '../routes'
import type { GatewayListPayload } from '../types'

type ModelDialog = 'new' | 'edit' | 'detail' | null
interface ModelDraft { name: string; provider: string; revision: string; maxOutputTokens: string; capabilities: string[]; status: GatewayDemoStatus; inputRate: string; outputRate: string }
const capabilityOptions = ['Texte', 'JSON', 'Vision', 'Audio', 'Outils']
const emptyDraft: ModelDraft = { name: '', provider: '', revision: '', maxOutputTokens: '4096', capabilities: ['Texte'], status: 'draft', inputRate: '', outputRate: '' }
const modelStatusLabels: Record<GatewayDemoStatus, string> = { active: 'Actif', degraded: 'Dégradé', suspended: 'Suspendu', draft: 'Brouillon' }

function demoModelPayload(): GatewayListPayload {
  return { rows: DEMO_MODELS.map((model) => ({ id: model.id, fields: { identifier: model.name, provider: model.provider, modelRevision: model.revision, lifecycle: modelStatusLabels[model.status], quality: model.quality } })) }
}

export function GatewayModelsPage() {
  const [state, setState] = useState<GatewayPageState<GatewayListPayload>>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [localDrafts, setLocalDrafts] = useState<GatewayModelView[]>([])
  const [query, setQuery] = useState('')
  const [providerFilter, setProviderFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [dialog, setDialog] = useState<ModelDialog>(null)
  const [selected, setSelected] = useState<GatewayModelView | null>(null)
  const [draft, setDraft] = useState<ModelDraft>(emptyDraft)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    gatewayAdminApi.readList('models')
      .then((result) => { if (active) setState(result.status === 'unavailable' ? { status: 'demo', data: demoModelPayload() } : result) })
      .catch(() => { if (active) setState({ status: 'error' }) })
    return () => { active = false }
  }, [attempt])

  const isDemo = state.status === 'demo'
  const providers = isDemo
    ? DEMO_PROVIDERS.map((provider) => provider.name)
    : state.status === 'ready'
      ? Array.from(new Set(state.data.rows.map((row) => String(row.fields.provider ?? '')).filter(Boolean)))
      : Array.from(new Set(localDrafts.map((model) => model.provider)))
  const displayedModels = useMemo(() => {
    const base = isDemo ? [...DEMO_MODELS] : []
    return [...localDrafts, ...base.filter((model) => !localDrafts.some((local) => local.id === model.id))].filter((model) => {
      const normalized = `${model.name} ${model.provider} ${model.revision} ${model.capabilities.join(' ')}`.toLowerCase()
      return normalized.includes(query.toLowerCase()) && (providerFilter === 'all' || model.provider === providerFilter) && (statusFilter === 'all' || model.status === statusFilter)
    })
  }, [isDemo, localDrafts, providerFilter, query, statusFilter])

  const filteredBackendRows = state.status === 'ready' ? state.data.rows.filter((row) => {
    const searchable = [row.id, ...Object.values(row.fields).map((value) => String(value ?? ''))].join(' ').toLowerCase()
    const lifecycle = String(row.fields.lifecycle ?? '').toLowerCase()
    const provider = String(row.fields.provider ?? '')
    const statusMatches = statusFilter === 'all'
      || (statusFilter === 'active' && (lifecycle.includes('actif') || lifecycle.includes('active')))
      || (statusFilter === 'degraded' && (lifecycle.includes('dégrad') || lifecycle.includes('degrad')))
      || (statusFilter === 'suspended' && lifecycle.includes('suspend'))
      || (statusFilter === 'draft' && (lifecycle.includes('brouillon') || lifecycle.includes('draft')))
    return searchable.includes(query.toLowerCase()) && (providerFilter === 'all' || provider === providerFilter) && statusMatches
  }) : []

  useEffect(() => {
    if (!dialog) return
    document.querySelector<HTMLInputElement>('.gateway-dialog input')?.focus()
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setDialog(null) }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [dialog])

  function openNew() { setDraft({ ...emptyDraft, provider: providers[0] ?? '' }); setSelected(null); setDialog('new') }
  function openEdit(model: GatewayModelView) {
    setSelected(model)
    setDraft({ name: model.name, provider: model.provider, revision: model.revision, maxOutputTokens: String(model.maxOutputTokens ?? 4096), capabilities: [...model.capabilities], status: model.status === 'degraded' ? 'draft' : model.status, inputRate: model.inputRate, outputRate: model.outputRate })
    setDialog('edit')
  }
  function saveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const model: GatewayModelView = { id: selected?.id ?? `local-model-${Date.now()}`, name: draft.name.trim(), provider: draft.provider, revision: draft.revision.trim(), status: draft.status, quality: 'À évaluer · brouillon local', maxOutputTokens: Number(draft.maxOutputTokens) || null, capabilities: draft.capabilities, inputRate: draft.inputRate.trim() || 'À confirmer', outputRate: draft.outputRate.trim() || 'À confirmer', updatedAt: 'Brouillon local', localDraft: true }
    setLocalDrafts((current) => [model, ...current.filter((item) => item.id !== model.id)])
    setNotice('Brouillon de modèle conservé dans cette page uniquement. Aucun changement n’a été envoyé au serveur.')
    setDialog(null)
  }
  function toggleCapability(capability: string) {
    setDraft((current) => ({ ...current, capabilities: current.capabilities.includes(capability) ? current.capabilities.filter((value) => value !== capability) : [...current.capabilities, capability] }))
  }

  const eligibleCount = DEMO_MODELS.filter((model) => model.status === 'active').length
  const reviewCount = DEMO_MODELS.filter((model) => model.status === 'degraded').length
  const suspendedCount = DEMO_MODELS.filter((model) => model.status === 'suspended').length
  const providerCount = new Set(DEMO_MODELS.map((model) => model.provider)).size

  return (
    <div className="ai-gateway-page">
      <GatewayPageHeading title="Modèles" description={gatewaySectionDescription('models')} eyebrow="GEST AI GATEWAY · SUPERADMIN" action={<button className="gateway-button gateway-button-primary" type="button" onClick={openNew}><Plus size={15} /> Ajouter un modèle</button>} />
      {isDemo && <GatewayDemoNotice />}
      {notice && <div className="gateway-local-action-notice" role="status"><Check size={16} /><span>{notice}</span><button type="button" aria-label="Fermer la notification" onClick={() => setNotice('')}>×</button></div>}
      <GatewayReadStatePanel state={state} onRetry={() => { setState({ status: 'loading' }); setAttempt((value) => value + 1) }} />

      {isDemo && <section className="gateway-summary-strip" aria-label="Synthèse des modèles">
        <article className="gateway-summary-tile"><span>Révisions suivies</span><strong>{DEMO_MODELS.length}</strong><small>Configurations de démonstration</small></article>
        <article className="gateway-summary-tile"><span>Admissibles</span><strong>{eligibleCount}</strong><small>Qualité valide · démo</small></article>
        <article className="gateway-summary-tile"><span>En réévaluation</span><strong>{reviewCount}</strong><small>Qualité à confirmer · démo</small></article>
        <article className="gateway-summary-tile"><span>Fournisseurs couverts</span><strong>{providerCount}</strong><small>{suspendedCount} suspendu{ suspendedCount > 1 ? 's' : ''} · démo</small></article>
      </section>}

      {(isDemo || state.status === 'ready' || localDrafts.length > 0) && <div className="gateway-catalog-toolbar">
        <label className="gateway-catalog-search"><Search size={15} /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher un modèle ou une révision…" aria-label="Rechercher un modèle ou une révision" /></label>
        <label className="gateway-catalog-filter"><span>Fournisseur</span><select value={providerFilter} onChange={(event) => setProviderFilter(event.target.value)}><option value="all">Tous</option>{providers.map((provider) => <option key={provider}>{provider}</option>)}</select></label>
        <label className="gateway-catalog-filter"><span>État</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">Tous les états</option><option value="active">Actif</option><option value="degraded">Dégradé</option><option value="suspended">Suspendu</option><option value="draft">Brouillon</option></select></label>
        {state.status === 'ready' && <span className="gateway-catalog-count">{filteredBackendRows.length} ligne{filteredBackendRows.length === 1 ? '' : 's'} chargée{filteredBackendRows.length === 1 ? '' : 's'}</span>}
      </div>}

      {(isDemo || localDrafts.length > 0) && (displayedModels.length ? <section className="gateway-entity-grid" aria-label="Liste des modèles">{displayedModels.map((model) => (
        <article className={'gateway-entity-card' + (model.localDraft ? ' is-local-draft' : '')} key={model.id}>
          <div className="gateway-entity-head"><span className="gateway-entity-mark gateway-entity-mark-model">{model.name.slice(0, 1).toUpperCase()}</span><div className="gateway-entity-title"><strong>{model.name}</strong><small>{model.provider} · révision {model.revision}</small></div><GatewayStatusBadge status={model.localDraft ? 'Brouillon local' : modelStatusLabels[model.status]} /></div>
          <dl className="gateway-entity-meta"><div><dt>Qualité</dt><dd>{model.quality}</dd></div><div><dt>Sortie maximale</dt><dd>{model.maxOutputTokens ? model.maxOutputTokens.toLocaleString('fr-FR') + ' tokens' : 'Non fournie'}</dd></div><div className="gateway-entity-meta-wide"><dt>Dernière mise à jour</dt><dd>{model.updatedAt}</dd></div><div><dt>Tarif entrée indicatif</dt><dd>{model.inputRate}</dd></div><div><dt>Tarif sortie indicatif</dt><dd>{model.outputRate}</dd></div></dl>
          <div className="gateway-tag-list" aria-label="Capacités">{model.capabilities.length ? model.capabilities.map((capability) => <span className="gateway-tag" key={capability}>{capability}</span>) : <span className="gateway-tag gateway-tag-muted">Capacités non fournies</span>}</div>
          <div className="gateway-entity-actions"><button className="gateway-button gateway-button-secondary" type="button" onClick={() => { setSelected(model); setDialog('detail') }}><Eye size={14} /> Fiche</button><button className="gateway-button gateway-button-secondary" type="button" onClick={() => openEdit(model)}><Pencil size={14} /> Préparer un changement</button></div>
          {model.localDraft && <small className="gateway-local-draft-label">Brouillon local · non appliqué</small>}
        </article>
      ))}</section> : <div className="gateway-empty" role="status"><strong>Aucun modèle trouvé</strong><p>Modifie la recherche ou les filtres.</p></div>)}

      {state.status === 'ready' && (filteredBackendRows.length === 0 && state.data.rows.length > 0 ? <div className="gateway-empty" role="status"><strong>Aucun modèle trouvé</strong><p>Modifie la recherche ou les filtres.</p></div> : <GatewayRecordsTable rows={filteredBackendRows} columns={gatewaySectionColumns('models')} sectionTitle="Modèles" />)}
      {state.status === 'ready' && localDrafts.length > 0 && <section className="gateway-local-drafts"><h2>Brouillons locaux</h2><p>Ces changements ne sont pas enregistrés côté Gateway.</p>{localDrafts.map((model) => <div key={model.id}><strong>{model.name}</strong><span>{model.provider} · {model.revision}</span><GatewayStatusBadge status="Brouillon local" /></div>)}</section>}
      <p className="gateway-catalog-footnote"><Cpu size={14} /> Les modèles ne deviennent admissibles qu’après vérification de leur révision, de leurs capacités et de leur preuve de qualité.</p>

      {dialog && <div className="gateway-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(null) }}><section className="gateway-dialog" role="dialog" aria-modal="true" aria-labelledby="gateway-model-dialog-title">
        <header><div><span className="gateway-section-kicker">CATALOGUE DES MODÈLES</span><h2 id="gateway-model-dialog-title">{dialog === 'detail' ? selected?.name : dialog === 'edit' ? 'Préparer une modification' : 'Ajouter un modèle'}</h2><p>{dialog === 'detail' ? 'Révision, capacités, qualité et tarifs disponibles.' : 'Le formulaire crée un brouillon local. Il ne modifie pas le catalogue côté serveur.'}</p></div><button className="gateway-icon-button" type="button" aria-label="Fermer" onClick={() => setDialog(null)}><X size={18} /></button></header>
        {dialog === 'detail' && selected ? <div className="gateway-dialog-body"><dl className="gateway-dialog-details"><div><dt>Fournisseur</dt><dd>{selected.provider}</dd></div><div><dt>Révision exacte</dt><dd>{selected.revision}</dd></div><div><dt>État</dt><dd>{selected.localDraft ? 'Brouillon local' : modelStatusLabels[selected.status]}</dd></div><div><dt>Sortie maximale</dt><dd>{selected.maxOutputTokens ? `${selected.maxOutputTokens.toLocaleString('fr-FR')} tokens` : 'Non fournie'}</dd></div><div className="wide"><dt>Capacités</dt><dd>{selected.capabilities.join(', ') || 'Non fournies'}</dd></div><div><dt>Tarif entrée</dt><dd>{selected.inputRate}</dd></div><div><dt>Tarif sortie</dt><dd>{selected.outputRate}</dd></div><div className="wide"><dt>Qualité</dt><dd>{selected.quality}</dd></div></dl><div className="gateway-secret-note"><Sparkles size={16} />Une preuve de qualité valide doit être associée à la révision exacte avant son admissibilité.</div></div> : <form className="gateway-dialog-form" onSubmit={saveDraft}><label>Identifiant du modèle<input required maxLength={120} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Ex. modèle-standard" /></label><label>Fournisseur<input required list="gateway-model-provider-options" value={draft.provider} onChange={(event) => setDraft({ ...draft, provider: event.target.value })} placeholder="Nom du fournisseur" /><datalist id="gateway-model-provider-options">{providers.map((provider) => <option key={provider} value={provider} />)}</datalist></label><label>Révision exacte<input required maxLength={120} value={draft.revision} onChange={(event) => setDraft({ ...draft, revision: event.target.value })} placeholder="Révision fournie par le fournisseur" /></label><label>Sortie maximale (tokens)<input type="number" min="1" max="1000000" value={draft.maxOutputTokens} onChange={(event) => setDraft({ ...draft, maxOutputTokens: event.target.value })} /></label><fieldset className="gateway-capability-field"><legend>Capacités</legend><div>{capabilityOptions.map((capability) => <button className={'gateway-capability-toggle' + (draft.capabilities.includes(capability) ? ' selected' : '')} key={capability} type="button" aria-pressed={draft.capabilities.includes(capability)} onClick={() => toggleCapability(capability)}>{draft.capabilities.includes(capability) && <Check size={12} />}{capability}</button>)}</div></fieldset><label>État visé<select value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value as GatewayDemoStatus })}><option value="draft">Brouillon</option><option value="active">Actif</option><option value="suspended">Suspendu</option></select></label><label>Tarif entrée indicatif<input value={draft.inputRate} onChange={(event) => setDraft({ ...draft, inputRate: event.target.value })} placeholder="Montant / 1 M tokens" /></label><label>Tarif sortie indicatif<input value={draft.outputRate} onChange={(event) => setDraft({ ...draft, outputRate: event.target.value })} placeholder="Montant / 1 M tokens" /></label><div className="gateway-secret-note wide"><Coins size={16} />Les tarifs sont indicatifs et doivent être confirmés avec leur source et période de validité.</div><div className="gateway-dialog-actions wide"><button className="gateway-button gateway-button-secondary" type="button" onClick={() => setDialog(null)}>Annuler</button><button className="gateway-button gateway-button-primary" type="submit">Enregistrer brouillon local</button></div></form>}
      </section></div>}
    </div>
  )
}
