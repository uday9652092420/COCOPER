import { apiFetch } from './api'



export type AccountType = 'Customer' | 'Supplier'



export interface InvoiceAllocationFilter {

  accountType: AccountType

  partyId: string

  businessUnitId: string

  orgId?: string

  currency?: string

  pendingOnly?: boolean

  unpaidOnly?: boolean

  overdueOnly?: boolean

  advances?: boolean

  partiallyAllocated?: boolean

  creditNotes?: boolean

  journalAdjustments?: boolean

}



export type OpenInvoiceDocumentKind =
  | 'invoice'
  | 'advance'
  | 'credit_note'
  | 'journal_adjustment'
  | 'purchase_return'
  | 'sales_return'



export type AllocationSide = 'debit' | 'credit'



export interface OpenInvoiceRow {

  id: string

  invoiceNo: string

  invoiceDate: string

  invoiceAmount: number

  allocatedAmount: number

  balanceAmount: number

  applyAmount: number

  currency?: string

  documentKind?: OpenInvoiceDocumentKind

  allocationSide?: AllocationSide

}



export interface InvoiceAllocationLoadResult {

  debits: OpenInvoiceRow[]

  credits: OpenInvoiceRow[]

}



export interface SaveAllocationPayload {

  allocationBatchNo: string

  allocationDate?: string

  status?: 'Draft' | 'Submitted'

  accountType: AccountType

  partyId: string

  orgId: string

  businessUnitId: string

  targetDebitId?: string

  /** Multi-target save: when provided, backend splits credits across these targets */
  targetDebitIds?: string[]

  currency?: string

  unpaidOnly?: boolean

  overdueOnly?: boolean

  advances?: boolean

  partiallyAllocated?: boolean

  creditNotes?: boolean

  journalAdjustments?: boolean

  /** Credits applied toward target debit */

  allocations: Array<{

    creditId: string

    applyAmount: number

  }>

}



function mapRow(row: Record<string, unknown>, applyAmount = 0): OpenInvoiceRow {

  return {

    id: String(row.id ?? ''),

    invoiceNo: String(row.invoiceNo ?? row.invoice_no ?? ''),

    invoiceDate: String(row.invoiceDate ?? row.invoice_date ?? ''),

    invoiceAmount: Number(row.invoiceAmount ?? row.invoice_amount ?? 0),

    allocatedAmount: Number(row.allocatedAmount ?? row.allocated_amount ?? 0),

    balanceAmount: Number(row.balanceAmount ?? row.balance_amount ?? 0),

    applyAmount,

    currency: row.currency != null ? String(row.currency) : undefined,

    documentKind: (row.documentKind ?? row.document_kind) as OpenInvoiceRow['documentKind'],

    allocationSide: (row.allocationSide ?? row.allocation_side) as AllocationSide | undefined,

  }

}



/**

 * Load open debits (ledger invoices balance > 0) and credits (advances/returns, journals — not ledger credit-note lines).

 */

export async function fetchInvoices(filter: InvoiceAllocationFilter): Promise<InvoiceAllocationLoadResult> {

  try {

    const res = (await apiFetch('/finance/invoice-allocation/invoices', {

      method: 'POST',

      body: JSON.stringify({

        orgId: filter.orgId,

        businessUnitId: filter.businessUnitId,

        accountType: filter.accountType,

        partyId: filter.partyId,

        unpaidOnly: filter.unpaidOnly,

        overdueOnly: filter.overdueOnly,

        advances: filter.advances,

        partiallyAllocated: filter.partiallyAllocated,

        creditNotes: filter.creditNotes,

        journalAdjustments: filter.journalAdjustments,

      }),

    })) as {

      success?: boolean

      data?: { debits?: Record<string, unknown>[]; credits?: Record<string, unknown>[] }

    }



    const debits = ((res?.data?.debits ?? []) as Record<string, unknown>[]).map((r) => mapRow(r, 0))

    const credits = ((res?.data?.credits ?? []) as Record<string, unknown>[]).map((r) => mapRow(r, 0))

    return { debits, credits }

  } catch (err) {

    console.error('[invoiceAllocationApi.fetchInvoices] Error:', err)

    return { debits: [], credits: [] }

  }

}



export async function saveAllocation(payload: SaveAllocationPayload): Promise<{ success: boolean; message: string }> {

  try {
    const res = (await apiFetch('/finance/invoice-allocation/save', {
      method: 'POST',
      body: JSON.stringify({
        orgId: payload.orgId,
        businessUnitId: payload.businessUnitId,
        accountType: payload.accountType,
        partyId: payload.partyId,
        targetDebitId: payload.targetDebitId,
        targetDebitIds: payload.targetDebitIds,
        allocations: payload.allocations,
      }),
    })) as { success?: boolean; message?: string }

    return { success: Boolean(res?.success), message: String(res?.message ?? '') }

  } catch (err) {

    console.error('[invoiceAllocationApi.saveAllocation] Error:', err)

    return { success: false, message: 'Failed to save allocation' }

  }

}


