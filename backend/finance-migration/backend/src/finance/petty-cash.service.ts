/**
 * File: backend/src/finance/petty-cash.service.ts
 * Purpose: Business logic layer for Petty Cash entries
 */

import { Injectable, BadRequestException } from '@nestjs/common'
import { DatabaseService } from '../database/database.service'
import { PettyCashRepository, PettyCashEntry } from './petty-cash.repository'
import { Pool } from 'pg'

@Injectable()
export class PettyCashService {
  private repository!: PettyCashRepository
  private dbPool: Pool | null = null

  constructor(private dbService: DatabaseService) {
    this.initializeRepository()
  }

  /**
   * Initialize repository with database pool
   */
  private initializeRepository(): void {
    this.dbPool = new Pool({
      connectionString: process.env.DATABASE_URL || 'postgresql://myuser:P@ssw0rd@192.168.1.252:5433/maipro_erp',
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000
    })

    this.dbPool.on('error', (err) => {
      console.error('[PettyCashService] DB Pool Error:', err)
    })

    this.repository = new PettyCashRepository(this.dbPool)
    console.log('[PettyCashService] Repository initialized')
  }

  /**
   * Get all petty cash entries with filters
   */
  async getPettyCashEntries(
    businessUnitId?: string,
    status?: string,
    limit: number = 50,
    dateFrom?: string,
    dateTo?: string,
    excludeClosedRanges?: { dateFrom: string; dateTo: string }[],
    fiscalYearId?: string,
  ): Promise<PettyCashEntry[]> {
    try {
      return await this.repository.getPettyCashEntries(
        businessUnitId,
        status,
        limit,
        dateFrom,
        dateTo,
        excludeClosedRanges,
        fiscalYearId,
      )
    } catch (err: any) {
      console.error('[PettyCashService] Error fetching petty cash entries:', err.message)
      throw new BadRequestException(err.message || 'Failed to fetch petty cash entries')
    }
  }

  /**
   * Get petty cash entry by ID
   */
  async getPettyCashEntryById(id: string): Promise<PettyCashEntry> {
    try {
      if (!id) {
        throw new BadRequestException('Petty cash entry ID is required')
      }

      const entry = await this.repository.getPettyCashEntryById(id)
      if (!entry) {
        throw new BadRequestException('Petty cash entry not found')
      }

      return entry
    } catch (err: any) {
      console.error('[PettyCashService] Error fetching petty cash entry:', err.message)
      throw err instanceof BadRequestException ? err : new BadRequestException(err.message)
    }
  }

  /**
   * Create new petty cash entry
   */
  async createPettyCashEntry(data: any): Promise<PettyCashEntry> {
    try {
      if (!data) {
        throw new BadRequestException('Petty cash entry data is required')
      }

      if (!data.orgId) {
        throw new BadRequestException('Organization ID is required')
      }

      if (!data.businessUnitId) {
        throw new BadRequestException('Business Unit ID is required')
      }

      if (!data.lines || data.lines.length === 0) {
        throw new BadRequestException('At least one line item is required')
      }

      console.log('[PettyCashService.createPettyCashEntry] 📥 Received data:', {
        org_id: data.orgId,
        business_unit_id: data.businessUnitId,
        transaction_date: data.transactionDate,
        reference_no: data.referenceNo ?? data.reference_no,
        voucher_no: data.voucherNo ?? data.voucher_no,
        linesCount: data.lines?.length ?? 0
      })

      // Opening Balance pattern: voucher/reference must come from UI / document sequencing — stored exactly (e.g. PC-01, AA-01).
      const requested = String(
        data.voucherNo ?? data.referenceNo ?? data.voucher_no ?? data.reference_no ?? ''
      ).trim()
      if (requested) {
        data.voucherNo = requested
        data.referenceNo = requested
      }

      const entry = await this.repository.createPettyCashEntry(data)
      console.log('[PettyCashService.createPettyCashEntry] ✅ Petty cash entry created:', entry.id)
      return entry
    } catch (err: any) {
      console.error('[PettyCashService.createPettyCashEntry] ❌ Error:', err.message)
      throw err instanceof BadRequestException ? err : new BadRequestException(err.message)
    }
  }

  /**
   * Update petty cash entry
   */
  async updatePettyCashEntry(id: string, data: any): Promise<PettyCashEntry> {
    try {
      if (!id) {
        throw new BadRequestException('Petty cash entry ID is required')
      }

      if (!data) {
        throw new BadRequestException('Petty cash entry data is required')
      }

      const entry = await this.repository.updatePettyCashEntry(id, data)
      console.log('[PettyCashService] Petty cash entry updated:', id)
      return entry
    } catch (err: any) {
      console.error('[PettyCashService] Error updating petty cash entry:', err.message)
      throw err instanceof BadRequestException ? err : new BadRequestException(err.message)
    }
  }

  /**
   * Delete petty cash entry
   */
  async deletePettyCashEntry(id: string): Promise<void> {
    try {
      if (!id) {
        throw new BadRequestException('Petty cash entry ID is required')
      }

      await this.repository.deletePettyCashEntry(id)
      console.log('[PettyCashService] Petty cash entry deleted:', id)
    } catch (err: any) {
      console.error('[PettyCashService] Error deleting petty cash entry:', err.message)
      throw err instanceof BadRequestException ? err : new BadRequestException(err.message)
    }
  }

  /**
   * Post/finalize petty cash entry
   */
  async postPettyCashEntry(id: string, postedByUserId?: string): Promise<PettyCashEntry> {
    try {
      if (!id) {
        throw new BadRequestException('Petty cash entry ID is required')
      }

      const entry = await this.repository.postPettyCashEntry(id, postedByUserId)
      console.log('[PettyCashService] Petty cash entry posted:', id)
      return entry
    } catch (err: any) {
      console.error('[PettyCashService] Error posting petty cash entry:', err.message)
      throw err instanceof BadRequestException ? err : new BadRequestException(err.message)
    }
  }

}
