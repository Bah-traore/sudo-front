import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { z } from 'zod'
import { useAppToast } from '../app/providers'
import { getAdminContentList, updateAdminContentStatus } from '../api/admin-lists.api'
import type { AdminListRow, ContentListPayload } from '../api/admin-lists.api'
import {
  createVideo,
  createVideoLink,
  deleteVideo,
  deleteVideoLink,
  getVideoChapters,
  getVideoLinks,
  getVideoTargetChoices,
  getVideos,
  setVideoStatus,
  updateVideo,
  updateVideoLink,
} from '../api/videos.api'
import type {
  CreateVideoValues,
  UpdateVideoValues,
  VideoChapterChoice,
  VideoLinkPayload,
  VideoRow,
  VideoStatus,
  VideoTargetChoice,
  VideoTargetType,
} from '../api/videos.api'
import { getFangaSources } from '../api/fanga.api'
import type { FangaSource } from '../api/fanga.api'
import './videos-page.css'
import { FangaPublicationDialog } from './fanga-publication-dialog'
import { FangaSource as FangaSourceBadge } from './fanga-source'

const PAGE_SIZE = 25
const UPLOAD_LIMIT = 50 * 1024 * 1024
const TARGET_LABELS: Record<VideoTargetType, string> = {
  lecon: 'Leçon', bloc: 'Bloc', exercice: 'Exercice', quiz: 'Quiz', sujet: 'Sujet d’examen',
}
const STATUS_LABELS: Record<VideoStatus, string> = {
  BROUILLON: 'Brouillon', PUBLIE: 'Publié', ARCHIVE: 'Archivé',
}

type FormValues = {
  title: string
  description: string
  sourceKind: 'file' | 'url'
  file: File | null
  sourceUrl: string
  duration: string
  chapterId: string
  status: VideoStatus
  linkEnabled: boolean
  targetType: VideoTargetType
  targetKey: string
  targetSearch: string
  start: string
  end: string
}

const emptyForm: FormValues = {
  title: '', description: '', sourceKind: 'file', file: null, sourceUrl: '', duration: '',
  chapterId: '', status: 'BROUILLON', linkEnabled: false, targetType: 'lecon',
  targetKey: '', targetSearch: '', start: '', end: '',
}

function parseTime(value: string) {
  const text = value.trim()
  if (!text) return null
  const match = text.match(/^(\d{1,4}):([0-5]\d)$/)
  if (!match) return Number.NaN
  return Number(match[1]) * 60 + Number(match[2])
}

function formatDuration(seconds: number) {
  const safe = Math.max(0, Math.floor(seconds || 0))
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const remainder = safe % 60
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
    : `${minutes}:${String(remainder).padStart(2, '0')}`
}

function createVideoSchema(hasExistingFile = false) {
  return z.object({
    title: z.string().trim().min(1, 'Le titre est obligatoire.').max(180, 'Le titre ne peut pas dépasser 180 caractères.'),
    description: z.string(),
    sourceKind: z.enum(['file', 'url']),
    file: z.custom<File | null>((value) => value === null || (typeof File !== 'undefined' && value instanceof File)),
    sourceUrl: z.string(),
    duration: z.string(),
    chapterId: z.string().min(1, 'Choisissez le chapitre de rattachement.'),
    status: z.enum(['BROUILLON', 'PUBLIE', 'ARCHIVE']),
    linkEnabled: z.boolean(),
    targetType: z.enum(['lecon', 'bloc', 'exercice', 'quiz', 'sujet']),
    targetKey: z.string(),
    targetSearch: z.string(),
    start: z.string(),
    end: z.string(),
  }).superRefine((value, context) => {
    if (value.sourceKind === 'file') {
      if (!value.file && !hasExistingFile) context.addIssue({ code: 'custom', path: ['file'], message: 'Sélectionnez un fichier vidéo.' })
      if (value.file && value.file.size > UPLOAD_LIMIT) context.addIssue({ code: 'custom', path: ['file'], message: 'Le fichier ne peut pas dépasser 50 Mo.' })
      if (value.file && !/\.(mp4|webm)$/i.test(value.file.name)) context.addIssue({ code: 'custom', path: ['file'], message: 'Choisissez un fichier MP4 ou WEBM.' })
    } else if (!/^https:\/\//i.test(value.sourceUrl.trim())) {
      context.addIssue({ code: 'custom', path: ['sourceUrl'], message: 'Seules les adresses HTTPS sont acceptées.' })
    }

    const duration = parseTime(value.duration)
    if (!value.duration.trim() || !Number.isFinite(duration) || duration === null || duration <= 0) {
      context.addIssue({ code: 'custom', path: ['duration'], message: 'Saisissez une durée au format mm:ss.' })
    }
    if (value.linkEnabled) {
      if (!value.targetKey) context.addIssue({ code: 'custom', path: ['targetKey'], message: 'Choisissez un contenu à lier.' })
      const start = parseTime(value.start)
      const end = parseTime(value.end)
      if (value.start.trim() && !Number.isFinite(start)) context.addIssue({ code: 'custom', path: ['start'], message: 'Saisissez un passage au format mm:ss.' })
      if (value.end.trim() && !Number.isFinite(end)) context.addIssue({ code: 'custom', path: ['end'], message: 'Saisissez un passage au format mm:ss.' })
      if (start !== null && end !== null && Number.isFinite(start) && Number.isFinite(end) && end <= start) {
        context.addIssue({ code: 'custom', path: ['end'], message: 'La fin doit être postérieure au début.' })
      }
      if (Number.isFinite(duration) && duration !== null && start !== null && Number.isFinite(start) && start >= duration) {
        context.addIssue({ code: 'custom', path: ['start'], message: 'Le début doit être inférieur à la durée.' })
      }
      if (Number.isFinite(duration) && duration !== null && end !== null && Number.isFinite(end) && end > duration) {
        context.addIssue({ code: 'custom', path: ['end'], message: 'La fin ne peut pas dépasser la durée.' })
      }
    }
  })
}

export function VideosPage() {
  const toast = useAppToast()
  const [rows, setRows] = useState<VideoRow[]>([])
  const [fangaSources, setFangaSources] = useState<Record<string, FangaSource | null>>({})
  const [chapters, setChapters] = useState<VideoChapterChoice[]>([])
  const [count, setCount] = useState(0)
  const [page, setPage] = useState(1)
  const [query, setQuery] = useState('')
  const [queryInput, setQueryInput] = useState('')
  const [status, setStatus] = useState<VideoStatus | ''>('')
  const [sansSource, setSansSource] = useState(false)
  const [matterId, setMatterId] = useState<number | ''>('')
  const [chapterId, setChapterId] = useState<number | ''>('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [formMode, setFormMode] = useState<'new' | 'assistant' | null>(null)
  const [detailsVideo, setDetailsVideo] = useState<VideoRow | null>(null)
  const [editingVideo, setEditingVideo] = useState<VideoRow | null>(null)
  const [detailLinks, setDetailLinks] = useState<VideoLinkPayload[]>([])
  const [detailsLoading, setDetailsLoading] = useState(false)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [legacyRows, setLegacyRows] = useState<AdminListRow[]>([])
  const [legacyCount, setLegacyCount] = useState(0)
  const [legacyPage, setLegacyPage] = useState(1)
  const [legacyPageCount, setLegacyPageCount] = useState(1)
  const [legacyLoading, setLegacyLoading] = useState(true)
  const [legacyError, setLegacyError] = useState('')
  const [legacyBusyId, setLegacyBusyId] = useState<number | null>(null)
  const [legacyFangaSources, setLegacyFangaSources] = useState<Record<string, FangaSource | null>>({})
  const [fangaTarget, setFangaTarget] = useState<VideoRow | null>(null)
  const [legacyFangaTarget, setLegacyFangaTarget] = useState<AdminListRow | null>(null)

  function markListsPending() {
    setLoading(true)
    setLegacyLoading(true)
    setError('')
    setLegacyError('')
  }

  useEffect(() => {
    let active = true
    getVideoChapters().then((response) => {
      if (active) setChapters(response.results)
    }).catch((reason: unknown) => {
      if (active) toast(reason instanceof Error ? reason.message : 'Les chapitres ne peuvent pas être chargés.', 'error')
    })
    return () => { active = false }
  }, [toast])

  useEffect(() => {
    let active = true
    getVideos({ q: query, statut: status, matiere_id: matterId, chapitre_id: chapterId, page, page_size: PAGE_SIZE, sans_source: sansSource })
      .then((response) => {
        if (!active) return
        setRows(response.results)
        setCount(response.count)
      }).catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Impossible de charger les vidéos.')
      }).finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [query, status, matterId, chapterId, page, sansSource, refreshKey])

  useEffect(() => {
    let active = true
    if (!rows.length) { setFangaSources({}); return () => { active = false } }
    getFangaSources(rows.map((video) => ({ type: 'video', id: video.id })))
      .then((response) => { if (active) setFangaSources(response.sources) })
      .catch(() => { if (active) setFangaSources({}) })
    return () => { active = false }
  }, [rows])

  useEffect(() => {
    let active = true
    if (!legacyRows.length) { setLegacyFangaSources({}); return () => { active = false } }
    getFangaSources(legacyRows.map((row) => ({ type: 'video_legacy', id: row.id })))
      .then((response) => { if (active) setLegacyFangaSources(response.sources) })
      .catch(() => { if (active) setLegacyFangaSources({}) })
    return () => { active = false }
  }, [legacyRows])

  useEffect(() => {
    let active = true
    const legacyStatus = status === 'PUBLIE' ? 'published' : status === 'BROUILLON' ? 'draft' : status === 'ARCHIVE' ? 'archived' : ''
    getAdminContentList('videos', { q: query, status: legacyStatus, page: String(legacyPage), sans_source: sansSource })
      .then((response: ContentListPayload) => {
        if (!active) return
        setLegacyRows(response.rows)
        setLegacyCount(response.total_count)
        setLegacyPageCount(Math.max(1, response.page_count))
      })
      .catch((reason: unknown) => {
        if (!active) return
        setLegacyError(reason instanceof Error ? reason.message : 'Les anciennes ressources vidéo ne peuvent pas être chargées.')
      })
      .finally(() => { if (active) setLegacyLoading(false) })
    return () => { active = false }
  }, [query, status, legacyPage, sansSource, refreshKey])

  const matters = useMemo(() => {
    const distinct = new Map<number, string>()
    chapters.forEach((item) => distinct.set(item.matiere_id, item.matiere_nom))
    return [...distinct.entries()].map(([id, nom]) => ({ id, nom })).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
  }, [chapters])
  const filteredChapters = useMemo(
    () => chapters.filter((item) => matterId === '' || item.matiere_id === matterId),
    [chapters, matterId],
  )
  const pageCount = Math.max(1, Math.ceil(count / PAGE_SIZE))

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    markListsPending()
    setQuery(queryInput.trim())
    setPage(1)
    setLegacyPage(1)
  }

  async function openDetails(video: VideoRow) {
    setDetailsVideo(video)
    setDetailLinks([])
    setDetailsLoading(true)
    try {
      setDetailLinks(await getVideoLinks(video.id))
    } catch (reason) {
      toast(reason instanceof Error ? reason.message : 'Les liens de la vidéo ne peuvent pas être chargés.', 'error')
    } finally {
      setDetailsLoading(false)
    }
  }

  async function changeStatus(video: VideoRow) {
    if (video.statut === 'BROUILLON') {
      setFangaTarget(video)
      return
    }
    setBusyId(video.id)
    try {
      await setVideoStatus(video.id, 'BROUILLON')
      toast('La vidéo est repassée en brouillon.')
      markListsPending()
      setRefreshKey((value) => value + 1)
    } catch (reason) {
      toast(reason instanceof Error ? reason.message : 'Le statut de la vidéo ne peut pas être modifié.', 'error')
    } finally {
      setBusyId(null)
    }
  }

  async function changeLegacyStatus(row: AdminListRow) {
    if (row.state_value === 'BROUILLON') {
      setLegacyFangaTarget(row)
      return
    }
    setLegacyBusyId(row.id)
    try {
      const next = row.state_value === 'BROUILLON' ? 'published' : 'draft'
      await updateAdminContentStatus(row, 'videos', next)
      toast(next === 'published' ? 'L’ancienne vidéo est publiée.' : 'L’ancienne vidéo est repassée en brouillon.')
      markListsPending()
      setRefreshKey((value) => value + 1)
    } catch (reason) {
      toast(reason instanceof Error ? reason.message : 'Le statut de l’ancienne vidéo ne peut pas être modifié.', 'error')
    } finally {
      setLegacyBusyId(null)
    }
  }

  return <main className="video-workspace">
    <section className="video-hero">
      <div>
        <span className="video-eyebrow">CONTENUS PÉDAGOGIQUES</span>
        <h1>Vidéos pédagogiques</h1>
        <p>Retrouvez les vidéos, leur chapitre source et leurs liens vers les contenus enregistrés.</p>
      </div>
      <button className="video-button is-primary" type="button" onClick={() => setFormMode('new')}><span aria-hidden="true">＋</span> Nouvelle vidéo</button>
    </section>

    <nav className="video-content-tabs" aria-label="Contenus pédagogiques">
      {[
        ['lecons', 'Leçons'], ['exercices', 'Exercices'], ['quiz', 'Quiz'],
        ['sujets', 'Sujets d’examen'], ['videos', 'Vidéos pédagogiques'], ['communaute', 'Communauté'],
      ].map(([key, label]) => <a className={`video-content-tab${key === 'videos' ? ' is-active' : ''}`} href={`#/apprentissage/contenus/${key}`} key={key}>
        {label}
      </a>)}
    </nav>

    <section className="video-panel">
      <div className="video-panel-head">
        <div><h2>Données enregistrées</h2><p>{count} vidéo{count === 1 ? '' : 's'}</p></div>
        <button className="video-button is-secondary" type="button" onClick={() => setFormMode('assistant')}><span aria-hidden="true">✦</span> Assistant de création</button>
      </div>

      <form className="video-filters" onSubmit={applyFilters}>
        <label className="video-search"><span className="video-sr-only">Rechercher une vidéo</span><input value={queryInput} onChange={(event) => setQueryInput(event.target.value)} placeholder="Rechercher par titre, matière ou chapitre…" /></label>
        <label><span className="video-sr-only">Matière</span><select value={matterId} onChange={(event) => { markListsPending(); setMatterId(event.target.value ? Number(event.target.value) : ''); setChapterId(''); setPage(1); setLegacyPage(1) }}><option value="">Toutes les matières</option>{matters.map((item) => <option key={item.id} value={item.id}>{item.nom}</option>)}</select></label>
        <label><span className="video-sr-only">Chapitre</span><select value={chapterId} onChange={(event) => { markListsPending(); setChapterId(event.target.value ? Number(event.target.value) : ''); setPage(1); setLegacyPage(1) }}><option value="">Tous les chapitres</option>{filteredChapters.map((item) => <option key={item.id} value={item.id}>{item.nom} · {item.domaine_nom}</option>)}</select></label>
        <label><span className="video-sr-only">Statut</span><select value={status} onChange={(event) => { markListsPending(); setStatus(event.target.value as VideoStatus | ''); setPage(1); setLegacyPage(1) }}><option value="">Tous les statuts</option><option value="PUBLIE">Publiées</option><option value="BROUILLON">Brouillons</option><option value="ARCHIVE">Archivées</option></select></label>
        <label className="video-source-filter"><input type="checkbox" checked={sansSource} onChange={(event) => { markListsPending(); setSansSource(event.target.checked); setPage(1); setLegacyPage(1) }} /><span>Sans source</span></label>
        <button className="video-button is-secondary" type="submit"><span aria-hidden="true">⌕</span> Rechercher</button>
      </form>

      {error && <div className="video-inline-error" role="alert">{error}<button type="button" onClick={() => { markListsPending(); setRefreshKey((value) => value + 1) }}>Réessayer</button></div>}
      {loading && <div className="video-loading" role="status">Chargement des vidéos…</div>}
      {!loading && !error && <div className="video-table-scroll"><table className="video-table"><thead><tr><th>Titre</th><th>Chapitre</th><th>Liens</th><th>Durée</th><th>Statut</th><th>Actions</th></tr></thead><tbody>
        {rows.map((video) => <tr key={video.id}>
          <td><strong>{video.titre}</strong><small>{video.description || (video.source_url ? 'Lien HTTPS' : 'Fichier téléversé')}</small><FangaSourceBadge compact source={fangaSources[`video:${video.id}`]} /></td>
          <td>{chapters.find((item) => item.id === video.chapitre)?.matiere_nom || 'Matière'} · {video.chapitre_nom}</td>
          <td>{video.nombre_liens ? <>{video.nombre_liens} · {video.types_liens.map((type) => TARGET_LABELS[type] || type).join(', ')}</> : 'Aucun lien'}</td>
          <td>{formatDuration(video.duree_s)}</td>
          <td><span className={`video-status ${video.statut.toLowerCase()}`}>{STATUS_LABELS[video.statut]}</span></td>
          <td><div className="video-row-actions">
            <button className="video-button is-secondary" type="button" onClick={() => void openDetails(video)}>Détails</button>
            <button className="video-button is-secondary" type="button" onClick={() => setEditingVideo(video)}>Modifier</button>
            {video.statut === 'PUBLIE' && <button className="video-button is-secondary" type="button" onClick={() => setFangaTarget(video)}>Auteurs</button>}
            <button className={`video-button ${video.statut === 'BROUILLON' ? 'is-success' : 'is-warning'}`} type="button" disabled={busyId === video.id} onClick={() => void changeStatus(video)}>
              {busyId === video.id ? 'Mise à jour…' : video.statut === 'BROUILLON' ? 'Publier' : video.statut === 'ARCHIVE' ? 'Restaurer en brouillon' : 'Repasser en brouillon'}
            </button>
          </div></td>
        </tr>)}
      </tbody></table>
        {rows.length === 0 && <div className="video-empty"><span aria-hidden="true">⌑</span><p>{query || status || matterId || chapterId ? 'Aucune vidéo ne correspond à ces filtres.' : 'Aucune vidéo enregistrée pour le moment.'}</p></div>}
      </div>}
      {pageCount > 1 && <nav className="video-pagination" aria-label="Pagination des vidéos">
        <button className="video-button is-secondary" type="button" disabled={page <= 1 || loading} onClick={() => { markListsPending(); setPage((value) => Math.max(1, value - 1)) }}>← Précédent</button>
        <span>Page {page} sur {pageCount}</span>
        <button className="video-button is-secondary" type="button" disabled={page >= pageCount || loading} onClick={() => { markListsPending(); setPage((value) => value + 1) }}>Suivant →</button>
      </nav>}
    </section>

    <section className="video-panel video-legacy-panel">
      <div className="video-panel-head">
        <div><h2>Anciennes ressources vidéo</h2><p>{legacyCount} ressource{legacyCount === 1 ? '' : 's'} conservée{legacyCount === 1 ? '' : 's'} dans le stockage historique</p></div>
        <span className="video-legacy-note">Aucune conversion automatique</span>
      </div>
      {legacyError && <div className="video-inline-error" role="alert">{legacyError}<button type="button" onClick={() => { markListsPending(); setRefreshKey((value) => value + 1) }}>Réessayer</button></div>}
      {legacyLoading && <div className="video-loading" role="status">Chargement des anciennes ressources…</div>}
      {!legacyLoading && !legacyError && <div className="video-table-scroll"><table className="video-table"><thead><tr><th>Titre</th><th>Rattachement actuel</th><th>Type</th><th>Statut</th><th>Actions</th></tr></thead><tbody>
        {legacyRows.map((row) => <tr key={row.id}>
          <td><strong>{row.title}</strong><small>{row.detail || 'Ressource vidéo historique'}</small><FangaSourceBadge compact source={legacyFangaSources[`video_legacy:${row.id}`]} /></td>
          <td>{row.context || 'Aucun contenu rattaché'}</td>
          <td>Ressource héritée</td>
          <td><span className={`video-status ${row.state_value.toLowerCase()}`}>{row.state}</span></td>
          <td><div className="video-row-actions">{row.state_value === 'PUBLIE' && <button className="video-button is-secondary" type="button" onClick={() => setLegacyFangaTarget(row)}>Auteurs</button>}<button className={`video-button ${row.state_value === 'BROUILLON' ? 'is-success' : 'is-warning'}`} type="button" disabled={legacyBusyId === row.id || !row.status_api_url} onClick={() => void changeLegacyStatus(row)}>
            {legacyBusyId === row.id ? 'Mise à jour…' : row.state_value === 'BROUILLON' ? 'Publier' : row.state_value === 'ARCHIVE' ? 'Restaurer en brouillon' : 'Repasser en brouillon'}
          </button></div></td>
        </tr>)}
      </tbody></table>
        {legacyRows.length === 0 && <div className="video-empty"><p>{legacyCount ? 'Aucune ancienne vidéo sur cette page.' : 'Aucune ancienne ressource vidéo.'}</p></div>}
      </div>}
      {legacyPageCount > 1 && <nav className="video-pagination" aria-label="Pagination des anciennes vidéos">
        <button className="video-button is-secondary" type="button" disabled={legacyPage <= 1 || legacyLoading} onClick={() => { markListsPending(); setLegacyPage((value) => Math.max(1, value - 1)) }}>← Précédent</button>
        <span>Page {legacyPage} sur {legacyPageCount}</span>
        <button className="video-button is-secondary" type="button" disabled={legacyPage >= legacyPageCount || legacyLoading} onClick={() => { markListsPending(); setLegacyPage((value) => value + 1) }}>Suivant →</button>
      </nav>}
    </section>

    {(formMode || editingVideo) && <VideoCreateDialog
      mode={editingVideo ? 'edit' : formMode!}
      video={editingVideo ?? undefined}
      fangaSource={editingVideo ? fangaSources[`video:${editingVideo.id}`] ?? null : undefined}
      chapters={chapters}
      onClose={() => { setFormMode(null); setEditingVideo(null) }}
      onCreated={(message, kind) => { setFormMode(null); setEditingVideo(null); toast(message, kind); markListsPending(); setPage(1); setLegacyPage(1); setRefreshKey((value) => value + 1) }}
    />}
    {detailsVideo && <VideoDetailsDialog
      video={detailsVideo}
      fangaSource={fangaSources[`video:${detailsVideo.id}`]}
      links={detailLinks}
      loading={detailsLoading}
      chapter={chapters.find((item) => item.id === detailsVideo.chapitre)}
      onClose={() => setDetailsVideo(null)}
      onEdit={() => { setEditingVideo(detailsVideo); setDetailsVideo(null) }}
      onLinksChanged={() => void openDetails(detailsVideo)}
    />}
    {fangaTarget && <FangaPublicationDialog type="video" id={fangaTarget.id} title={fangaTarget.titre} onClose={() => setFangaTarget(null)} onPublished={(message) => { setFangaTarget(null); toast(message); markListsPending(); setRefreshKey((value) => value + 1) }} />}
    {legacyFangaTarget && <FangaPublicationDialog type="video_legacy" id={legacyFangaTarget.id} title={legacyFangaTarget.title} onClose={() => setLegacyFangaTarget(null)} onPublished={(message) => { setLegacyFangaTarget(null); toast(message); markListsPending(); setRefreshKey((value) => value + 1) }} />}
  </main>
}

function VideoCreateDialog({
  mode, video, chapters, fangaSource, onClose, onCreated,
}: {
  mode: 'new' | 'assistant' | 'edit'
  video?: VideoRow
  chapters: VideoChapterChoice[]
  fangaSource?: FangaSource | null
  onClose: () => void
  onCreated: (message: string, kind?: 'success' | 'error') => void
}) {
  const [form, setForm] = useState<FormValues>(() => video ? {
    ...emptyForm,
    title: video.titre,
    description: video.description || '',
    sourceKind: video.source_url ? 'url' : 'file',
    sourceUrl: video.source_url || '',
    duration: formatDuration(video.duree_s),
    chapterId: String(video.chapitre),
    status: video.statut,
  } : emptyForm)
  const [targets, setTargets] = useState<VideoTargetChoice[]>([])
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)
  const [targetLoading, setTargetLoading] = useState(false)
  const [previewUrl, setPreviewUrl] = useState(video?.source_url || video?.fichier_url || '')
  const [fileDuration, setFileDuration] = useState<number | null>(null)
  const previewObjectUrl = useRef('')

  const availableChapters = useMemo(() => chapters.filter((chapter) => chapter.hierarchie_publiee), [chapters])
  const matters = useMemo(() => {
    const unique = new Map<number, string>()
    availableChapters.forEach((chapter) => unique.set(chapter.matiere_id, chapter.matiere_nom))
    return [...unique.entries()].map(([id, nom]) => ({ id, nom })).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
  }, [availableChapters])
  const selectedChapter = chapters.find((item) => String(item.id) === form.chapterId)
  const domains = useMemo(() => {
    const unique = new Map<number, string>()
    availableChapters.filter((item) => !selectedChapter || item.matiere_id === selectedChapter.matiere_id)
      .forEach((item) => unique.set(item.domaine_id, item.domaine_nom))
    return [...unique.entries()].map(([id, nom]) => ({ id, nom })).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
  }, [availableChapters, selectedChapter])
  const targetChoices = targets
    .filter((item) => item.target_type === form.targetType)
    .filter((item) => form.status !== 'PUBLIE' || item.status === 'published')
  const selectedTarget = targetChoices.find((item) => targetKey(item) === form.targetKey)

  useEffect(() => {
    if (!form.linkEnabled || !form.chapterId) return
    let active = true
    const timer = window.setTimeout(() => {
      setTargetLoading(true)
      getVideoTargetChoices(Number(form.chapterId), form.targetSearch.trim())
        .then((response) => { if (active) setTargets(response.results) })
        .catch(() => { if (active) setTargets([]) })
        .finally(() => { if (active) setTargetLoading(false) })
    }, 160)
    return () => { active = false; window.clearTimeout(timer) }
  }, [form.chapterId, form.linkEnabled, form.targetSearch])

  useEffect(() => {
    return () => {
      if (previewObjectUrl.current) URL.revokeObjectURL(previewObjectUrl.current)
    }
  }, [])

  function update<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setForm((current) => ({ ...current, [key]: value }))
    setFieldErrors((current) => ({ ...current, [key]: '' }))
  }

  function selectMatter(value: string) {
    const firstChapter = availableChapters.find((item) => item.matiere_id === Number(value))
    setForm((current) => ({ ...current, chapterId: firstChapter ? String(firstChapter.id) : '', targetKey: '' }))
    setTargets([])
    setTargetLoading(false)
  }

  function selectDomain(value: string) {
    const match = availableChapters.find((item) => item.domaine_id === Number(value))
    setForm((current) => ({ ...current, chapterId: match ? String(match.id) : '', targetKey: '' }))
    setTargets([])
    setTargetLoading(false)
  }

  function chooseFile(file: File | undefined) {
    if (!file) return
    if (previewObjectUrl.current) URL.revokeObjectURL(previewObjectUrl.current)
    previewObjectUrl.current = URL.createObjectURL(file)
    setPreviewUrl(previewObjectUrl.current)
    update('file', file)
    setFileDuration(null)
  }

  function clearFilePreview() {
    if (previewObjectUrl.current) URL.revokeObjectURL(previewObjectUrl.current)
    previewObjectUrl.current = ''
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = createVideoSchema(Boolean(video?.fichier_url)).safeParse(form)
    if (!result.success) {
      const nextErrors: Record<string, string> = {}
      result.error.issues.forEach((issue) => {
        const field = String(issue.path[0] || 'form')
        if (!nextErrors[field]) nextErrors[field] = issue.message
      })
      setFieldErrors(nextErrors)
      return
    }

    if (form.status === 'PUBLIE' && (!video || video.nombre_liens === 0) &&
        (!form.linkEnabled || !selectedTarget || selectedTarget.status !== 'published')) {
      setFieldErrors((current) => ({
        ...current,
        targetKey: 'Sélectionnez un rattachement pédagogique publié avant de publier la vidéo.',
      }))
      return
    }

    const duration = parseTime(form.duration) as number
    const values: CreateVideoValues = {
      titre: form.title.trim(), description: form.description.trim(),
      chapitre: Number(form.chapterId), duree_s: duration, statut: form.status,
      fichier: form.sourceKind === 'file' ? form.file : null,
      source_url: form.sourceKind === 'url' ? form.sourceUrl.trim() : '',
    }
    setSubmitting(true)
    try {
      let savedVideo: VideoRow
      const statusBeforeLink: VideoStatus = values.statut === 'PUBLIE'
        ? (video?.statut === 'PUBLIE' ? 'PUBLIE' : 'BROUILLON')
        : values.statut
      if (video) {
        const updates: UpdateVideoValues = {
          titre: values.titre,
          description: values.description,
          chapitre: values.chapitre,
          duree_s: values.duree_s,
          statut: statusBeforeLink,
          source_url: values.source_url,
        }
        if (values.fichier) updates.fichier = values.fichier
        else if (form.sourceKind === 'url' && video.fichier_url) updates.supprimer_fichier = true
        savedVideo = await updateVideo(video.id, updates)
      } else {
        savedVideo = await createVideo({ ...values, statut: statusBeforeLink })
      }
      if (form.linkEnabled && selectedTarget) {
        const start = parseTime(form.start)
        const end = parseTime(form.end)
        try {
          await createVideoLink(savedVideo.id, {
            target_type: selectedTarget.target_type,
            target_id: selectedTarget.target_id,
            document_owner_type: selectedTarget.document_owner_type,
            document_owner_id: selectedTarget.document_owner_id,
            debut_s: start,
            fin_s: end,
          })
        } catch (reason) {
          const message = reason instanceof Error ? reason.message : 'Le lien au contenu n’a pas pu être créé.'
          onCreated(`La vidéo est ${video ? 'mise à jour' : 'créée'}, mais son lien au contenu reste à ajouter. ${message}`, 'error')
          return
        }
      }
      if (values.statut === 'PUBLIE' && savedVideo.statut !== 'PUBLIE') {
        savedVideo = await setVideoStatus(savedVideo.id, 'PUBLIE')
      }
      onCreated(video ? 'La vidéo a été mise à jour.' : 'La vidéo a été créée.')
    } catch (reason) {
      onCreated(reason instanceof Error ? reason.message : video ? 'La vidéo n’a pas pu être mise à jour.' : 'La vidéo n’a pas pu être créée.', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  return <div className="video-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="video-dialog video-create-dialog" role="dialog" aria-modal="true" aria-labelledby="video-create-title">
      <button className="video-dialog-close" type="button" onClick={onClose} aria-label="Fermer">×</button>
      <span className="video-eyebrow">{mode === 'assistant' ? 'ASSISTANT DE CRÉATION' : mode === 'edit' ? 'MODIFIER LE CONTENU' : 'NOUVEAU CONTENU'}</span>
      <h2 id="video-create-title">{mode === 'assistant' ? 'Créer une vidéo pas à pas' : mode === 'edit' ? 'Modifier la vidéo' : 'Nouvelle vidéo'}</h2>
      <p className="video-dialog-intro">Renseignez la vidéo, son chapitre source, puis son statut de publication.</p>
      {video && <div className="video-fanga-source"><span>Source Fanga</span><FangaSourceBadge source={fangaSource} /></div>}
      {mode === 'assistant' && <div className="video-assistant-steps"><span className="is-current">01 · Vidéo</span><span className="is-current">02 · Chapitre</span><span>03 · Lien et statut</span></div>}

      <form className="video-form" onSubmit={(event) => void submit(event)} noValidate>
        <div className="video-form-section"><span className="video-form-index">01</span><div className="video-form-body">
          <h3>Vidéo</h3>
          <label>Titre<input autoFocus value={form.title} maxLength={180} onChange={(event) => update('title', event.target.value)} placeholder="Ex. Comprendre le trinôme du second degré" /></label>
          {fieldErrors.title && <small className="video-field-error">{fieldErrors.title}</small>}
          <label>Description<textarea rows={3} value={form.description} onChange={(event) => update('description', event.target.value)} placeholder="Présentez le contenu de la vidéo." /></label>
          <fieldset className="video-source-choice"><legend>Source</legend><label><input type="radio" checked={form.sourceKind === 'file'} onChange={() => { clearFilePreview(); setPreviewUrl(''); setFileDuration(null); setForm((current) => ({ ...current, sourceKind: 'file', sourceUrl: '' })) }} /> Fichier téléversé</label><label><input type="radio" checked={form.sourceKind === 'url'} onChange={() => { clearFilePreview(); setPreviewUrl(/^https:\/\//i.test(form.sourceUrl) ? form.sourceUrl : ''); setFileDuration(null); setForm((current) => ({ ...current, sourceKind: 'url', file: null })) }} /> Adresse HTTPS</label></fieldset>
          {form.sourceKind === 'file' ? <label>Fichier vidéo · MP4 ou WEBM, 50 Mo maximum<input type="file" accept="video/mp4,video/webm,.mp4,.webm" onChange={(event) => chooseFile(event.target.files?.[0])} />{form.file && <small>{form.file.name} · {(form.file.size / (1024 * 1024)).toFixed(1)} Mo</small>}{!form.file && video?.fichier_url && <small>Le fichier actuel sera conservé si vous n’en choisissez pas un autre.</small>}</label> : <label>Adresse HTTPS<input type="url" value={form.sourceUrl} onChange={(event) => { update('sourceUrl', event.target.value); setPreviewUrl(/^https:\/\//i.test(event.target.value) ? event.target.value : '') }} placeholder="https://…" /></label>}
          {fieldErrors.file && <small className="video-field-error">{fieldErrors.file}</small>}{fieldErrors.sourceUrl && <small className="video-field-error">{fieldErrors.sourceUrl}</small>}
          <label>Durée · mm:ss<input value={form.duration} onChange={(event) => update('duration', event.target.value)} placeholder="08:20" inputMode="numeric" aria-describedby="video-duration-help" /></label>
          <small id="video-duration-help" className="video-field-hint">Durée saisie manuellement ou lue depuis le fichier sélectionné. Une adresse vidéo n’est pas consultée pour la déterminer.</small>
          {fieldErrors.duration && <small className="video-field-error">{fieldErrors.duration}</small>}
        </div></div>

        <div className="video-form-section"><span className="video-form-index">02</span><div className="video-form-body">
          <h3>Chapitre source</h3>
          <p>Le chapitre est le rattachement canonique de la vidéo.</p>
          <label>Matière<select disabled={Boolean(video?.nombre_liens)} value={selectedChapter?.matiere_id ?? ''} onChange={(event) => selectMatter(event.target.value)}><option value="">Choisir une matière</option>{selectedChapter && !matters.some((item) => item.id === selectedChapter.matiere_id) && <option value={selectedChapter.matiere_id} disabled>{selectedChapter.matiere_nom} · {selectedChapter.matiere_publie ? 'aucun chapitre publié' : 'non publiée'} (actuelle)</option>}{matters.map((item) => <option key={item.id} value={item.id}>{item.nom}</option>)}</select></label>
          <label>Domaine<select disabled={!selectedChapter || Boolean(video?.nombre_liens)} value={selectedChapter?.domaine_id ?? ''} onChange={(event) => selectDomain(event.target.value)}><option value="">Choisir un domaine</option>{selectedChapter && !domains.some((item) => item.id === selectedChapter.domaine_id) && <option value={selectedChapter.domaine_id} disabled>{selectedChapter.domaine_nom} · {selectedChapter.domaine_publie ? 'aucun chapitre publié' : 'non publié'} (actuel)</option>}{domains.map((item) => <option key={item.id} value={item.id}>{item.nom}</option>)}</select></label>
          <label>Chapitre<select disabled={Boolean(video?.nombre_liens)} value={form.chapterId} onChange={(event) => { update('chapterId', event.target.value); update('targetKey', ''); setTargets([]); setTargetLoading(false) }}><option value="">Choisir un chapitre</option>{selectedChapter && !selectedChapter.hierarchie_publiee && <option value={selectedChapter.id} disabled>{selectedChapter.nom} · {selectedChapter.chapitre_publie ? 'hiérarchie non publiée' : 'non publié'} (actuel)</option>}{availableChapters.filter((item) => !selectedChapter || item.matiere_id === selectedChapter.matiere_id).filter((item) => !selectedChapter || item.domaine_id === selectedChapter.domaine_id).map((item) => <option key={item.id} value={item.id}>{item.nom}</option>)}</select>{selectedChapter && !selectedChapter.hierarchie_publiee && <small>Le rattachement actuel n’est pas entièrement publié. Choisissez un chapitre publié pour le remplacer.</small>}{Boolean(video?.nombre_liens) && <small>Le chapitre ne peut pas changer tant que des contenus sont associés.</small>}</label>
          {fieldErrors.chapterId && <small className="video-field-error">{fieldErrors.chapterId}</small>}
        </div></div>

        <div className="video-form-section"><span className="video-form-index">03</span><div className="video-form-body">
          <h3>Lier à du contenu <span className="video-optional">{form.status === 'PUBLIE' ? 'Obligatoire pour publier' : 'Facultatif en brouillon'}</span></h3>
          <label className="video-check"><input type="checkbox" checked={form.linkEnabled} onChange={(event) => { update('linkEnabled', event.target.checked); if (!event.target.checked) { setTargets([]); setTargetLoading(false) } }} /> Associer à une leçon, un bloc, un exercice, un quiz ou un sujet</label>
          {fieldErrors.targetKey && !form.linkEnabled && <small className="video-field-error">{fieldErrors.targetKey}</small>}
          {form.linkEnabled && <div className="video-link-fields">
            <label>Type de contenu<select value={form.targetType} onChange={(event) => setForm((current) => ({ ...current, targetType: event.target.value as VideoTargetType, targetKey: '' }))}>{Object.entries(TARGET_LABELS).map(([type, label]) => <option value={type} key={type}>{label}</option>)}</select></label>
            <label>Rechercher un contenu<input value={form.targetSearch} onChange={(event) => { update('targetSearch', event.target.value); setTargets([]); setTargetLoading(Boolean(form.chapterId)) }} placeholder="Saisir un titre…" /></label>
            <label>Contenu<select value={form.targetKey} onChange={(event) => update('targetKey', event.target.value)} disabled={!form.chapterId || targetLoading}><option value="">{!form.chapterId ? 'Choisissez un chapitre d’abord' : targetLoading ? 'Chargement…' : 'Choisir un contenu enregistré'}</option>{targetChoices.map((item) => <option value={targetKey(item)} key={targetKey(item)}>{item.title}{item.status === 'draft' ? ' · Brouillon' : ''}</option>)}</select></label>
            {fieldErrors.targetKey && <small className="video-field-error">{fieldErrors.targetKey}</small>}
            <div className="video-time-fields"><label>De · mm:ss<input value={form.start} onChange={(event) => update('start', event.target.value)} placeholder="02:15" inputMode="numeric" /></label><label>À · mm:ss<input value={form.end} onChange={(event) => update('end', event.target.value)} placeholder="04:30" inputMode="numeric" /></label></div>
            {fieldErrors.start && <small className="video-field-error">{fieldErrors.start}</small>}{fieldErrors.end && <small className="video-field-error">{fieldErrors.end}</small>}
          </div>}
          <label>Statut<select value={form.status} onChange={(event) => update('status', event.target.value as VideoStatus)}><option value="BROUILLON">Brouillon</option><option value="PUBLIE">Publié</option><option value="ARCHIVE">Archivé</option></select></label>
        </div></div>

        <div className="video-form-section"><span className="video-form-index">04</span><div className="video-form-body">
          <h3>Aperçu</h3>
          <div className="video-preview">
            {previewUrl ? <video controls preload="metadata" src={previewUrl} onLoadedMetadata={(event) => {
              const duration = event.currentTarget.duration
              if (form.sourceKind === 'file' && Number.isFinite(duration) && duration > 0) {
                setFileDuration(duration)
                if (!form.duration) update('duration', formatDuration(duration))
              }
            }} /> : <div className="video-preview-empty">L’aperçu apparaîtra après le choix d’un fichier ou d’une adresse HTTPS.</div>}
            <div className="video-preview-meta"><span>{form.title || 'Titre de la vidéo'}</span><strong>{form.sourceKind === 'file' && fileDuration ? formatDuration(fileDuration) : form.duration || 'Durée à renseigner'}</strong></div>
          </div>
        </div></div>

        <div className="video-form-actions">{video && <button className="video-button is-warning" type="button" disabled={submitting} onClick={async () => { if (!window.confirm(`Supprimer « ${video.titre} » ? Les associations de cette vidéo seront également supprimées.`)) return; setSubmitting(true); try { await deleteVideo(video.id); onCreated('La vidéo et ses associations ont été supprimées.') } catch (reason) { onCreated(reason instanceof Error ? reason.message : 'La vidéo n’a pas pu être supprimée.', 'error') } finally { setSubmitting(false) } }}>Supprimer la vidéo</button>}<button className="video-button is-secondary" type="button" onClick={onClose}>Annuler</button><button className="video-button is-primary" type="submit" disabled={submitting}>{submitting ? 'Enregistrement…' : video ? 'Enregistrer les modifications' : 'Créer la vidéo'}</button></div>
      </form>
    </section>
  </div>
}

function VideoDetailsDialog({
  video, fangaSource, links, loading, chapter, onClose, onEdit, onLinksChanged,
}: {
  video: VideoRow
  fangaSource?: FangaSource | null
  links: VideoLinkPayload[]
  loading: boolean
  chapter?: VideoChapterChoice
  onClose: () => void
  onEdit: () => void
  onLinksChanged: () => void
}) {
  const source = video.source_url || video.fichier_url
  const [editingLinkId, setEditingLinkId] = useState<number | 'new' | null>(null)
  const [linkStart, setLinkStart] = useState('')
  const [linkEnd, setLinkEnd] = useState('')
  const [targetType, setTargetType] = useState<VideoTargetType>('lecon')
  const [targetSearch, setTargetSearch] = useState('')
  const [targetKeyValue, setTargetKeyValue] = useState('')
  const [targetChoices, setTargetChoices] = useState<VideoTargetChoice[]>([])
  const [linkSaving, setLinkSaving] = useState(false)
  const [linkError, setLinkError] = useState('')
  const selectedTarget = targetChoices.find((item) => targetKey(item) === targetKeyValue)

  useEffect(() => {
    if (editingLinkId !== 'new') return
    let active = true
    const timer = window.setTimeout(() => {
      getVideoTargetChoices(video.chapitre, targetSearch.trim())
        .then((response) => { if (active) setTargetChoices(response.results) })
        .catch((reason: unknown) => { if (active) setLinkError(reason instanceof Error ? reason.message : 'Les contenus ne peuvent pas être chargés.') })
    }, 160)
    return () => { active = false; window.clearTimeout(timer) }
  }, [editingLinkId, targetSearch, video.chapitre])

  function beginEditLink(link: VideoLinkPayload) {
    setEditingLinkId(link.id ?? null)
    setLinkStart(link.debut_s === null ? '' : formatDuration(link.debut_s))
    setLinkEnd(link.fin_s === null ? '' : formatDuration(link.fin_s))
    setLinkError('')
  }

  function beginAddLink() {
    setEditingLinkId('new')
    setLinkStart('')
    setLinkEnd('')
    setTargetType('lecon')
    setTargetSearch('')
    setTargetKeyValue('')
    setTargetChoices([])
    setLinkError('')
  }

  async function saveLink() {
    if (linkSaving || editingLinkId === null) return
    const start = parseTime(linkStart)
    const end = parseTime(linkEnd)
    if ((linkStart.trim() && !Number.isFinite(start)) || (linkEnd.trim() && !Number.isFinite(end))) {
      setLinkError('Saisissez les passages au format mm:ss.')
      return
    }
    if (start !== null && end !== null && Number.isFinite(start) && Number.isFinite(end) && end <= start) {
      setLinkError('La fin du passage doit être postérieure au début.')
      return
    }
    if (start !== null && Number.isFinite(start) && start >= video.duree_s) {
      setLinkError('Le début doit être inférieur à la durée de la vidéo.')
      return
    }
    if (end !== null && Number.isFinite(end) && end > video.duree_s) {
      setLinkError('La fin ne peut pas dépasser la durée de la vidéo.')
      return
    }
    if (editingLinkId === 'new' && !selectedTarget) {
      setLinkError('Choisissez un contenu à associer.')
      return
    }
    setLinkSaving(true)
    setLinkError('')
    try {
      const passage = { debut_s: start, fin_s: end }
      if (editingLinkId === 'new' && selectedTarget) {
        await createVideoLink(video.id, {
          ...passage,
          target_type: selectedTarget.target_type,
          target_id: selectedTarget.target_id,
          document_owner_type: selectedTarget.document_owner_type,
          document_owner_id: selectedTarget.document_owner_id,
        })
      } else if (typeof editingLinkId === 'number') {
        await updateVideoLink(video.id, editingLinkId, passage)
      }
      setEditingLinkId(null)
      onLinksChanged()
    } catch (reason) {
      setLinkError(reason instanceof Error ? reason.message : 'Le lien n’a pas pu être enregistré.')
    } finally {
      setLinkSaving(false)
    }
  }

  async function removeLink(link: VideoLinkPayload) {
    if (!link.id || !window.confirm('Supprimer ce lien entre la vidéo et le contenu ?')) return
    setLinkSaving(true)
    try {
      await deleteVideoLink(video.id, link.id)
      if (editingLinkId === link.id) setEditingLinkId(null)
      onLinksChanged()
    } catch (reason) {
      setLinkError(reason instanceof Error ? reason.message : 'Le lien n’a pas pu être supprimé.')
    } finally {
      setLinkSaving(false)
    }
  }

  return <div className="video-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="video-dialog" role="dialog" aria-modal="true" aria-labelledby="video-details-title">
      <button className="video-dialog-close" type="button" onClick={onClose} aria-label="Fermer">×</button>
      <span className="video-eyebrow">DÉTAILS DE LA VIDÉO</span><h2 id="video-details-title">{video.titre}</h2>
      <button className="video-button is-secondary" type="button" onClick={onEdit}>Modifier la vidéo</button>
      {source && <video className="video-detail-player" controls preload="metadata" src={source} />}
      <div className="video-detail-source"><strong>Source du contenu</strong><FangaSourceBadge source={fangaSource} /></div>
      <p>{video.description || 'Aucune description renseignée.'}</p>
      <dl className="video-detail-grid"><div><dt>Chapitre source</dt><dd>{chapter ? `${chapter.matiere_nom} · ${chapter.domaine_nom} · ${chapter.nom}` : video.chapitre_nom}</dd></div><div><dt>Durée</dt><dd>{formatDuration(video.duree_s)}</dd></div><div><dt>Statut</dt><dd>{STATUS_LABELS[video.statut]}</dd></div></dl>
      <h3>Contenus associés</h3>
      {loading ? <p>Chargement des liens…</p> : links.length ? <ul className="video-detail-links">{links.map((link) => <li key={link.id}>
        <span>{TARGET_LABELS[link.target_type]} · {link.target_label || link.target_id}</span>
        <span>{link.cible_introuvable ? 'Cible introuvable' : link.cible_est_brouillon ? 'Cible en brouillon' : 'Disponible'}{link.debut_s !== null || link.fin_s !== null ? ` · ${link.debut_s === null ? '00:00' : formatDuration(link.debut_s)} à ${link.fin_s === null ? 'fin' : formatDuration(link.fin_s)}` : ''}</span>
        <span className="video-link-actions"><button type="button" className="video-button is-secondary" onClick={() => beginEditLink(link)}>Modifier le passage</button><button type="button" className="video-button is-warning" disabled={linkSaving} onClick={() => void removeLink(link)}>Supprimer le lien</button></span>
      </li>)}</ul> : <p>Aucun lien de contenu.</p>}
      {editingLinkId !== null && <div className="video-link-editor">
        <strong>{editingLinkId === 'new' ? 'Associer un contenu' : 'Modifier le passage'}</strong>
        {editingLinkId === 'new' && <>
          <label>Type de contenu<select value={targetType} onChange={(event) => { setTargetType(event.target.value as VideoTargetType); setTargetKeyValue('') }}>{Object.entries(TARGET_LABELS).map(([type, label]) => <option value={type} key={type}>{label}</option>)}</select></label>
          <label>Rechercher<input value={targetSearch} onChange={(event) => { setTargetSearch(event.target.value); setTargetChoices([]); setTargetKeyValue('') }} placeholder="Titre du contenu ou du bloc" /></label>
          <label>Contenu<select value={targetKeyValue} onChange={(event) => setTargetKeyValue(event.target.value)}><option value="">Choisir un contenu</option>{targetChoices.filter((item) => item.target_type === targetType).map((item) => <option value={targetKey(item)} key={targetKey(item)}>{item.title}{item.status === 'draft' ? ' · Brouillon' : ''}</option>)}</select></label>
        </>}
        <div className="video-time-fields"><label>De · mm:ss<input value={linkStart} onChange={(event) => setLinkStart(event.target.value)} placeholder="02:15" /></label><label>À · mm:ss<input value={linkEnd} onChange={(event) => setLinkEnd(event.target.value)} placeholder="04:30" /></label></div>
        {linkError && <small className="video-field-error" role="alert">{linkError}</small>}
        <div className="video-link-actions"><button className="video-button is-secondary" type="button" disabled={linkSaving} onClick={() => setEditingLinkId(null)}>Annuler</button><button className="video-button is-primary" type="button" disabled={linkSaving} onClick={() => void saveLink()}>{linkSaving ? 'Enregistrement…' : 'Enregistrer'}</button></div>
      </div>}
      {editingLinkId === null && <button className="video-button is-secondary" type="button" onClick={beginAddLink}>＋ Associer un contenu</button>}
    </section>
  </div>
}

function targetKey(target: VideoTargetChoice) {
  return [target.target_type, target.target_id, target.document_owner_type || '', target.document_owner_id || ''].join(':')
}
