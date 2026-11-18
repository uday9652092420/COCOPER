/**
 * File: backend/src/finance/tax-summary.repository.ts
 * Purpose: Repository for Tax Summary report data fetching
 * Aggregates sales tax and purchase tax from transactions
 */

import { DatabaseService } from '../database/database.service.js'

export interface TaxSummaryRow {
  id: string
  vat_code: string
  tax_name: string
  tax_rate: number
  tax_type: string
  taxable_amount: number
  tax_amount: number
}

export interface TaxSummaryResponse {
  sales_summary: TaxSummaryRow[]
  total_taxable_sales: number
  total_sales_tax: number
}

export class TaxSummaryRepository {
  constructor(private dbService: DatabaseService) {}

  /**
   * Get Tax Summary for Sales and Purchases
   * Aggregates VAT from sales_invoice_details and purchase_invoice_item
   * Groups by tax percentage and matches with vat_categories
   */
  async getTaxSummary(
    orgId: string,
    businessUnitId?: string,
    dateFrom?: string,
    dateTo?: string,
    transactionType: string = 'B2B'
  ): Promise<TaxSummaryResponse> {
    try {
      // Build parameters array based on what's provided
      let params: any[] = [orgId]
      let paramIndex = 2

      // Determine parameter placeholders for optional filters
      let businessUnitCondition = ''
      let dateFromCondition = ''
      let dateToCondition = ''

      if (businessUnitId) {
        params.push(businessUnitId)
        businessUnitCondition = `AND si.business_unit_id = $${paramIndex++}`
      }

      if (dateFrom) {
        params.push(dateFrom)
        dateFromCondition = `AND si.date >= $${paramIndex++}`
      }

      if (dateTo) {
        params.push(dateTo)
        dateToCondition = `AND si.date <= $${paramIndex++}`
      }

      // Query for Sales Tax Summary
    //   const salesQuery = `
    //     SELECT 
    //       COALESCE(vc.id::text, 'SALES_' || sid.tax_percent::text) as id,
    //       COALESCE(vc.vat_code, 'VAT' || LPAD(sid.tax_percent::text, 3, '0')) as vat_code,
    //       COALESCE(vc.vat_name, 'Sales Tax ' || sid.tax_percent::text || '%') as tax_name,
    //       sid.tax_percent as tax_rate,
    //       'Sales' as tax_type,
    //       SUM(sid.line_gross) as taxable_amount,
    //       SUM(COALESCE(sid.tax_amount, 0)) as tax_amount
    //     FROM sales_invoice_details sid
    //     INNER JOIN sales_invoices si ON si.id = sid.invoice_id
    //     LEFT JOIN LATERAL (
    //       SELECT id, vat_code, vat_name
    //       FROM vat_categories
    //       WHERE tax_percentage = sid.tax_percent
    //         AND (business_unit_id = si.business_unit_id OR business_unit_id IS NULL)
    //         AND status = 'Active'
    //       ORDER BY business_unit_id DESC NULLS LAST
    //       LIMIT 1
    //     ) vc ON TRUE
    //     WHERE 
    //       si.organization_id = $1
    //       AND si.status IN ('Posted', 'Approved')
    //       ${businessUnitCondition}
    //       ${dateFromCondition}
    //       ${dateToCondition}
    //     GROUP BY sid.tax_percent, vc.id, vc.vat_code, vc.vat_name
    //     ORDER BY sid.tax_percent
    //   `

    let salesQuery = ''
    let queryParams: any[] = []

if (transactionType === 'B2C') {
  // Build B2C query params and conditions separately
  let b2cParams: any[] = [orgId]
  let b2cParamIndex = 2
  let b2cBusinessUnitCondition = ''
  let b2cDateFromCondition = ''
  let b2cDateToCondition = ''

  if (businessUnitId) {
    b2cParams.push(businessUnitId)
    b2cBusinessUnitCondition = `AND pch.business_unit_id = $${b2cParamIndex++}`
  }
  if (dateFrom) {
    b2cParams.push(dateFrom)
    b2cDateFromCondition = `AND pch.created_at::date >= $${b2cParamIndex++}`
  }
  if (dateTo) {
    b2cParams.push(dateTo)
    b2cDateToCondition = `AND pch.created_at::date <= $${b2cParamIndex++}`
  }

  queryParams = b2cParams
  salesQuery = `
    SELECT
      COALESCE(vc.id::text, 'POS_' || COALESCE(pci.vat_rate, 0)::text) as id,
      COALESCE(vc.vat_code, 'VAT' || LPAD(COALESCE(pci.vat_rate, 0)::text, 3, '0')) as vat_code,
      COALESCE(vc.vat_name, 'POS Tax ' || COALESCE(pci.vat_rate, 0)::text || '%') as tax_name,
      COALESCE(vc.tax_percentage, pci.vat_rate, 0) as tax_rate,
      'Sales' as tax_type,
      SUM(COALESCE(pci.line_subtotal_excl_vat, 0)) as taxable_amount,
      SUM(COALESCE(pci.vat_amount, 0)) as tax_amount
    FROM pos_checkout_items pci
    INNER JOIN pos_checkout_header pch
      ON pch.id = pci.checkout_id
    LEFT JOIN products p
      ON p.id = pci.product_id
    LEFT JOIN vat_categories vc
      ON vc.id = p.tax_category_id
    WHERE
      pch.org_id = $1
      ${b2cBusinessUnitCondition}
      ${b2cDateFromCondition}
      ${b2cDateToCondition}
    GROUP BY
      COALESCE(vc.id::text, 'POS_' || COALESCE(pci.vat_rate, 0)::text),
      COALESCE(vc.vat_code, 'VAT' || LPAD(COALESCE(pci.vat_rate, 0)::text, 3, '0')),
      COALESCE(vc.vat_name, 'POS Tax ' || COALESCE(pci.vat_rate, 0)::text || '%'),
      COALESCE(vc.tax_percentage, pci.vat_rate, 0)
    ORDER BY COALESCE(vc.tax_percentage, pci.vat_rate, 0)
  `
} else {
  queryParams = params
  salesQuery = `
    SELECT
      COALESCE(vc_prod.id::text, vc_rate.id::text, 'SALES_' || COALESCE(sid.tax_percent, 0)::text) as id,
      COALESCE(vc_prod.vat_code, vc_rate.vat_code, 'VAT' || LPAD(COALESCE(sid.tax_percent, 0)::text, 3, '0')) as vat_code,
      COALESCE(vc_prod.vat_name, vc_rate.vat_name, 'Sales Tax ' || COALESCE(sid.tax_percent, 0)::text || '%') as tax_name,
      COALESCE(vc_prod.tax_percentage, vc_rate.tax_percentage, sid.tax_percent, 0) as tax_rate,
      'Sales' as tax_type,
      SUM(COALESCE(sid.line_gross, 0)) as taxable_amount,
      SUM(COALESCE(sid.tax_amount, 0)) as tax_amount
    FROM sales_invoice_details sid
    INNER JOIN sales_invoices si
      ON si.id = sid.invoice_id
    LEFT JOIN products p
      ON p.id = sid.product_id
    LEFT JOIN vat_categories vc_prod
      ON vc_prod.id = p.tax_category_id
    LEFT JOIN LATERAL (
      SELECT id, vat_code, vat_name, tax_percentage
      FROM vat_categories
      WHERE tax_percentage = sid.tax_percent
        AND (business_unit_id = si.business_unit_id OR business_unit_id IS NULL)
      ORDER BY business_unit_id DESC NULLS LAST
      LIMIT 1
    ) vc_rate ON vc_prod.id IS NULL
    WHERE si.organization_id = $1
      ${businessUnitCondition}
      ${dateFromCondition}
      ${dateToCondition}
    GROUP BY
      COALESCE(vc_prod.id::text, vc_rate.id::text, 'SALES_' || COALESCE(sid.tax_percent, 0)::text),
      COALESCE(vc_prod.vat_code, vc_rate.vat_code, 'VAT' || LPAD(COALESCE(sid.tax_percent, 0)::text, 3, '0')),
      COALESCE(vc_prod.vat_name, vc_rate.vat_name, 'Sales Tax ' || COALESCE(sid.tax_percent, 0)::text || '%'),
      COALESCE(vc_prod.tax_percentage, vc_rate.tax_percentage, sid.tax_percent, 0)
    ORDER BY COALESCE(vc_prod.tax_percentage, vc_rate.tax_percentage, sid.tax_percent, 0)
  `
}



      console.log('[TaxSummaryRepository] Fetching sales tax summary with params:', {
        orgId,
        businessUnitId,
        dateFrom,
        dateTo
      })

      const salesResult = await this.dbService.query(salesQuery, queryParams)

      const salesSummary = salesResult.rows.map((row: any) => ({
        id: row.id,
        vat_code: row.vat_code,
        tax_name: row.tax_name,
        tax_rate: Number(row.tax_rate) || 0,
        tax_type: row.tax_type,
        taxable_amount: Number(row.taxable_amount) || 0,
        tax_amount: Number(row.tax_amount) || 0
      }))

      const totalTaxableSales = salesSummary.reduce((sum, row) => sum + row.taxable_amount, 0)
      const totalSalesTax = salesSummary.reduce((sum, row) => sum + row.tax_amount, 0)

      console.log('[TaxSummaryRepository] ✅ Tax Summary fetched successfully')

      return {
        sales_summary: salesSummary,
        total_taxable_sales: totalTaxableSales,
        total_sales_tax: totalSalesTax
      }
    } catch (err: any) {
      console.error('[TaxSummaryRepository] ❌ Error fetching tax summary:', err.message)
      throw new Error(`Failed to fetch tax summary: ${err.message}`)
    }
  }
}
