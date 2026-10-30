/**
 * @file salesOrder.types.ts
 * @description Type definitions for Sales Order module.
 */

export interface SalesOrderItem {
  id?: string
  itemId: string
  quantity: number
  discount: number
  piecesPercentage?: number
  pieces?: number
  baseCost?: number
  actualQuantity: number
  saleCost: number
  saleAmount: number
  amount: number
}

export interface SalesOrderRow {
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
  salesInvoiceStatus: boolean
  totalAmount: number
  approvedBy: string | null
  approvedAt: string | null
  updatedBy: string | null
  updatedAt: string | null
  purchaseTotalAmount: number | null
  profitLossAmount: number | null
  lines: SalesOrderItem[]
}

export interface SalesOrderCreateDTO {
  id?: string
  soNumber: string
  organizationId?: string | null
  customerId?: string
  date?: string
  remarks?: string
  sourcePOId?: string
  sourcePoId?: string
  poNumber?: string
  mode?: string
  status?: "Draft" | "Approved"
  salesInvoiceStatus?: boolean
  totalAmount?: number
  lines?: SalesOrderItem[]
}

export type SalesOrderUpdateDTO = Partial<SalesOrderCreateDTO>
