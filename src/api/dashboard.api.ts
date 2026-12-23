import { getJSON } from './client'
import type { DashboardStats } from '../features/dashboard/types/dashboard'

export function getDashboardStats() {
  return getJSON<DashboardStats>('/superadmin/apprentissage/api/dashboard/')
}
