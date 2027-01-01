import type { GatewayColumnKey, GatewayFieldValue, GatewayMetric } from './types'

const columnLabels: Record<GatewayColumnKey, string> = {
  identifier: 'Identifiant', version: 'Version', lifecycle: 'Cycle de vie', dataCategory: 'Catégorie de données', updatedAt: 'Dernière mise à jour',
  type: 'Type', health: 'État de santé', secretAvailable: 'Référence de secret', provider: 'Fournisseur', modelRevision: 'Révision exacte',
  quality: 'Qualité', validUntil: 'Valide jusqu’au', dimension: 'Dimension', currency: 'Devise', limit: 'Plafond', consumed: 'Consommé',
  reserved: 'Réservé', status: 'État', task: 'Tâche', generationStatus: 'Génération', financialStatus: 'Finance', operation: 'Opération',
  attempt: 'Tentative', amount: 'Montant', released: 'Libéré', eventType: 'Événement', source: 'Source', actor: 'Acteur', date: 'Date',
  action: 'Action', result: 'Résultat', motif: 'Motif',
}

export function gatewayColumnLabel(key: GatewayColumnKey) {
  return columnLabels[key]
}

export function gatewayMetricDisplay(metric: GatewayMetric | undefined) {
  if (!metric) return 'Non fourni'
  if (metric.kind === 'count') return Number.isFinite(metric.value) ? metric.value.toLocaleString('fr-FR') : 'Non fourni'
  if (!metric.amount || !metric.currency) return 'Non fourni'
  return metric.amount + ' ' + metric.currency
}

export function formatGatewayCell(key: GatewayColumnKey, value: GatewayFieldValue | undefined) {
  if (key === 'secretAvailable') {
    if (value === true) return 'Référence disponible'
    if (value === false) return 'Non disponible'
    return 'Non vérifié'
  }
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Oui' : 'Non'
  return value
}
