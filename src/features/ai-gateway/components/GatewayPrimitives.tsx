import type { ReactNode } from 'react'
import { AlertTriangle, ArrowUpRight, Check, CircleSlash2, LockKeyhole, RefreshCw } from 'lucide-react'
import { formatGatewayCell, gatewayColumnLabel } from '../presentation'
import type { GatewayColumnKey, GatewayListPayload, GatewayReadResult } from '../types'

export type GatewayPageState<T> = GatewayReadResult<T> | { readonly status: 'loading' } | { readonly status: 'demo'; readonly data: T }

export function GatewayReadStatePanel({
  state,
  onRetry,
}: {
  state: GatewayPageState<unknown>
  onRetry?: () => void
}) {
  if (state.status === 'ready' || state.status === 'demo') return null
  if (state.status === 'loading') {
    return <div className="gateway-state" role="status"><span className="gateway-spinner" aria-hidden="true" />Chargement des données…</div>
  }
  if (state.status === 'unavailable') {
    return <div className="gateway-state gateway-state-neutral" role="status"><span className="gateway-state-icon"><CircleSlash2 size={18} /></span><div><strong>Backend indisponible</strong><p>Le service d’administration n’est pas connecté. Aucune donnée n’a été chargée depuis le backend.</p></div></div>
  }
  if (state.status === 'disabled') {
    return <div className="gateway-state gateway-state-warning" role="status"><span className="gateway-state-icon"><AlertTriangle size={18} /></span><div><strong>Gateway désactivé</strong><p>Le backend indique que le service est désactivé.</p></div></div>
  }
  if (state.status === 'forbidden') {
    return <div className="gateway-state gateway-state-danger" role="alert"><span className="gateway-state-icon"><LockKeyhole size={18} /></span><div><strong>Accès refusé</strong><p>La permission nécessaire n’est pas fournie par le serveur.</p></div></div>
  }
  return <div className="gateway-state gateway-state-danger" role="alert"><span className="gateway-state-icon"><AlertTriangle size={18} /></span><div><strong>Lecture impossible</strong><p>Le serveur n’a pas pu fournir ces données.</p></div>{onRetry && <button className="gateway-button gateway-button-secondary" type="button" onClick={onRetry}><RefreshCw size={15} /> Réessayer</button>}</div>
}

export function GatewayPageHeading({
  title,
  description,
  eyebrow = 'GEST AI GATEWAY',
  action,
}: {
  title: string
  description: string
  eyebrow?: string
  action?: ReactNode
}) {
  return (
    <header className="gateway-page-heading">
      <div className="gateway-page-heading-copy">
        <div className="gateway-eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <div className="gateway-page-heading-actions">
        <span className="gateway-heading-status"><span aria-hidden="true" />Console d’administration</span>
        {action}
      </div>
    </header>
  )
}

export function GatewayDemoNotice() {
  return (
    <aside className="gateway-demo-notice" role="status">
      <span className="gateway-demo-notice-icon"><LockKeyhole size={16} /></span>
      <div><strong>Mode démonstration</strong><p>Les chiffres et configurations sont fictifs. Les actions affichées ici ne sont pas envoyées au serveur.</p></div>
      <span className="gateway-demo-tag">DÉMO</span>
    </aside>
  )
}

export function GatewayStatusBadge({ status }: { status: string }) {
  const normalized = status.toLowerCase()
  const tone = normalized.includes('suspend') || normalized.includes('bloqu')
    ? 'suspended'
    : normalized.includes('dégrad') || normalized.includes('degrad') || normalized.includes('attention') || normalized.includes('réévalu')
      ? 'degraded'
      : normalized.includes('brouillon') || normalized.includes('draft') || normalized.includes('évaluer')
        ? 'draft'
        : normalized.includes('actif') || normalized.includes('active') || normalized.includes('opération') || normalized.includes('valide') || normalized.includes('published')
          ? 'active'
          : 'neutral'
  return <span className={'gateway-status-badge gateway-status-' + tone}><span aria-hidden="true" />{status}</span>
}

export function GatewayLocalNotice({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  return (
    <div className="gateway-local-notice" role="status">
      <Check size={17} aria-hidden="true" />
      <span>{message}</span>
      <button type="button" onClick={onDismiss} aria-label="Fermer la notification">×</button>
    </div>
  )
}

export function GatewayTextLink({ href, children }: { href: string; children: ReactNode }) {
  return <a className="gateway-text-link" href={href}>{children}<ArrowUpRight size={15} aria-hidden="true" /></a>
}

export function GatewayRecordsTable({
  rows,
  columns,
  sectionTitle,
  rowHref,
}: {
  rows: GatewayListPayload['rows']
  columns: readonly GatewayColumnKey[]
  sectionTitle: string
  rowHref?: (row: GatewayListPayload['rows'][number]) => string
}) {
  if (rows.length === 0) {
    return (
      <div className="gateway-empty" role="status">
        <strong>Aucun enregistrement</strong>
        <p>Le backend a retourné une liste vide pour {sectionTitle.toLowerCase()}.</p>
      </div>
    )
  }
  return (
    <div className="gateway-table-wrap">
      <table className="gateway-table">
        <caption className="gateway-visually-hidden">{sectionTitle}</caption>
        <thead>
          <tr>{columns.map((column) => <th scope="col" key={column}>{gatewayColumnLabel(column)}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              {columns.map((column) => {
                const value = formatGatewayCell(column, row.fields[column])
                return (
                  <td key={column}>
                    {column === 'identifier' && rowHref
                      ? <a className="gateway-row-link" href={rowHref(row)}>{value}</a>
                      : value}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
