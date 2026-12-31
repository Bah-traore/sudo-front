import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError } from '../api/client'
import { useAppToast } from '../app/providers'
import {
  getAdminAssetList,
  getAdminContentList,
  getAdminResourceList,
  updateAdminContentStatus,
  updateAdminResourceStatus,
} from '../api/admin-lists.api'
import type {
  AdminListRow,
  AssetListPayload,
  ContentListPayload,
  ResourceListPayload,
} from '../api/admin-lists.api'
import { getFangaSources } from '../api/fanga.api'
import type { FangaResourceRef, FangaSource, FangaType } from '../api/fanga.api'
import { AdminModelFormDialog } from './admin-model-form-dialog'
import { LessonPlacementDialog } from './lesson-placement-dialog'
import { ExercisePlacementDialog } from './exercise-placement-dialog'
import { FangaPublicationDialog } from './fanga-publication-dialog'
import { FangaSource as FangaSourceBadge } from './fanga-source'
import { ContributorsManagementPage } from './contributors-management-page'
import { FangaContractsPage } from './fanga-contracts-page'
import './admin-list-page.css'

interface AdminListPageProps {
  contentKind?: string
  resourceKind?: string
  assetTool?: string
}

type ListData = ContentListPayload | ResourceListPayload | AssetListPayload

function readRouteHash() {
  return window.location.hash || '#/apprentissage/programmes'
}

function routeParts(hash: string) {
  const url = new URL(hash.startsWith('#') ? hash.slice(1) : hash, window.location.origin)
  return { pathname: url.pathname.replace(/\/$/, ''), params: url.searchParams }
}

function buildHash(pathname: string, values: Record<string, string>) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) if (value) params.set(key, value)
  return `#${pathname}${params.size ? `?${params.toString()}` : ''}`
}

function statusTone(value: string) {
  const normalized = value.toLowerCase()
  if (['publie', 'published', 'actif', 'active'].includes(normalized)) return 'is-good'
  if (['masque', 'hidden', 'archive', 'archived', 'inactive', 'désactivé'].includes(normalized)) return 'is-muted'
  return 'is-draft'
}

function formatStatus(value: string) {
  return ({ PUBLIE: 'Publié', BROUILLON: 'Brouillon', EN_ATTENTE: 'À modérer', MASQUE: 'Masqué', ARCHIVE: 'Archivé' } as Record<string, string>)[value] || value || 'Enregistré'
}

function describeActionError(reason: unknown, fallback: string) {
  if (!(reason instanceof Error)) return fallback
  if (reason instanceof ApiError && Array.isArray(reason.details?.blockers)) {
    const blockers = reason.details.blockers.filter((item): item is string => typeof item === 'string')
    if (blockers.length) return `${reason.message} ${blockers.join(' · ')}`
  }
  return reason.message || fallback
}

function readFilters(params: URLSearchParams) {
  return { q: params.get('q') || '', status: params.get('status') || '', subject: params.get('subject') || '', sansSource: params.get('sans_source') === '1', page: params.get('page') || '1' }
}

export function AdminListPage({ contentKind, resourceKind, assetTool }: AdminListPageProps) {
  if (assetTool === 'contributeurs') return <ContributorsManagementPage />
  if (assetTool === 'contrats-fanga') return <FangaContractsPage />
  return <GenericAdminListPage contentKind={contentKind} resourceKind={resourceKind} assetTool={assetTool} />
}

function GenericAdminListPage({ contentKind, resourceKind, assetTool }: AdminListPageProps) {
  const toast = useAppToast()
  const [hash, setHash] = useState(readRouteHash)
  const [data, setData] = useState<ListData | null>(null)
  const [fangaSources, setFangaSources] = useState<Record<string, FangaSource | null>>({})
  const [queryInput, setQueryInput] = useState('')
  const [statusInput, setStatusInput] = useState('')
  const [subjectInput, setSubjectInput] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [selectedRow, setSelectedRow] = useState<AdminListRow | null>(null)
  const [modelFormUrl, setModelFormUrl] = useState('')
  const [modelFormDeleteUrl, setModelFormDeleteUrl] = useState('')
  const [modelFormSource, setModelFormSource] = useState<FangaSource | null | undefined>(undefined)
  const [placementLessonId, setPlacementLessonId] = useState<number | null>(null)
  const [placementExerciseId, setPlacementExerciseId] = useState<number | null>(null)
  const [publicationIssue, setPublicationIssue] = useState<{ row: AdminListRow; blockers: string[] } | null>(null)
  const [fangaTarget, setFangaTarget] = useState<{ type: FangaType; row: AdminListRow } | null>(null)
  const [showCreateHelp, setShowCreateHelp] = useState(false)
  const [busyRow, setBusyRow] = useState<number | null>(null)

  useEffect(() => {
    const syncRoute = () => setHash(readRouteHash())
    window.addEventListener('hashchange', syncRoute)
    return () => window.removeEventListener('hashchange', syncRoute)
  }, [])

  const current = useMemo(() => routeParts(hash), [hash])
  const filters = useMemo(() => readFilters(current.params), [current])

  useEffect(() => {
    setQueryInput(filters.q)
    setStatusInput(filters.status)
    setSubjectInput(filters.subject)
  }, [filters.q, filters.status, filters.subject])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    const request = contentKind
      ? getAdminContentList(contentKind, { q: filters.q, status: filters.status, page: filters.page, sans_source: filters.sansSource })
      : resourceKind
        ? getAdminResourceList(resourceKind, { q: filters.q, status: filters.status, subject: filters.subject, page: filters.page })
        : getAdminAssetList(assetTool || '')
    request.then(async (response) => {
      if (!active) return
      setData(response)
      setFangaSources({})
      const resources: FangaResourceRef[] = contentKind && response && 'rows' in response
        ? response.rows.flatMap((row): FangaResourceRef[] => {
          const type = ({ lecons: 'lecon', exercices: 'exercice', sujets: 'sujet' } as Record<string, FangaType>)[contentKind]
          if (type === 'exercice') return [
            { type, id: row.id }, { type: 'correction_exercice' as const, id: row.id },
          ]
          return type ? [{ type, id: row.id }] : contentKind === 'videos' ? [{ type: 'video_legacy', id: row.id }] : []
        })
        : resourceKind === 'corrections' && response && 'rows' in response
          ? response.rows.map((row) => ({ type: 'correction', id: row.id }))
          : []
      if (resources.length) {
        try {
          const sourceResponse = await getFangaSources(resources)
          if (active) setFangaSources(sourceResponse.sources)
        } catch {
          if (active) setFangaSources(Object.fromEntries(resources.map((resource) => [`${resource.type}:${resource.id}`, null])))
        }
      }
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Impossible de charger cette liste.')
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [contentKind, resourceKind, assetTool, filters.q, filters.status, filters.subject, filters.sansSource, filters.page, refreshKey])

  function submitFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    window.location.hash = buildHash(current.pathname, { q: queryInput.trim(), status: statusInput, subject: subjectInput, sans_source: filters.sansSource ? '1' : '', page: '1' })
  }

  async function changeContentStatus(row: AdminListRow) {
    if (!contentKind || busyRow === row.id) return
    setBusyRow(row.id)
    try {
      let target = row.published ? 'draft' : 'published'
      if (contentKind === 'communaute') target = row.status_target || (row.state_value === 'PUBLIE' ? 'MASQUE' : 'PUBLIE')
      if (contentKind === 'videos') target = row.state_value === 'BROUILLON' ? 'published' : 'draft'
      const fangaType = ({ lecons: 'lecon', exercices: 'exercice', sujets: 'sujet', videos: 'video_legacy' } as Record<string, FangaType>)[contentKind]
      if (target === 'published' && fangaType) {
        setFangaTarget({
          type: fangaType,
          row,
        })
        return
      }
      const response = await updateAdminContentStatus(row, contentKind, target)
      toast(response.message)
      setRefreshKey((key) => key + 1)
    } catch (reason) {
      if (
        reason instanceof ApiError
        && reason.code === 'publication_blocked'
        && Array.isArray(reason.details?.blockers)
      ) {
        setPublicationIssue({
          row,
          blockers: reason.details.blockers.filter((item): item is string => typeof item === 'string'),
        })
      }
      toast(describeActionError(reason, 'Le statut n’a pas pu être modifié.'), 'error')
    } finally {
      setBusyRow(null)
    }
  }

  async function changeResourceStatus(row: AdminListRow) {
    if (busyRow === row.id) return
    setBusyRow(row.id)
    try {
      const response = await updateAdminResourceStatus(row)
      toast(response.message)
      setRefreshKey((key) => key + 1)
    } catch (reason) {
      toast(reason instanceof Error ? reason.message : 'Le statut n’a pas pu être modifié.', 'error')
    } finally {
      setBusyRow(null)
    }
  }

  function openEditor(row: AdminListRow) {
    if (contentKind === 'lecons') {
      window.location.hash = `#/apprentissage/lecons/${encodeURIComponent(String(row.id))}/edit`
    } else if (contentKind === 'exercices' && row.curriculum_id) {
      window.location.hash = `#/apprentissage/exercices/${encodeURIComponent(String(row.id))}/edit?curriculum=${row.curriculum_id}`
    } else if (row.editor_api_url) {
      setModelFormUrl(row.editor_api_url)
      setModelFormDeleteUrl(row.delete_api_url || '')
      setModelFormSource(contentKind === 'sujets'
        ? fangaSources[`sujet:${row.id}`] ?? null
        : contentKind === 'videos' ? fangaSources[`video_legacy:${row.id}`] ?? null : undefined)
    } else {
      setSelectedRow(row)
    }
  }

  function startCreate() {
    if (content?.create_api_url) {
      setModelFormSource(undefined)
      setModelFormUrl(content.create_api_url)
      setModelFormDeleteUrl('')
      return
    }
    if (contentKind !== 'lecons' && contentKind !== 'exercices') return
    setShowCreateHelp(true)
  }

  function onFormSaved(message: string) {
    setModelFormUrl('')
    setModelFormDeleteUrl('')
    toast(message)
    setRefreshKey((key) => key + 1)
  }

  function pageLink(page: number) {
    return buildHash(current.pathname, { q: filters.q, status: filters.status, subject: filters.subject, sans_source: filters.sansSource ? '1' : '', page: String(page) })
  }

  if (loading && !data) return <div className="admin-list-loading" role="status">Chargement des contenus…</div>
  if (error && !data) return <section className="admin-list-error" role="alert"><span className="admin-list-eyebrow">ESPACE DE GESTION</span><h1>La liste ne s’ouvre pas</h1><p>{error}</p><button className="admin-list-button is-primary" type="button" onClick={() => setRefreshKey((key) => key + 1)}>Réessayer</button></section>

  const content = contentKind ? data as ContentListPayload | null : null
  const resource = resourceKind ? data as ResourceListPayload | null : null
  const assets = !contentKind && !resourceKind ? data as AssetListPayload | null : null
  const title = content?.title || resource?.title || assets?.tool.title || 'Ressources pédagogiques'
  const description = content?.description || resource?.description || assets?.tool.description || ''
  const total = content?.total_count ?? resource?.total_count ?? assets?.tool.count ?? 0
  const countLabel = content ? `${total} résultat${total === 1 ? '' : 's'}` : `${total} élément${total === 1 ? '' : 's'}`

  return <div className="admin-list-page">
    <section className="admin-list-hero"><div><span className="admin-list-eyebrow">CONTENUS PÉDAGOGIQUES</span><h1>{title}</h1><p>{description}</p></div>
      {(content?.create_api_url || contentKind === 'lecons' || contentKind === 'exercices') && <button className="admin-list-button is-primary" type="button" onClick={startCreate}><span aria-hidden="true">＋</span> {content?.create_label || `Ajouter ${title.toLocaleLowerCase('fr')}`}</button>}
    </section>

    {content && <nav className="admin-list-tabs" aria-label="Rubriques de contenu">{content.nav_items.map((item) => <a className={`admin-list-tab${item.key === contentKind ? ' is-active' : ''}`} href={`#/apprentissage/contenus/${item.key}`} key={item.key}><span>{item.title}</span><strong>{item.count}</strong></a>)}</nav>}
    {resource && <nav className="admin-list-tabs" aria-label="Structure pédagogique">{resource.nav_items.map((item) => <a className={`admin-list-tab${item.key === resourceKind ? ' is-active' : ''}`} href={`#/apprentissage/structure/${encodeURIComponent(item.key)}`} key={item.key}><span>{item.title}</span><strong>{item.count}</strong></a>)}</nav>}
    {assets && <nav className="admin-list-tabs" aria-label="Ressources et suivi">{[
      ['medias', 'Médias et traductions'], ['sujets', 'Sujets et accès Premium'], ['personnages', 'Personnages et animations'], ['badges', 'Badges'], ['suivi', 'Suivi de l’activité'], ['premium', 'Offres Premium'], ['contributeurs', 'Contributeurs pédagogiques'], ['contrats-fanga', 'Gestion des contrats Fanga'], ['filieres', 'Filières Fanga'],
    ].map(([key, label]) => <a className={`admin-list-tab${key === assetTool ? ' is-active' : ''}`} href={`#/apprentissage/ressources/${key}`} key={key}>{label}</a>)}</nav>}

    <section className="admin-list-panel">
      <div className="admin-list-panel-head"><div><h2>{assets ? 'Rubriques enregistrées' : 'Données enregistrées'}</h2><p>{countLabel}</p></div>{(content?.create_api_url || contentKind === 'lecons' || contentKind === 'exercices') && <button className="admin-list-button is-secondary" type="button" onClick={startCreate}><span aria-hidden="true">✦</span> Parcours de création React</button>}</div>

      {(content || resource) && <form className="admin-list-filters" onSubmit={submitFilters}>
        <label className="admin-list-search"><span className="sr-only">Rechercher</span><input value={queryInput} onChange={(event) => setQueryInput(event.target.value)} placeholder="Rechercher par titre, matière ou contenu…" /></label>
        {resource && <label className="admin-list-select"><span className="sr-only">Matière</span><select value={subjectInput} onChange={(event) => setSubjectInput(event.target.value)}><option value="">Toutes les matières</option>{resource.subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.nom}</option>)}</select></label>}
        <label className="admin-list-select"><span className="sr-only">Statut</span><select value={statusInput} onChange={(event) => setStatusInput(event.target.value)}><option value="">Tous les statuts</option>
          {contentKind === 'communaute' ? <><option value="pending">À modérer</option><option value="published">Publiées</option><option value="hidden">Masquées</option></> : contentKind === 'videos' ? <><option value="published">Publiées</option><option value="draft">Brouillons</option><option value="archived">Archivées</option></> : <><option value="published">Publiés</option><option value="draft">Brouillons</option></>}
        </select></label>{content && ['lecons', 'exercices', 'sujets', 'videos'].includes(contentKind || '') && <label className="admin-list-source-filter"><input type="checkbox" checked={filters.sansSource} onChange={(event) => { window.location.hash = buildHash(current.pathname, { q: filters.q, status: filters.status, sans_source: event.target.checked ? '1' : '', page: '1' }) }} /><span>Sans source</span></label>}<button className="admin-list-button is-secondary" type="submit"><span aria-hidden="true">⌕</span> Rechercher</button>
      </form>}

      {loading && data && <div className="admin-list-refresh" role="status">Actualisation…</div>}
      {error && data && <div className="admin-list-inline-error" role="alert">{error}</div>}

      {content && <div className="admin-list-table-wrap"><table className="admin-list-table"><thead><tr><th>Titre</th><th>Rattachement</th><th>Statut</th><th>Action</th></tr></thead><tbody>
        {content.rows.map((row) => <tr key={row.id}><td><strong>{row.title}</strong><small>{row.detail}</small>{['lecons', 'exercices', 'sujets', 'videos'].includes(contentKind || '') && <FangaSourceBadge compact source={fangaSources[`${contentKind === 'lecons' ? 'lecon' : contentKind === 'exercices' ? 'exercice' : contentKind === 'sujets' ? 'sujet' : 'video_legacy'}:${row.id}`]} />}{contentKind === 'exercices' && <div className="admin-list-correction-source"><small>Correction</small><FangaSourceBadge compact source={fangaSources[`correction_exercice:${row.id}`]} /></div>}</td><td>{row.context || '—'}</td><td><span className={`admin-list-status ${statusTone(row.state_value)}`}>{formatStatus(row.state)}</span></td><td><div className="admin-list-actions">
          {(row.link_label || contentKind === 'exercices') && <button className="admin-list-button is-link" type="button" onClick={() => {
            if (contentKind === 'lecons') setPlacementLessonId(row.id)
            else if (contentKind === 'exercices') setPlacementExerciseId(row.id)
            else setSelectedRow(row)
          }}>⌁ {row.link_label || 'Rattacher à une leçon'}</button>}
          <button className="admin-list-button is-secondary" type="button" onClick={() => openEditor(row)}>{contentKind === 'lecons' || contentKind === 'exercices' || row.editor_api_url ? '✎ Modifier' : 'Détails'}</button>
          {contentKind && ['lecons', 'exercices', 'sujets'].includes(contentKind) && <button className="admin-list-button is-secondary" type="button" onClick={() => setFangaTarget({ type: ({ lecons: 'lecon', exercices: 'exercice', sujets: 'sujet' } as Record<string, FangaType>)[contentKind], row })}>Auteurs</button>}
          {contentKind === 'videos' && row.state_value === 'PUBLIE' && <button className="admin-list-button is-secondary" type="button" onClick={() => setFangaTarget({ type: 'video_legacy', row })}>Auteurs</button>}
          {(row.status_url || row.publish_url || row.status_api_url) && <button className={`admin-list-button ${row.published || (contentKind === 'communaute' && row.state_value === 'PUBLIE') || (contentKind === 'videos' && row.state_value === 'PUBLIE') ? 'is-warning' : 'is-success'}`} type="button" disabled={busyRow === row.id} onClick={() => void changeContentStatus(row)}>
            {busyRow === row.id ? 'Mise à jour…' : row.status_action_label || (contentKind === 'communaute' ? row.status_target === 'MASQUE' ? 'Masquer' : 'Publier' : row.state_value === 'ARCHIVE' ? 'Restaurer en brouillon' : row.published ? 'Repasser en brouillon' : 'Publier')}
          </button>}
        </div></td></tr>)}
      </tbody></table>{content.rows.length === 0 && <EmptyList query={filters.q} />}</div>}

      {resource && <div className="admin-list-table-wrap"><table className="admin-list-table"><thead><tr><th>Nom et code</th><th>Chemin pédagogique</th><th>Liens</th><th>Statut</th><th>Action</th></tr></thead><tbody>
        {resource.rows.map((row) => <tr key={row.id}><td><strong>{row.title}</strong><small>{row.code || row.description || '—'}</small>{resourceKind === 'corrections' && <FangaSourceBadge compact source={fangaSources[`correction:${row.id}`]} />}</td><td>{row.context}</td><td>{row.linked_count ?? 0} {resource.count_label}</td><td><span className={`admin-list-status ${statusTone(row.state_value)}`}>{row.state}</span></td><td><div className="admin-list-actions"><button className="admin-list-button is-secondary" type="button" onClick={() => { if (row.editor_api_url) { setModelFormUrl(row.editor_api_url); setModelFormDeleteUrl(row.delete_api_url || '') } else setSelectedRow(row) }}>{row.editor_api_url ? 'Modifier' : 'Détails'}</button><button className="admin-list-button is-success" type="button" disabled={busyRow === row.id} onClick={() => void changeResourceStatus(row)}>{busyRow === row.id ? 'Mise à jour…' : row.status_action_label}</button></div></td></tr>)}
      </tbody></table>{resource.rows.length === 0 && <EmptyList query={filters.q} />}</div>}

      {assets && <div className="admin-list-asset-sections">{assets.sections.map((section) => <section className="admin-list-asset-section" key={section.kind}>
        <div className="admin-list-asset-head"><div><h3>{section.title}</h3><span>{section.count} élément{section.count === 1 ? '' : 's'}</span></div>{!section.read_only && section.create_api_url && <button className="admin-list-button is-secondary" type="button" onClick={() => { setModelFormUrl(section.create_api_url!); setModelFormDeleteUrl('') }}>＋ Ajouter</button>}</div>
        {section.items.length ? <div className="admin-list-asset-items">{section.items.map((item) => <button className="admin-list-asset-row" type="button" key={item.id} onClick={() => { if (item.editor_api_url) { setModelFormUrl(item.editor_api_url); setModelFormDeleteUrl(item.delete_api_url || '') } else setSelectedRow({ id: item.id, title: item.title, detail: item.detail, context: section.title, state: item.state, state_value: item.state_value }) }}><span><strong>{item.title}</strong><small>{item.detail || '—'}</small></span><span className={`admin-list-status ${statusTone(item.state_value)}`}>{item.state}</span></button>)}</div> : <div className="admin-list-asset-empty">Aucun élément enregistré pour le moment.</div>}
      </section>)}</div>}

      {content && content.page_count > 1 && <Pagination page={content.page} pages={content.page_count} hasPrevious={content.has_previous} hasNext={content.has_next} pageLink={pageLink} />}
      {resource && resource.page_count > 1 && <Pagination page={resource.page} pages={resource.page_count} hasPrevious={resource.has_previous} hasNext={resource.has_next} pageLink={pageLink} />}
    </section>

    {(selectedRow || showCreateHelp) && <div className="admin-list-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) { setSelectedRow(null); setShowCreateHelp(false) } }}><section className="admin-list-dialog" role="dialog" aria-modal="true" aria-labelledby="admin-list-dialog-title">
      <button className="admin-list-dialog-close" type="button" onClick={() => { setSelectedRow(null); setShowCreateHelp(false) }} aria-label="Fermer">×</button>
      {selectedRow ? <><span className="admin-list-eyebrow">DÉTAIL DU CONTENU</span><h2 id="admin-list-dialog-title">{selectedRow.title}</h2><p>{selectedRow.context || 'Aucun rattachement renseigné.'}</p>{selectedRow.detail && <p>{selectedRow.detail}</p>}{selectedRow.description && <p>{selectedRow.description}</p>}{contentKind && ['lecons', 'exercices', 'sujets', 'videos'].includes(contentKind) && <FangaSourceBadge source={fangaSources[`${contentKind === 'lecons' ? 'lecon' : contentKind === 'exercices' ? 'exercice' : contentKind === 'sujets' ? 'sujet' : 'video_legacy'}:${selectedRow.id}`]} />}{contentKind === 'exercices' && <div className="admin-list-correction-source"><span>Source de la correction</span><FangaSourceBadge source={fangaSources[`correction_exercice:${selectedRow.id}`]} /></div>}<span className={`admin-list-status ${statusTone(selectedRow.state_value)}`}>{selectedRow.state}</span></> : <><span className="admin-list-eyebrow">CATALOGUE PÉDAGOGIQUE</span><h2 id="admin-list-dialog-title">Créer {contentKind === 'lecons' ? 'une leçon' : 'un exercice'}</h2><p>{contentKind === 'lecons' ? 'Ouvrez un programme, développez la matière jusqu’à un objectif pédagogique, puis choisissez « Créer la leçon ». Le document s’ouvrira ensuite dans l’éditeur React.' : 'Ouvrez un programme, développez la matière jusqu’à une leçon, puis choisissez « Ajouter un exercice ». Son énoncé et ses corrections seront ensuite gérés dans l’éditeur React.'}</p><a className="admin-list-button is-primary" href="#/apprentissage/programmes">Ouvrir le catalogue React →</a></>}
    </section></div>}
    {publicationIssue && <div className="admin-list-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPublicationIssue(null) }}><section className="admin-list-dialog" role="dialog" aria-modal="true" aria-labelledby="publication-issue-title">
      <button className="admin-list-dialog-close" type="button" onClick={() => setPublicationIssue(null)} aria-label="Fermer">×</button>
      <span className="admin-list-eyebrow">PUBLICATION NON EFFECTUÉE</span>
      <h2 id="publication-issue-title">{publicationIssue.row.title}</h2>
      <p>Corrigez les éléments ci-dessous dans l’administration React, puis relancez la publication.</p>
      {publicationIssue.blockers.length ? <ul className="admin-list-publication-blockers">{publicationIssue.blockers.map((item) => <li key={item}>{item}</li>)}</ul> : <p>Le serveur n’a pas fourni le détail des prérequis.</p>}
      {contentKind === 'lecons' && <div className="admin-list-publication-actions">
        <a className="admin-list-button is-primary" href={`#/apprentissage/lecons/${encodeURIComponent(String(publicationIssue.row.id))}/edit`}>Ouvrir l’éditeur React</a>
        <a className="admin-list-button is-secondary" href="#/apprentissage/programmes">Ouvrir le catalogue React</a>
      </div>}
    </section></div>}
    {modelFormUrl && <AdminModelFormDialog url={modelFormUrl} deleteUrl={modelFormDeleteUrl} fangaSource={modelFormSource} onClose={() => { setModelFormUrl(''); setModelFormDeleteUrl(''); setModelFormSource(undefined) }} onSaved={onFormSaved} />}
    {fangaTarget && <FangaPublicationDialog type={fangaTarget.type} id={fangaTarget.row.id} title={fangaTarget.row.title} onClose={() => setFangaTarget(null)} onPublished={(message) => { setFangaTarget(null); toast(message); setRefreshKey((key) => key + 1) }} />}
    {placementLessonId !== null && <LessonPlacementDialog lessonId={placementLessonId} onClose={() => setPlacementLessonId(null)} onSaved={(message) => { setPlacementLessonId(null); toast(message); setRefreshKey((key) => key + 1) }} />}
    {placementExerciseId !== null && <ExercisePlacementDialog exerciseId={placementExerciseId} onClose={() => setPlacementExerciseId(null)} onSaved={(message) => { setPlacementExerciseId(null); toast(message); setRefreshKey((key) => key + 1) }} />}
  </div>
}

function EmptyList({ query }: { query: string }) {
  return <div className="admin-list-empty"><span aria-hidden="true">⌑</span><p>{query ? 'Aucun résultat ne correspond à cette recherche.' : 'Aucune donnée enregistrée dans cette rubrique pour le moment.'}</p></div>
}

function Pagination({ page, pages, hasPrevious, hasNext, pageLink }: { page: number; pages: number; hasPrevious: boolean; hasNext: boolean; pageLink: (page: number) => string }) {
  return <nav className="admin-list-pagination" aria-label="Pagination">{hasPrevious ? <a className="admin-list-button is-secondary" href={pageLink(page - 1)}>← Précédent</a> : <span />}<span>Page {page} sur {pages}</span>{hasNext ? <a className="admin-list-button is-secondary" href={pageLink(page + 1)}>Suivant →</a> : <span />}</nav>
}
