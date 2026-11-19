/**
 * @file purchaseInvoice.types.ts
 * @description Type definitions for Purchase Invoice module.
 */

export interface PurchaseInvoiceItem {
  id?: string
  itemId: string
  quantityTons: number
  discount: number
  piecesPercentage?: number
  pieces?: number
  baseCost?: number
  actualQuantity: number
  purchaseCost: number
  purchaseAmount: number
}

export interface PurchaseInvoiceRow {
  id: string
  createdAt?: string
  invoiceNo: string
  organizationId: string | null
  supplierId: string
  branchId: string
  purchaseOrderId: string | null
  invoiceDate: string
  mode: string
  loadingCost: number
  applyLoadingCostInventory: boolean
  applyMarketCessInventory: boolean
  applyBagsAndSticksInventory: boolean
  applyFreightInventory: boolean
  supplierPaymentReceiptStatus: boolean
  bagsAndSticks: number
  freight: number
  grandTotal: number
  outstandingAmount: number
  status: "Draft" | "Approved" | "Posted"
  lines: PurchaseInvoiceItem[]
}

export interface PurchaseInvoiceCreateDTO {
  id?: string
  invoiceNo: string
  organizationId?: string | null
  supplierId: string
  branchId?: string
  purchaseOrderId?: string | null
  invoiceDate?: string
  mode?: string
  loadingCost?: number
  applyLoadingCostInventory?: boolean
  applyMarketCessInventory?: boolean
  applyBagsAndSticksInventory?: boolean
  applyFreightInventory?: boolean
  marketCess?: number
  bagsAndSticks?: number
  freight?: number
  grandTotal?: number
  outstandingAmount?: number
  status?: "Draft" | "Approved"
    supplierPaymentReceiptStatus?: boolean;
  lines?: PurchaseInvoiceItem[]
}

export type PurchaseInvoiceUpdateDTO = Partial<PurchaseInvoiceCreateDTO>
