import { describe, expect, it } from 'vitest'
import { DEMO_SECTION_LISTS, demoGatewayList, demoGatewayRecord } from './demo-data'
import { gatewaySectionColumns } from './routes'
import type { GatewaySectionKey } from './routes'

const demoSectionKeys = [
  'tasks',
  'policies',
  'quality',
  'budgets',
  'operations',
  'reservations',
  'ledger',
  'secrets',
  'audit',
] as const satisfies readonly GatewaySectionKey[]

describe('Gateway demo data for section screens', () => {
  it('provides rows for every generic Gateway section', () => {
    expect(Object.keys(DEMO_SECTION_LISTS).sort()).toEqual([...demoSectionKeys].sort())

    for (const section of demoSectionKeys) {
      const rows = DEMO_SECTION_LISTS[section].rows
      expect(rows.length).toBeGreaterThan(0)

      const ids = rows.map((row) => row.id)
      expect(new Set(ids).size).toBe(ids.length)

      const columns = gatewaySectionColumns(section)
      const allowedKeys = new Set<string>(columns)
      for (const row of rows) {
        expect(Object.keys(row.fields).every((key) => allowedKeys.has(key))).toBe(true)
        for (const column of columns) {
          expect(row.fields[column]).not.toBeUndefined()
          expect(row.fields[column]).not.toBeNull()
        }
      }
    }
  })

  it('keeps secrets limited to availability indicators', () => {
    for (const row of DEMO_SECTION_LISTS.secrets.rows) {
      expect(Object.keys(row.fields).sort()).toEqual(['identifier', 'provider', 'secretAvailable', 'status', 'updatedAt', 'version'])
      expect(typeof row.fields.secretAvailable).toBe('boolean')
    }
  })

  it('resolves demo lists and detail records by route section', () => {
    expect(demoGatewayList('tasks')?.rows.length).toBeGreaterThan(0)
    expect(demoGatewayList('overview')).toBeNull()
    expect(demoGatewayList('providers')).toBeNull()
    expect(demoGatewayList('models')).toBeNull()

    const operation = demoGatewayRecord('operations', 'op-demo-0001')
    expect(operation?.fields.task).toBe('student_explanation · v3')
    expect(demoGatewayRecord('operations', 'op-inconnue')).toBeNull()

    const budget = demoGatewayRecord('budgets', 'budget-pedagogie')
    expect(budget?.fields.status).toBe('Actif')

    const task = demoGatewayRecord('tasks', 'task-student-explanation-v3')
    expect(task?.fields.version).toBe('v3')
  })
})
