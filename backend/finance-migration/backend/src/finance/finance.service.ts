/**
 * File: backend/src/finance/finance.service.ts
 * Purpose: Service for Finance operations including opening balance creation via stored procedures.
 */

import { Injectable, BadRequestException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class FinanceService {
  constructor(private dbService: DatabaseService) {}

  /**
   * getAccountsByBU - Fetch chart of accounts for a business unit
   */
  async getAccountsByBU(businessUnitId: string): Promise<any[]> {
    try {
      const result = await this.dbService.query(
        `SELECT * FROM chart_of_accounts WHERE business_unit_id = $1 AND is_active = TRUE ORDER BY code`,
        [businessUnitId]
      );
      return result.rows;
    } catch (err) {
      console.error('[FinanceService] Error fetching accounts by BU:', err);
      throw err;
    }
  }

  /**
   * generateGLReport - Generate general ledger report (placeholder)
   */
  async generateGLReport(filters: any): Promise<any> {
    // TODO: Implement GL report generation
    throw new BadRequestException('Not implemented yet');
  }

  /**
   * createOpeningBalance - Create opening balance entry using sp_create_opening_balance
   * 
   * @param payload - Contains orgId, businessUnitId, businessUnitName, transactionDate, lines array
   * @returns Journal entry with voucher number and validation results
   */
  async createOpeningBalance(payload: {
    orgId: string;
    businessUnitId: string;
    businessUnitName: string;
    transactionDate: string;
    branchId?: string;
    remarks?: string;
    voucherNo?: string;
    voucher_no?: string;
    voucher_number?: string;
    lines: Array<{ accountId: string; debit: number; credit: number }>;
    createdBy?: string;
  }): Promise<any> {
    try {
      // Validate required fields
      if (!payload.orgId) throw new BadRequestException('Organization ID is required');
      if (!payload.businessUnitId) throw new BadRequestException('Business Unit ID is required');
      if (!payload.transactionDate) throw new BadRequestException('Transaction date is required');
      if (!payload.lines || payload.lines.length === 0) {
        throw new BadRequestException('At least one journal line is required');
      }
      // Voucher number is now auto-generated on backend via reserveVoucherNumber()

      // Convert lines array to JSONB format
      const linesJson = JSON.stringify(payload.lines);

      // Call stored procedure: sp_create_opening_balance
      // Voucher number is auto-generated on backend via reserveVoucherNumber
      const result = await this.dbService.query(
        `SELECT * FROM sp_create_opening_balance(
          $1::UUID,
          $2::UUID,
          $3::UUID,
          $4::DATE,
          $5::TEXT,
          $6::UUID,
          $7::JSONB,
          $8::VARCHAR,
          $9::UUID
        )`,
        [
          payload.orgId,
          payload.businessUnitId,
          payload.branchId || null,
          payload.transactionDate,
          payload.remarks || 'Opening Balance Entry',
          payload.createdBy || null,
          linesJson,
          null, // voucherNo is now generated server-side, not from frontend
          payload.fiscalYearId || null // fiscal_year_id
        ]
      );

      if (!result.rows || result.rows.length === 0) {
        throw new BadRequestException('Failed to create opening balance');
      }

      const response = result.rows[0];

      // Check if stored procedure returned an error
      if (!response.success || response.opening_balance_id === null) {
        throw new BadRequestException(response.message || 'Failed to create opening balance');
      }

      console.log('[FinanceService] Opening balance created successfully:', {
        journalId: response.opening_balance_id,
        voucherNo: response.voucher_number || resolvedVoucherNo,
        totalDebit: response.total_debit,
        totalCredit: response.total_credit
      });
      
      return {
        journalId: response.opening_balance_id,
        journal_id: response.opening_balance_id,
        voucherNo: response.voucher_number || resolvedVoucherNo,
        voucher_no: response.voucher_number || resolvedVoucherNo,
        voucher_number: response.voucher_number || resolvedVoucherNo,
        totalDebit: response.total_debit,
        total_debit: response.total_debit,
        totalCredit: response.total_credit,
        total_credit: response.total_credit,
        status: response.success ? 'created' : 'error',
        message: response.message
      };
    } catch (err) {
      console.error('[FinanceService] Error creating opening balance:', err);
      
      if (err instanceof BadRequestException) {
        throw err;
      }

      // Parse error message from stored procedure
      const errorMsg = (err instanceof Error ? err.message : String(err)) || 'Failed to create opening balance';
      throw new BadRequestException(errorMsg);
    }
  }

  /**
   * validateOpeningBalance - Validate opening balance entry using sp_validate_opening_balance
   */
  async validateOpeningBalance(journalId: string): Promise<any> {
    try {
      if (!journalId) throw new BadRequestException('Journal ID is required');

      const result = await this.dbService.query(
        `SELECT * FROM sp_validate_opening_balance($1::UUID)`,
        [journalId]
      );

      if (!result.rows || result.rows.length === 0) {
        throw new BadRequestException('Validation failed');
      }

      const response = result.rows[0];

      return {
        isValid: response.is_valid,
        is_valid: response.is_valid,
        totalDebit: response.total_debit,
        total_debit: response.total_debit,
        totalCredit: response.total_credit,
        total_credit: response.total_credit,
        difference: response.difference,
        lineCount: response.line_count,
        line_count: response.line_count,
        message: response.message
      };
    } catch (err) {
      console.error('[FinanceService] Error validating opening balance:', err);
      
      if (err instanceof BadRequestException) {
        throw err;
      }

      const errorMsg = (err instanceof Error ? err.message : String(err)) || 'Failed to validate opening balance';
      throw new BadRequestException(errorMsg);
    }
  }

  /**
   * getSupplierLedger - Fetch ALL unpaid invoices from supplier_ledger table
   * Uses stored procedure: get_supplier_ledger_invoices(p_supplier_id)
   * Used for the "Allocate to Invoices" feature in Payment modal
   * Optional: Filter by supplierId if provided
   * 
   * @param orgId - Organization ID
   * @param supplierId - Optional Supplier ID to filter by
   * @returns Array of unpaid invoices with invoice number, date, amount, balance, and supplier name
   */
  async getSupplierLedger(orgId: string, supplierId?: string): Promise<any[]> {
    try {
      console.log('[FinanceService] Fetching unpaid invoices using stored procedure:', { 
        supplierId: supplierId || 'all'
      });

      // Use stored procedure to fetch unpaid invoices
      // If supplierId is provided, it filters by that supplier
      // If supplierId is null/undefined, it returns all unpaid invoices
      let supplierIdParam = null;
      if (supplierId) {
        const supplierIdNum = parseInt(supplierId, 10);
        if (!isNaN(supplierIdNum)) {
          supplierIdParam = supplierIdNum;
        }
      }

      console.log('[FinanceService] Calling stored procedure: get_supplier_ledger_invoices(${supplierId || null})');
      
      const result = await this.dbService.query(
        'SELECT * FROM get_supplier_ledger_invoices($1)',
        [supplierIdParam]
      );

      console.log('[FinanceService] Raw query result:', {
        rowCount: result.rows.length,
        firstRow: result.rows[0],
        allRows: result.rows
      });
      
      if (result.rows.length === 0) {
        console.log('[FinanceService] No unpaid invoices found');
        return [];
      }

      // Filter and map results
      const ledgerData = result.rows
        .map((row: any) => {
          console.log('[FinanceService] Processing row:', {
            id: row.id,
            supplier_id: row.supplier_id,
            supplier_name: row.supplier_name,
            document_id: row.document_id,
            invoice_no: row.invoice_no,
            invoice_date: row.invoice_date,
            amount: row.invoice_amount,
            balance: row.balance_amount
          });
          
          return {
            id: row.id,
            supplier_id: row.supplier_id,
            supplier_name: row.supplier_name,
            document_id: row.document_id,
            invoice_no: row.invoice_no,
            invoice_date: row.invoice_date,
            invoice_amount: parseFloat(row.invoice_amount) || 0,
            balance: parseFloat(row.balance_amount) || 0,
            balance_amount: parseFloat(row.balance_amount) || 0,
            currency: row.currency,
            invoice_status: row.invoice_status,
            posting_date: row.posting_date
          };
        });
      
      console.log('[FinanceService] ✅ Fetched', ledgerData.length, 'unpaid invoices using stored procedure');
      return ledgerData;
    } catch (err) {
      console.error('[FinanceService] Error fetching supplier ledger:', err);
      throw new BadRequestException('Failed to fetch supplier ledger: ' + (err instanceof Error ? err.message : 'Unknown error'));
    }
  }
}
