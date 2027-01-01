import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { getContentPath } from '../../api/lessons.api'
import { getCurriculum } from '../../api/subjects.api'
import { useAdminLogout, useAdminSession } from '../../app/AuthGate'
import { useAppToast } from '../../app/providers'
import { parseAppRoute, useAppRoute } from '../../app/router'
import { AI_GATEWAY_NAV_GROUPS, gatewaySectionHref, gatewaySectionTitle, parseGatewayRoute } from '../../features/ai-gateway/routes'

interface BreadcrumbItem {
  label: string
  href?: string
}

function baseLearningBreadcrumbs(pathname: string): BreadcrumbItem[] {
  void pathname
  return [
    { label: 'Contenus', href: '#/apprentissage/programmes' },
    { label: 'Programmes', href: '#/apprentissage/programmes' },
  ]
}

function compactBreadcrumbs(items: BreadcrumbItem[]) {
  if (items.length <= 6) return items
  return [...items.slice(0, 3), { label: '…' }, ...items.slice(-3)]
}

function breadcrumbLabel(label: string) {
  if (label.length <= 34) return label
  return `${label.slice(0, 16)}…${label.slice(-15)}`
}

const roleLabels = {
  superadmin: 'Superadmin',
  admin: 'Administrateur',
  editeur: 'Éditeur',
  enseignant: 'Enseignant',
}

const adminListTitles: Record<string, string> = {
  lecons: 'Leçons', exercices: 'Exercices', quiz: 'Quiz', sujets: 'Sujets d’examen',
  videos: 'Vidéos pédagogiques', communaute: 'Communauté',
  domaines: 'Domaines', chapitres: 'Chapitres', 'savoir-faire': 'Savoir-faire', objectifs: 'Objectifs',
  medias: 'Médias et traductions', personnages: 'Personnages et animations',
  badges: 'Badges', suivi: 'Suivi de l’activité', premium: 'Offres Premium', contributeurs: 'Contributeurs pédagogiques',
}
const assetTitles: Record<string, string> = { ...adminListTitles, sujets: 'Sujets et accès Premium' }

export function AppShell({ children }: { children: ReactNode }) {
  const route = useAppRoute()
  const parsedRoute = parseAppRoute(route)
  const gatewayRoute = parseGatewayRoute(route)
  const aiGatewayActive = gatewayRoute !== null
  const session = useAdminSession()
  const logout = useAdminLogout()
  const showToast = useAppToast()
  const dashboardActive = route === '#/dashboard'
  const referenceNationalActive = route.startsWith('#/apprentissage/referentiel-national')
  const referenceActive = route.startsWith('#/apprentissage/referentiel')
  const learningActive = route.startsWith('#/apprentissage') && !referenceActive
  const usersActive = route === '#/users'
  const cleSignatureActive = route === '#/cles-signature'
  const canManageUsers = session?.permissions.includes('users.manage') ?? false
  const pageTitle = gatewayRoute
    ? gatewaySectionTitle(gatewayRoute)
    : dashboardActive
    ? 'Tableau de bord'
    : usersActive
      ? 'Utilisateurs'
      : cleSignatureActive
        ? 'Clés de signature'
        : referenceNationalActive
        ? 'Référentiel national'
        : referenceActive
          ? 'Référentiel scolaire'
          : parsedRoute.contentKind
            ? adminListTitles[parsedRoute.contentKind] || 'Contenus pédagogiques'
            : parsedRoute.resourceKind
              ? adminListTitles[parsedRoute.resourceKind] || 'Structure pédagogique'
              : parsedRoute.assetTool
                ? assetTitles[parsedRoute.assetTool] || 'Ressources et suivi'
          : route.includes('/editor') || route.includes('/edit')
            ? route.includes('/exercices/') ? 'Éditeur d’exercice' : 'Éditeur pédagogique'
            : 'Apprentissage'
  const [learningBreadcrumbs, setLearningBreadcrumbs] = useState<BreadcrumbItem[]>([])
  const adminName = session?.full_name || session?.email || 'Compte GestScolaire'
  const roleLabel = session ? roleLabels[session.role] : 'Superadmin'
  const avatarLetter = adminName.slice(0, 1).toUpperCase()

  useEffect(() => {
    if (!parsedRoute.learning) {
      setLearningBreadcrumbs([])
      return
    }

    let active = true
    const base = baseLearningBreadcrumbs(parsedRoute.pathname)
    setLearningBreadcrumbs(base)
    if (!parsedRoute.curriculumId) return () => { active = false }

    async function loadBreadcrumbs() {
      try {
        const curriculum = await getCurriculum(parsedRoute.curriculumId!)
        const curriculumHref = `#/apprentissage/programmes/${curriculum.id}`
        const crumbs: BreadcrumbItem[] = [
          ...base,
          { label: curriculum.label, href: curriculumHref },
        ]

        const focus = parsedRoute.subjectId
          ? { type: 'subject', id: parsedRoute.subjectId }
          : parsedRoute.chapterId
            ? { type: 'chapitre', id: parsedRoute.chapterId }
            : parsedRoute.lessonId
              ? { type: 'lecon', id: parsedRoute.lessonId }
              : parsedRoute.exerciseId
                ? { type: 'exercice', id: parsedRoute.exerciseId }
                : null

        if (focus) {
          const response = await getContentPath(curriculum.id, focus.type, focus.id)
          const importantTypes = new Set(['subject', 'chapitre', 'lecon', 'exercice'])
          const path = response.path.filter((item) => importantTypes.has(item.type))
          for (const [index, item] of path.entries()) {
            const previous = path[index - 1]
            let href = curriculumHref
            if (item.type === 'subject') {
              href += `/matieres/${encodeURIComponent(item.id)}`
            } else if (item.type === 'chapitre') {
              href = `#/apprentissage/chapitres/${encodeURIComponent(item.id)}?curriculum=${curriculum.id}`
            } else if (item.type === 'lecon') {
              href = `#/apprentissage/lecons/${encodeURIComponent(item.id)}/edit?curriculum=${curriculum.id}`
            } else if (item.type === 'exercice') {
              href = `#/apprentissage/exercices/${encodeURIComponent(item.id)}/edit?curriculum=${curriculum.id}`
            } else if (previous?.type === 'subject') {
              href += `/${encodeURIComponent(previous.id)}`
            }
            const label = item.type === 'lecon' ? `Leçon : ${item.label}`
              : item.type === 'exercice' ? `Exercice : ${item.label}`
                : item.label
            crumbs.push({ label, href })
          }
        }

        if (active) setLearningBreadcrumbs(crumbs)
      } catch {
        if (active) {
          setLearningBreadcrumbs([
            ...base,
            { label: `Programme ${parsedRoute.curriculumId}`, href: `#/apprentissage/programmes/${parsedRoute.curriculumId}` },
          ])
        }
      }
    }

    void loadBreadcrumbs()
    return () => { active = false }
  }, [route])

  async function handleLogout() {
    try {
      await logout()
      showToast('Déconnexion réussie.')
    } catch (reason) {
      showToast(reason instanceof Error ? reason.message : 'La déconnexion a échoué.', 'error')
    }
  }

  const staticBreadcrumbs: BreadcrumbItem[] = dashboardActive
    ? [{ label: 'Tableau de bord' }]
    : usersActive
      ? [{ label: 'Utilisateurs' }]
      : cleSignatureActive
        ? [{ label: 'Clés de signature' }]
        : referenceNationalActive
        ? [{ label: 'Référentiel', href: '#/apprentissage/referentiel' }, { label: 'Référentiel national' }]
        : referenceActive
          ? [{ label: 'Référentiel scolaire' }]
          : parsedRoute.contentKind
            ? [{ label: 'Contenus pédagogiques', href: '#/apprentissage/contenus/lecons' }, { label: pageTitle }]
            : parsedRoute.resourceKind
              ? [{ label: 'Structure pédagogique', href: '#/apprentissage/structure/domaines' }, { label: pageTitle }]
              : parsedRoute.assetTool
                ? [{ label: 'Ressources et suivi', href: '#/apprentissage/ressources/medias' }, { label: pageTitle }]
          : [{ label: pageTitle }]
  const breadcrumbItems = parsedRoute.learning
    ? learningBreadcrumbs.length ? learningBreadcrumbs : baseLearningBreadcrumbs(parsedRoute.pathname)
    : staticBreadcrumbs

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#/dashboard" aria-label="GestScolaire, accueil superadmin">
          <span className="brand-mark"><span>G</span></span>
          <span className="brand-copy">
            <strong>GestScolaire</strong>
            <small>Administration</small>
          </span>
        </a>

        <div className="sidebar-label">ESPACE DE GESTION</div>
        <nav aria-label="Navigation principale">
          <a className={'nav-link' + (dashboardActive ? ' nav-link-active' : '')} href="#/dashboard" aria-current={dashboardActive ? 'page' : undefined}>
            <span className="nav-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></svg>
            </span>
            <span>Tableau de bord</span>
            {dashboardActive && <span className="nav-indicator" />}
          </a>
          <details className="nav-group" open={learningActive}>
              <summary className={'nav-link nav-group-summary' + (learningActive ? ' nav-link-active' : '')}>
                <span className="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z" /><path d="M4 5.5v16M8 7h8M8 11h8" /></svg></span>
                <span>Contenus pédagogiques</span><span className="nav-group-chevron" aria-hidden="true">⌄</span>
              </summary>
              <div className="nav-submenu">
                <div className="nav-submenu-label">Programmes</div>
                <a className="nav-sub-link" href="#/apprentissage/programmes">Catalogue des programmes</a>
                <div className="nav-submenu-label">Créer du contenu</div>
                <a className={'nav-sub-link' + (parsedRoute.contentKind === 'lecons' ? ' nav-sub-link-active' : '')} href="#/apprentissage/contenus/lecons">Leçons</a>
                <a className={'nav-sub-link' + (parsedRoute.contentKind === 'exercices' ? ' nav-sub-link-active' : '')} href="#/apprentissage/contenus/exercices">Exercices</a>
                <a className={'nav-sub-link' + (parsedRoute.contentKind === 'quiz' ? ' nav-sub-link-active' : '')} href="#/apprentissage/contenus/quiz">Quiz</a>
                <a className={'nav-sub-link' + (parsedRoute.contentKind === 'sujets' ? ' nav-sub-link-active' : '')} href="#/apprentissage/contenus/sujets">Sujets d’examen</a>
                <a className={'nav-sub-link' + (parsedRoute.contentKind === 'videos' ? ' nav-sub-link-active' : '')} href="#/apprentissage/contenus/videos">Vidéos pédagogiques</a>
                <a className={'nav-sub-link' + (parsedRoute.contentKind === 'communaute' ? ' nav-sub-link-active' : '')} href="#/apprentissage/contenus/communaute">Communauté</a>
                <div className="nav-submenu-label">Structure pédagogique</div>
                <a className={'nav-sub-link' + (parsedRoute.resourceKind === 'domaines' ? ' nav-sub-link-active' : '')} href="#/apprentissage/structure/domaines">Domaines</a>
                <a className={'nav-sub-link' + (parsedRoute.resourceKind === 'chapitres' ? ' nav-sub-link-active' : '')} href="#/apprentissage/structure/chapitres">Chapitres</a>
                <a className={'nav-sub-link' + (parsedRoute.resourceKind === 'savoir-faire' ? ' nav-sub-link-active' : '')} href="#/apprentissage/structure/savoir-faire">Savoir-faire</a>
                <a className={'nav-sub-link' + (parsedRoute.resourceKind === 'objectifs' ? ' nav-sub-link-active' : '')} href="#/apprentissage/structure/objectifs">Objectifs</a>
                <div className="nav-submenu-label">Ressources et suivi</div>
                <a className={'nav-sub-link' + (parsedRoute.assetTool === 'medias' ? ' nav-sub-link-active' : '')} href="#/apprentissage/ressources/medias">Médias et traductions</a>
                <a className={'nav-sub-link' + (parsedRoute.assetTool === 'sujets' ? ' nav-sub-link-active' : '')} href="#/apprentissage/ressources/sujets">Sujets et accès Premium</a>
                <a className={'nav-sub-link' + (parsedRoute.assetTool === 'personnages' ? ' nav-sub-link-active' : '')} href="#/apprentissage/ressources/personnages">Personnages et animations</a>
                <a className={'nav-sub-link' + (parsedRoute.assetTool === 'badges' ? ' nav-sub-link-active' : '')} href="#/apprentissage/ressources/badges">Badges</a>
                <a className={'nav-sub-link' + (parsedRoute.assetTool === 'suivi' ? ' nav-sub-link-active' : '')} href="#/apprentissage/ressources/suivi">Suivi de l’activité</a>
                <a className={'nav-sub-link' + (parsedRoute.assetTool === 'premium' ? ' nav-sub-link-active' : '')} href="#/apprentissage/ressources/premium">Offres Premium</a>
                <a className={'nav-sub-link' + (parsedRoute.assetTool === 'contributeurs' ? ' nav-sub-link-active' : '')} href="#/apprentissage/ressources/contributeurs">Contributeurs pédagogiques</a>
                <a className={'nav-sub-link' + (parsedRoute.assetTool === 'filieres' ? ' nav-sub-link-active' : '')} href="#/apprentissage/ressources/filieres">Filières Fanga</a>
              </div>
          </details>
          {session?.role === 'superadmin' && (
            <details className="nav-group" open={referenceActive}>
              <summary className={'nav-link nav-group-summary' + (referenceActive ? ' nav-link-active' : '')}>
                <span className="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3 20 6v5c0 5-3.3 8.5-8 10-4.7-1.5-8-5-8-10V6z" /><path d="M8 10h8M8 13h8M10 7h4" /></svg></span>
                <span>Référentiel scolaire</span><span className="nav-group-chevron" aria-hidden="true">⌄</span>
              </summary>
              <div className="nav-submenu">
                <a className="nav-sub-link" href="#/apprentissage/referentiel">Pays et systèmes éducatifs</a>
                <div className="nav-submenu-label">Référentiel national</div>
                <a className="nav-sub-link" href="#/apprentissage/referentiel-national?etape=01">Années scolaires et séries</a>
                <a className="nav-sub-link" href="#/apprentissage/referentiel-national?etape=02">Documents officiels et matières</a>
                <a className="nav-sub-link" href="#/apprentissage/referentiel-national?etape=03">Programmes pédagogiques</a>
                <a className="nav-sub-link" href="#/apprentissage/referentiel-national?etape=04">Contributeurs et Premium</a>
              </div>
            </details>
          )}
          {session?.role === 'superadmin' && (
            <a className={'nav-link' + (cleSignatureActive ? ' nav-link-active' : '')} href="#/cles-signature" aria-current={cleSignatureActive ? 'page' : undefined}>
              <span className="nav-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24"><circle cx="8" cy="15" r="4" /><path d="M11 12l8-8M16 7l2 2M14 9l2 2" /></svg>
              </span>
              <span>Clés de signature</span>
              {cleSignatureActive && <span className="nav-indicator" />}
            </a>
          )}
          {session?.role === 'superadmin' && (
            <details className="nav-group" open={aiGatewayActive}>
              <summary className={'nav-link nav-group-summary' + (aiGatewayActive ? ' nav-link-active' : '')}>
                <span className="nav-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24"><path d="M12 3.5 14 8l4.5 1.5L14 11l-2 4.5L10 11 5.5 9.5 10 8z" /><path d="M18 14.5 19 17l2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z" /></svg>
                </span>
                <span>Gest AI Gateway</span><span className="nav-group-chevron" aria-hidden="true">⌄</span>
              </summary>
              <div className="nav-submenu">
                {AI_GATEWAY_NAV_GROUPS.map((group) => (
                  <div className="nav-submenu-section" key={group.title}>
                    <div className="nav-submenu-label">{group.title}</div>
                    {group.sections.map((section) => {
                      const active = gatewayRoute?.invalid !== true && gatewayRoute?.section === section.key
                      return (
                        <a
                          className={'nav-sub-link' + (active ? ' nav-sub-link-active' : '')}
                          href={gatewaySectionHref(section.key)}
                          aria-current={active ? 'page' : undefined}
                          key={section.key}
                        >
                          {section.title}
                        </a>
                      )
                    })}
                  </div>
                ))}
              </div>
            </details>
          )}
          {canManageUsers && (
            <a className={'nav-link' + (usersActive ? ' nav-link-active' : '')} href="#/users" aria-current={usersActive ? 'page' : undefined}>
              <span className="nav-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3" /><path d="M3.5 20v-1.5A4.5 4.5 0 0 1 8 14h2a4.5 4.5 0 0 1 4.5 4.5V20z" /><path d="M16 5.5a3 3 0 0 1 0 5.8M17 14.5a4 4 0 0 1 3.5 4V20" /></svg>
              </span>
              <span>Utilisateurs</span>
              {usersActive && <span className="nav-indicator" />}
            </a>
          )}
        </nav>

        <div className="sidebar-footer">
          <div className="admin-profile">
            <span className="admin-avatar">{avatarLetter}</span>
            <span><strong>{adminName}</strong><small>{roleLabel}</small></span>
            <button className="profile-logout" type="button" onClick={handleLogout} title="Se déconnecter" aria-label="Se déconnecter">
              <svg viewBox="0 0 24 24"><path d="M10 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H10" /><path d="M14 16l4-4-4-4M18 12H9" /></svg>
            </button>
          </div>
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <nav className="topbar-context" aria-label="Fil d’Ariane">
            {compactBreadcrumbs(breadcrumbItems).map((item, index, items) => (
              <span className="breadcrumb-item" key={`${item.label}-${index}`}>
                {index > 0 && <span className="topbar-divider" aria-hidden="true">›</span>}
                {item.href
                  ? <a href={item.href} aria-current={index === items.length - 1 ? 'page' : undefined} title={item.label}>{breadcrumbLabel(item.label)}</a>
                  : <span aria-current={index === items.length - 1 ? 'page' : undefined} title={item.label}>{item.label}</span>}
              </span>
            ))}
          </nav>
          <div className="topbar-right">
            <span className="access-dot" />
            <span>{roleLabel}</span>
          </div>
        </header>
        <main className="main-content">{children}</main>
      </div>
    </div>
  )
}
