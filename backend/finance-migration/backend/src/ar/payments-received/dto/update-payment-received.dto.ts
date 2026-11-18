/**
 * File: backend/src/ar/payments-received/dto/update-payment-received.dto.ts
 * Purpose: DTO for updating a Payment Received (Accounts Receivable).
 */

/**
 * UpdatePaymentReceivedDto
 * Purpose: Partial payload to update a payments-received record.
 */
export interface UpdatePaymentReceivedDto {
  paymentNo?: string
  date?: string
  customerId?: string
  customerName?: string
  invoiceId?: string
  method?: string
  reference?: string
  currency?: string
  amount?: number
  allocations?: any[]
  notes?: string
  status?: string
}