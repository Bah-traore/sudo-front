import {
  averageGatewayPointField,
  computeGatewaySuccessRate,
  sumGatewayPointField,
} from './analytics'
import type {
  GatewayAnalyticsDeltas,
  GatewayAnalyticsPeriod,
  GatewayAnalyticsPoint,
  GatewayListPayload,
  GatewayOperationStatusDatum,
  GatewayOverviewPayload,
  GatewayPeriodAnalytics,
  GatewayProviderShare,
  GatewayTaskDatum,
} from './types'
import type { GatewaySectionKey } from './routes'

export type GatewayDemoStatus = 'active' | 'degraded' | 'suspended' | 'draft'

export interface GatewayProviderView {
  readonly id: string
  readonly name: string
  readonly kind: string
  readonly endpoint: string
  readonly status: GatewayDemoStatus
  readonly health: string
  readonly secretAvailable: boolean | null
  readonly models: readonly string[]
  readonly updatedAt: string
  readonly timeoutSeconds?: number
  readonly maxConcurrency?: number
  readonly localDraft?: boolean
}

export interface GatewayModelView {
  readonly id: string
  readonly name: string
  readonly provider: string
  readonly revision: string
  readonly status: GatewayDemoStatus
  readonly quality: string
  readonly maxOutputTokens: number | null
  readonly capabilities: readonly string[]
  readonly inputRate: string
  readonly outputRate: string
  readonly updatedAt: string
  readonly localDraft?: boolean
}

export const DEMO_OVERVIEW: GatewayOverviewPayload = {
  gatewayStatus: 'enabled',
  metrics: {
    tasksActive: { kind: 'count', value: 8 },
    providersActive: { kind: 'count', value: 3 },
    modelsEligible: { kind: 'count', value: 6 },
    qualityValid: { kind: 'count', value: 12 },
    operationsInProgress: { kind: 'count', value: 4 },
    operationsUnknown: { kind: 'count', value: 1 },
    reservationsPending: { kind: 'count', value: 2 },
    amountsDisputed: { kind: 'money', amount: '0', currency: 'USD' },
    budgetConsumed: { kind: 'money', amount: '5583.70', currency: 'USD' },
    budgetReserved: { kind: 'money', amount: '612.40', currency: 'USD' },
  },
}

export const DEMO_PROVIDERS: readonly GatewayProviderView[] = [
  {
    id: 'demo-provider-openai',
    name: 'OpenAI',
    kind: 'API compatible',
    endpoint: 'https://api.openai.com/v1',
    status: 'active',
    health: 'Opérationnel · simulation',
    secretAvailable: true,
    models: ['gpt-4.1-mini · démo', 'gpt-4.1 · démo'],
    updatedAt: 'Aujourd’hui, 09:42',
  },
  {
    id: 'demo-provider-anthropic',
    name: 'Anthropic',
    kind: 'API native',
    endpoint: 'https://api.anthropic.com',
    status: 'active',
    health: 'Opérationnel · simulation',
    secretAvailable: true,
    models: ['Claude Sonnet · démo'],
    updatedAt: 'Hier, 16:18',
  },
  {
    id: 'demo-provider-google',
    name: 'Google AI',
    kind: 'API native',
    endpoint: 'https://generativelanguage.googleapis.com',
    status: 'degraded',
    health: 'Latence élevée · simulation',
    secretAvailable: true,
    models: ['Gemini Flash · démo', 'Gemini Pro · démo'],
    updatedAt: 'Hier, 14:06',
  },
  {
    id: 'demo-provider-mistral',
    name: 'Mistral AI',
    kind: 'API compatible',
    endpoint: 'https://api.mistral.ai/v1',
    status: 'suspended',
    health: 'Suspendu manuellement · simulation',
    secretAvailable: false,
    models: ['Small · démo'],
    updatedAt: '12 juin, 11:24',
  },
]

export const DEMO_MODELS: readonly GatewayModelView[] = [
  {
    id: 'demo-model-gpt41-mini',
    name: 'gpt-4.1-mini · démo',
    provider: 'OpenAI',
    revision: 'demo-r17',
    status: 'active',
    quality: 'Évaluation valide',
    maxOutputTokens: 4096,
    capabilities: ['Texte', 'JSON'],
    inputRate: '0,40 USD / 1 M tokens',
    outputRate: '1,60 USD / 1 M tokens',
    updatedAt: 'Aujourd’hui, 09:42',
  },
  {
    id: 'demo-model-gpt41',
    name: 'gpt-4.1 · démo',
    provider: 'OpenAI',
    revision: 'demo-r08',
    status: 'active',
    quality: 'Évaluation valide',
    maxOutputTokens: 8192,
    capabilities: ['Texte', 'JSON', 'Vision'],
    inputRate: '2,00 USD / 1 M tokens',
    outputRate: '8,00 USD / 1 M tokens',
    updatedAt: 'Hier, 18:05',
  },
  {
    id: 'demo-model-claude-sonnet',
    name: 'Claude Sonnet · démo',
    provider: 'Anthropic',
    revision: 'demo-r12',
    status: 'active',
    quality: 'Évaluation valide',
    maxOutputTokens: 8192,
    capabilities: ['Texte', 'JSON', 'Vision'],
    inputRate: '3,00 USD / 1 M tokens',
    outputRate: '15,00 USD / 1 M tokens',
    updatedAt: 'Hier, 16:18',
  },
  {
    id: 'demo-model-gemini-flash',
    name: 'Gemini Flash · démo',
    provider: 'Google AI',
    revision: 'demo-r05',
    status: 'degraded',
    quality: 'À réévaluer',
    maxOutputTokens: 4096,
    capabilities: ['Texte', 'JSON', 'Vision'],
    inputRate: '0,15 USD / 1 M tokens',
    outputRate: '0,60 USD / 1 M tokens',
    updatedAt: 'Hier, 14:06',
  },
  {
    id: 'demo-model-mistral-small',
    name: 'Small · démo',
    provider: 'Mistral AI',
    revision: 'demo-r03',
    status: 'suspended',
    quality: 'Évaluation expirée',
    maxOutputTokens: 2048,
    capabilities: ['Texte', 'JSON'],
    inputRate: '0,20 USD / 1 M tokens',
    outputRate: '0,60 USD / 1 M tokens',
    updatedAt: '12 juin, 11:24',
  },
]

export const DEMO_REQUEST_VOLUME = [
  { label: '00 h', value: 26 },
  { label: '02 h', value: 19 },
  { label: '04 h', value: 15 },
  { label: '06 h', value: 31 },
  { label: '08 h', value: 62 },
  { label: '10 h', value: 78 },
  { label: '12 h', value: 71 },
  { label: '14 h', value: 90 },
  { label: '16 h', value: 66 },
  { label: '18 h', value: 49 },
  { label: '20 h', value: 39 },
  { label: '22 h', value: 28 },
] as const

export const DEMO_ALERTS = [
  {
    id: 'demo-alert-budget',
    tone: 'warning' as const,
    title: 'Budget pédagogie à 72 %',
    detail: 'Seuil de vigilance simulé · période mensuelle',
    time: 'Il y a 12 min',
  },
  {
    id: 'demo-alert-provider',
    tone: 'notice' as const,
    title: 'Latence élevée chez Google AI',
    detail: 'Alerte de démonstration · 1 fournisseur concerné',
    time: 'Il y a 38 min',
  },
] as const

export const DEMO_ACTIVITY = [
  { id: 'demo-activity-1', kind: 'model', title: 'Révision modèle préparée', detail: 'gpt-4.1-mini · demo-r17', time: '09:42', state: 'Validé · démo' },
  { id: 'demo-activity-2', kind: 'provider', title: 'État fournisseur actualisé', detail: 'Google AI · état dégradé', time: '09:18', state: 'Surveillance · démo' },
  { id: 'demo-activity-3', kind: 'task', title: 'Version de tâche publiée', detail: 'student_explanation · v3', time: '08:54', state: 'Publiée · démo' },
] as const

export const DEMO_SECTION_LISTS: Record<
  Exclude<GatewaySectionKey, 'overview' | 'providers' | 'models'>,
  GatewayListPayload
> = {
  tasks: {
    rows: [
      { id: 'task-student-explanation-v3', fields: { identifier: 'student_explanation', version: 'v3', lifecycle: 'Publiée', dataCategory: 'Données pédagogiques', updatedAt: '01/01/2027 09:42' } },
      { id: 'task-exercise-generation-v2', fields: { identifier: 'exercise_generation', version: 'v2', lifecycle: 'Publiée', dataCategory: 'Données pédagogiques', updatedAt: '31/12/2026 16:18' } },
      { id: 'task-quiz-generation-v2', fields: { identifier: 'quiz_generation', version: 'v2', lifecycle: 'Publiée', dataCategory: 'Données d’évaluation', updatedAt: '29/12/2026 14:06' } },
      { id: 'task-lesson-summary-v1', fields: { identifier: 'lesson_summary', version: 'v1', lifecycle: 'Brouillon', dataCategory: 'Données pédagogiques', updatedAt: '30/12/2026 11:24' } },
      { id: 'task-feedback-review-v1', fields: { identifier: 'feedback_review', version: 'v1', lifecycle: 'En revue', dataCategory: 'Données d’évaluation', updatedAt: '28/12/2026 15:30' } },
      { id: 'task-student-explanation-v2', fields: { identifier: 'student_explanation', version: 'v2', lifecycle: 'Retirée', dataCategory: 'Données pédagogiques', updatedAt: '18/11/2026 10:05' } },
    ],
  },
  policies: {
    rows: [
      { id: 'policy-pedagogie-standard-v4', fields: { identifier: 'pédagogie-standard', version: 'v4', lifecycle: 'Publiée', dataCategory: 'Données pédagogiques', updatedAt: '01/01/2027 09:10' } },
      { id: 'policy-evaluation-securisee-v2', fields: { identifier: 'évaluation-sécurisée', version: 'v2', lifecycle: 'Publiée', dataCategory: 'Données d’évaluation', updatedAt: '29/12/2026 14:20' } },
      { id: 'policy-contenu-public-v1', fields: { identifier: 'contenu-public', version: 'v1', lifecycle: 'Publiée', dataCategory: 'Données publiques', updatedAt: '20/12/2026 11:35' } },
      { id: 'policy-routage-economique-v1', fields: { identifier: 'routage-économique', version: 'v1', lifecycle: 'Brouillon', dataCategory: 'Données pédagogiques', updatedAt: '30/12/2026 16:45' } },
    ],
  },
  quality: {
    rows: [
      { id: 'quality-student-explanation-gpt41mini', fields: { task: 'student_explanation · v3', modelRevision: 'gpt-4.1-mini · demo-r17', status: 'Valide', quality: '98,4 % · seuil 90 %', validUntil: '31/03/2027' } },
      { id: 'quality-exercise-generation-gpt41mini', fields: { task: 'exercise_generation · v2', modelRevision: 'gpt-4.1-mini · demo-r17', status: 'Valide', quality: '96,8 % · seuil 90 %', validUntil: '31/03/2027' } },
      { id: 'quality-exercise-generation-claude', fields: { task: 'exercise_generation · v2', modelRevision: 'Claude Sonnet · demo-r12', status: 'Valide', quality: '97,2 % · seuil 90 %', validUntil: '30/04/2027' } },
      { id: 'quality-quiz-generation-gpt41', fields: { task: 'quiz_generation · v2', modelRevision: 'gpt-4.1 · demo-r08', status: 'Valide', quality: '95,6 % · seuil 90 %', validUntil: '30/04/2027' } },
      { id: 'quality-lesson-summary-gemini', fields: { task: 'lesson_summary · v1', modelRevision: 'Gemini Flash · demo-r05', status: 'À réévaluer', quality: '88,1 % · seuil 90 %', validUntil: '15/01/2027' } },
      { id: 'quality-feedback-review-mistral', fields: { task: 'feedback_review · v1', modelRevision: 'Small · demo-r03', status: 'Expirée', quality: '84,3 % · seuil 90 %', validUntil: '12/12/2026' } },
    ],
  },
  budgets: {
    rows: [
      { id: 'budget-pedagogie', fields: { identifier: 'budget-pédagogie', dimension: 'Pédagogie · mensuel', currency: 'USD', limit: '7 500,00', consumed: '5 583,70', reserved: '612,40', status: 'Actif' } },
      { id: 'budget-evaluation', fields: { identifier: 'budget-évaluation', dimension: 'Évaluation · mensuel', currency: 'USD', limit: '2 500,00', consumed: '1 120,45', reserved: '180,00', status: 'Actif' } },
      { id: 'budget-contenu', fields: { identifier: 'budget-contenu-public', dimension: 'Contenu public · mensuel', currency: 'EUR', limit: '800,00', consumed: '420,10', reserved: '40,00', status: 'Actif' } },
      { id: 'budget-pilotes', fields: { identifier: 'budget-projets-pilotes', dimension: 'Projets pilotes · mensuel', currency: 'USD', limit: '1 000,00', consumed: '980,00', reserved: '0,00', status: 'Suspendu' } },
    ],
  },
  operations: {
    rows: [
      { id: 'op-demo-0001', fields: { identifier: 'op-demo-0001', task: 'student_explanation · v3', generationStatus: 'Terminée', financialStatus: 'Réglé', date: '01/01/2027 10:12' } },
      { id: 'op-demo-0002', fields: { identifier: 'op-demo-0002', task: 'exercise_generation · v2', generationStatus: 'En cours', financialStatus: 'Réservé', date: '01/01/2027 10:09' } },
      { id: 'op-demo-0003', fields: { identifier: 'op-demo-0003', task: 'quiz_generation · v2', generationStatus: 'Terminée', financialStatus: 'Réservé', date: '01/01/2027 10:05' } },
      { id: 'op-demo-0004', fields: { identifier: 'op-demo-0004', task: 'lesson_summary · v1', generationStatus: 'Échouée', financialStatus: 'Libéré', date: '01/01/2027 09:58' } },
      { id: 'op-demo-0005', fields: { identifier: 'op-demo-0005', task: 'feedback_review · v1', generationStatus: 'Résultat inconnu', financialStatus: 'En rapprochement', date: '01/01/2027 09:41' } },
      { id: 'op-demo-0006', fields: { identifier: 'op-demo-0006', task: 'student_explanation · v3', generationStatus: 'Refusée', financialStatus: 'Non applicable', date: '01/01/2027 09:22' } },
    ],
  },
  reservations: {
    rows: [
      { id: 'res-demo-0001', fields: { operation: 'op-demo-0001', attempt: 'Tentative 1', amount: '1,80 USD', consumed: '1,42 USD', released: '0,38 USD', status: 'Réglée' } },
      { id: 'res-demo-0002', fields: { operation: 'op-demo-0002', attempt: 'Tentative 1', amount: '2,40 USD', consumed: '—', released: '—', status: 'Réservée' } },
      { id: 'res-demo-0003', fields: { operation: 'op-demo-0003', attempt: 'Tentative 1', amount: '1,60 USD', consumed: '1,60 USD', released: '0,00 USD', status: 'Réglée' } },
      { id: 'res-demo-0004', fields: { operation: 'op-demo-0004', attempt: 'Tentative 1', amount: '1,20 USD', consumed: '0,00 USD', released: '1,20 USD', status: 'Libérée' } },
      { id: 'res-demo-0005', fields: { operation: 'op-demo-0004', attempt: 'Tentative 2', amount: '1,20 USD', consumed: '0,00 USD', released: '1,20 USD', status: 'Libérée' } },
      { id: 'res-demo-0006', fields: { operation: 'op-demo-0005', attempt: 'Tentative 1', amount: '1,50 USD', consumed: '—', released: '—', status: 'En rapprochement' } },
      { id: 'res-demo-0007', fields: { operation: 'op-demo-0006', attempt: 'Tentative 1', amount: '0,90 USD', consumed: '0,00 USD', released: '0,90 USD', status: 'Disputée' } },
    ],
  },
  ledger: {
    rows: [
      { id: 'ledger-demo-0001', fields: { eventType: 'Réservation créée', amount: '1,80', currency: 'USD', operation: 'op-demo-0001', source: 'Gateway', actor: 'api:apprentissage', date: '01/01/2027 10:11' } },
      { id: 'ledger-demo-0002', fields: { eventType: 'Usage réglé', amount: '1,42', currency: 'USD', operation: 'op-demo-0001', source: 'Fournisseur', actor: 'worker:réconciliation', date: '01/01/2027 10:12' } },
      { id: 'ledger-demo-0003', fields: { eventType: 'Montant inutilisé libéré', amount: '0,38', currency: 'USD', operation: 'op-demo-0001', source: 'Gateway', actor: 'worker:réconciliation', date: '01/01/2027 10:12' } },
      { id: 'ledger-demo-0004', fields: { eventType: 'Réservation créée', amount: '2,40', currency: 'USD', operation: 'op-demo-0002', source: 'Gateway', actor: 'api:apprentissage', date: '01/01/2027 10:09' } },
      { id: 'ledger-demo-0005', fields: { eventType: 'Réservation créée', amount: '1,20', currency: 'USD', operation: 'op-demo-0004', source: 'Gateway', actor: 'api:apprentissage', date: '01/01/2027 09:58' } },
      { id: 'ledger-demo-0006', fields: { eventType: 'Litige enregistré', amount: '1,50', currency: 'USD', operation: 'op-demo-0005', source: 'Système', actor: 'superadmin:demo', date: '01/01/2027 09:45' } },
    ],
  },
  secrets: {
    rows: [
      { id: 'secret-openai-prod', fields: { identifier: 'secret-openai-prod', provider: 'OpenAI', version: 'v3', secretAvailable: true, status: 'Actif', updatedAt: '28/12/2026 15:10' } },
      { id: 'secret-anthropic-prod', fields: { identifier: 'secret-anthropic-prod', provider: 'Anthropic', version: 'v2', secretAvailable: true, status: 'Actif', updatedAt: '20/12/2026 11:42' } },
      { id: 'secret-google-prod', fields: { identifier: 'secret-google-prod', provider: 'Google AI', version: 'v4', secretAvailable: true, status: 'Actif', updatedAt: '01/01/2027 08:35' } },
      { id: 'secret-mistral-prod', fields: { identifier: 'secret-mistral-prod', provider: 'Mistral AI', version: 'v1', secretAvailable: false, status: 'Suspendu', updatedAt: '12/06/2026 11:24' } },
      { id: 'secret-openai-brouillon', fields: { identifier: 'secret-openai-brouillon', provider: 'OpenAI', version: 'v4', secretAvailable: false, status: 'Brouillon', updatedAt: '30/12/2026 17:02' } },
    ],
  },
  audit: {
    rows: [
      { id: 'audit-demo-0001', fields: { action: 'Publication de tâche', identifier: 'student_explanation · v3', actor: 'superadmin:demo', result: 'Succès', motif: 'Mise en service', date: '01/01/2027 09:42' } },
      { id: 'audit-demo-0002', fields: { action: 'Mise à jour de modèle', identifier: 'gpt-4.1-mini · demo-r17', actor: 'superadmin:demo', result: 'Succès', motif: 'Nouvelle révision évaluée', date: '01/01/2027 09:20' } },
      { id: 'audit-demo-0003', fields: { action: 'Suspension de fournisseur', identifier: 'Mistral AI', actor: 'superadmin:demo', result: 'Succès', motif: 'Latence et erreurs répétées', date: '12/06/2026 11:24' } },
      { id: 'audit-demo-0004', fields: { action: 'Vérification de référence secret', identifier: 'secret-openai-prod', actor: 'superadmin:demo', result: 'Succès', motif: 'Contrôle planifié', date: '28/12/2026 15:10' } },
      { id: 'audit-demo-0005', fields: { action: 'Export du ledger', identifier: 'export-ledger-demo', actor: 'auditeur:demo', result: 'Succès', motif: 'Export de contrôle', date: '31/12/2026 18:02' } },
      { id: 'audit-demo-0006', fields: { action: 'Préparation de politique', identifier: 'routage-économique · v1', actor: 'superadmin:demo', result: 'Brouillon', motif: 'Préparation budgétaire', date: '30/12/2026 16:45' } },
    ],
  },
}

export function demoGatewayList(section: GatewaySectionKey): GatewayListPayload | null {
  if (section === 'overview' || section === 'providers' || section === 'models') return null
  return DEMO_SECTION_LISTS[section] ?? null
}

export function demoGatewayRecord(section: GatewaySectionKey, id: string) {
  const list = demoGatewayList(section)
  return list?.rows.find((row) => row.id === id) ?? null
}

export const DEMO_ANALYTICS_PERIODS: readonly { key: GatewayAnalyticsPeriod; label: string }[] = [
  { key: '24h', label: '24 h' },
  { key: '7d', label: '7 jours' },
  { key: '30d', label: '30 jours' },
]

type RawAnalyticsPoint = Omit<GatewayAnalyticsPoint, 'successRate'>

const DEMO_TASK_SHARES = [
  { name: 'Explication élève', share: 0.31 },
  { name: 'Génération d’exercices', share: 0.24 },
  { name: 'Résumé de leçon', share: 0.19 },
  { name: 'Génération de quiz', share: 0.15 },
  { name: 'Revue de réponse', share: 0.11 },
] as const

function buildDemoPeriod(
  key: GatewayAnalyticsPeriod,
  rangeLabel: string,
  comparisonLabel: string,
  rawPoints: readonly RawAnalyticsPoint[],
  deltas: GatewayAnalyticsDeltas,
  providerShares: readonly GatewayProviderShare[],
  cacheHitRate: number,
  cacheHitRateDelta: number,
): GatewayPeriodAnalytics {
  const points: GatewayAnalyticsPoint[] = rawPoints.map((point) => ({
    ...point,
    successRate: computeGatewaySuccessRate(point.operations, point.errors),
  }))
  const requests = sumGatewayPointField(points, 'requests')
  const operations = sumGatewayPointField(points, 'operations')
  const errors = sumGatewayPointField(points, 'errors')
  const latencyP90 = averageGatewayPointField(points, 'latencyP90')
  const cost = Math.round(sumGatewayPointField(points, 'cost') * 100) / 100
  const successRate = computeGatewaySuccessRate(operations, errors)

  const inProgress = Math.max(1, Math.round(operations * 0.032))
  const unknown = Math.max(0, Math.round(operations * 0.004))
  const succeeded = Math.max(0, operations - errors - inProgress - unknown)
  const operationStatuses: GatewayOperationStatusDatum[] = [
    { label: 'Réussies', value: succeeded, color: '#0f9f7a' },
    { label: 'En cours', value: inProgress, color: '#2563eb' },
    { label: 'Échouées', value: Math.round(errors), color: '#dc2626' },
    { label: 'Inconnues', value: unknown, color: '#94a3b8' },
  ]
  const tasks: GatewayTaskDatum[] = DEMO_TASK_SHARES.map((task) => ({
    name: task.name,
    operations: Math.round(operations * task.share),
    cost: Math.round(cost * task.share * 100) / 100,
  }))

  return {
    key,
    rangeLabel,
    comparisonLabel,
    points,
    requests,
    operations,
    errors,
    successRate,
    latencyP90,
    cost,
    cacheHitRate,
    cacheHitRateDelta,
    deltas,
    providerShares,
    operationStatuses,
    tasks,
  }
}

export const DEMO_ANALYTICS: Record<GatewayAnalyticsPeriod, GatewayPeriodAnalytics> = {
  '24h': buildDemoPeriod(
    '24h',
    'dernières 24 heures',
    'vs 24 h précédentes',
    [
      { label: '00 h', requests: 310, operations: 224, errors: 1, latencyP90: 620, cost: 21.4 },
      { label: '02 h', requests: 285, operations: 204, errors: 0, latencyP90: 590, cost: 19.8 },
      { label: '04 h', requests: 240, operations: 172, errors: 0, latencyP90: 560, cost: 16.2 },
      { label: '06 h', requests: 265, operations: 191, errors: 1, latencyP90: 575, cost: 18.5 },
      { label: '08 h', requests: 420, operations: 306, errors: 2, latencyP90: 680, cost: 28.4 },
      { label: '10 h', requests: 610, operations: 444, errors: 4, latencyP90: 840, cost: 42.1 },
      { label: '12 h', requests: 685, operations: 501, errors: 3, latencyP90: 920, cost: 47.8 },
      { label: '14 h', requests: 640, operations: 468, errors: 2, latencyP90: 880, cost: 44.9 },
      { label: '16 h', requests: 590, operations: 431, errors: 1, latencyP90: 790, cost: 40.6 },
      { label: '18 h', requests: 520, operations: 376, errors: 0, latencyP90: 720, cost: 35.7 },
      { label: '20 h', requests: 470, operations: 341, errors: 0, latencyP90: 670, cost: 31.8 },
      { label: '22 h', requests: 395, operations: 286, errors: 1, latencyP90: 640, cost: 27.3 },
    ],
    { requests: 18.4, operations: 12.4, successRate: 0.6, errors: -42.3, latencyP90: -8.2, cost: 6.8 },
    [
      { name: 'OpenAI', share: 44, color: '#2563eb' },
      { name: 'Anthropic', share: 27, color: '#7c3aed' },
      { name: 'Google AI', share: 19, color: '#0f9f7a' },
      { name: 'Mistral AI', share: 10, color: '#d97706' },
    ],
    38.6,
    4.2,
  ),
  '7d': buildDemoPeriod(
    '7d',
    '7 derniers jours',
    'vs 7 jours précédents',
    [
      { label: 'J-6', requests: 4820, operations: 3410, errors: 18, latencyP90: 690, cost: 168.4 },
      { label: 'J-5', requests: 5310, operations: 3760, errors: 22, latencyP90: 710, cost: 186.2 },
      { label: 'J-4', requests: 4980, operations: 3520, errors: 15, latencyP90: 680, cost: 174.8 },
      { label: 'J-3', requests: 5620, operations: 3980, errors: 28, latencyP90: 745, cost: 198.6 },
      { label: 'J-2', requests: 6210, operations: 4420, errors: 35, latencyP90: 820, cost: 224.3 },
      { label: 'Hier', requests: 3870, operations: 2730, errors: 12, latencyP90: 610, cost: 132.7 },
      { label: 'Auj.', requests: 4390, operations: 3110, errors: 19, latencyP90: 660, cost: 151.9 },
    ],
    { requests: 9.8, operations: 7.1, successRate: 0.3, errors: -18.6, latencyP90: -4.5, cost: 4.2 },
    [
      { name: 'OpenAI', share: 42, color: '#2563eb' },
      { name: 'Anthropic', share: 28, color: '#7c3aed' },
      { name: 'Google AI', share: 21, color: '#0f9f7a' },
      { name: 'Mistral AI', share: 9, color: '#d97706' },
    ],
    41.2,
    2.8,
  ),
  '30d': buildDemoPeriod(
    '30d',
    '30 derniers jours',
    'vs 30 jours précédents',
    [
      { label: 'J-30', requests: 12800, operations: 9216, errors: 42, latencyP90: 705, cost: 448.2 },
      { label: 'J-27', requests: 14100, operations: 10152, errors: 51, latencyP90: 720, cost: 492.4 },
      { label: 'J-24', requests: 13500, operations: 9720, errors: 38, latencyP90: 690, cost: 478.6 },
      { label: 'J-21', requests: 15200, operations: 10944, errors: 57, latencyP90: 735, cost: 531.2 },
      { label: 'J-18', requests: 16400, operations: 11808, errors: 66, latencyP90: 760, cost: 574.8 },
      { label: 'J-15', requests: 15900, operations: 11448, errors: 49, latencyP90: 715, cost: 548.3 },
      { label: 'J-12', requests: 17100, operations: 12312, errors: 62, latencyP90: 740, cost: 596.5 },
      { label: 'J-9', requests: 18200, operations: 13104, errors: 71, latencyP90: 780, cost: 632.1 },
      { label: 'J-6', requests: 17600, operations: 12672, errors: 55, latencyP90: 725, cost: 611.4 },
      { label: 'J-3', requests: 19400, operations: 13968, errors: 68, latencyP90: 750, cost: 674.2 },
    ],
    { requests: 24.6, operations: 21.3, successRate: 0.4, errors: -31.2, latencyP90: -6.7, cost: 9.1 },
    [
      { name: 'OpenAI', share: 41, color: '#2563eb' },
      { name: 'Anthropic', share: 29, color: '#7c3aed' },
      { name: 'Google AI', share: 20, color: '#0f9f7a' },
      { name: 'Mistral AI', share: 10, color: '#d97706' },
    ],
    43.5,
    5.6,
  ),
}
