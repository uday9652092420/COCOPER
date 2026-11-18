/**
 * File: backend/src/finance/fiscal-years.service.ts
 * Purpose: Service layer for Fiscal Years and Accounting Periods database operations
 * Benefits: Separation of concerns, reusability, testability, consistent error handling
 * 
 * Note: Following Sales Returns pattern - DatabaseService injected as dependency
 */

import { DatabaseService } from '../database/database.service.js'

/**
 * formatDateToYYYYMMDD - Convert a date to YYYY-MM-DD format
 * Ensures dates are returned as strings without timezone conversion
 */
function formatDateToYYYYMMDD(date: any): string {
  if (!date) return ''
  
  // If already a string, return as-is
  if (typeof date === 'string') {
    // Extract just the date part if it's an ISO string
    if (date.includes('T')) {
      return date.split('T')[0]
    }
    return date
  }
  
  // If it's a Date object, format it
  if (date instanceof Date) {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }
  
  return ''
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function isUuid(value: string | undefined | null): boolean {
  return !!value && UUID_RE.test(value)
}

export class FiscalYearsService {
  constructor(private readonly db: DatabaseService) {}

  /**
   * Delete all fiscal years for an organization
   */
  async deleteFiscalYearsByOrgId(orgId: string) {
    try {
      console.log('[FiscalYearsService.deleteFiscalYearsByOrgId] Starting deletion for org:', orgId)
      
      const result = await this.db.query(
        'DELETE FROM fiscal_years WHERE org_id = $1',
        [orgId]
      )
      
      console.log('[FiscalYearsService.deleteFiscalYearsByOrgId] ✓ Result rowCount:', result.rowCount)
      
      return result.rowCount || 0
    } catch (err: any) {
      console.error('[FiscalYearsService.deleteFiscalYearsByOrgId] ❌ Error:', err.message)
      console.error('[FiscalYearsService.deleteFiscalYearsByOrgId] Code:', err.code)
      console.error('[FiscalYearsService.deleteFiscalYearsByOrgId] Detail:', err.detail)
      console.error('[FiscalYearsService.deleteFiscalYearsByOrgId] Stack:', err.stack)
      throw err
    }
  }

  /**
   * Create a fiscal year with stored procedure
   */
  async createFiscalYear(
    orgId: string,
    yearLabel: string,
    startDate: string,
    endDate: string,
    businessUnitId: string | null,
    businessUnitName: string | null,
    userId: string | null,
    isClosed: boolean = false
  ) {
    try {
      console.log('[FiscalYearsService.createFiscalYear] Starting...')
      console.log('[FiscalYearsService.createFiscalYear] Parameters:', {
        orgId,
        yearLabel,
        startDate,
        endDate,
        businessUnitId,
        businessUnitName,
        userId,
        isClosed,
        isClosed_type: typeof isClosed
      })

      const result = await this.db.query(
        `SELECT * FROM sp_create_fiscal_year($1, $2, $3, $4, $5, $6, $7, $8)`,
        [orgId, yearLabel, startDate, endDate, businessUnitId, businessUnitName, userId, isClosed]
      )

      console.log('[FiscalYearsService.createFiscalYear] Query executed')
      console.log('[FiscalYearsService.createFiscalYear] Result rowCount:', result.rowCount)
      console.log('[FiscalYearsService.createFiscalYear] Result.rows length:', result.rows?.length)
      console.log('[FiscalYearsService.createFiscalYear] Result.rows:', result.rows)

      if (!result.rows || result.rows.length === 0) {
        console.error('[FiscalYearsService.createFiscalYear] ❌ SP returned no rows!')
        console.error('[FiscalYearsService.createFiscalYear] Full result object:', result)
        throw new Error('Stored procedure returned no rows')
      }

      console.log('[FiscalYearsService.createFiscalYear] ✓ FY created, ID:', result.rows[0]?.id)
      console.log('[FiscalYearsService.createFiscalYear] ✓ is_closed in DB response:', result.rows[0]?.is_closed)
      const row = result.rows[0]
      return {
        ...row,
        start_date: formatDateToYYYYMMDD(row.start_date),
        end_date: formatDateToYYYYMMDD(row.end_date),
      }
    } catch (err: any) {
      console.error('[FiscalYearsService.createFiscalYear] ❌ Error:', err.message)
      console.error('[FiscalYearsService.createFiscalYear] Code:', err.code)
      console.error('[FiscalYearsService.createFiscalYear] Detail:', err.detail)
      console.error('[FiscalYearsService.createFiscalYear] Constraint:', err.constraint)
      console.error('[FiscalYearsService.createFiscalYear] Stack:', err.stack)
      throw err
    }
  }

  /**
   * Create an accounting period
   */
  async createAccountingPeriod(
    fiscalYearId: string,
    periodName: string,
    startDate: string,
    endDate: string,
    status: 'Open' | 'Locked' = 'Open'
  ) {
    try {
      console.log('[FiscalYearsService.createAccountingPeriod] Creating period:', periodName)

      const result = await this.db.query(
        `SELECT * FROM sp_create_accounting_period($1, $2, $3, $4, $5)`,
        [fiscalYearId, periodName, startDate, endDate, status]
      )

      if (!result.rows || result.rows.length === 0) {
        throw new Error('SP returned no rows')
      }

      console.log('[FiscalYearsService.createAccountingPeriod] ✓ Period created:', result.rows[0]?.id)
      const row = result.rows[0]
      return {
        ...row,
        start_date: formatDateToYYYYMMDD(row.start_date),
        end_date: formatDateToYYYYMMDD(row.end_date),
      }
    } catch (err: any) {
      console.error('[FiscalYearsService.createAccountingPeriod] ❌ Error:', err.message)
      throw err
    }
  }

  /**
   * List accounting periods for a fiscal year
   */
  async listAccountingPeriods(fiscalYearId: string) {
    const result = await this.db.query(
      `SELECT * FROM sp_list_accounting_periods($1)`,
      [fiscalYearId]
    )
    return result.rows.map((row: any) => ({
      ...row,
      start_date: formatDateToYYYYMMDD(row.start_date),
      end_date: formatDateToYYYYMMDD(row.end_date),
    }))
  }

  /**
   * List fiscal years with their periods for an organization
   */
  async listFiscalYearsWithPeriods(orgId: string) {
    // Get all fiscal years
    const fyResult = await this.db.query(
      `SELECT * FROM sp_list_fiscal_years($1)`,
      [orgId]
    )

    // For each fiscal year, fetch its periods
    const fiscalYears = await Promise.all(
      fyResult.rows.map(async (fy: any) => {
        try {
          const periodsResult = await this.listAccountingPeriods(fy.id)
          return {
            id: fy.id,
            name: fy.year_label,
            startDate: formatDateToYYYYMMDD(fy.start_date),
            endDate: formatDateToYYYYMMDD(fy.end_date),
            is_closed: fy.is_closed,
            businessUnitId: fy.business_unit_id,
            businessUnitName: fy.business_unit_name,
            created_by: fy.created_by,
            created_at: fy.created_at,
            updated_by: fy.updated_by,
            updated_at: fy.updated_at,
            periods: periodsResult.map((p: any) => ({
              id: p.id,
              name: p.period_name,
              startDate: formatDateToYYYYMMDD(p.start_date),
              endDate: formatDateToYYYYMMDD(p.end_date),
              locked: p.status === 'Locked',
              status: p.status,
            })),
          }
        } catch (err) {
          console.error(`[FiscalYearsService] Error fetching periods for FY ${fy.id}:`, err)
          // Return fiscal year with empty periods if period fetch fails
          return {
            id: fy.id,
            name: fy.year_label,
            startDate: formatDateToYYYYMMDD(fy.start_date),
            endDate: formatDateToYYYYMMDD(fy.end_date),
            is_closed: fy.is_closed,
            businessUnitId: fy.business_unit_id,
            businessUnitName: fy.business_unit_name,
            created_by: fy.created_by,
            created_at: fy.created_at,
            updated_by: fy.updated_by,
            updated_at: fy.updated_at,
            periods: [],
          }
        }
      })
    )

    return fiscalYears
  }

  /**
   * Check if a date range overlaps with existing fiscal periods for a business unit
   * @param orgId Organization ID
   * @param businessUnitId Business Unit ID (can be null for all BUs)
   * @param startDate Start date (YYYY-MM-DD)
   * @param endDate End date (YYYY-MM-DD)
   * @returns { overlaps: boolean, message: string }
   */
  async checkDateOverlap(
    orgId: string,
    businessUnitId: string | null,
    startDate: string,
    endDate: string
  ): Promise<{ overlaps: boolean; message: string }> {
    try {
      console.log('[FiscalYearsService.checkDateOverlap] Checking overlap for:', {
        orgId,
        businessUnitId,
        startDate,
        endDate
      })

      // Query to find overlapping fiscal years
      // Fiscal years overlap if ANY day of the new range falls within an existing range
      const query = businessUnitId
        ? `SELECT id, year_label, start_date, end_date, business_unit_id, business_unit_name
           FROM fiscal_years
           WHERE org_id = $1
           AND business_unit_id = $2
           AND (
             (start_date <= $3::date AND end_date >= $3::date) OR
             (start_date <= $4::date AND end_date >= $4::date) OR
             (start_date >= $3::date AND end_date <= $4::date)
           )`
        : `SELECT id, year_label, start_date, end_date, business_unit_id, business_unit_name
           FROM fiscal_years
           WHERE org_id = $1
           AND (
             (start_date <= $3::date AND end_date >= $3::date) OR
             (start_date <= $4::date AND end_date >= $4::date) OR
             (start_date >= $3::date AND end_date <= $4::date)
           )`

      const params = businessUnitId
        ? [orgId, businessUnitId, startDate, endDate]
        : [orgId, startDate, endDate]

      const result = await this.db.query(query, params)

      console.log('[FiscalYearsService.checkDateOverlap] Query result rows:', result.rows.length)

      if (result.rows.length > 0) {
        const existing = result.rows[0]
        console.log('[FiscalYearsService.checkDateOverlap] ⚠️ Overlap found:', existing)

        return {
          overlaps: true,
          message: `The date range overlaps with existing fiscal period "${existing.year_label}" (${formatDateToYYYYMMDD(existing.start_date)} to ${formatDateToYYYYMMDD(existing.end_date)}) for Business Unit: ${existing.business_unit_name || 'All Units'}`
        }
      }

      console.log('[FiscalYearsService.checkDateOverlap] ✓ No overlap found')
      return {
        overlaps: false,
        message: ''
      }
    } catch (err: any) {
      console.error('[FiscalYearsService.checkDateOverlap] ❌ Error:', err.message)
      throw err
    }
  }

  /**
   * Sync accounting periods for a fiscal year (upsert by id or date range).
   */
  private async syncAccountingPeriods(
    fiscalYearId: string,
    payloadPeriods: Array<{
      id?: string
      name: string
      startDate: string
      endDate: string
      locked?: boolean
    }> = []
  ) {
    const existingPeriods = await this.listAccountingPeriods(fiscalYearId)
    const existingById = new Map(existingPeriods.map((p: any) => [String(p.id), p]))
    const existingByRange = new Map(
      existingPeriods.map((p: any) => [`${p.start_date}|${p.end_date}`, p])
    )
    const matchedIds = new Set<string>()
    const savedPeriods = []

    for (const period of payloadPeriods) {
      const status: 'Open' | 'Locked' = period.locked ? 'Locked' : 'Open'
      const rangeKey = `${period.startDate}|${period.endDate}`

      let existing =
        (period.id && isUuid(period.id) ? existingById.get(period.id) : undefined) ||
        existingByRange.get(rangeKey)

      if (existing) {
        const updated = await this.updateAccountingPeriod(
          existing.id,
          period.name,
          period.startDate,
          period.endDate,
          status
        )
        if (!updated) {
          throw new Error(`Failed to update period: ${period.name}`)
        }
        savedPeriods.push(updated)
        matchedIds.add(String(existing.id))
        continue
      }

      const created = await this.createAccountingPeriod(
        fiscalYearId,
        period.name,
        period.startDate,
        period.endDate,
        status
      )
      if (!created) {
        throw new Error(`Failed to create period: ${period.name}`)
      }
      savedPeriods.push(created)
      matchedIds.add(String(created.id))
    }

    for (const existing of existingPeriods) {
      if (matchedIds.has(String(existing.id))) {
        continue
      }
      try {
        await this.deleteAccountingPeriod(String(existing.id))
      } catch (err: any) {
        console.warn(
          `[FiscalYearsService.syncAccountingPeriods] Skipped deleting period ${existing.id}:`,
          err.message
        )
      }
    }

    return savedPeriods
  }

  /**
   * Save complete finance settings (upsert fiscal years and periods; preserve rows referenced elsewhere).
   */
  async saveFinanceSettings(
    orgId: string,
    fiscalYears: Array<{
      id?: string
      name: string
      startDate: string
      endDate: string
      businessUnitId?: string | null
      businessUnitName?: string | null
      is_closed?: boolean
      periods?: Array<{
        id?: string
        name: string
        startDate: string
        endDate: string
        locked?: boolean
      }>
    }>,
    userId: string | null
  ) {
    try {
      console.log('[FiscalYearsService.saveFinanceSettings] Starting upsert for org:', orgId)
      console.log('[FiscalYearsService.saveFinanceSettings] Fiscal years count:', fiscalYears.length)

      const existingResult = await this.db.query(
        'SELECT id FROM fiscal_years WHERE org_id = $1',
        [orgId]
      )
      const existingIds = new Set(existingResult.rows.map((row: any) => String(row.id)))
      const payloadIds = new Set<string>()
      const savedFiscalYears = []

      for (const fy of fiscalYears) {
        const fyId =
          fy.id && isUuid(fy.id) && existingIds.has(fy.id) ? fy.id : null

        let savedFy
        if (fyId) {
          console.log('[FiscalYearsService.saveFinanceSettings] Updating FY:', fy.name, fyId)
          savedFy = await this.updateFiscalYear(
            fyId,
            fy.name,
            fy.startDate,
            fy.endDate,
            fy.businessUnitId ?? null,
            fy.businessUnitName ?? null,
            fy.is_closed ?? false,
            userId
          )
          if (!savedFy) {
            throw new Error(`Failed to update fiscal year: ${fy.name}`)
          }
          payloadIds.add(fyId)
        } else {
          console.log('[FiscalYearsService.saveFinanceSettings] Creating FY:', fy.name)
          savedFy = await this.createFiscalYear(
            orgId,
            fy.name,
            fy.startDate,
            fy.endDate,
            fy.businessUnitId ?? null,
            fy.businessUnitName ?? null,
            userId,
            fy.is_closed ?? false
          )
          if (!savedFy) {
            throw new Error(`Failed to create fiscal year: ${fy.name}`)
          }
          payloadIds.add(String(savedFy.id))
        }

        const periods = await this.syncAccountingPeriods(
          String(savedFy.id),
          Array.isArray(fy.periods) ? fy.periods : []
        )

        savedFiscalYears.push({
          ...savedFy,
          periods,
        })
      }

      for (const existingId of existingIds) {
        if (payloadIds.has(existingId)) {
          continue
        }
        try {
          console.log('[FiscalYearsService.saveFinanceSettings] Removing omitted FY:', existingId)
          await this.deleteFiscalYear(existingId)
        } catch (err: any) {
          console.warn(
            `[FiscalYearsService.saveFinanceSettings] Skipped deleting fiscal year ${existingId}:`,
            err.message
          )
        }
      }

      console.log('[FiscalYearsService.saveFinanceSettings] ✓ Saved', savedFiscalYears.length, 'fiscal years')
      return savedFiscalYears
    } catch (err: any) {
      console.error('[FiscalYearsService.saveFinanceSettings] ❌ Fatal error:', err.message)
      console.error('[FiscalYearsService.saveFinanceSettings] Stack:', err.stack)
      throw err
    }
  }

  /**
   * List fiscal years without periods (simple list)
   */
  async listFiscalYears(orgId: string) {
    const result = await this.db.query(
      `SELECT * FROM sp_list_fiscal_years($1)`,
      [orgId]
    )
    return result.rows.map((row: any) => ({
      ...row,
      start_date: formatDateToYYYYMMDD(row.start_date),
      end_date: formatDateToYYYYMMDD(row.end_date),
    }))
  }

  /**
   * Get a specific fiscal year
   */
  async getFiscalYear(id: string) {
    const result = await this.db.query(
      `SELECT * FROM sp_get_fiscal_year($1)`,
      [id]
    )

    if (!result.rows.length) {
      return null
    }

    const row = result.rows[0]
    return {
      ...row,
      start_date: formatDateToYYYYMMDD(row.start_date),
      end_date: formatDateToYYYYMMDD(row.end_date),
    }
  }

  /**
   * Update a fiscal year
   */
  async updateFiscalYear(
    id: string,
    yearLabel: string,
    startDate: string,
    endDate: string,
    businessUnitId: string | null,
    businessUnitName: string | null,
    isClosed: boolean,
    userId: string | null
  ) {
    // Direct UPDATE — avoids sp_update_fiscal_year "column reference id is ambiguous" (RETURNS TABLE id vs WHERE id)
    const result = await this.db.query(
      `UPDATE fiscal_years
       SET
         year_label = $2,
         start_date = $3::date,
         end_date = $4::date,
         business_unit_id = $5::uuid,
         business_unit_name = $6,
         is_closed = $7,
         updated_by = $8::uuid,
         updated_at = COALESCE($9::timestamptz, CURRENT_TIMESTAMP)
       WHERE fiscal_years.id = $1::uuid
       RETURNING *`,
      [
        id,
        yearLabel,
        startDate,
        endDate,
        businessUnitId,
        businessUnitName,
        isClosed,
        userId,
        new Date().toISOString(),
      ],
    )

    if (!result.rows.length) {
      return null
    }

    const row = result.rows[0]
    return {
      ...row,
      start_date: formatDateToYYYYMMDD(row.start_date),
      end_date: formatDateToYYYYMMDD(row.end_date),
    }
  }

  /**
   * Delete a fiscal year
   */
  async deleteFiscalYear(id: string) {
    const result = await this.db.query(
      `SELECT sp_delete_fiscal_year($1) as deleted`,
      [id]
    )

    return result.rows[0]?.deleted || false
  }

  /**
   * Update an accounting period
   */
  async updateAccountingPeriod(
    periodId: string,
    periodName: string,
    startDate: string,
    endDate: string,
    status: 'Open' | 'Locked'
  ) {
    const result = await this.db.query(
      `SELECT * FROM sp_update_accounting_period($1, $2, $3, $4, $5)`,
      [periodId, periodName, startDate, endDate, status]
    )

    if (!result.rows.length) {
      return null
    }

    const row = result.rows[0]
    return {
      ...row,
      start_date: formatDateToYYYYMMDD(row.start_date),
      end_date: formatDateToYYYYMMDD(row.end_date),
    }
  }

  /**
   * Delete an accounting period
   */
  async deleteAccountingPeriod(periodId: string) {
    const result = await this.db.query(
      `SELECT sp_delete_accounting_period($1) as deleted`,
      [periodId]
    )

    return result.rows[0]?.deleted || false
  }
}
