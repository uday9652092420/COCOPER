/**
 * File: backend/src/ar/payments-received/dto/create-payment-received.dto.ts
 * Purpose: DTO for creating a Payment Received (Accounts Receivable).
 */

/**
 * CreatePaymentReceivedDto
 * Purpose: Payload shape to create a payments-received record.
 */
export interface CreatePaymentReceivedDto {
  paymentNo?: string
  date?: string
  customerId?: string
  customerName: string
  invoiceId?: string
  method?: string
  reference?: string
  currency?: string
  amount?: number
  allocations?: any[] // [{ invoiceId, amount }]
  notes?: string
  status?: string
}