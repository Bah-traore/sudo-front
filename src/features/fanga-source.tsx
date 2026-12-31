import type { FangaSource as FangaSourceData } from '../api/fanga.api'
import './fanga-source.css'

export function FangaSource({ source, compact = false }: { source?: FangaSourceData | null; compact?: boolean }) {
  const authors = source?.authors || []
  if (!source || authors.length === 0) {
    return <span className={`fanga-source is-missing${compact ? ' is-compact' : ''}`}><strong>Sans source</strong></span>
  }
  return <span className={`fanga-source${compact ? ' is-compact' : ''}`}>
    {authors.map((item) => <span className="fanga-source-person" key={`${item.id}-${item.role_code}`}>
      <strong>{item.name}</strong><span>{item.role} · {item.part / 100}%</span><em className={`fanga-contributor-status status-${item.status.toLowerCase()}`}>{item.status_label}</em>
    </span>)}
  </span>
}
