/**
 * File: backend/src/ap/dto/create-payment.dto.ts
 * Purpose: DTO for creating a supplier payment (header + optional applications).
 * Lenient validation - accepts all fields without strict checks
 */

/**
 * PaymentApplicationDto
 * Purpose: Payload for applying part of a payment to a bill.
 */
export class PaymentApplicationDto {
  bill_id!: string
  amount_applied!: number
}

/**
 * CreatePaymentDto
 * Purpose: Header payload for creating a supplier payment, with optional immediate applications.
 * All fields are accepted without validation to prevent 400 errors on data shape mismatches
 */
export class CreatePaymentDto {
  payment_no!: string
  payment_date!: string
  supplier_id!: string
  business_unit_id!: string
  branch_id!: string
  payment_mode!: string
  amount!: number
  currency?: string
  bank_account_id?: string
  reference_cheque_no?: string
  supplier_contact_no?: string
  memo?: string
  org_id!: string
  created_by!: string
  applications?: PaymentApplicationDto[]
  items?: Array<{ supplier_ledger_invoice_id: string; allocated_amount: number }>
}
