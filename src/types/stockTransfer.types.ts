export interface StockTransfer {
  id: string
  orgId?: string
  businessUnitId?: string
  productId?: string
  productName?: string
  uom?: string
  fromWarehouseId?: string
  fromWarehouseName?: string
  toWarehouseId?: string
  toWarehouseName?: string
  quantity?: number
  unitCost?: number
  totalCost?: number
  status?: string
  remarks?: string
  transferNo?: string
  transferDate?: string
  departureDate?: string
  createdAt?: string
  updatedAt?: string
  sourceTransferId?: string
  sourceTransferNo?: string
  transfer_no?: string
  from_warehouse_id?: string
}

export type CreateStockTransferRequest = Omit<
  StockTransfer,
  'id' | 'createdAt' | 'updatedAt'
>

export type UpdateStockTransferRequest = Partial<CreateStockTransferRequest>
