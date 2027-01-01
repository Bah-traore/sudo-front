import type { GatewayColumnKey } from './types'

const sectionMeta = {
  overview: { title: 'Vue d’ensemble', description: 'État de disponibilité et indicateurs transmis par le Gateway.', columns: [] },
  tasks: { title: 'Tâches IA', description: 'Versions, catégories de données et cycle de vie des tâches.', columns: ['identifier', 'version', 'lifecycle', 'dataCategory', 'updatedAt'] },
  providers: { title: 'Fournisseurs', description: 'Bindings fournisseurs, état connu et disponibilité de référence secret.', columns: ['identifier', 'type', 'lifecycle', 'health', 'secretAvailable'] },
  models: { title: 'Modèles', description: 'Révisions exactes, fournisseur, capacités et preuve de qualité.', columns: ['identifier', 'provider', 'modelRevision', 'lifecycle', 'quality'] },
  policies: { title: 'Politiques et routage', description: 'Versions de policy et règles d’admissibilité de routage.', columns: ['identifier', 'version', 'lifecycle', 'dataCategory', 'updatedAt'] },
  quality: { title: 'Qualité et évaluations', description: 'Évaluations par versions, état de validité et échéance.', columns: ['task', 'modelRevision', 'status', 'quality', 'validUntil'] },
  budgets: { title: 'Budgets et comptes', description: 'Comptes, devises, plafonds et projections retournés par le backend.', columns: ['identifier', 'dimension', 'currency', 'limit', 'consumed', 'reserved', 'status'] },
  operations: { title: 'Opérations', description: 'États de génération et financiers, sans contenu de requête ou de réponse.', columns: ['identifier', 'task', 'generationStatus', 'financialStatus', 'date'] },
  reservations: { title: 'Réservations', description: 'Enveloppes, usage confirmé, libérations et immobilisations.', columns: ['operation', 'attempt', 'amount', 'consumed', 'released', 'status'] },
  ledger: { title: 'Ledger financier', description: 'Événements financiers en consultation; les lignes historiques ne sont pas modifiables.', columns: ['eventType', 'amount', 'currency', 'operation', 'source', 'actor', 'date'] },
  secrets: { title: 'Secrets et configurations', description: 'Références et disponibilité uniquement; aucune valeur secrète.', columns: ['identifier', 'provider', 'version', 'secretAvailable', 'status', 'updatedAt'] },
  audit: { title: 'Journaux d’audit', description: 'Actions, acteurs, motifs et résultats expurgés.', columns: ['action', 'identifier', 'actor', 'result', 'motif', 'date'] },
  requests: { title: 'Requêtes IA', description: 'Surveillance technique des traitements, statuts, durées, modèles et états financiers.', columns: ['identifier', 'task', 'generationStatus', 'financialStatus', 'date'] },
  analytics: { title: 'Statistiques et performances', description: 'Volumes, qualité technique, latences, coûts et comparaisons sur plusieurs périodes.', columns: [] },
  questions: { title: 'Observatoire des questions', description: 'Questions pédagogiques anonymisées et rattachements aux ressources scolaires.', columns: ['identifier', 'task', 'status', 'date'] },
  responses: { title: 'Analyse des réponses', description: 'Réponses fournies, références, qualité pédagogique et signalements.', columns: ['identifier', 'task', 'modelRevision', 'status', 'quality', 'date'] },
  classification: { title: 'Classification pédagogique', description: 'Matières, niveaux, notions, intentions, confiance et corrections de classement.', columns: ['identifier', 'task', 'dataCategory', 'status', 'quality', 'updatedAt'] },
  resources: { title: 'Ressources sollicitées', description: 'Classements des leçons, chapitres, notions, exercices et formules demandés.', columns: ['identifier', 'dimension', 'consumed', 'date'] },
  trends: { title: 'Fréquences et tendances', description: 'Questions récurrentes, sujets émergents, périodes de pointe et comparaisons.', columns: ['identifier', 'dimension', 'consumed', 'date'] },
  needs: { title: 'Besoins pédagogiques', description: 'Notions difficiles, ressources insuffisantes et besoins classés par fréquence et confiance.', columns: ['identifier', 'dimension', 'limit', 'consumed', 'status'] },
  'out-of-scope': { title: 'Hors domaine pédagogique', description: 'Demandes hors domaine, ambiguës et potentiellement abusives, classées séparément.', columns: ['identifier', 'task', 'dataCategory', 'status', 'date'] },
  science: { title: 'Formules et sciences', description: 'Formules et difficultés de calcul en mathématiques, physique et chimie.', columns: ['identifier', 'dimension', 'task', 'consumed', 'date'] },
  security: { title: 'Centre de sécurité', description: 'Applications, identités, autorisations, confidentialité, conservation et limites.', columns: ['identifier', 'provider', 'version', 'status', 'updatedAt'] },
  tests: { title: 'Tests et validation', description: 'Simulations locales de fournisseurs, modèles, tâches et formats de sortie.', columns: ['identifier', 'task', 'modelRevision', 'status', 'quality', 'date'] },
  control: { title: 'Contrôle opérationnel', description: 'Préparation et confirmation visuelle des suspensions et restaurations.', columns: ['identifier', 'operation', 'actor', 'result', 'motif', 'date'] },
} as const satisfies Record<string, { title: string; description: string; columns: readonly GatewayColumnKey[] }>

export type GatewaySectionKey = keyof typeof sectionMeta
export const AI_GATEWAY_SECTIONS = Object.entries(sectionMeta).map(([key, value]) => ({
  key: key as GatewaySectionKey,
  ...value,
}))

export const AI_GATEWAY_NAV_GROUPS = [
  { title: 'Configuration IA', keys: ['overview', 'providers', 'models', 'tasks', 'policies', 'quality'] },
  { title: 'Supervision et pédagogie', keys: ['requests', 'operations', 'analytics', 'questions', 'responses', 'classification', 'resources', 'trends', 'needs', 'out-of-scope', 'science'] },
  { title: 'Finances', keys: ['budgets', 'reservations', 'ledger'] },
  { title: 'Sécurité et opérations', keys: ['security', 'secrets', 'audit', 'tests', 'control'] },
].map((group) => ({
  title: group.title,
  sections: group.keys.map((key) => ({ key: key as GatewaySectionKey, ...sectionMeta[key as GatewaySectionKey] })),
}))

export interface GatewayRoute {
  readonly section: GatewaySectionKey
  readonly detailId?: string
  readonly invalid?: boolean
}

const detailSections = new Set<GatewaySectionKey>(['tasks', 'budgets', 'operations'])

export function parseGatewayRoute(route: string): GatewayRoute | null {
  let url: URL
  try {
    const routePath = route.startsWith('#') ? route.slice(1) : route
    url = new URL(routePath || '/', 'https://gest.local')
  } catch {
    return null
  }

  const path = url.pathname.replace(/\/$/, '') || '/'
  if (path !== '/ai-gateway' && !path.startsWith('/ai-gateway/')) return null
  const parts = path.split('/').filter(Boolean)
  if (parts.length === 1) return { section: 'overview' }
  if (parts.length > 3) return { section: 'overview', invalid: true }

  const section = parts[1] as GatewaySectionKey
  if (!Object.hasOwn(sectionMeta, section)) return { section: 'overview', invalid: true }
  if (parts.length === 2) return { section }

  if (!detailSections.has(section)) return { section, invalid: true }
  try {
    const detailId = decodeURIComponent(parts[2])
    if (!detailId || detailId.includes('/') || detailId.length > 128) return { section, invalid: true }
    return { section, detailId }
  } catch {
    return { section, invalid: true }
  }
}

export function gatewaySectionHref(section: GatewaySectionKey) {
  return '#/ai-gateway/' + section
}

export function gatewaySectionTitle(route: GatewayRoute) {
  return route.invalid ? 'Gest AI Gateway' : sectionMeta[route.section].title
}

export function gatewaySectionDescription(section: GatewaySectionKey) {
  return sectionMeta[section].description
}

export function gatewaySectionColumns(section: GatewaySectionKey): readonly GatewayColumnKey[] {
  return sectionMeta[section].columns
}
