export type GatewayColumnKey =
  | 'identifier' | 'version' | 'lifecycle' | 'dataCategory' | 'updatedAt'
  | 'type' | 'health' | 'secretAvailable' | 'provider' | 'modelRevision'
  | 'quality' | 'validUntil' | 'dimension' | 'currency' | 'limit'
  | 'consumed' | 'reserved' | 'status' | 'task' | 'generationStatus'
  | 'financialStatus' | 'operation' | 'attempt' | 'amount' | 'released'
  | 'eventType' | 'source' | 'actor' | 'date' | 'action' | 'result' | 'motif'

export type GatewayFieldValue = string | boolean | null

export interface GatewayRecord {
  readonly id: string
  readonly fields: Readonly<Partial<Record<GatewayColumnKey, GatewayFieldValue>>>
}

export interface GatewayListPayload {
  readonly rows: readonly GatewayRecord[]
  readonly nextCursor?: string | null
}

export type GatewayReadResult<T> =
  | { readonly status: 'ready'; readonly data: T }
  | { readonly status: 'disabled' }
  | { readonly status: 'forbidden' }
  | { readonly status: 'unavailable' }
  | { readonly status: 'error' }

export type GatewayMetric =
  | { readonly kind: 'count'; readonly value: number }
  | { readonly kind: 'money'; readonly amount: string; readonly currency: string }

export type GatewayMetricKey =
  | 'tasksActive' | 'providersActive' | 'modelsEligible' | 'qualityValid'
  | 'operationsInProgress' | 'operationsUnknown' | 'reservationsPending'
  | 'amountsDisputed' | 'budgetConsumed' | 'budgetReserved'

export interface GatewayOverviewPayload {
  readonly gatewayStatus: 'enabled' | 'disabled'
  readonly metrics: Readonly<Partial<Record<GatewayMetricKey, GatewayMetric>>>
}

export type GatewayAnalyticsPeriod = '24h' | '7d' | '30d'

export interface GatewayAnalyticsPoint {
  readonly label: string
  readonly requests: number
  readonly operations: number
  readonly errors: number
  readonly latencyP90: number
  readonly cost: number
  readonly successRate: number
}

export interface GatewayAnalyticsDeltas {
  readonly requests: number
  readonly operations: number
  readonly successRate: number
  readonly errors: number
  readonly latencyP90: number
  readonly cost: number
}

export interface GatewayProviderShare {
  readonly name: string
  readonly share: number
  readonly color: string
}

export interface GatewayOperationStatusDatum {
  readonly label: string
  readonly value: number
  readonly color: string
}

export interface GatewayTaskDatum {
  readonly name: string
  readonly operations: number
  readonly cost: number
}

export interface GatewayPeriodAnalytics {
  readonly key: GatewayAnalyticsPeriod
  readonly rangeLabel: string
  readonly comparisonLabel: string
  readonly points: readonly GatewayAnalyticsPoint[]
  readonly requests: number
  readonly operations: number
  readonly errors: number
  readonly successRate: number
  readonly latencyP90: number
  readonly cost: number
  readonly cacheHitRate: number
  readonly cacheHitRateDelta: number
  readonly deltas: GatewayAnalyticsDeltas
  readonly providerShares: readonly GatewayProviderShare[]
  readonly operationStatuses: readonly GatewayOperationStatusDatum[]
  readonly tasks: readonly GatewayTaskDatum[]
}
