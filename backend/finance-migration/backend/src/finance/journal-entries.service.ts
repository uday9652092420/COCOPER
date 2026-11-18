/**
 * File: backend/src/finance/journal-entries.service.ts
 * Purpose: Business logic layer for Journal Entries
 */

import { Injectable, BadRequestException } from '@nestjs/common'
import { DatabaseService } from '../database/database.service'
import { JournalEntriesRepository, JournalEntry } from './journal-entries.repository'

@Injectable()
export class JournalEntriesService {
  private repository: JournalEntriesRepository

  constructor(private dbService: DatabaseService) {
    this.repository = new JournalEntriesRepository(this.dbService)
    console.log('[JournalEntriesService] Repository initialized')
  }

  /**
   * Get all journal entries with filters
   */
  async getJournalEntries(limit: number = 10, offset: number = 0, filters?: {
    orgId?: string
    supplierId?: string
    customerId?: string
    businessUnitId?: string
    branchId?: string
    fiscalYearId?: string
    dateFrom?: string
    dateTo?: string
    accountId?: string
    excludeClosedRanges?: { dateFrom: string; dateTo: string }[]
    excludeDraftPettyCash?: boolean
  }): Promise<JournalEntry[]> {
    try {
      return await this.repository.getAllJournalEntries(limit, offset, filters)
    } catch (err: any) {
      console.error('[JournalEntriesService] Error fetching journal entries:', err.message)
      throw new BadRequestException(err.message || 'Failed to fetch journal entries')
    }
  }

  /**
   * Get journal entry by ID
   */
  async getJournalEntryById(id: string): Promise<JournalEntry> {
    try {
      if (!id) {
        throw new BadRequestException('Journal entry ID is required')
      }

      const entry = await this.repository.getJournalEntryById(id)
      if (!entry) {
        throw new BadRequestException('Journal entry not found')
      }

      return entry
    } catch (err: any) {
      console.error('[JournalEntriesService] Error fetching journal entry:', err.message)
      throw err instanceof BadRequestException ? err : new BadRequestException(err.message)
    }
  }

  /**
   * Create new journal entry
   */
  async createJournalEntry(data: any): Promise<JournalEntry> {
    try {
      if (!data) {
        throw new BadRequestException('Journal entry data is required')
      }

      console.log('[JournalEntriesService.createJournalEntry] 📥 Received data:', {
        voucher_no: data.voucher_no,
        org_id: data.org_id,
        business_unit_id: data.business_unit_id,
        reference_no: data.reference_no,
        linesCount: data.lines?.length ?? 0
      })

      const entry = await this.repository.createJournalEntry(data)
      console.log('[JournalEntriesService.createJournalEntry] ✅ Journal entry created successfully with ID:', entry.id)
      return entry
    } catch (err: any) {
      console.error('[JournalEntriesService.createJournalEntry] ❌ Error creating journal entry:', err.message)
      throw err instanceof BadRequestException ? err : new BadRequestException(err.message)
    }
  }

  /**
   * Update an existing journal entry
   */
  async updateJournalEntry(id: string, data: any): Promise<JournalEntry> {
    try {
      if (!id) {
        throw new BadRequestException('Journal entry ID is required')
      }
      if (!data) {
        throw new BadRequestException('Journal entry data is required')
      }

      const entry = await this.repository.updateJournalEntry(id, data)
      console.log('[JournalEntriesService] Journal entry updated successfully:', id)
      return entry
    } catch (err: any) {
      console.error('[JournalEntriesService] Error updating journal entry:', err.message)
      throw err instanceof BadRequestException ? err : new BadRequestException(err.message)
    }
  }

  /**
   * Delete journal entry and its lines
   */
  async deleteJournalEntry(id: string): Promise<void> {
    try {
      if (!id) {
        throw new BadRequestException('Journal entry ID is required')
      }

      await this.repository.deleteJournalEntry(id)
      console.log('[JournalEntriesService] Journal entry deleted successfully:', id)
    } catch (err: any) {
      console.error('[JournalEntriesService] Error deleting journal entry:', err.message)
      throw err instanceof BadRequestException ? err : new BadRequestException(err.message)
    }
  }

  /**
   * Post journal entry
   */
  async postJournalEntry(id: string): Promise<JournalEntry> {
    try {
      if (!id) {
        throw new BadRequestException('Journal entry ID is required')
      }

      const entry = await this.repository.postJournalEntry(id)
      console.log('[JournalEntriesService] Journal entry posted successfully:', id)
      return entry
    } catch (err: any) {
      console.error('[JournalEntriesService] Error posting journal entry:', err.message)
      throw err instanceof BadRequestException ? err : new BadRequestException(err.message)
    }
  }

  /**
   * Post sales invoice (post journal entry and mark sales invoice Posted)
   */
  async postSalesInvoice(journalEntryId: string, salesInvoiceId: string): Promise<JournalEntry> {
    try {
      if (!journalEntryId) {
        throw new BadRequestException('Journal entry ID is required')
      }
      if (!salesInvoiceId) {
        throw new BadRequestException('Sales invoice ID is required')
      }
      const entry = await this.repository.postSalesInvoice(journalEntryId, salesInvoiceId)
      console.log('[JournalEntriesService] Journal entry posted for sales invoice successfully:', journalEntryId)
      return entry
    } catch (err: any) {
      console.error('[JournalEntriesService] Error posting sales invoice:', err.message)
      throw err instanceof BadRequestException ? err : new BadRequestException(err.message)
    }
  }

  /**
   * Post sales return (post journal entry and mark sales return Posted)
   */
  async postSalesReturn(journalEntryId: string, salesReturnId: string): Promise<JournalEntry> {
    try {
      if (!journalEntryId) {
        throw new BadRequestException('Journal entry ID is required')
      }
      if (!salesReturnId) {
        throw new BadRequestException('Sales return ID is required')
      }

      const entry = await this.repository.postSalesReturn(journalEntryId, salesReturnId)
      console.log('[JournalEntriesService] Journal entry posted for sales return successfully:', journalEntryId)
      return entry
    } catch (err: any) {
      console.error('[JournalEntriesService] Error posting sales return:', err.message)
      throw err instanceof BadRequestException ? err : new BadRequestException(err.message)
    }
  }

  /**
   * Preview vouchers by transaction ID
   */
  async previewVouchers(transactionId: string): Promise<any> {
    try {
      if (!transactionId) {
        throw new BadRequestException('Transaction ID is required')
      }

      const result = await this.repository.previewVouchers(transactionId)
      console.log('[JournalEntriesService] Preview vouchers result:', result)
      return result
    } catch (err: any) {
      console.error('[JournalEntriesService] Error previewing vouchers:', err.message)
      throw err instanceof BadRequestException ? err : new BadRequestException(err.message)
    }
  }

  /**
   * Preview vouchers by transaction ID for Sales Returns
   */
  async previewVouchersSalesReturns(transactionId: string): Promise<any> {
    try {
      if (!transactionId) {
        throw new BadRequestException('Transaction ID is required')
      }

      const result = await this.repository.previewVouchersSalesReturns(transactionId)
      console.log('[JournalEntriesService] Preview vouch ers sales returns result:', result)
      return result
    } catch (err: any) {
      console.error('[JournalEntriesService] Error previewing vouchers sales returns:', err.message)
      throw err instanceof BadRequestException ? err : new BadRequestException(err.message)
    }
  }

  /**
   * Preview vouchers by transaction ID for Purchase Invoices
   */
  async previewVouchersPurchaseInvoice(transactionId: number): Promise<any> {
    try {
      if (!transactionId) {
        throw new BadRequestException('Transaction ID is required')
      }

      const result = await this.repository.previewVouchersPurchaseInvoice(transactionId)
      console.log('[JournalEntriesService] Preview vouchers purchase invoice result:', result)
      return result
    } catch (err: any) {
      console.error('[JournalEntriesService] Error previewing vouchers purchase invoice:', err.message)
      throw err instanceof BadRequestException ? err : new BadRequestException(err.message)
    }
  }

  /**
   * Post journal entry for purchase invoice (no stock update needed)
   */
  async postPurchaseInvoice(journalEntryId: string, purchaseInvoiceId: number): Promise<JournalEntry> {
    try {
      if (!journalEntryId) {
        throw new BadRequestException('Journal entry ID is required')
      }
      if (!purchaseInvoiceId) {
        throw new BadRequestException('Purchase invoice ID is required')
      }

      const entry = await this.repository.postPurchaseInvoice(journalEntryId, purchaseInvoiceId)
      console.log('[JournalEntriesService] Journal entry posted for purchase invoice successfully:', journalEntryId)
      return entry
    } catch (err: any) {
      console.error('[JournalEntriesService] Error posting purchase invoice:', err.message)
      throw err instanceof BadRequestException ? err : new BadRequestException(err.message)
    }
  }

  /**
   * previewVouchersPurchaseReturn
   * Purpose: Preview vouchers for purchase return by transaction ID
   */
  async previewVouchersPurchaseReturn(transactionId: number): Promise<any> {
    try {
      if (!transactionId) {
        throw new BadRequestException('Transaction ID is required')
      }

      const result = await this.repository.previewVouchersPurchaseReturn(transactionId)
      console.log('[JournalEntriesService] Vouchers previewed for purchase return successfully:', transactionId)
      return result
    } catch (err: any) {
      console.error('[JournalEntriesService] Error previewing vouchers for purchase return:', err.message)
      throw err instanceof BadRequestException ? err : new BadRequestException(err.message)
    }
  }

   /**
   * Preview vouchers Stock Transfer by transaction ID
   */
   async previewVouchersStockTransfer(transactionId: string): Promise<any> {
    try {
      if (!transactionId) {
        throw new BadRequestException('Transaction ID is required')
      }
 
      const result = await this.repository.previewVouchersStockTransfer(transactionId)
      console.log('[JournalEntriesService] Preview vouchers stock transfer result:', result)
      return result
    } catch (err: any) {
      console.error('[JournalEntriesService] Error previewing vouchers:', err.message)
      throw err instanceof BadRequestException ? err : new BadRequestException(err.message)
    }
  }
 
  async previewVouchersStockTransferReceivable(transactionId: string): Promise<any> {
    try {
      if (!transactionId) {
        throw new BadRequestException('Transaction ID is required')
      }
 
      const result = await this.repository.previewVouchersStockTransferReceivable(transactionId)
      console.log('[JournalEntriesService] Preview vouchers stock transfer receivable result:', result)
      return result
    } catch (err: any) {
      console.error('[JournalEntriesService] Error previewing receivable vouchers:', err.message)
      throw err instanceof BadRequestException ? err : new BadRequestException(err.message)
    }
  }

  async previewVouchersPosSales(checkoutId: string): Promise<any> {
    try {
      if (!checkoutId) {
        throw new BadRequestException('Checkout ID is required')
      }

      const result = await this.repository.previewVouchersPosSales(checkoutId)
      console.log('[JournalEntriesService] Preview vouchers POS sales result:', result)
      return result
    } catch (err: any) {
      console.error('[JournalEntriesService] Error previewing POS sales vouchers:', err.message)
      throw err instanceof BadRequestException ? err : new BadRequestException(err.message)
    }
  }

  async postPosSales(journalEntryId: string, posCheckoutId: string): Promise<JournalEntry> {
    try {
      if (!journalEntryId) {
        throw new BadRequestException('Journal entry ID is required')
      }
      if (!posCheckoutId) {
        throw new BadRequestException('POS checkout ID is required')
      }

      const entry = await this.repository.postPosSales(journalEntryId, posCheckoutId)
      console.log('[JournalEntriesService] Journal entry posted for POS sale successfully:', journalEntryId)
      return entry
    } catch (err: any) {
      console.error('[JournalEntriesService] Error posting POS sale:', err.message)
      throw err instanceof BadRequestException ? err : new BadRequestException(err.message)
    }
  }

  async previewVouchersPosSalesReturns(returnId: string): Promise<any> {
    try {
      if (!returnId) {
        throw new BadRequestException('Return ID is required')
      }

      const result = await this.repository.previewVouchersPosSalesReturns(returnId)
      console.log('[JournalEntriesService] Preview vouchers POS sales returns result:', result)
      return result
    } catch (err: any) {
      console.error('[JournalEntriesService] Error previewing POS sales return vouchers:', err.message)
      throw err instanceof BadRequestException ? err : new BadRequestException(err.message)
    }
  }

  async postPosSalesReturn(journalEntryId: string, posSalesReturnId: string): Promise<JournalEntry> {
    try {
      if (!journalEntryId) {
        throw new BadRequestException('Journal entry ID is required')
      }
      if (!posSalesReturnId) {
        throw new BadRequestException('POS sales return ID is required')
      }

      const entry = await this.repository.postPosSalesReturn(journalEntryId, posSalesReturnId)
      console.log('[JournalEntriesService] Journal entry posted for POS sales return successfully:', journalEntryId)
      return entry
    } catch (err: any) {
      console.error('[JournalEntriesService] Error posting POS sales return:', err.message)
      throw err instanceof BadRequestException ? err : new BadRequestException(err.message)
    }
  }

  /**
   * postPurchaseReturn
   * Purpose: Post journal entry for purchase return
   */
  async postPurchaseReturn(journalEntryId: string, purchaseReturnId: number): Promise<JournalEntry> {
    try {
      if (!journalEntryId) {
        throw new BadRequestException('Journal entry ID is required')
      }
      if (!purchaseReturnId) {
        throw new BadRequestException('Purchase return ID is required')
      }

      const entry = await this.repository.postPurchaseReturn(journalEntryId, purchaseReturnId)
      console.log('[JournalEntriesService] Journal entry posted for purchase return successfully:', journalEntryId)
      return entry
    } catch (err: any) {
      console.error('[JournalEntriesService] Error posting purchase return:', err.message)
      throw err instanceof BadRequestException ? err : new BadRequestException(err.message)
    }
  }

  /**
   * Create or update journal entry based on voucher_no deduplication
   */
  async createOrUpdateJournalEntry(data: any): Promise<JournalEntry> {
    try {
      if (!data) {
        throw new BadRequestException('Journal entry data is required')
      }

      // Normalize fiscal year id to snake_case expected by repository/db
      const normalizedData = {
        ...data,
        fiscal_year_id: data.fiscal_year_id ?? data.fiscalYearId ?? null,
        transaction_id: data.transaction_id ?? data.transactionId ?? null,
      }

      const entry = await this.repository.createOrUpdateJournalEntry(normalizedData)
      console.log('[JournalEntriesService] Journal entry created or updated successfully with ID:', entry.id)
      return entry
    } catch (err: any) {
      console.error('[JournalEntriesService] Error creating or updating journal entry:', err.message)
      throw err instanceof BadRequestException ? err : new BadRequestException(err.message)
    }
  }
  
  

  /**
   * Resolve customer/supplier display names for GL account ids (see repository).
   */
  async resolveAccountPartyNames(
    accountIds: string[],
    orgId?: string | null,
    businessUnitId?: string | null
  ): Promise<Record<string, { name: string; partyType: 'customer' | 'supplier' }>> {
    return this.repository.resolveAccountPartyNames(accountIds, orgId, businessUnitId)


  }

// ✅ NEW: Post Stock Transfer - Post journal entry and mark stock transfer as Posted
async postStockTransfer(journalEntryId: string, stockTransferId: string): Promise<JournalEntry> {
  try {
    if (!journalEntryId) {
      throw new BadRequestException('Journal entry ID is required')
    }
    if (!stockTransferId) {
      throw new BadRequestException('Stock transfer ID is required')
    }

    const entry = await this.repository.postStockTransfer(journalEntryId, stockTransferId)
    console.log('[JournalEntriesService] ✅ Journal entry posted for stock transfer successfully:', journalEntryId)
    return entry
  } catch (err: any) {
    console.error('[JournalEntriesService] Error posting stock transfer:', err.message)
    throw err instanceof BadRequestException ? err : new BadRequestException(err.message)
  }
}

async previewVouchersInventoryAdjustment(adjustmentId: string, orgId: string): Promise<any> {
  if (!adjustmentId || !orgId) {
    throw new BadRequestException('Inventory Adjustment ID and organization ID are required')
  }
  try {
    return await this.repository.previewVouchersInventoryAdjustment(adjustmentId, orgId)
  } catch (err: any) {
    console.error('[JournalEntriesService] Error previewing Inventory Adjustment voucher:', err.message)
    throw err instanceof BadRequestException ? err : new BadRequestException(err.message)
  }
}

async postInventoryAdjustment(adjustmentId: string, userId: string | undefined, orgId: string): Promise<JournalEntry> {
  if (!adjustmentId || !orgId) {
    throw new BadRequestException('Inventory Adjustment ID and organization ID are required')
  }
  try {
    return await this.repository.postInventoryAdjustment(adjustmentId, userId, orgId)
  } catch (err: any) {
    console.error('[JournalEntriesService] Error posting Inventory Adjustment:', err.message)
    throw err instanceof BadRequestException ? err : new BadRequestException(err.message)
  }
}
}

