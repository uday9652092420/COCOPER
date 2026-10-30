/**
 * @file purchaseOrder.types.ts
 * @description Type definitions for Purchase Order module.
 */

export interface PurchaseOrderItem {
  id?: string
  itemId: string
  quantity: number
  discount: number
  piecesPercentage?: number
  pieces?: number
  baseCost?: number
  actualQuantity: number
  purchaseCost: number
  purchaseAmount: number
  amount: number
  rate?: number
}

export interface PurchaseOrderSalesOrder {
  id: string
  soNumber: string
  organizationId: string | null
  branchId: string | null
  customerId: string
  customerName: string | null
  date: string
  remarks: string
  sourcePOId: string
  poNumber: string
  mode: string
  status: "Draft" | "Approved"
  totalAmount: number
  approvedBy?: string | null
  approvedAt?: string | null
  purchaseTotalAmount?: number
  profitLossAmount?: number
  lines: {
    id: string
    itemId: string
    itemName: string | null
    quantity: number
    discount: number
    piecesPercentage?: number
    pieces?: number
    baseCost?: number
    actualQuantity: number
    saleCost: number
    saleAmount: number
    amount: number
  }[]
}

export interface PurchaseOrderRow {
  id: string
  poNumber: string
  organizationId: string | null
  supplierId: string
  branchId: string | null
  warehouseId: string
  date: string
  remarks: string
  status: string
  purchaseOrderInvoiceStatus: boolean
  convertedToSalesOrder: boolean
  salesOrder: PurchaseOrderSalesOrder | null
  mode: string
  lines: PurchaseOrderItem[]
}

export interface PurchaseOrderCreateDTO {
  id?: string
  poNumber: string
  organizationId?: string | null
  supplierId: string
  branchId?: string
  warehouseId?: string
  date?: string
  remarks?: string
  status?: string
  purchaseOrderInvoiceStatus?: boolean
  mode?: string
  lines?: PurchaseOrderItem[]
}

export type PurchaseOrderUpdateDTO = Partial<PurchaseOrderCreateDTO>
