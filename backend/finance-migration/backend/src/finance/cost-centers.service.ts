/**
 * File: backend/src/finance/cost-centers.service.ts
 * Purpose: Business logic layer for Cost Centers
 */

import { DatabaseService } from '../database/database.service.js'
import { CostCentersRepository } from './cost-centers.repository.js'

export interface CostCenterHierarchyPayload {
  id?: string
  parent_id?: string | null
  name: string
}

export interface CostCenterPayload {
  org_id: string
  code?: string
  name: string
  name_arabic?: string
  business_unit_id?: string
  business_unit_name?: string
  description?: string
  account_type?: 'expense' | 'income' | 'both' | string
  account_ids?: string[]
  expense_account_ids?: string[]
  income_account_ids?: string[]
  hierarchy_nodes?: CostCenterHierarchyPayload[]
  is_active: boolean
}

export class CostCentersService {
  constructor(private repository: CostCentersRepository, private db?: DatabaseService) {}

  /**
   * Get all cost centers
   */
  async getAllCostCenters() {
    try {
      return await this.repository.getAllCostCenters()
    } catch (err: any) {
      throw {
        message: err?.message || 'Failed to get cost centers',
        statusCode: 500
      }
    }
  }

  /**
   * Get cost centers by business unit and linked account
   */
  async getCostCentersByBusinessUnitAndAccount(businessUnitId: string, accountId: string) {
    try {
      if (!businessUnitId?.trim() || !accountId?.trim()) {
        throw {
          message: 'Business unit ID and account ID are required',
          statusCode: 400,
        }
      }
      return await this.repository.getCostCentersByBusinessUnitAndAccount(
        businessUnitId.trim(),
        accountId.trim(),
      )
    } catch (err: any) {
      throw {
        message: err?.message || 'Failed to get cost centers for account',
        statusCode: err?.statusCode || 500,
      }
    }
  }

  /**
   * Get cost centers by business unit
   */
  async getCostCentersByBusinessUnit(businessUnitId: string) {
    try {
      if (!businessUnitId?.trim()) {
        throw {
          message: 'Business unit ID is required',
          statusCode: 400
        }
      }
      const ccData = await this.repository.getCostCentersByBusinessUnit(businessUnitId.trim())
      console.log(`[CostCentersService] ✓ Fetched ${ccData?.length || 0} cost centers for BU: ${businessUnitId}`)
      return ccData || []
    } catch (err: any) {
      console.error(`[CostCentersService] Error fetching cost centers:`, err?.message || err)
      throw {
        message: err?.message || 'Failed to get cost centers',
        statusCode: err?.statusCode || 500
      }
    }
  }

  /**
   * Get cost center by id
   */
  async getCostCenterById(id: string) {
    try {
      const costCenter = await this.repository.getCostCenterById(id)
      if (!costCenter) {
        throw {
          message: 'Cost center not found',
          statusCode: 404
        }
      }
      return costCenter
    } catch (err: any) {
      throw {
        message: err?.message || 'Failed to get cost center',
        statusCode: err?.statusCode || 500
      }
    }
  }

  /**
   * Create new cost center
   */
  async createCostCenter(payload: CostCenterPayload) {
    try {
      // Validate
      if (!payload.org_id?.trim()) {
        throw {
          message: 'Organization is required',
          statusCode: 400
        }
      }
      if (!payload.name?.trim()) {
        throw {
          message: 'Name is required',
          statusCode: 400
        }
      }

      // Create the cost center - database constraint will catch duplicates
      return await this.repository.createCostCenter(
        payload.org_id.trim(),
        payload.code?.trim().toUpperCase(),
        payload.name.trim(),
        payload.business_unit_id?.trim(),
        payload.business_unit_name?.trim(),
        payload.description?.trim(),
        payload.is_active,
        payload.name_arabic?.trim(),
        payload.account_type?.trim(),
        payload.account_ids ?? [],
        payload.expense_account_ids ?? [],
        payload.income_account_ids ?? [],
        payload.hierarchy_nodes ?? [],
      )
    } catch (err: any) {
      throw {
        message: err?.message || 'Failed to create cost center',
        statusCode: err?.statusCode || 500
      }
    }
  }

  /**
   * Update cost center
   */
  async updateCostCenter(id: string, payload: Partial<CostCenterPayload>) {
    try {
      if (!id?.trim()) {
        throw {
          message: 'ID is required',
          statusCode: 400
        }
      }
      if (payload.name !== undefined && !payload.name?.trim()) {
        throw {
          message: 'Name cannot be empty',
          statusCode: 400
        }
      }

      return await this.repository.updateCostCenter(
        id.trim(),
        payload.name?.trim(),
        payload.business_unit_id?.trim(),
        payload.business_unit_name?.trim(),
        payload.description?.trim(),
        payload.is_active,
        payload.name_arabic?.trim(),
        payload.account_type?.trim(),
        payload.account_ids,
        payload.expense_account_ids,
        payload.income_account_ids,
        payload.hierarchy_nodes,
      )
    } catch (err: any) {
      throw {
        message: err?.message || 'Failed to update cost center',
        statusCode: err?.statusCode || 500
      }
    }
  }

  /**
   * Delete cost center
   */
  async deleteCostCenter(id: string) {
    try {
      if (!id?.trim()) {
        throw {
          message: 'ID is required',
          statusCode: 400
        }
      }
      const deleted = await this.repository.deleteCostCenter(id.trim())
      if (!deleted) {
        throw {
          message: 'Cost center not found',
          statusCode: 404
        }
      }
      return { success: true }
    } catch (err: any) {
      const msg = err?.message || ''
      if (msg.includes('referenced by journal entry lines') || msg.includes('foreign key constraint')) {
        throw {
          message: 'Cannot delete this cost center because it is used in journal entries. Please remove the journal entry references first.',
          statusCode: 409
        }
      }
      throw {
        message: msg || 'Failed to delete cost center',
        statusCode: err?.statusCode || 500
      }
    }
  }

  /**
   * Get next cost center code
   */
  async getNextCostCenterCode(org_id?: string) {
    try {
      const code = await this.repository.getNextCode(org_id)
      return { code }
    } catch (err: any) {
      throw {
        message: err?.message || 'Failed to get next code',
        statusCode: 500
      }
    }
  }

  /**
   * Get business units for dropdown
   */
  async getBusinessUnits() {
    try {
      if (!this.db) {
        throw new Error('Database service not initialized')
      }
      const result = await this.db.query(
        'SELECT id, name, code, org_id FROM public.business_units WHERE is_active = true ORDER BY name ASC'
      )
      return result.rows || []
    } catch (err: any) {
      throw {
        message: err?.message || 'Failed to get business units',
        statusCode: 500
      }
    }
  }

  /**
   * Get business units for Opening Balance - filtered by approver user permissions
   * Returns only BUs where user has approval workflow permissions
   */
  async getOpeningBalanceBusinessUnitsForUser(userId: string) {
    try {
      if (!this.db) {
        throw new Error('Database service not initialized')
      }

      if (!userId || !userId.trim()) {
        throw {
          message: 'User ID is required',
          statusCode: 400
        }
      }

      console.log('[CostCentersService] Fetching opening balance BUs for approver user:', userId)

      // Query: Get business units for user based on their organization/business unit scope
      const result = await this.db.query(
        `SELECT DISTINCT bu.id, bu.name, bu.code, bu.org_id
         FROM public.business_units bu
         INNER JOIN public.users u ON u.id = $1
         LEFT JOIN public.branches b ON (u.scope_type = 'branch' AND b.id::VARCHAR = u.scope_value)
         WHERE (
           (u.scope_type = 'organization' AND bu.org_id = u.org_id) OR
           (u.scope_type = 'businessUnit' AND bu.id::VARCHAR = u.scope_value) OR
           (u.scope_type = 'branch' AND bu.id::VARCHAR = b.business_unit_id::VARCHAR)
         )
         AND bu.is_active = true
         ORDER BY bu.name ASC`,
        [userId]
      )

      console.log(`[CostCentersService] ✓ Found ${result.rows?.length || 0} business units for approver user`)
      return result.rows || []
    } catch (err: any) {
      console.error('[CostCentersService] Error fetching opening balance business units:', err?.message || err)
      throw {
        message: err?.message || 'Failed to get business units',
        statusCode: 500
      }
    }
  }
}
