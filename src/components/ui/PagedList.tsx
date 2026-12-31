import { useState } from 'react'
import type { ReactNode } from 'react'

interface PagedListProps<T> {
  items: T[]
  pageSize: number
  renderItem: (item: T, index: number) => ReactNode
  empty?: ReactNode
  label?: string
}

/**
 * Liste paginée côté client : n'affiche que la tranche courante et masque la
 * barre de pagination quand tout tient sur une seule page.
 */
export function PagedList<T>({ items, pageSize, renderItem, empty = null, label = 'Liste' }: PagedListProps<T>) {
  const [page, setPage] = useState(1)
  if (items.length === 0) return <>{empty}</>

  const pages = Math.max(1, Math.ceil(items.length / pageSize))
  const current = Math.min(page, pages)
  const start = (current - 1) * pageSize
  const slice = items.slice(start, start + pageSize)

  return (
    <div className="paged-list">
      <div className="paged-list-items">
        {slice.map((item, index) => renderItem(item, start + index))}
      </div>
      {pages > 1 && (
        <nav className="paged-list-pagination" aria-label={`Pagination — ${label}`}>
          <span className="paged-list-range">
            {start + 1}–{Math.min(start + pageSize, items.length)} sur {items.length}
          </span>
          <div className="paged-list-controls">
            <button
              type="button"
              className="paged-list-button"
              disabled={current <= 1}
              onClick={() => setPage(Math.max(1, current - 1))}
              aria-label="Page précédente"
            >
              ‹ Précédent
            </button>
            <span className="paged-list-page">Page {current} / {pages}</span>
            <button
              type="button"
              className="paged-list-button"
              disabled={current >= pages}
              onClick={() => setPage(Math.min(pages, current + 1))}
              aria-label="Page suivante"
            >
              Suivant ›
            </button>
          </div>
        </nav>
      )}
    </div>
  )
}
