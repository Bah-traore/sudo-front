import { useEffect, useState } from 'react'
import { getDashboardStats } from '../../../api/dashboard.api'
import type { DashboardStats } from '../types/dashboard'
import './dashboard.css'

const cardMeta = [
  { key: 'curriculums', label: 'Programmes', icon: 'PR', color: 'blue' },
  { key: 'subjects', label: 'Matières rattachées', icon: 'MA', color: 'violet' },
  { key: 'lessons', label: 'Leçons', icon: 'LE', color: 'teal' },
  { key: 'exercises', label: 'Exercices', icon: 'EX', color: 'amber' },
] as const

export function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    setLoading(true)
    setError('')
    getDashboardStats()
      .then((payload) => {
        if (current) setStats(payload)
      })
      .catch((reason: unknown) => {
        if (current) {
          setError(reason instanceof Error ? reason.message : 'Impossible de charger les indicateurs.')
        }
      })
      .finally(() => {
        if (current) setLoading(false)
      })
    return () => {
      current = false
    }
  }, [attempt])

  return (
    <div className="dashboard-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">VUE D’ENSEMBLE</div>
          <h1>Tableau de bord</h1>
          <p>Suivi du contenu pédagogique de GestScolaire Apprentissage.</p>
        </div>
        <a className="button button-primary" href="#/apprentissage/programmes">
          Gérer les contenus <span aria-hidden="true">→</span>
        </a>
      </div>

      <section className="dashboard-stats" aria-label="Indicateurs pédagogiques">
        {cardMeta.map((card) => {
          const value = stats ? stats[card.key] : null
          const detail = card.key === 'curriculums' && stats
            ? stats.active_curriculums + ' actif(s)'
            : card.key === 'lessons' && stats
              ? stats.published_lessons + ' publiée(s)'
              : card.key === 'exercises' && stats
                ? stats.published_exercises + ' publié(s)'
                : 'Dans tous les programmes'
          return (
            <article className="dashboard-stat-card" key={card.key}>
              <div className="dashboard-stat-top">
                <span className={'dashboard-stat-icon dashboard-stat-icon-' + card.color}>{card.icon}</span>
                <span className="dashboard-stat-caption">TOTAL</span>
              </div>
              <div className="dashboard-stat-value">{loading || value === null ? '—' : value.toLocaleString('fr-FR')}</div>
              <div className="dashboard-stat-label">{card.label}</div>
              <div className="dashboard-stat-detail">
                <span className="stat-detail-dot" />
                {loading ? 'Chargement…' : stats ? detail : 'Indisponible'}
              </div>
            </article>
          )
        })}
      </section>

      {error && (
        <div className="dashboard-error" role="alert">
          <span>{error}</span>
          <button className="button button-secondary" type="button" onClick={() => setAttempt((value) => value + 1)}>Réessayer</button>
        </div>
      )}

      <section className="dashboard-workspace">
        <div className="dashboard-workspace-copy">
          <span className="dashboard-workspace-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z" /><path d="M4 5.5v16M8 7h8M8 11h8" /></svg>
          </span>
          <div>
            <div className="eyebrow">ESPACE PÉDAGOGIQUE</div>
            <h2>Le référentiel, au même endroit</h2>
            <p>Parcours les matières, les chapitres, les leçons et les exercices par programme.</p>
          </div>
        </div>
        <a className="dashboard-workspace-link" href="#/apprentissage/programmes">
          Ouvrir Apprentissage <span aria-hidden="true">→</span>
        </a>
      </section>

      <div className="dashboard-note">
        <span className="footer-check">✓</span>
        Les indicateurs sont calculés depuis les données Django en temps réel.
      </div>
    </div>
  )
}
