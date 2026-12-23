import { useEffect, useState } from 'react'
import { getCurriculum, getCurriculums } from '../../../api/subjects.api'
import { useAppToast } from '../../../app/providers'
import { ContentTree } from '../components/ContentTree'
import type { Curriculum } from '../types/learning'
import '../lessons.css'

const CATALOG_NAVIGATION_KEY = 'gest-sup:catalog-navigation'

function isCurriculum(value: unknown): value is Curriculum {
  if (!value || typeof value !== 'object') return false
  const curriculum = value as Partial<Curriculum>
  return typeof curriculum.id === 'number'
    && Number.isSafeInteger(curriculum.id)
    && typeof curriculum.label === 'string'
    && typeof curriculum.code === 'string'
    && typeof curriculum.status === 'string'
    && typeof curriculum.status_value === 'string'
    && typeof curriculum.school_class === 'string'
    && typeof curriculum.series === 'string'
    && typeof curriculum.programme === 'string'
    && typeof curriculum.subject_count === 'number'
    && typeof curriculum.lesson_count === 'number'
    && typeof curriculum.exercise_count === 'number'
}

function restoreCatalogNavigation() {
  try {
    const saved = sessionStorage.getItem(CATALOG_NAVIGATION_KEY)
    if (!saved) return { query: '', selected: null as Curriculum | null }
    const value: unknown = JSON.parse(saved)
    if (!value || typeof value !== 'object') return { query: '', selected: null as Curriculum | null }
    const navigation = value as { query?: unknown; selected?: unknown }
    return {
      query: typeof navigation.query === 'string' ? navigation.query : '',
      selected: isCurriculum(navigation.selected) ? navigation.selected : null,
    }
  } catch {
    return { query: '', selected: null as Curriculum | null }
  }
}

function saveCatalogNavigation(query: string, selected: Curriculum | null) {
  try {
    if (!query && !selected) sessionStorage.removeItem(CATALOG_NAVIGATION_KEY)
    else sessionStorage.setItem(CATALOG_NAVIGATION_KEY, JSON.stringify({ query, selected }))
  } catch {
    // Navigation still works when browser storage is unavailable.
  }
}

interface LessonsPageProps {
  routeCurriculumId?: number
  routeSubjectId?: string
  routeChapterId?: string
  showCatalogueRoot?: boolean
}

export function LessonsPage({ routeCurriculumId, routeSubjectId, routeChapterId, showCatalogueRoot = false }: LessonsPageProps) {
  const showToast = useAppToast()
  const [initialNavigation] = useState(restoreCatalogNavigation)
  const [query, setQuery] = useState(initialNavigation.query)
  const [yearFilter, setYearFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [countryFilter, setCountryFilter] = useState('')
  const [curriculums, setCurriculums] = useState<Curriculum[]>([])
  const [selected, setSelected] = useState<Curriculum | null>(() =>
    showCatalogueRoot || (routeCurriculumId && initialNavigation.selected?.id !== routeCurriculumId)
      ? null
      : initialNavigation.selected,
  )
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    if (showCatalogueRoot && selected) setSelected(null)
  }, [selected, showCatalogueRoot])

  useEffect(() => {
    saveCatalogNavigation(query, selected)
  }, [query, selected])

  useEffect(() => {
    if (!routeCurriculumId || selected?.id === routeCurriculumId) return
    let current = true
    setSelected(null)
    setLoading(true)
    getCurriculum(routeCurriculumId)
      .then((curriculum) => {
        if (current) setSelected(curriculum)
      })
      .catch((reason: unknown) => {
        if (current) setError(reason instanceof Error ? reason.message : 'Impossible de charger ce programme.')
      })
      .finally(() => {
        if (current) setLoading(false)
      })
    return () => {
      current = false
    }
  }, [routeCurriculumId, selected?.id])

  useEffect(() => {
    let current = true
    const timer = window.setTimeout(() => {
      setLoading(true)
      setError('')
      getCurriculums(query, 1)
        .then((payload) => {
          if (!current) return
          setCurriculums(payload.results)
          setPage(payload.page)
          setHasMore(payload.has_more)
          setTotal(payload.total)
        })
        .catch((reason: unknown) => {
          if (!current) return
          setError(reason instanceof Error
            ? reason.message
            : 'Impossible de charger les programmes pédagogiques.')
        })
        .finally(() => {
          if (current) setLoading(false)
        })
    }, query ? 220 : 0)

    return () => {
      current = false
      window.clearTimeout(timer)
    }
  }, [query, refreshKey])

  async function loadMoreCurriculums() {
    if (loadingMore || !hasMore) return
    setLoadingMore(true)
    try {
      const payload = await getCurriculums(query, page + 1)
      setCurriculums((items) => [...items, ...payload.results])
      setPage(payload.page)
      setHasMore(payload.has_more)
      setTotal(payload.total)
    } catch (reason) {
      showToast(reason instanceof Error
        ? reason.message
        : 'Impossible de charger les autres programmes.', 'error')
    } finally {
      setLoadingMore(false)
    }
  }

  const visibleCurriculums = curriculums.filter((curriculum) =>
    (!yearFilter || curriculum.school_class === yearFilter)
    && (!statusFilter || curriculum.status_value === statusFilter)
    && (!countryFilter || curriculum.country === countryFilter),
  )
  const curriculumGroups = visibleCurriculums.reduce<Array<{ schoolClass: string; items: Curriculum[] }>>((groups, curriculum) => {
    let group = groups.find((item) => item.schoolClass === curriculum.school_class)
    if (!group) {
      group = { schoolClass: curriculum.school_class, items: [] }
      groups.push(group)
    }
    group.items.push(curriculum)
    return groups
  }, [])
  const years = [...new Set(curriculums.map((curriculum) => curriculum.school_class))]
  const countries = [...new Set(curriculums.map((curriculum) => curriculum.country).filter(Boolean))]
  return (
    <div className="learning-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">CATALOGUE PÉDAGOGIQUE</div>
          <h1>{selected ? selected.label : 'Programmes'}</h1>
          <p>{selected ? `${selected.programme} · ${selected.school_class} · ${selected.series}` : 'Choisis un programme pour parcourir sa structure et ses contenus.'}</p>
        </div>
        {selected
          ? <a className="button button-secondary" href="#/apprentissage/programmes">← Tous les programmes</a>
          : <div className="page-heading-meta"><span className="meta-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z" /><path d="M4 5.5v16M8 7h8M8 11h8" /></svg></span><span><strong>{total}</strong><small>programmes trouvés</small></span></div>}
      </div>

      {!selected && <section className="curriculum-panel" aria-labelledby="curriculum-heading">
        <div className="panel-top">
          <div className="panel-heading">
            <span className="section-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z" /><path d="M4 5.5v16M8 7h8M8 11h8" /></svg>
            </span>
            <div>
              <h2 id="curriculum-heading">Programmes pédagogiques</h2>
              <p>Les programmes sont regroupés par année scolaire.</p>
            </div>
          </div>
          <button
            className="icon-button"
            type="button"
            onClick={() => setRefreshKey((key) => key + 1)}
            aria-label="Actualiser les programmes"
            title="Actualiser"
          >
            <svg viewBox="0 0 24 24"><path d="M20 7v5h-5M4 17v-5h5" /><path d="M6.1 9a6.5 6.5 0 0 1 11-2L20 12M4 12l2.9 5a6.5 6.5 0 0 0 11-2" /></svg>
          </button>
        </div>

        <div className="curriculum-controls">
          <label className="field-label" htmlFor="curriculum-search">Rechercher un programme</label>
          <div className="search-field">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.3 4.3" /></svg>
            <input
              id="curriculum-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Classe, série, programme ou code…"
              autoComplete="off"
            />
            {query && (
              <button type="button" aria-label="Effacer la recherche" onClick={() => setQuery('')}>×</button>
            )}
          </div>

          {error ? (
            <div className="inline-error" role="alert">
              <span>{error}</span>
              {error.toLowerCase().includes('superadmin') && (
                <a href="/superadmin/login/" target="_blank" rel="noreferrer">Ouvrir la connexion</a>
              )}
            </div>
          ) : <div className="curriculum-filters">
            <label><span>Année</span><select value={yearFilter} onChange={(event) => setYearFilter(event.target.value)}><option value="">Toutes les années</option>{years.map((year) => <option key={year} value={year}>{year}</option>)}</select></label>
            <label><span>Statut</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="">Tous les statuts</option><option value="ACTIF">Actif</option><option value="BROUILLON">Brouillon</option><option value="REVISION">En relecture</option><option value="ARCHIVE">Archivé</option></select></label>
            <label><span>Pays</span><select value={countryFilter} onChange={(event) => setCountryFilter(event.target.value)}><option value="">Tous les pays</option>{countries.map((country) => <option key={country} value={country}>{country}</option>)}</select></label>
          </div>}
        </div>
        {loading && curriculums.length === 0 ? <div className="program-empty">Chargement des programmes…</div>
          : curriculumGroups.length === 0 ? <div className="program-empty">Aucun programme ne correspond à ces filtres.</div>
            : <div className="program-groups">{curriculumGroups.map((group) => <section className="program-group" key={group.schoolClass} aria-label={`Programmes ${group.schoolClass}`}>
              <div className="program-group-heading"><h3>{group.schoolClass}</h3><span>{group.items.length} programme(s)</span></div>
              <div className="program-card-grid">{group.items.map((curriculum) => {
                const contentCount = curriculum.lesson_count + curriculum.exercise_count
                const publishedCount = curriculum.published_lesson_count + curriculum.published_exercise_count
                const progress = contentCount ? Math.round((publishedCount / contentCount) * 100) : 0
                return <a className="program-card" href={`#/apprentissage/programmes/${curriculum.id}`} key={curriculum.id}>
                  <div className="program-card-top"><span className="program-card-series">{curriculum.series}</span><span className={`curriculum-pill curriculum-pill-${curriculum.status_value.toLowerCase()}`}>{curriculum.status}</span></div>
                  <h4>{curriculum.label}</h4>
                  <p>{curriculum.programme}{curriculum.country ? ` · ${curriculum.country}` : ''}</p>
                  <div className="program-card-counts"><span><strong>{curriculum.subject_count}</strong> matières</span><span><strong>{curriculum.lesson_count}</strong> leçons</span><span><strong>{curriculum.exercise_count}</strong> exercices</span></div>
                  <div className="program-progress-label"><span>{publishedCount} / {contentCount} contenus publiés</span><strong>{progress}%</strong></div>
                  <div className="program-progress-track"><span style={{ width: `${progress}%` }} /></div>
                  <span className="program-card-open">Ouvrir le programme <span aria-hidden="true">→</span></span>
                </a>
              })}</div>
            </section>)}</div>}
        {hasMore && <div className="program-load-more"><button className="button button-secondary" type="button" onClick={loadMoreCurriculums} disabled={loadingMore}>{loadingMore ? 'Chargement…' : 'Afficher plus de programmes'}</button></div>}
      </section>}

      {selected ? (
        <ContentTree
          key={selected.id}
          curriculum={selected}
          routeSubjectId={routeSubjectId}
          routeChapterId={routeChapterId}
          onOpenSubject={(subjectId) => {
            window.location.hash = `#/apprentissage/programmes/${selected.id}/matieres/${encodeURIComponent(subjectId)}`
          }}
          onOpenChapter={(chapterId) => {
            window.location.hash = `#/apprentissage/chapitres/${encodeURIComponent(chapterId)}?curriculum=${selected.id}`
          }}
        />
      ) : null}

      <div className="learning-footer">
        <span className="footer-check">✓</span>
        Les changements de contenu sont validés par le serveur avant enregistrement.
      </div>
    </div>
  )
}
