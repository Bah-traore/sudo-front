import { lazy, Suspense, useSyncExternalStore } from 'react'
import { DashboardPage } from '../features/dashboard/pages/DashboardPage'
import { LessonsPage } from '../features/lessons/pages/LessonsPage'
import { UsersPage } from '../features/users/pages/UsersPage'
import { CleSignaturePage } from '../features/security/CleSignaturePage'
import { CountriesSystemsPage } from '../features/reference'
import { ReferenceNationalPage } from '../features/reference-national/ReferenceNationalPage'
import { AdminListPage } from '../features/admin-list-page'
import { VideosPage } from '../features/videos-page'
import { useAdminSession } from './AuthGate'
import { GatewayConsolePage } from '../features/ai-gateway/pages/GatewayConsolePage'
import { parseGatewayRoute } from '../features/ai-gateway/routes'

const LessonEditor = lazy(() => import('../features/lessons/editor/LessonEditor').then((module) => ({ default: module.LessonEditor })))
const ExerciseEditorPage = lazy(() => import('../features/exercises/pages/ExerciseEditorPage').then((module) => ({ default: module.ExerciseEditorPage })))

export interface ParsedAppRoute {
  pathname: string
  searchParams: URLSearchParams
  learning: boolean
  curriculumId?: number
  subjectId?: string
  chapterId?: string
  lessonId?: string
  exerciseId?: string
  contentKind?: string
  resourceKind?: string
  assetTool?: string
}

export function parseAppRoute(route: string): ParsedAppRoute {
  const url = new URL(route.startsWith('#') ? route.slice(1) : route, window.location.origin)
  const pathname = url.pathname.replace(/\/$/, '') || '/'
  const parsed: ParsedAppRoute = {
    pathname,
    searchParams: url.searchParams,
    learning: false,
  }
  const contentListRoute = pathname.match(/^\/apprentissage\/contenus\/([^/]+)$/)
  if (contentListRoute) {
    parsed.contentKind = decodeURIComponent(contentListRoute[1])
    return parsed
  }
  const resourceListRoute = pathname.match(/^\/apprentissage\/structure\/([^/]+)$/)
  if (resourceListRoute) {
    parsed.resourceKind = decodeURIComponent(resourceListRoute[1])
    return parsed
  }
  const assetListRoute = pathname.match(/^\/apprentissage\/ressources\/([^/]+)$/)
  if (assetListRoute) {
    parsed.assetTool = decodeURIComponent(assetListRoute[1])
    return parsed
  }
  const curriculumRoute = pathname.match(/^\/apprentissage\/(?:catalogue|programmes)\/(\d+)(?:\/(?:matieres\/)?([^/]+))?$/)
  if (curriculumRoute) {
    parsed.learning = true
    parsed.curriculumId = parsePositiveInteger(curriculumRoute[1])
    if (curriculumRoute[2]) parsed.subjectId = decodeURIComponent(curriculumRoute[2])
    return parsed
  }
  const chapterRoute = pathname.match(/^\/apprentissage\/chapitres\/([^/]+)$/)
  if (chapterRoute) {
    parsed.learning = true
    parsed.chapterId = decodeURIComponent(chapterRoute[1])
    parsed.curriculumId = parsePositiveInteger(url.searchParams.get('curriculum'))
    return parsed
  }
  const lessonRoute = pathname.match(/^\/apprentissage\/lecons\/([^/]+)(?:\/(?:edit|editor))?$/)
  if (lessonRoute) {
    parsed.learning = true
    parsed.lessonId = decodeURIComponent(lessonRoute[1])
    parsed.curriculumId = parsePositiveInteger(url.searchParams.get('curriculum'))
    return parsed
  }
  const exerciseRoute = pathname.match(/^\/apprentissage\/exercices\/([^/]+)(?:\/(?:edit|editor))?$/)
  if (exerciseRoute) {
    parsed.learning = true
    parsed.exerciseId = decodeURIComponent(exerciseRoute[1])
    parsed.curriculumId = parsePositiveInteger(url.searchParams.get('curriculum'))
    return parsed
  }
  parsed.learning = pathname === '/apprentissage' || pathname === '/apprentissage/lecons' || pathname === '/apprentissage/catalogue' || pathname === '/apprentissage/programmes'
  return parsed
}

function parsePositiveInteger(value: string | null) {
  if (!value || !/^\d+$/.test(value)) return undefined
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined
}

function subscribe(callback: () => void) {
  window.addEventListener('hashchange', callback)
  return () => window.removeEventListener('hashchange', callback)
}

function getRoute() {
  return window.location.hash || '#/dashboard'
}

export function useAppRoute() {
  return useSyncExternalStore(subscribe, getRoute, () => '#/dashboard')
}

export function AppRouter() {
  const route = useAppRoute()
  const session = useAdminSession()
  const parsedRoute = parseAppRoute(route)
  const gatewayRoute = parseGatewayRoute(route)

  if (gatewayRoute) {
    if (session?.role !== 'superadmin') {
      return (
        <section className="route-placeholder">
          <span className="eyebrow">GEST AI GATEWAY</span>
          <h1>Accès réservé</h1>
          <p>Cette console est réservée au rôle Superadmin existant.</p>
          <a className="button button-primary" href="#/dashboard">Retour au tableau de bord</a>
        </section>
      )
    }
    return <GatewayConsolePage route={gatewayRoute} />
  }

  if (route === '#/dashboard') {
    return <DashboardPage />
  }

  if (route === '#/apprentissage/referentiel') {
    if (session?.role !== 'superadmin') {
      return (
        <section className="route-placeholder">
          <span className="eyebrow">RÉFÉRENTIEL SCOLAIRE</span>
          <h1>Accès réservé</h1>
          <p>Ce référentiel est réservé au superadmin.</p>
          <a className="button button-primary" href="#/dashboard">Retour au tableau de bord</a>
        </section>
      )
    }
    return <CountriesSystemsPage />
  }

  if (route.startsWith('#/apprentissage/referentiel-national')) {
    if (session?.role !== 'superadmin') {
      return (
        <section className="route-placeholder">
          <span className="eyebrow">RÉFÉRENTIEL SCOLAIRE</span>
          <h1>Accès réservé</h1>
          <p>Ce référentiel est réservé au superadmin.</p>
          <a className="button button-primary" href="#/dashboard">Retour au tableau de bord</a>
        </section>
      )
    }
    return <ReferenceNationalPage />
  }

  if (parsedRoute.contentKind || parsedRoute.resourceKind || parsedRoute.assetTool) {
    if (session?.role !== 'superadmin') {
      return (
        <section className="route-placeholder">
          <span className="eyebrow">CONTENUS PÉDAGOGIQUES</span>
          <h1>Accès réservé</h1>
          <p>Ces listes sont réservées au superadmin.</p>
          <a className="button button-primary" href="#/dashboard">Retour au tableau de bord</a>
        </section>
      )
    }
    if (parsedRoute.contentKind === 'videos') return <VideosPage />
    return <AdminListPage contentKind={parsedRoute.contentKind} resourceKind={parsedRoute.resourceKind} assetTool={parsedRoute.assetTool} />
  }

  if (route === '#/users') {
    if (!session?.permissions.includes('users.manage')) {
      return (
        <section className="route-placeholder">
          <span className="eyebrow">GESTION DES ACCÈS</span>
          <h1>Accès refusé</h1>
          <p>Ton rôle ne permet pas de gérer les comptes utilisateurs.</p>
          <a className="button button-primary" href="#/dashboard">Retour au tableau de bord</a>
        </section>
      )
    }
    return <UsersPage />
  }

  if (route === '#/cles-signature') {
    if (session?.role !== 'superadmin') {
      return (
        <section className="route-placeholder">
          <span className="eyebrow">CLÉS DE SIGNATURE</span>
          <h1>Accès réservé</h1>
          <p>Cette page est réservée au superadmin.</p>
          <a className="button button-primary" href="#/dashboard">Retour au tableau de bord</a>
        </section>
      )
    }
    return <CleSignaturePage />
  }

  if (parsedRoute.lessonId) {
    return (
      <Suspense fallback={<div className="route-placeholder" role="status">Chargement de l’éditeur pédagogique…</div>}>
        <LessonEditor lessonId={parsedRoute.lessonId} curriculumId={parsedRoute.curriculumId} />
      </Suspense>
    )
  }

  if (parsedRoute.exerciseId && parsedRoute.curriculumId) {
    return (
      <Suspense fallback={<div className="route-placeholder" role="status">Chargement de l’éditeur pédagogique…</div>}>
        <ExerciseEditorPage
          exerciseId={parsedRoute.exerciseId}
          curriculumId={String(parsedRoute.curriculumId)}
        />
      </Suspense>
    )
  }

  if (parsedRoute.learning) {
    return (
      <LessonsPage
        routeCurriculumId={parsedRoute.curriculumId}
        routeSubjectId={parsedRoute.subjectId}
        routeChapterId={parsedRoute.chapterId}
        showCatalogueRoot={['/apprentissage/catalogue', '/apprentissage/programmes'].includes(parsedRoute.pathname)}
      />
    )
  }

  return (
    <section className="route-placeholder">
      <span className="eyebrow">ESPACE SUPERADMIN</span>
      <h1>Module en préparation</h1>
      <p>Choisis le tableau de bord ou le référentiel Apprentissage pour continuer.</p>
      <a className="button button-primary" href="#/dashboard">Ouvrir le tableau de bord</a>
    </section>
  )
}
