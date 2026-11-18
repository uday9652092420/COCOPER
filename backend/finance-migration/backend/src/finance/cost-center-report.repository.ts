/**
 * File: backend/src/finance/cost-center-report.repository.ts
 * Purpose: Database queries for Analytics → Cost Centers Report
 */

import { DatabaseService } from '../database/database.service.js'

export interface CostCenterReportQueryParams {
  businessUnitId: string
  dateFrom: string
  dateTo: string
  accountId?: string
  costCenterId?: string
  level1NodeId?: string
}

export interface CostCenterSummaryRow {
  cost_center_id: string
  cost_center_name: string
  debit: number
  credit: number
  balance: number
}

export interface CostCenterHierarchyRow {
  hierarchy_node_id: string
  level: number
  cost_center_name: string
  parent_name: string | null
  cost_center_id?: string
  master_cost_center_name?: string
  debit: number
  credit: number
  balance: number
}

export interface CostCenterAccountRow {
  account_id: string
  account_code: string
  account_name: string
  cost_center_id: string
  cost_center_name: string
  hierarchy_node_id: string | null
  parent_name: string | null
  level: number
  amount: number
}

export interface CostCenterDetailRow {
  date: string
  voucher_no: string
  account_id: string
  account_code: string
  account_name: string
  cost_center_id: string
  cost_center_name: string
  hierarchy_node_id: string | null
  level_label: string
  node_name: string | null
  debit: number
  credit: number
}

const BASE_JE_FILTERS = `
  je.org_id = $1::uuid
  AND je.business_unit_id = $2::uuid
  AND je.status = 'Posted'
  AND je.transaction_date >= $3::date
  AND je.transaction_date <= $4::date
  AND coa.is_group = FALSE
`

export class CostCenterReportRepository {
  constructor(private db: DatabaseService) {}

  private async nodeLevelMap(costCenterId: string): Promise<Map<string, number>> {
    const result = await this.db.query(
      `SELECT id, parent_id FROM public.cost_center_hierarchy WHERE cost_center_id = $1::uuid`,
      [costCenterId],
    )
    const nodes = result.rows.map((r) => ({
      id: String(r.id),
      parent_id: r.parent_id ? String(r.parent_id) : null,
    }))
    const map = new Map<string, number>()
    const compute = (id: string): number => {
      if (map.has(id)) return map.get(id)!
      const node = nodes.find((n) => n.id === id)
      if (!node) return 1
      if (!node.parent_id) {
        map.set(id, 1)
        return 1
      }
      const level = compute(node.parent_id) + 1
      map.set(id, level)
      return level
    }
    for (const n of nodes) compute(n.id)
    return map
  }

  private sortHierarchyDepthFirst(
    rows: Array<CostCenterHierarchyRow & { parent_id: string | null }>,
    rootIds?: string[],
  ): CostCenterHierarchyRow[] {
    const byId = new Map(rows.map((r) => [r.hierarchy_node_id, r]))
    const childrenByParent = new Map<string | null, string[]>()

    for (const row of rows) {
      if (!row.hierarchy_node_id) continue
      const parentId = row.parent_id
      if (!childrenByParent.has(parentId)) childrenByParent.set(parentId, [])
      childrenByParent.get(parentId)!.push(row.hierarchy_node_id)
    }

    const roots =
      rootIds?.length && rootIds.some((id) => byId.has(id))
        ? rootIds.filter((id) => byId.has(id))
        : childrenByParent.get(null) || []

    const sorted: CostCenterHierarchyRow[] = []
    const walk = (nodeId: string) => {
      const row = byId.get(nodeId)
      if (!row) return
      sorted.push(row)
      for (const childId of childrenByParent.get(nodeId) || []) {
        walk(childId)
      }
    }
    for (const rootId of roots) walk(rootId)
    return sorted
  }

  /**
   * Roll up direct node amounts to parents (same rules as JournalEntryCostCenterAmountsModal).
   * Parent with no direct budget shows the sum of its children's effective amounts.
   */
  private rollupHierarchyAmounts(
    rows: Array<CostCenterHierarchyRow & { parent_id: string | null }>,
  ): Array<CostCenterHierarchyRow & { parent_id: string | null }> {
    const directById = new Map<
      string,
      { debit: number; credit: number; balance: number }
    >()
    const childrenByParent = new Map<string, string[]>()

    for (const row of rows) {
      if (!row.hierarchy_node_id) continue
      directById.set(row.hierarchy_node_id, {
        debit: row.debit,
        credit: row.credit,
        balance: row.balance,
      })
      if (row.parent_id) {
        if (!childrenByParent.has(row.parent_id)) childrenByParent.set(row.parent_id, [])
        childrenByParent.get(row.parent_id)!.push(row.hierarchy_node_id)
      }
    }

    const getDirect = (nodeId: string) =>
      directById.get(nodeId) || { debit: 0, credit: 0, balance: 0 }

    const hasDirectAmount = (nodeId: string): boolean => {
      const d = getDirect(nodeId)
      return d.debit !== 0 || d.credit !== 0 || d.balance !== 0
    }

    const hasSubtreeAmount = (nodeId: string): boolean => {
      if (hasDirectAmount(nodeId)) return true
      return (childrenByParent.get(nodeId) || []).some((childId) => hasSubtreeAmount(childId))
    }

    const hasParentBudget = (nodeId: string): boolean => {
      const childIds = childrenByParent.get(nodeId) || []
      if (childIds.length === 0) return false
      const d = getDirect(nodeId)
      return d.debit > 0 || d.credit > 0
    }

    const childrenHaveAmounts = (nodeId: string): boolean =>
      (childrenByParent.get(nodeId) || []).some((childId) => hasSubtreeAmount(childId))

    const effectiveCache = new Map<string, { debit: number; credit: number; balance: number }>()

    const getEffective = (nodeId: string): { debit: number; credit: number; balance: number } => {
      const cached = effectiveCache.get(nodeId)
      if (cached) return cached

      const childIds = childrenByParent.get(nodeId) || []
      const direct = getDirect(nodeId)

      let effective = direct
      if (childIds.length > 0 && !hasParentBudget(nodeId) && childrenHaveAmounts(nodeId)) {
        let debit = 0
        let credit = 0
        for (const childId of childIds) {
          const child = getEffective(childId)
          debit += child.debit
          credit += child.credit
        }
        effective = { debit, credit, balance: debit - credit }
      }

      effectiveCache.set(nodeId, effective)
      return effective
    }

    return rows.map((row) => {
      if (!row.hierarchy_node_id) return row
      const effective = getEffective(row.hierarchy_node_id)
      return {
        ...row,
        debit: Math.round(effective.debit * 100) / 100,
        credit: Math.round(effective.credit * 100) / 100,
        balance: Math.round(effective.balance * 100) / 100,
      }
    })
  }

  private async descendantNodeIds(costCenterId: string, rootNodeId: string): Promise<string[]> {
    const result = await this.db.query(
      `SELECT id, parent_id FROM public.cost_center_hierarchy WHERE cost_center_id = $1::uuid`,
      [costCenterId],
    )
    const nodes = result.rows.map((r) => ({
      id: String(r.id),
      parent_id: r.parent_id ? String(r.parent_id) : null,
    }))
    const out: string[] = []
    const walk = (id: string) => {
      out.push(id)
      nodes.filter((n) => n.parent_id === id).forEach((c) => walk(c.id))
    }
    walk(rootNodeId)
    return out
  }

  async getSummary(
    orgId: string,
    params: CostCenterReportQueryParams,
  ): Promise<CostCenterSummaryRow[]> {
    const result = await this.db.query(
      `
      WITH combined AS (
        SELECT
          jel.cost_center_id,
          COALESCE(jel.debit, 0)::numeric AS debit,
          COALESCE(jel.credit, 0)::numeric AS credit
        FROM public.journal_entry_lines jel
        JOIN public.journal_entries je ON jel.journal_id = je.id
        JOIN public.chart_of_accounts coa ON jel.account_id = coa.id
        WHERE ${BASE_JE_FILTERS}
          AND jel.cost_center_id IS NOT NULL
          AND NOT EXISTS (
            SELECT 1 FROM public.journal_entry_line_cost_allocations a
            WHERE a.journal_entry_line_id = jel.id
          )

        UNION ALL

        SELECT
          h.cost_center_id,
          CASE WHEN COALESCE(jel.debit, 0) > 0 THEN a.amount ELSE 0 END::numeric AS debit,
          CASE WHEN COALESCE(jel.credit, 0) > 0 THEN a.amount ELSE 0 END::numeric AS credit
        FROM public.journal_entry_line_cost_allocations a
        JOIN public.journal_entry_lines jel ON a.journal_entry_line_id = jel.id
        JOIN public.journal_entries je ON jel.journal_id = je.id
        JOIN public.chart_of_accounts coa ON jel.account_id = coa.id
        JOIN public.cost_center_hierarchy h ON a.hierarchy_node_id = h.id
        WHERE ${BASE_JE_FILTERS}
      )
      SELECT
        cc.id::text AS cost_center_id,
        cc.name AS cost_center_name,
        COALESCE(SUM(c.debit), 0)::numeric(18, 2) AS debit,
        COALESCE(SUM(c.credit), 0)::numeric(18, 2) AS credit,
        COALESCE(SUM(c.debit - c.credit), 0)::numeric(18, 2) AS balance
      FROM combined c
      JOIN public.cost_centers cc ON c.cost_center_id = cc.id
      GROUP BY cc.id, cc.name
      ORDER BY cc.name
      `,
      [orgId, params.businessUnitId, params.dateFrom, params.dateTo],
    )

    return result.rows.map((row) => ({
      cost_center_id: String(row.cost_center_id),
      cost_center_name: String(row.cost_center_name),
      debit: Number(row.debit) || 0,
      credit: Number(row.credit) || 0,
      balance: Number(row.balance) || 0,
    }))
  }

  private async buildCostCenterHierarchyRows(
    orgId: string,
    params: CostCenterReportQueryParams,
    costCenterId: string,
    options?: { accountId?: string; level1NodeId?: string; masterCostCenterName?: string },
  ): Promise<CostCenterHierarchyRow[]> {
    const accountId = options?.accountId || null
    let nodeFilter = ''
    let hierarchyNodeFilter = ''
    const queryParams: unknown[] = [
      orgId,
      params.businessUnitId,
      params.dateFrom,
      params.dateTo,
      costCenterId,
      accountId,
    ]

    if (options?.level1NodeId) {
      const descendants = await this.descendantNodeIds(costCenterId, options.level1NodeId)
      if (!descendants.length) return []
      queryParams.push(descendants)
      nodeFilter = `AND a.hierarchy_node_id = ANY($7::uuid[])`
      hierarchyNodeFilter = `AND h.id = ANY($7::uuid[])`
    }

    const levelMap = await this.nodeLevelMap(costCenterId)

    let masterCostCenterName = options?.masterCostCenterName
    if (!masterCostCenterName) {
      const ccMeta = await this.db.query(`SELECT name FROM public.cost_centers WHERE id = $1::uuid`, [
        costCenterId,
      ])
      masterCostCenterName = String(ccMeta.rows[0]?.name || '')
    }

    const result = await this.db.query(
      `
      WITH node_agg AS (
        SELECT
          a.hierarchy_node_id,
          SUM(CASE WHEN COALESCE(jel.debit, 0) > 0 THEN a.amount ELSE 0 END)::numeric(18, 2) AS debit,
          SUM(CASE WHEN COALESCE(jel.credit, 0) > 0 THEN a.amount ELSE 0 END)::numeric(18, 2) AS credit
        FROM public.journal_entry_line_cost_allocations a
        JOIN public.journal_entry_lines jel ON a.journal_entry_line_id = jel.id
        JOIN public.journal_entries je ON jel.journal_id = je.id
        JOIN public.chart_of_accounts coa ON jel.account_id = coa.id
        JOIN public.cost_center_hierarchy h ON a.hierarchy_node_id = h.id
        WHERE ${BASE_JE_FILTERS}
          AND h.cost_center_id = $5::uuid
          AND ($6::uuid IS NULL OR jel.account_id = $6::uuid)
          ${nodeFilter}
        GROUP BY a.hierarchy_node_id
      )
      SELECT
        h.id::text AS hierarchy_node_id,
        h.parent_id::text AS parent_id,
        h.name AS cost_center_name,
        parent.name AS parent_name,
        COALESCE(na.debit, 0)::numeric(18, 2) AS debit,
        COALESCE(na.credit, 0)::numeric(18, 2) AS credit,
        COALESCE(na.debit - na.credit, 0)::numeric(18, 2) AS balance
      FROM public.cost_center_hierarchy h
      LEFT JOIN public.cost_center_hierarchy parent ON h.parent_id = parent.id
      LEFT JOIN node_agg na ON na.hierarchy_node_id = h.id
      WHERE h.cost_center_id = $5::uuid
        ${hierarchyNodeFilter}
      ORDER BY h.sort_order ASC NULLS LAST, h.created_at ASC
      `,
      queryParams,
    )

    const hierarchyRows: Array<CostCenterHierarchyRow & { parent_id: string | null }> = result.rows.map(
      (row) => {
        const nodeId = String(row.hierarchy_node_id)
        return {
          hierarchy_node_id: nodeId,
          parent_id: row.parent_id ? String(row.parent_id) : null,
          level: levelMap.get(nodeId) || 1,
          cost_center_name: String(row.cost_center_name),
          parent_name: row.parent_name ? String(row.parent_name) : null,
          debit: Number(row.debit) || 0,
          credit: Number(row.credit) || 0,
          balance: Number(row.balance) || 0,
        }
      },
    )

    const rolledUpRows = this.rollupHierarchyAmounts(hierarchyRows)
    const rootFilter = options?.level1NodeId ? [options.level1NodeId] : undefined
    const sortedRows = this.sortHierarchyDepthFirst(rolledUpRows, rootFilter)
    const rows: CostCenterHierarchyRow[] = sortedRows.map((row) => ({
      ...row,
      cost_center_id: costCenterId,
      master_cost_center_name: masterCostCenterName,
    }))

    const lineOnly = await this.db.query(
      `
      SELECT
        SUM(COALESCE(jel.debit, 0))::numeric(18, 2) AS debit,
        SUM(COALESCE(jel.credit, 0))::numeric(18, 2) AS credit
      FROM public.journal_entry_lines jel
      JOIN public.journal_entries je ON jel.journal_id = je.id
      JOIN public.chart_of_accounts coa ON jel.account_id = coa.id
      WHERE ${BASE_JE_FILTERS}
        AND jel.cost_center_id = $5::uuid
        AND ($6::uuid IS NULL OR jel.account_id = $6::uuid)
        AND NOT EXISTS (
          SELECT 1 FROM public.journal_entry_line_cost_allocations a
          WHERE a.journal_entry_line_id = jel.id
        )
      `,
      queryParams.slice(0, 6),
    )

    const unallocDebit = Number(lineOnly.rows[0]?.debit) || 0
    const unallocCredit = Number(lineOnly.rows[0]?.credit) || 0
    if (unallocDebit > 0 || unallocCredit > 0) {
      rows.unshift({
        hierarchy_node_id: '',
        level: 1,
        cost_center_name: 'Unallocated',
        parent_name: null,
        cost_center_id: costCenterId,
        master_cost_center_name: masterCostCenterName,
        debit: unallocDebit,
        credit: unallocCredit,
        balance: unallocDebit - unallocCredit,
      })
    }

    return rows
  }

  async getHierarchy(
    orgId: string,
    params: CostCenterReportQueryParams,
  ): Promise<CostCenterHierarchyRow[]> {
    if (!params.costCenterId) return []
    return this.buildCostCenterHierarchyRows(orgId, params, params.costCenterId, {
      level1NodeId: params.level1NodeId,
    })
  }

  async getAccountHierarchy(
    orgId: string,
    params: CostCenterReportQueryParams,
  ): Promise<CostCenterHierarchyRow[]> {
    if (!params.accountId) return []

    const ccResult = await this.db.query(
      `
      SELECT DISTINCT cc.id::text AS cost_center_id, cc.name AS cost_center_name
      FROM (
        SELECT jel.cost_center_id
        FROM public.journal_entry_lines jel
        JOIN public.journal_entries je ON jel.journal_id = je.id
        JOIN public.chart_of_accounts coa ON jel.account_id = coa.id
        WHERE ${BASE_JE_FILTERS}
          AND jel.account_id = $5::uuid
          AND jel.cost_center_id IS NOT NULL

        UNION

        SELECT h.cost_center_id
        FROM public.journal_entry_line_cost_allocations a
        JOIN public.journal_entry_lines jel ON a.journal_entry_line_id = jel.id
        JOIN public.journal_entries je ON jel.journal_id = je.id
        JOIN public.chart_of_accounts coa ON jel.account_id = coa.id
        JOIN public.cost_center_hierarchy h ON a.hierarchy_node_id = h.id
        WHERE ${BASE_JE_FILTERS}
          AND jel.account_id = $5::uuid
      ) active
      JOIN public.cost_centers cc ON cc.id = active.cost_center_id
      ORDER BY cc.name
      `,
      [orgId, params.businessUnitId, params.dateFrom, params.dateTo, params.accountId],
    )

    const allRows: CostCenterHierarchyRow[] = []
    for (const row of ccResult.rows) {
      const tree = await this.buildCostCenterHierarchyRows(
        orgId,
        params,
        String(row.cost_center_id),
        {
          accountId: params.accountId,
          masterCostCenterName: String(row.cost_center_name || ''),
        },
      )
      allRows.push(...tree)
    }
    return allRows
  }

  async getDetail(
    orgId: string,
    params: CostCenterReportQueryParams,
  ): Promise<CostCenterDetailRow[]> {
    if (!params.accountId || !params.costCenterId) return []

    let nodeFilter = ''
    const queryParams: unknown[] = [
      orgId,
      params.businessUnitId,
      params.dateFrom,
      params.dateTo,
      params.accountId,
      params.costCenterId,
    ]

    if (params.level1NodeId) {
      const descendants = await this.descendantNodeIds(params.costCenterId, params.level1NodeId)
      queryParams.push(descendants)
      nodeFilter = `AND (a.hierarchy_node_id IS NULL OR a.hierarchy_node_id = ANY($7::uuid[]))`
    }

    const levelMap = await this.nodeLevelMap(params.costCenterId)

    const result = await this.db.query(
      `
      SELECT
        TO_CHAR(je.transaction_date, 'YYYY-MM-DD') AS date,
        COALESCE(je.voucher_no, je.reference_no, '') AS voucher_no,
        coa.id::text AS account_id,
        coa.code AS account_code,
        coa.name_en AS account_name,
        cc.id::text AS cost_center_id,
        cc.name AS cost_center_name,
        a.hierarchy_node_id::text AS hierarchy_node_id,
        h.name AS node_name,
        CASE WHEN a.id IS NOT NULL AND COALESCE(jel.debit, 0) > 0 THEN a.amount ELSE COALESCE(jel.debit, 0) END::numeric(18, 2) AS debit,
        CASE WHEN a.id IS NOT NULL AND COALESCE(jel.credit, 0) > 0 THEN a.amount ELSE COALESCE(jel.credit, 0) END::numeric(18, 2) AS credit
      FROM public.journal_entry_lines jel
      JOIN public.journal_entries je ON jel.journal_id = je.id
      JOIN public.chart_of_accounts coa ON jel.account_id = coa.id
      JOIN public.cost_centers cc ON jel.cost_center_id = cc.id
      LEFT JOIN public.journal_entry_line_cost_allocations a ON a.journal_entry_line_id = jel.id
      LEFT JOIN public.cost_center_hierarchy h ON a.hierarchy_node_id = h.id
      WHERE ${BASE_JE_FILTERS}
        AND jel.account_id = $5::uuid
        AND jel.cost_center_id = $6::uuid
        ${nodeFilter}
      ORDER BY je.transaction_date, je.voucher_no, jel.id, h.sort_order NULLS LAST
      `,
      queryParams,
    )

    return result.rows.map((row) => {
      const nodeId = row.hierarchy_node_id ? String(row.hierarchy_node_id) : null
      const level = nodeId ? levelMap.get(nodeId) || 1 : 1
      return {
        date: String(row.date),
        voucher_no: String(row.voucher_no),
        account_id: String(row.account_id),
        account_code: String(row.account_code),
        account_name: String(row.account_name),
        cost_center_id: String(row.cost_center_id),
        cost_center_name: String(row.cost_center_name),
        hierarchy_node_id: nodeId,
        level_label: `L${level}`,
        node_name: row.node_name ? String(row.node_name) : null,
        debit: Number(row.debit) || 0,
        credit: Number(row.credit) || 0,
      }
    })
  }
}
