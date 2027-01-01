import { useEffect, useState } from 'react'
import {
  Activity,
  ArrowRight,
  Bot,
  CircleAlert,
  CircleCheck,
  Clock,
  Cpu,
  DollarSign,
  Gauge,
  Layers3,
  Percent,
  RefreshCw,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Zap,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { gatewayAdminApi } from '../api'
import {
  formatGatewayCompact,
  formatGatewayCost,
  formatGatewayDelta,
  formatGatewayInteger,
  formatGatewayLatency,
  formatGatewayPercent,
  gatewayDeltaTone,
} from '../analytics'
import { DEMO_ACTIVITY, DEMO_ALERTS, DEMO_ANALYTICS, DEMO_ANALYTICS_PERIODS, DEMO_OVERVIEW, DEMO_PROVIDERS } from '../demo-data'
import { GatewayDemoNotice, GatewayPageHeading, GatewayReadStatePanel } from '../components/GatewayPrimitives'
import type { GatewayPageState } from '../components/GatewayPrimitives'
import { gatewaySectionHref } from '../routes'
import type { GatewayAnalyticsPeriod, GatewayMetricKey, GatewayOverviewPayload } from '../types'
import { gatewayMetricDisplay } from '../presentation'

const metricCards: { key: GatewayMetricKey; label: string; helper: string; icon: typeof Bot; tint: string }[] = [
  { key: 'providersActive', label: 'Fournisseurs actifs', helper: 'Disponibles pour le routage', icon: Layers3, tint: 'blue' },
  { key: 'modelsEligible', label: 'Modèles admissibles', helper: 'Révisions qualifiées', icon: Cpu, tint: 'violet' },
  { key: 'tasksActive', label: 'Tâches actives', helper: 'Configurations publiées', icon: Bot, tint: 'green' },
  { key: 'operationsInProgress', label: 'Opérations en cours', helper: 'Traitements en cours', icon: Zap, tint: 'amber' },
]

const providerStatusLabels = {
  active: 'Opérationnel',
  degraded: 'Dégradé',
  suspended: 'Suspendu',
  draft: 'Brouillon',
} as const

interface TooltipEntry {
  readonly name?: unknown
  readonly value?: unknown
  readonly dataKey?: unknown
  readonly color?: string
  readonly stroke?: string
  readonly fill?: string
  readonly payload?: Record<string, unknown>
}

function formatTooltipValue(dataKey: unknown, value: unknown) {
  const numeric = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(numeric)) return '—'
  if (dataKey === 'successRate') return formatGatewayPercent(numeric)
  if (dataKey === 'latencyP90') return formatGatewayLatency(numeric)
  if (dataKey === 'cost') return formatGatewayCost(numeric)
  return formatGatewayInteger(numeric)
}

function GatewayChartTooltip({ active, payload, label }: { active?: boolean; payload?: readonly TooltipEntry[]; label?: unknown }) {
  if (!active || !payload || payload.length === 0) return null
  return (
    <div className="gateway-chart-tooltip">
      {label !== undefined && label !== null && <span className="gateway-chart-tooltip-label">{String(label)}</span>}
      <ul>
        {payload.map((entry, index) => {
          const key = typeof entry.dataKey === 'string' || typeof entry.dataKey === 'number'
            ? String(entry.dataKey)
            : String(index)
          const color = entry.color || entry.stroke || entry.fill || '#2563eb'
          const rawPayload = entry.payload || {}
          const cost = typeof rawPayload.cost === 'number' ? rawPayload.cost : null
          const share = typeof rawPayload.share === 'number' ? rawPayload.share : null
          const suffix = entry.dataKey === 'operations' && cost !== null
            ? ' · ' + formatGatewayCost(cost)
            : entry.dataKey === 'value' && share !== null
              ? ' · ' + formatGatewayPercent(share, 0)
              : ''
          return (
            <li key={key + '-' + index}>
              <i style={{ background: color }} />
              <span>{typeof entry.name === 'string' ? entry.name : key}</span>
              <strong>{formatTooltipValue(entry.dataKey, entry.value)}{suffix}</strong>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

const axisTick = { fontSize: 10, fill: '#7b8a9e' }
const tooltipCursor = { fill: 'rgba(37, 99, 235, 0.05)', stroke: '#d3dfef' }

export function GatewayOverviewPage() {
  const [state, setState] = useState<GatewayPageState<GatewayOverviewPayload>>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [period, setPeriod] = useState<GatewayAnalyticsPeriod>('24h')

  useEffect(() => {
    let active = true
    gatewayAdminApi.readOverview()
      .then((result) => { if (active) setState(result.status === 'unavailable' ? { status: 'demo', data: DEMO_OVERVIEW } : result) })
      .catch(() => { if (active) setState({ status: 'error' }) })
    return () => { active = false }
  }, [attempt])

  const data = state.status === 'ready' || state.status === 'demo' ? state.data : null
  const isDemo = state.status === 'demo'
  const analytics = isDemo ? DEMO_ANALYTICS[period] : null
  const periodLabel = DEMO_ANALYTICS_PERIODS.find((item) => item.key === period)?.label ?? '24 h'

  const kpiCards = analytics ? [
    {
      key: 'requests',
      label: 'Requêtes totales',
      value: formatGatewayCompact(analytics.requests),
      delta: analytics.deltas.requests,
      positiveIsGood: true,
      field: 'requests' as const,
      color: '#2563eb',
      icon: Activity,
      featured: true,
      helper: `${formatGatewayInteger(analytics.requests)} requêtes · ${analytics.comparisonLabel}`,
    },
    {
      key: 'operations',
      label: 'Opérations IA',
      value: formatGatewayCompact(analytics.operations),
      delta: analytics.deltas.operations,
      positiveIsGood: true,
      field: 'operations' as const,
      color: '#7c3aed',
      icon: Bot,
      featured: true,
      helper: `${formatGatewayInteger(analytics.operations)} opérations · ${analytics.comparisonLabel}`,
    },
    {
      key: 'errors',
      label: 'Opérations échouées',
      value: formatGatewayInteger(analytics.errors),
      delta: analytics.deltas.errors,
      positiveIsGood: false,
      field: 'errors' as const,
      color: '#dc2626',
      icon: CircleAlert,
      featured: false,
      helper: `${analytics.comparisonLabel}`,
    },
    {
      key: 'successRate',
      label: 'Taux de succès',
      value: formatGatewayPercent(analytics.successRate),
      delta: analytics.deltas.successRate,
      positiveIsGood: true,
      field: 'successRate' as const,
      color: '#0f9f7a',
      icon: Percent,
      featured: false,
      helper: `${analytics.comparisonLabel}`,
    },
    {
      key: 'latencyP90',
      label: 'Latence P90',
      value: formatGatewayLatency(analytics.latencyP90),
      delta: analytics.deltas.latencyP90,
      positiveIsGood: false,
      field: 'latencyP90' as const,
      color: '#d97706',
      icon: Clock,
      featured: false,
      helper: `${analytics.comparisonLabel}`,
    },
    {
      key: 'cost',
      label: 'Coût consommé',
      value: formatGatewayCost(analytics.cost),
      delta: analytics.deltas.cost,
      positiveIsGood: false,
      field: 'cost' as const,
      color: '#0e7490',
      icon: DollarSign,
      featured: false,
      helper: `${analytics.comparisonLabel}`,
    },
  ] : []

  const providerData = analytics ? analytics.providerShares.map((provider) => ({
    ...provider,
    value: Math.round((analytics.requests * provider.share) / 100),
  })) : []

  return (
    <div className="ai-gateway-page gateway-overview">
      <GatewayPageHeading
        title="Vue d’ensemble"
        description="Analytics, statistiques et disponibilité de l’infrastructure Gest AI Gateway."
        eyebrow="GEST AI GATEWAY · SUPERADMIN"
      />
      {isDemo && <GatewayDemoNotice />}
      <GatewayReadStatePanel state={state} onRetry={() => { setState({ status: 'loading' }); setAttempt((value) => value + 1) }} />

      {data && <>
        <section className={'gateway-overview-status ' + (data.gatewayStatus === 'enabled' ? 'is-online' : 'is-paused')} aria-label="État de la passerelle">
          <div className="gateway-overview-status-icon">{data.gatewayStatus === 'enabled' ? <CircleCheck size={20} /> : <CircleAlert size={20} />}</div>
          <div className="gateway-overview-status-copy">
            <span>ÉTAT DE LA PASSERELLE</span>
            <strong>{data.gatewayStatus === 'enabled' ? 'En service' : 'Suspendue'}</strong>
            <p>{isDemo ? 'État illustratif · aucune connexion réelle au Gateway.' : 'État confirmé par le service d’administration.'}</p>
          </div>
          <span className="gateway-updated"><span aria-hidden="true" />{isDemo ? 'Exemple de démonstration' : 'Réponse backend'}</span>
        </section>

        {analytics ? (
          <section className="gateway-analytics-section" aria-label="Analytics de la passerelle">
            <div className="gateway-section-heading">
              <div>
                <span className="gateway-section-kicker">ANALYTICS</span>
                <h2>Activité sur les {analytics.rangeLabel}</h2>
                <p>Données de démonstration · requêtes, opérations, qualité, latence et coûts.</p>
              </div>
              <div className="gateway-period-switch" role="group" aria-label="Période d’analyse">
                {DEMO_ANALYTICS_PERIODS.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={period === item.key}
                    onClick={() => setPeriod(item.key)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="gateway-analytics-grid" aria-label={'Indicateurs clés · ' + periodLabel}>
              {kpiCards.map((card) => {
                const Icon = card.icon
                const tone = gatewayDeltaTone(card.delta, card.positiveIsGood)
                const TrendIcon = card.delta < 0 ? TrendingDown : TrendingUp
                const gradientId = 'gatewaySpark-' + card.key
                return (
                  <article className={'gateway-kpi-card' + (card.featured ? ' is-featured' : '')} key={card.key}>
                    <div className="gateway-kpi-head">
                      <span className="gateway-kpi-label"><Icon size={15} strokeWidth={1.8} aria-hidden="true" />{card.label}</span>
                      <span className="gateway-kpi-range">{periodLabel}</span>
                    </div>
                    <div className="gateway-kpi-value-row">
                      <strong className="gateway-kpi-value">{card.value}</strong>
                      <span className={'gateway-kpi-delta is-' + tone}>
                        <TrendIcon size={13} strokeWidth={2.1} aria-hidden="true" />
                        {formatGatewayDelta(card.delta)}
                      </span>
                    </div>
                    <div className="gateway-kpi-spark" aria-hidden="true">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={analytics.points} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
                          <defs>
                            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor={card.color} stopOpacity={0.28} />
                              <stop offset="100%" stopColor={card.color} stopOpacity={0.02} />
                            </linearGradient>
                          </defs>
                          <Area
                            type="monotone"
                            dataKey={card.field}
                            stroke={card.color}
                            strokeWidth={2}
                            fill={'url(#' + gradientId + ')'}
                            isAnimationActive={false}
                            dot={false}
                            activeDot={false}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                    <p className="gateway-kpi-meta">{card.helper}</p>
                  </article>
                )
              })}
            </div>

            <div className="gateway-charts-grid">
              <article className="gateway-chart-panel is-wide">
                <div className="gateway-panel-heading">
                  <div>
                    <span className="gateway-section-kicker">TENDANCE</span>
                    <h2>Évolution des requêtes et opérations</h2>
                    <p>Série temporelle sur les {analytics.rangeLabel}.</p>
                  </div>
                  <div className="gateway-chart-legend" aria-hidden="true">
                    <span><i style={{ background: '#2563eb' }} />Requêtes</span>
                    <span><i style={{ background: '#7c3aed' }} />Opérations IA</span>
                  </div>
                </div>
                <div className="gateway-chart-surface" role="img" aria-label={'Évolution des requêtes et opérations sur les ' + analytics.rangeLabel}>
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={analytics.points} margin={{ top: 10, right: 8, left: -14, bottom: 0 }}>
                      <defs>
                        <linearGradient id="gatewayAreaRequests" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#2563eb" stopOpacity={0.22} />
                          <stop offset="100%" stopColor="#2563eb" stopOpacity={0.01} />
                        </linearGradient>
                        <linearGradient id="gatewayAreaOperations" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#7c3aed" stopOpacity={0.18} />
                          <stop offset="100%" stopColor="#7c3aed" stopOpacity={0.01} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e8eef6" vertical={false} />
                      <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={{ stroke: '#dfe7f1' }} minTickGap={16} interval="preserveStartEnd" />
                      <YAxis tick={axisTick} tickLine={false} axisLine={false} width={52} tickFormatter={(value) => formatGatewayCompact(Number(value))} />
                      <Tooltip content={<GatewayChartTooltip />} cursor={tooltipCursor} />
                      <Area type="monotone" dataKey="requests" name="Requêtes" stroke="#2563eb" strokeWidth={2.2} fill="url(#gatewayAreaRequests)" isAnimationActive={false} />
                      <Area type="monotone" dataKey="operations" name="Opérations IA" stroke="#7c3aed" strokeWidth={2} fill="url(#gatewayAreaOperations)" isAnimationActive={false} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </article>

              <article className="gateway-chart-panel">
                <div className="gateway-panel-heading">
                  <div>
                    <span className="gateway-section-kicker">RÉPARTITION</span>
                    <h2>Trafic par fournisseur</h2>
                    <p>Part estimée des requêtes routées.</p>
                  </div>
                </div>
                <div className="gateway-donut-layout">
                  <div className="gateway-donut-chart" role="img" aria-label="Répartition des requêtes par fournisseur">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={providerData}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={58}
                          outerRadius={82}
                          paddingAngle={2}
                          stroke="#ffffff"
                          strokeWidth={2}
                        >
                          {providerData.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
                        </Pie>
                        <Tooltip content={<GatewayChartTooltip />} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="gateway-donut-center">
                      <strong>{formatGatewayCompact(analytics.requests)}</strong>
                      <span>requêtes</span>
                    </div>
                  </div>
                  <ul className="gateway-donut-legend">
                    {providerData.map((provider) => (
                      <li className="gateway-donut-item" key={provider.name}>
                        <span className="gateway-donut-dot" style={{ background: provider.color }} />
                        <span>{provider.name}<small>{formatGatewayInteger(provider.value)} requêtes</small></span>
                        <span className="gateway-donut-value">{provider.share} %</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>

              <article className="gateway-chart-panel">
                <div className="gateway-panel-heading">
                  <div>
                    <span className="gateway-section-kicker">QUALITÉ</span>
                    <h2>Statuts des opérations</h2>
                    <p>Répartition des opérations sur la période.</p>
                  </div>
                  <span className="gateway-count-pill">{formatGatewayPercent(analytics.successRate)}</span>
                </div>
                <div className="gateway-chart-surface gateway-chart-surface-compact" role="img" aria-label="Répartition des opérations par statut">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.operationStatuses} margin={{ top: 8, right: 6, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e8eef6" vertical={false} />
                      <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={{ stroke: '#dfe7f1' }} />
                      <YAxis tick={axisTick} tickLine={false} axisLine={false} width={52} tickFormatter={(value) => formatGatewayCompact(Number(value))} />
                      <Tooltip content={<GatewayChartTooltip />} cursor={tooltipCursor} />
                      <Bar dataKey="value" name="Opérations" radius={[6, 6, 0, 0]} maxBarSize={46} isAnimationActive={false}>
                        {analytics.operationStatuses.map((entry) => <Cell key={entry.label} fill={entry.color} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </article>

              <article className="gateway-chart-panel">
                <div className="gateway-panel-heading">
                  <div>
                    <span className="gateway-section-kicker">USAGE</span>
                    <h2>Tâches les plus sollicitées</h2>
                    <p>Volume d’opérations et coût estimé par tâche.</p>
                  </div>
                </div>
                <div className="gateway-chart-surface gateway-chart-surface-compact" role="img" aria-label="Opérations par tâche IA">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.tasks} layout="vertical" margin={{ top: 4, right: 18, left: 8, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e8eef6" horizontal={false} />
                      <XAxis type="number" tick={axisTick} tickLine={false} axisLine={{ stroke: '#dfe7f1' }} tickFormatter={(value) => formatGatewayCompact(Number(value))} />
                      <YAxis type="category" dataKey="name" width={132} tick={{ fontSize: 10, fill: '#5d6d83' }} tickLine={false} axisLine={false} />
                      <Tooltip content={<GatewayChartTooltip />} cursor={tooltipCursor} />
                      <Bar dataKey="operations" name="Opérations" fill="#2563eb" radius={[0, 6, 6, 0]} barSize={16} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </article>

              <article className="gateway-chart-panel">
                <div className="gateway-panel-heading">
                  <div>
                    <span className="gateway-section-kicker">STATISTIQUES</span>
                    <h2>Synthèse de la période</h2>
                    <p>Ratios clés calculés sur les {analytics.rangeLabel}.</p>
                  </div>
                  <Gauge size={18} strokeWidth={1.7} aria-hidden="true" />
                </div>
                <div className="gateway-stats-grid">
                  <article className="gateway-stat-tile">
                    <span>Taux de succès</span>
                    <strong>{formatGatewayPercent(analytics.successRate)}</strong>
                    <small>{formatGatewayInteger(analytics.errors)} erreur{analytics.errors > 1 ? 's' : ''} sur la période</small>
                  </article>
                  <article className="gateway-stat-tile">
                    <span>Opérations / requête</span>
                    <strong>{formatGatewayPercent(analytics.requests > 0 ? (analytics.operations / analytics.requests) * 100 : 0)}</strong>
                    <small>{formatGatewayInteger(analytics.requests)} requêtes reçues</small>
                  </article>
                  <article className="gateway-stat-tile">
                    <span>Coût moyen / opération</span>
                    <strong>{formatGatewayCost(analytics.operations > 0 ? analytics.cost / analytics.operations : 0)}</strong>
                    <small>Coût total {formatGatewayCost(analytics.cost)}</small>
                  </article>
                  <article className="gateway-stat-tile">
                    <span>Taux de cache</span>
                    <strong>{formatGatewayPercent(analytics.cacheHitRate)}</strong>
                    <small>{formatGatewayDelta(analytics.cacheHitRateDelta)} vs période précédente</small>
                  </article>
                  <article className="gateway-stat-tile">
                    <span>Latence P90 moyenne</span>
                    <strong>{formatGatewayLatency(analytics.latencyP90)}</strong>
                    <small>{formatGatewayDelta(analytics.deltas.latencyP90)} vs période précédente</small>
                  </article>
                  <article className="gateway-stat-tile">
                    <span>Coût de la période</span>
                    <strong>{formatGatewayCost(analytics.cost)}</strong>
                    <small>{formatGatewayDelta(analytics.deltas.cost)} vs période précédente</small>
                  </article>
                </div>
              </article>
            </div>
          </section>
        ) : (
          <section className="gateway-chart-panel" aria-label="Analytics indisponibles">
            <div className="gateway-panel-heading">
              <div>
                <span className="gateway-section-kicker">ANALYTICS</span>
                <h2>Analytics détaillés</h2>
                <p>L’API d’aperçu actuelle ne fournit pas encore de séries temporelles ni de répartitions.</p>
              </div>
            </div>
            <div className="gateway-detail-empty">
              <Activity size={18} />
              <span>Les diagrammes seront affichés lorsque le backend exposera les statistiques détaillées.</span>
            </div>
          </section>
        )}

        <section className="gateway-config-section" aria-label="Indicateurs de configuration">
          <div className="gateway-section-heading">
            <div>
              <span className="gateway-section-kicker">CONFIGURATION</span>
              <h2>Indicateurs de configuration</h2>
              <p>État des ressources configurées dans le Gateway.</p>
            </div>
          </div>
          <div className="gateway-metric-grid">
            {metricCards.map(({ key, label, helper, icon: Icon, tint }) => (
              <article className="gateway-metric-card" key={key}>
                <div className={'gateway-metric-icon tint-' + tint}><Icon size={18} strokeWidth={1.8} /></div>
                <span className="gateway-metric-label">{label}</span>
                <strong>{gatewayMetricDisplay(data.metrics[key])}</strong>
                <small>{helper}</small>
              </article>
            ))}
          </div>
        </section>

        <section className="gateway-dashboard-grid" aria-label="Supervision">
          <article className="gateway-panel gateway-health-panel">
            <div className="gateway-panel-heading">
              <div>
                <span className="gateway-section-kicker">SANTÉ</span>
                <h2>Fournisseurs</h2>
                <p>{isDemo ? 'États de démonstration' : 'État résumé par le backend'}</p>
              </div>
              <a className="gateway-panel-link" href={gatewaySectionHref('providers')}>Ouvrir <ArrowRight size={14} /></a>
            </div>
            {isDemo ? (
              <div className="gateway-health-list">
                {DEMO_PROVIDERS.slice(0, 4).map((provider) => (
                  <div className="gateway-health-row" key={provider.id}>
                    <span className={'gateway-provider-mark provider-mark-' + provider.name.toLowerCase().split(' ')[0]}>{provider.name.slice(0, 1)}</span>
                    <div className="gateway-health-name">
                      <strong>{provider.name}</strong>
                      <small>{provider.models.length} modèle{provider.models.length > 1 ? 's' : ''}</small>
                    </div>
                    <span className={'gateway-health-status health-' + provider.status}>
                      <i />{providerStatusLabels[provider.status]}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="gateway-detail-empty"><ShieldCheck size={18} /><span>Les détails par fournisseur ne sont pas inclus dans cette réponse.</span></div>
            )}
          </article>

          <article className="gateway-panel gateway-alert-panel">
            <div className="gateway-panel-heading">
              <div>
                <span className="gateway-section-kicker">À SUIVRE</span>
                <h2>Alertes</h2>
                <p>Incidents et seuils de vigilance</p>
              </div>
              <span className="gateway-count-pill">{isDemo ? DEMO_ALERTS.length : '—'}</span>
            </div>
            {isDemo ? (
              <div className="gateway-alert-list">
                {DEMO_ALERTS.map((alert) => (
                  <div className={'gateway-alert-item alert-' + alert.tone} key={alert.id}>
                    <span className="gateway-alert-mark"><CircleAlert size={16} /></span>
                    <div>
                      <strong>{alert.title}</strong>
                      <p>{alert.detail}</p>
                      <small>{alert.time}</small>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="gateway-detail-empty"><CircleCheck size={18} /><span>Les alertes ne sont pas fournies dans la réponse d’aperçu.</span></div>
            )}
          </article>

          <article className="gateway-panel gateway-activity-panel">
            <div className="gateway-panel-heading">
              <div>
                <span className="gateway-section-kicker">TRAÇABILITÉ</span>
                <h2>Activité récente</h2>
                <p>Événements d’administration expurgés</p>
              </div>
              <a className="gateway-panel-link" href={gatewaySectionHref('audit')}>Journal d’audit <ArrowRight size={14} /></a>
            </div>
            {isDemo ? (
              <div className="gateway-activity-list">
                {DEMO_ACTIVITY.map((item) => (
                  <div className="gateway-activity-item" key={item.id}>
                    <span className={'gateway-activity-mark activity-' + item.kind}><Activity size={15} /></span>
                    <div className="gateway-activity-copy">
                      <strong>{item.title}</strong>
                      <p>{item.detail}</p>
                    </div>
                    <span className="gateway-activity-time">{item.time}<small>{item.state}</small></span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="gateway-detail-empty"><Activity size={18} /><span>Les derniers événements ne sont pas inclus dans la réponse d’aperçu.</span></div>
            )}
          </article>
        </section>
      </>}

      {state.status === 'ready' && (
        <button
          className="gateway-refresh-link"
          type="button"
          onClick={() => { setState({ status: 'loading' }); setAttempt((value) => value + 1) }}
        >
          <RefreshCw size={14} /> Actualiser les données
        </button>
      )}
    </div>
  )
}
