import type {
  GatewayListPayload,
  GatewayOverviewPayload,
  GatewayReadResult,
} from './types'
import type { GatewaySectionKey } from './routes'

export interface GatewayAdminApi {
  readOverview(): Promise<GatewayReadResult<GatewayOverviewPayload>>
  readList(section: GatewaySectionKey): Promise<GatewayReadResult<GatewayListPayload>>
  readDetail(section: GatewaySectionKey, id: string): Promise<GatewayReadResult<GatewayListPayload>>
}

const unavailable = <T>(): GatewayReadResult<T> => ({ status: 'unavailable' })

/**
 * No AI Gateway endpoint is registered in the current backend. Keep all access
 * behind this interface and return an explicit state without issuing a request.
 */
export const gatewayAdminApi: GatewayAdminApi = {
  async readOverview() {
    return unavailable()
  },
  async readList(_section) {
    return unavailable()
  },
  async readDetail(_section, _id) {
    return unavailable()
  },
}

export const GATEWAY_BACKEND_UNAVAILABLE_COPY =
  'Le backend ne publie pas encore de service Gest AI Gateway. Aucune donnée n’a été chargée.'
