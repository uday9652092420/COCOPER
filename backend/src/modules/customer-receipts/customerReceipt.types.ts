export type CustomerReceiptInvoiceMode = 'Invoice by Invoice' | 'Cumulative' | 'Advance';
export type CustomerReceiptPaymentMode = 'Cash' | 'UPI';

export interface CustomerReceipt {
  id: string;
  receipt_no: string;
  customer_id: string;
  customer_name?: string | null;
  receipt_date: string;
  invoice_mode: CustomerReceiptInvoiceMode;
  invoice_no?: string | null;
  amount: number;
  payment_mode: CustomerReceiptPaymentMode;
  bank_account_id?: string | null;
  journal_id?: string | null;
  voucher_posted?: boolean;
  remarks?: string | null;
  approved?: boolean;
  attachment_names?: string | null;
  attachment_files?: string | null;
  organization_id?: string | null;
  created_at?: string;
}

export interface CreateCustomerReceiptInput {
  receipt_no: string;
  customer_id: string;
  receipt_date: string;
  invoice_mode?: CustomerReceiptInvoiceMode;
  invoice_no?: string | null;
  amount: number;
  payment_mode?: CustomerReceiptPaymentMode;
  bank_account_id?: string | null;
  remarks?: string | null;
  approved?: boolean;
  attachment_names?: string | null;
  attachment_files?: string | null;
  organization_id?: string | null;
}

export interface UpdateCustomerReceiptInput extends CreateCustomerReceiptInput {}

export interface SupplierReceipt {
  id: string;
  receipt_no: string;
  supplier_id: string;
  supplier_name?: string | null;
  receipt_date: string;
  invoice_mode: CustomerReceiptInvoiceMode;
  invoice_no?: string | null;
  amount: number;
  payment_mode: CustomerReceiptPaymentMode;
  bank_account_id?: string | null;
  journal_id?: string | null;
  remarks?: string | null;
  approved?: boolean;
  attachment_names?: string | null;
  attachment_files?: string | null;
  organization_id: string;
  created_at?: string;
}

export interface SupplierReceiptInput {
  receipt_no: string;
  supplier_id: string;
  receipt_date: string;
  invoice_mode?: CustomerReceiptInvoiceMode;
  invoice_no?: string | null;
  amount: number;
  payment_mode?: CustomerReceiptPaymentMode;
  bank_account_id?: string | null;
  remarks?: string | null;
  attachment_names?: string | null;
  attachment_files?: string | null;
}
