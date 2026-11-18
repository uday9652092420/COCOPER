/**
 * NestJS Controller for Finance Module
 * Handles Chart of Accounts, Opening Balance, and Supplier Ledger operations.
 * Journal Entries CRUD is handled by journal-entries.controller.ts
 */

import { Controller, Get, Post, Body, UseGuards, Query } from '@nestjs/common';
import { FinanceService } from './finance.service';

@Controller('finance')
export class FinanceController {
  constructor(private readonly financeService: FinanceService) {}

  /**
   * Get Chart of Accounts for a specific Business Unit
   */
  @Get('chart-of-accounts')
  async getCOA(@Query('businessUnitId') buId: string) {
    return this.financeService.getAccountsByBU(buId);
  }

  /**
   * Create Opening Balance Entry using stored procedure
   */
  @Post('opening-balance')
  async createOpeningBalance(@Body() createDto: any) {
    return this.financeService.createOpeningBalance(createDto);
  }

  /**
   * Get Supplier Ledger (unpaid invoices) for a supplier
   * Joins supplier_ledger with purchase_invoice tables
   * Used for "Allocate to Invoices" feature in Payment modal
   * 
   * Query params:
   * - org_id: Organization ID (for logging/audit)
   * - supplier_id: (Optional) Supplier ID to filter invoices by
   */
  @Get('supplier-ledger')
  async getSupplierLedger(
    @Query('org_id') orgId: string,
    @Query('supplier_id') supplierId?: string
  ) {
    try {
      console.log('[FinanceController] getSupplierLedger called:', { orgId, supplierId });
      
      const ledger = await this.financeService.getSupplierLedger(orgId, supplierId);
      
      return {
        success: true,
        data: ledger,
        count: ledger.length,
        message: `Fetched ${ledger.length} invoices for supplier`
      };
    } catch (error) {
      console.error('[FinanceController] Error in getSupplierLedger:', error);
      return {
        success: false,
        data: [],
        count: 0,
        message: error instanceof Error ? error.message : 'Failed to fetch supplier ledger'
      };
    }
  }
}

/**
 * EXPRESS EXPORT FOR AUTO-ROUTING
 * Note: This is for future use if needed
 */
