/**
 * File: backend/src/finance/cost-centers.repository.ts
 * Purpose: Database access layer for Cost Centers - calls PostgreSQL stored procedures
 *
 * Schema for hierarchy + typed accounts: run backend/sql/cost_center_extended_schema.sql in DB.
 */

import { DatabaseService } from '../database/database.service.js'
import { generateDocumentNumberByMenuId } from '../common/document-number.service.js'

export interface CostCenterHierarchyNode {
  id: string
  parent_id: string | null
  name: string
  sort_order: number
}

export interface CostCenter {
  id: string
  org_id: string
  code: string
  name: string
  name_arabic?: string
  business_unit_id?: string
  business_unit_name?: string
  description?: string
  account_type?: string
  account_ids?: string[]
  expense_account_ids?: string[]
  income_account_ids?: string[]
  hierarchy_nodes?: CostCenterHierarchyNode[]
  is_active: boolean
  created_at: string
}

export interface CostCenterHierarchyInput {
  id?: string
  parent_id?: string | null
  name: string
}

export class CostCentersRepository {
  constructor(private db: DatabaseService) {}

  private mapCostCenterRow(row: Record<string, unknown>): CostCenter {
    return {
      id: String(row.id),
      org_id: String(row.org_id),
      code: String(row.code),
      name: String(row.name),
      name_arabic: row.name_arabic ? String(row.name_arabic) : undefined,
      business_unit_id: row.business_unit_id ? String(row.business_unit_id) : undefined,
      business_unit_name: row.business_unit_name ? String(row.business_unit_name) : undefined,
      description: row.description ? String(row.description) : undefined,
      account_type: row.account_type ? String(row.account_type) : undefined,
      is_active: row.is_active === true,
      created_at: String(row.created_at ?? ''),
    }
  }

  async getCostCenterAccountIds(costCenterId: string): Promise<string[]> {
    const { expense, income } = await this.getCostCenterAccountsByType(costCenterId)
    return [...expense, ...income]
  }

  async getCostCenterAccountsByType(
    costCenterId: string,
  ): Promise<{ expense: string[]; income: string[] }> {
    const result = await this.db.query(
      `SELECT chart_of_account_id, account_type
       FROM public.cost_center_accounts
       WHERE cost_center_id = $1::uuid
       ORDER BY created_at ASC`,
      [costCenterId],
    )
    const expense: string[] = []
    const income: string[] = []

    for (const row of result.rows) {
      const accountId = String(row.chart_of_account_id)
      const accountType = String(row.account_type || '').toLowerCase()
      if (accountType === 'income') {
        income.push(accountId)
      } else {
        expense.push(accountId)
      }
    }
    return { expense, income }
  }

  async getCostCenterHierarchy(costCenterId: string): Promise<CostCenterHierarchyNode[]> {
    const result = await this.db.query(
      `SELECT id, parent_id, name, sort_order
       FROM public.cost_center_hierarchy
       WHERE cost_center_id = $1::uuid
       ORDER BY sort_order ASC, created_at ASC`,
      [costCenterId],
    )
    return result.rows.map((row, index) => ({
      id: String(row.id),
      parent_id: row.parent_id ? String(row.parent_id) : null,
      name: String(row.name),
      sort_order: Number(row.sort_order ?? index),
    }))
  }

  async saveCostCenterHierarchy(
    costCenterId: string,
    nodes: CostCenterHierarchyInput[] = [],
  ): Promise<void> {
    const client = await this.db.getClient()
    try {
      await client.query('BEGIN')
      await client.query(
        `DELETE FROM public.cost_center_hierarchy WHERE cost_center_id = $1::uuid`,
        [costCenterId],
      )

      const cleaned = nodes
        .map((node, index) => ({
          ...node,
          name: node.name?.trim() || '',
          sort_order: index,
        }))
        .filter((node) => node.name)

      const idMap = new Map<string, string>()
      const pending = [...cleaned]

      while (pending.length > 0) {
        const ready = pending.filter(
          (node) => !node.parent_id || idMap.has(String(node.parent_id)),
        )
        if (ready.length === 0) break

        for (const node of ready) {
          const mappedParentId = node.parent_id ? idMap.get(String(node.parent_id)) || null : null
          const insert = await client.query(
            `INSERT INTO public.cost_center_hierarchy (cost_center_id, parent_id, name, sort_order)
             VALUES ($1::uuid, $2::uuid, $3, $4)
             RETURNING id`,
            [
              costCenterId,
              mappedParentId,
              node.name,
              node.sort_order ?? 0,
            ],
          )
          const newId = String(insert.rows[0].id)
          if (node.id) idMap.set(String(node.id), newId)
          const idx = pending.indexOf(node)
          if (idx >= 0) pending.splice(idx, 1)
        }
      }

      await client.query('COMMIT')
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }
  }

  async saveCostCenterExtendedFields(
    costCenterId: string,
    nameArabic?: string,
    accountType?: string,
    accountIds: string[] = [],
    expenseAccountIds: string[] = [],
    incomeAccountIds: string[] = [],
    hierarchyNodes: CostCenterHierarchyInput[] = [],
  ): Promise<void> {
    const client = await this.db.getClient()
    try {
      await client.query('BEGIN')
      const derivedAccountType =
        expenseAccountIds.length > 0 && incomeAccountIds.length > 0
          ? 'both'
          : expenseAccountIds.length > 0
            ? 'expense'
            : incomeAccountIds.length > 0
              ? 'income'
              : accountType?.trim() || null

      await client.query(
        `UPDATE public.cost_centers
         SET name_arabic = $2,
             account_type = $3,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $1::uuid`,
        [costCenterId, nameArabic?.trim() || null, derivedAccountType],
      )
      await client.query(
        `DELETE FROM public.cost_center_accounts WHERE cost_center_id = $1::uuid`,
        [costCenterId],
      )

      const insertAccount = async (accountId: string, type: 'expense' | 'income') => {
        if (!accountId?.trim()) return
        await client.query(
          `INSERT INTO public.cost_center_accounts (cost_center_id, chart_of_account_id, account_type)
           VALUES ($1::uuid, $2::uuid, $3)
           ON CONFLICT (cost_center_id, chart_of_account_id) DO UPDATE SET account_type = EXCLUDED.account_type`,
          [costCenterId, accountId.trim(), type],
        )
      }

      if (expenseAccountIds.length > 0 || incomeAccountIds.length > 0) {
        for (const accountId of expenseAccountIds) await insertAccount(accountId, 'expense')
        for (const accountId of incomeAccountIds) await insertAccount(accountId, 'income')
      } else {
        const fallbackType =
          accountType?.trim().toLowerCase() === 'income' ? 'income' : 'expense'
        for (const accountId of accountIds) await insertAccount(accountId, fallbackType)
      }

      await client.query('COMMIT')
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }

    await this.saveCostCenterHierarchy(costCenterId, hierarchyNodes)
  }

  private async enrichCostCenter(costCenter: CostCenter): Promise<CostCenter> {
    const accounts = await this.getCostCenterAccountsByType(costCenter.id)
    const hierarchy_nodes = await this.getCostCenterHierarchy(costCenter.id)
    return {
      ...costCenter,
      account_ids: [...accounts.expense, ...accounts.income],
      expense_account_ids: accounts.expense,
      income_account_ids: accounts.income,
      hierarchy_nodes,
    }
  }

  /**
   * Get all cost centers
   */
  async getAllCostCenters(): Promise<CostCenter[]> {
    const result = await this.db.query(
      `SELECT id, org_id, code, name, name_arabic, business_unit_id, business_unit_name,
              description, account_type, is_active, created_at
       FROM public.cost_centers
       ORDER BY created_at DESC`,
    )
    return result.rows.map((row) => this.mapCostCenterRow(row))
  }

  /**
   * Get cost centers by business unit with fallback to all active cost centers
   */
  async getCostCentersByBusinessUnit(businessUnitId: string): Promise<CostCenter[]> {
    try {
      // Get cost centers specifically for this business unit only
      const result = await this.db.query(
        `SELECT id, org_id, code, name, name_arabic, business_unit_id, business_unit_name,
                description, account_type, is_active, created_at
         FROM public.cost_centers
         WHERE business_unit_id = $1::UUID AND is_active = true
         ORDER BY code`,
        [businessUnitId]
      )
      
      if (result.rows && result.rows.length > 0) {
        console.log(`[CostCentersRepository] Found ${result.rows.length} cost centers for BU: ${businessUnitId}`)
        return result.rows.map((row) => this.mapCostCenterRow(row))
      }
      
      // If no specific cost centers for this BU, return empty array
      console.log(`[CostCentersRepository] No cost centers found for BU: ${businessUnitId}`)
      return []
    } catch (err: any) {
      console.error(`[CostCentersRepository] Error fetching cost centers for BU ${businessUnitId}:`, err?.message || err)
      return []
    }
  }

  /**
   * Get active cost centers linked to a chart of account within a business unit.
   */
  async getCostCentersByBusinessUnitAndAccount(
    businessUnitId: string,
    accountId: string,
  ): Promise<CostCenter[]> {
    const result = await this.db.query(
      `SELECT DISTINCT cc.id, cc.org_id, cc.code, cc.name, cc.name_arabic,
              cc.business_unit_id, cc.business_unit_name, cc.description,
              cc.account_type, cc.is_active, cc.created_at
       FROM public.cost_centers cc
       INNER JOIN public.cost_center_accounts cca ON cca.cost_center_id = cc.id
       WHERE cca.chart_of_account_id = $2::uuid
         AND cc.is_active = true
         AND (cc.business_unit_id = $1::uuid OR cc.business_unit_id IS NULL)
       ORDER BY cc.code`,
      [businessUnitId, accountId],
    )
    return result.rows.map((row) => this.mapCostCenterRow(row))
  }

  /**
   * Get cost center by id
   */
  async getCostCenterById(id: string): Promise<CostCenter | null> {
    const result = await this.db.query(
      `SELECT id, org_id, code, name, name_arabic, business_unit_id, business_unit_name,
              description, account_type, is_active, created_at
       FROM public.cost_centers
       WHERE id = $1::UUID`,
      [id]
    )
    if (!result.rows[0]) return null
    return this.enrichCostCenter(this.mapCostCenterRow(result.rows[0]))
  }

  /**
   * Get cost center by code
   */
  async getCostCenterByCode(org_id: string, code: string): Promise<CostCenter | null> {
    const result = await this.db.query(
      'SELECT id, org_id, code, name, business_unit_id, business_unit_name, description, is_active, created_at FROM sp_get_cost_center_by_code($1::UUID, $2::VARCHAR)',
      [org_id, code]
    )
    return result.rows[0] || null
  }

  /**
   * Create new cost center
   */
  async createCostCenter(
    org_id: string,
    code: string | undefined,
    name: string,
    business_unit_id?: string,
    business_unit_name?: string,
    description?: string,
    is_active: boolean = true,
    name_arabic?: string,
    account_type?: string,
    account_ids: string[] = [],
    expense_account_ids: string[] = [],
    income_account_ids: string[] = [],
    hierarchy_nodes: CostCenterHierarchyInput[] = [],
  ): Promise<CostCenter> {
    const client = await this.db.getClient()
    let createdRow: Record<string, unknown> | undefined

    try {
      await client.query('BEGIN')
      const create = (generatedCode: string) => client.query(
        'SELECT id, org_id, code, name, business_unit_id, business_unit_name, description, is_active, created_at FROM sp_create_cost_center($1::UUID, $2::VARCHAR, $3::VARCHAR, $4::UUID, $5::VARCHAR, $6::VARCHAR, $7::BOOLEAN)',
        [org_id, generatedCode, name, business_unit_id || null, business_unit_name || null, description || null, is_active],
      )

      const suppliedCode = code?.trim()
      if (suppliedCode) {
        createdRow = (await create(suppliedCode)).rows[0]
      } else {
        let lastCode = ''
        for (let attempt = 0; attempt < 10; attempt += 1) {
          lastCode = await generateDocumentNumberByMenuId(
            client,
            org_id,
            business_unit_id || null,
            null,
            null,
            4031,
          )
          const savepoint = `cost_center_create_${attempt}`
          await client.query(`SAVEPOINT ${savepoint}`)
          try {
            createdRow = (await create(lastCode)).rows[0]
            break
          } catch (err: any) {
            await client.query(`ROLLBACK TO SAVEPOINT ${savepoint}`)
            if (err?.code !== '23505' && !String(err?.message || err).toLowerCase().includes('already exists')) {
              throw err
            }
          }
        }

        if (!createdRow) {
          throw new Error(`Failed to create cost center after sequence retries (last code: ${lastCode})`)
        }
      }

      if (!createdRow) throw new Error('Failed to create cost center')
      await client.query('COMMIT')
    } catch (err) {
      try {
        await client.query('ROLLBACK')
      } catch {
        // Preserve the original create error.
      }
      throw err
    } finally {
      client.release()
    }

    const resultRow = createdRow
    const created = this.mapCostCenterRow(resultRow)
    await this.saveCostCenterExtendedFields(
      created.id,
      name_arabic,
      account_type,
      account_ids,
      expense_account_ids,
      income_account_ids,
      hierarchy_nodes,
    )
    return this.enrichCostCenter({
      ...created,
      name_arabic: name_arabic?.trim() || undefined,
      account_type: account_type?.trim() || undefined,
    })
  }

  /**
   * Update cost center
   */
  async updateCostCenter(
    id: string,
    name?: string,
    business_unit_id?: string,
    business_unit_name?: string,
    description?: string,
    is_active?: boolean,
    name_arabic?: string,
    account_type?: string,
    account_ids?: string[],
    expense_account_ids?: string[],
    income_account_ids?: string[],
    hierarchy_nodes?: CostCenterHierarchyInput[],
  ): Promise<CostCenter> {
    const result = await this.db.query(
      'SELECT id, org_id, code, name, business_unit_id, business_unit_name, description, is_active, created_at FROM sp_update_cost_center($1::UUID, $2::VARCHAR, $3::UUID, $4::VARCHAR, $5::VARCHAR, $6::BOOLEAN)',
      [id, name || null, business_unit_id || null, business_unit_name || null, description || null, is_active !== undefined ? is_active : null]
    )
    if (!result.rows[0]) {
      throw new Error('Failed to update cost center')
    }
    if (
      name_arabic !== undefined ||
      account_type !== undefined ||
      account_ids !== undefined ||
      expense_account_ids !== undefined ||
      income_account_ids !== undefined ||
      hierarchy_nodes !== undefined
    ) {
      await this.saveCostCenterExtendedFields(
        id,
        name_arabic,
        account_type,
        account_ids ?? [],
        expense_account_ids ?? [],
        income_account_ids ?? [],
        hierarchy_nodes ?? [],
      )
    }
    const updated = await this.getCostCenterById(id)
    if (!updated) {
      throw new Error('Failed to load updated cost center')
    }
    return updated
  }

  /**
   * Delete cost center
   */
  async deleteCostCenter(id: string): Promise<boolean> {
    const result = await this.db.query(
      'SELECT sp_delete_cost_center($1::UUID)',
      [id]
    )
    return result.rows[0]?.sp_delete_cost_center || false
  }

  /**
   * Get next cost center code
   */
  async getNextCode(org_id?: string): Promise<string> {
    const result = await this.db.query('SELECT sp_get_next_cost_center_code($1::UUID) as code', [org_id || null])
    return result.rows[0]?.code || 'CC001'
  }

  /**
   * Check if code is unique within organization + business unit combination
   * Allows different BUs to have the same code (e.g., both can have CC-01)
   */
  async isCodeUnique(code: string, org_id: string, businessUnitId?: string, excludeId?: string): Promise<boolean> {
    try {
      let query = `SELECT COUNT(*) as count FROM public.cost_centers WHERE org_id = $1 AND code = $2`
      const params: any[] = [org_id, code]
      
      if (businessUnitId) {
        query += ` AND business_unit_id = $3`
        params.push(businessUnitId)
      } else {
        query += ` AND business_unit_id IS NULL`
      }
      
      if (excludeId) {
        query += ` AND id != $${params.length + 1}`
        params.push(excludeId)
      }
      
      const result = await this.db.query(query, params)
      return (result.rows[0]?.count || 0) === 0
    } catch (err: any) {
      console.error('[CostCentersRepository] Error checking code uniqueness:', err?.message || err)
      return false
    }
  }
}
