import { useEffect, useState } from 'react'
import type { GatewayRoute } from '../routes'
import { gatewaySectionColumns, gatewaySectionDescription, gatewaySectionHref, gatewaySectionTitle } from '../routes'
import { gatewayAdminApi } from '../api'
import type { GatewayColumnKey, GatewayListPayload } from '../types'
import { GatewayDemoNotice, GatewayReadStatePanel, GatewayRecordsTable } from '../components/GatewayPrimitives'
import type { GatewayPageState } from '../components/GatewayPrimitives'
import { demoGatewayList, demoGatewayRecord } from '../demo-data'
import { GatewayOverviewPage } from './OverviewPage'
import { GatewayProvidersPage } from './ProvidersPage'
import { GatewayModelsPage } from './ModelsPage'
import './gateway-console.css'
import { formatGatewayCell, gatewayColumnLabel } from '../presentation'

export { GatewayReadStatePanel } from '../components/GatewayPrimitives'

const detailSections = new Set<GatewayRoute['section']>(['tasks', 'budgets', 'operations'])

export function GatewayConsolePage({ route }: { route: GatewayRoute }) {
  if (route.invalid) {
    return <div className="ai-gateway-page"><header className="gateway-page-heading"><div><div className="gateway-eyebrow">GEST AI GATEWAY</div><h1>Section inconnue</h1><p>Cette section Gateway n’existe pas.</p></div></header><div className="gateway-state" role="status"><strong>Route inconnue</strong><p>Choisis une section Gest AI Gateway dans la navigation.</p></div></div>
  }
  if (route.section === 'overview') return <GatewayOverviewPage />
  if (route.section === 'providers') return <GatewayProvidersPage />
  if (route.section === 'models') return <GatewayModelsPage />
  return <GatewaySectionPage key={route.section + ':' + (route.detailId || '')} route={route} />
}

function GatewaySectionPage({ route }: { route: GatewayRoute }) {
  const [state, setState] = useState<GatewayPageState<GatewayListPayload>>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    const request = route.detailId ? gatewayAdminApi.readDetail(route.section, route.detailId) : gatewayAdminApi.readList(route.section)
    request
      .then((result) => {
        if (!active) return
        if (result.status !== 'unavailable') {
          setState(result)
          return
        }
        const demoRecord = route.detailId ? demoGatewayRecord(route.section, route.detailId) : null
        const demoData = route.detailId
          ? { rows: demoRecord ? [demoRecord] : [] }
          : demoGatewayList(route.section) ?? { rows: [] }
        setState({ status: 'demo', data: demoData })
      })
      .catch(() => { if (active) setState({ status: 'error' }) })
    return () => { active = false }
  }, [route.section, route.detailId, attempt])

  const columns = gatewaySectionColumns(route.section)
  const isDemo = state.status === 'demo'
  const hasData = state.status === 'ready' || state.status === 'demo'
  const supportsDetail = detailSections.has(route.section)
  return (
    <div className="ai-gateway-page">
      <header className="gateway-page-heading"><div><div className="gateway-eyebrow">GEST AI GATEWAY · SUPERADMIN</div><h1>{gatewaySectionTitle(route)}</h1><p>{gatewaySectionDescription(route.section)}</p></div><span className="gateway-heading-status"><span aria-hidden="true" />Consultation protégée</span></header>
      {isDemo && <GatewayDemoNotice />}
      <GatewayReadStatePanel state={state} onRetry={() => { setState({ status: 'loading' }); setAttempt((value) => value + 1) }} />
      {hasData && (route.detailId ? (
        <>
          <a className="gateway-panel-link gateway-detail-back" href={gatewaySectionHref(route.section)}>← Retour à la liste</a>
          <GatewayDetail record={state.data.rows[0]} columns={columns} />
        </>
      ) : (
        <GatewayRecordsTable
          rows={state.data.rows}
          columns={columns}
          sectionTitle={gatewaySectionTitle(route)}
          rowHref={supportsDetail
            ? (row) => gatewaySectionHref(route.section) + '/' + encodeURIComponent(row.id)
            : undefined}
        />
      ))}
    </div>
  )
}

function GatewayDetail({ record, columns }: { record: GatewayListPayload['rows'][number] | undefined; columns: readonly GatewayColumnKey[] }) {
  if (!record) return <div className="gateway-empty" role="status"><strong>Détail indisponible</strong><p>Aucun enregistrement n’a été retourné pour cet identifiant.</p></div>
  return <dl className="gateway-detail"><div><dt>Identifiant</dt><dd>{record.id}</dd></div>{columns.map((column) => <div key={column}><dt>{gatewayColumnLabel(column)}</dt><dd>{formatGatewayCell(column, record.fields[column])}</dd></div>)}</dl>
}
