/**
 * File: backend/src/finance/cost-center-report.service.ts
 */

import { DatabaseService } from '../database/database.service.js'
import {
  CostCenterReportRepository,
  type CostCenterReportQueryParams,
  type CostCenterSummaryRow,
  type CostCenterHierarchyRow,
  type CostCenterDetailRow,
} from './cost-center-report.repository.js'

export type CostCenterReportScenario = 'summary' | 'hierarchy' | 'account' | 'detail'

export interface CostCenterReportResponse {
  success: boolean
  scenario: CostCenterReportScenario
  summary_rows?: CostCenterSummaryRow[]
  hierarchy_rows?: CostCenterHierarchyRow[]
  detail_rows?: CostCenterDetailRow[]
  totals?: {
    debit?: number
    credit?: number
    balance?: number
    amount?: number
  }
}

export class CostCenterReportService {
  private repository: CostCenterReportRepository

  constructor(db: DatabaseService) {
    this.repository = new CostCenterReportRepository(db)
  }

  async getReport(orgId: string, params: CostCenterReportQueryParams): Promise<CostCenterReportResponse> {
    if (!orgId) throw new Error('Organization ID is required')
    if (!params.businessUnitId) throw new Error('business_unit_id is required')
    if (!params.dateFrom || !params.dateTo) throw new Error('date_from and date_to are required')

    const hasAccount = Boolean(params.accountId)
    const hasCostCenter = Boolean(params.costCenterId)

    if (hasAccount && hasCostCenter) {
      const detail_rows = await this.repository.getDetail(orgId, params)
      const totals = {
        debit: detail_rows.reduce((s, r) => s + r.debit, 0),
        credit: detail_rows.reduce((s, r) => s + r.credit, 0),
        balance: detail_rows.reduce((s, r) => s + r.debit - r.credit, 0),
      }
      return { success: true, scenario: 'detail', detail_rows, totals }
    }

    if (hasAccount) {
      const hierarchy_rows = await this.repository.getAccountHierarchy(orgId, params)
      const totalRows = hierarchy_rows.filter((r) => r.level === 1 || !r.hierarchy_node_id)
      const totals = {
        debit: totalRows.reduce((s, r) => s + r.debit, 0),
        credit: totalRows.reduce((s, r) => s + r.credit, 0),
        balance: totalRows.reduce((s, r) => s + r.balance, 0),
      }
      return { success: true, scenario: 'account', hierarchy_rows, totals }
    }

    if (hasCostCenter) {
      const hierarchy_rows = await this.repository.getHierarchy(orgId, params)
      const totalRows = hierarchy_rows.filter((r) => r.level === 1 || !r.hierarchy_node_id)
      const totals = {
        debit: totalRows.reduce((s, r) => s + r.debit, 0),
        credit: totalRows.reduce((s, r) => s + r.credit, 0),
        balance: totalRows.reduce((s, r) => s + r.balance, 0),
      }
      return { success: true, scenario: 'hierarchy', hierarchy_rows, totals }
    }

    const summary_rows = await this.repository.getSummary(orgId, params)
    const totals = {
      debit: summary_rows.reduce((s, r) => s + r.debit, 0),
      credit: summary_rows.reduce((s, r) => s + r.credit, 0),
      balance: summary_rows.reduce((s, r) => s + r.balance, 0),
    }
    return { success: true, scenario: 'summary', summary_rows, totals }
  }
}
