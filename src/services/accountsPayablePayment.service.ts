import { API } from '../config/api'
import { getOrgHeader } from '../utils/apiHeaders'

export interface APPaymentSupplier {
  id: string
  code: string
  name: string
  contactNo: string
}

export interface APPaymentBranch {
  id: string
  code: string | null
  name: string
}

export interface APPaymentCurrency {
  id: string
  code: string
  name: string
  symbol: string
  decimalPlaces: number
}

export interface APPaymentBankAccount {
  id: string
  name: string
  accountType: string
  currencyId: string
  currencyCode: string
}

export interface APPaymentLookups {
  suppliers: APPaymentSupplier[]
  branches: APPaymentBranch[]
  currencies: APPaymentCurrency[]
  bankAccounts: APPaymentBankAccount[]
  baseCurrencyId: string | null
}

export interface APPaymentInvoice {
  id: string
  invoiceNumber: string
  date: string
  invoiceAmount: string
  outstanding: string
}

export interface APPaymentAllocation {
  invoiceId: string
  invoiceNumber: string
  amount: string
}

export interface APPayment {
  id: string
  paymentNumber: string
  supplierId: string
  supplierName: string
  branchId: string | null
  branchName: string | null
  date: string
  supplierContactNo: string
  paymentMode: string
  currencyId: string
  currencyCode: string
  currencySymbol: string
  amount: string
  advanceAmount: string
  allocatedAmount: string
  isAdvance: boolean
  bankAccountId: string | null
  bankAccountName: string | null
  referenceNumber: string
  notes: string
  status: string
  allocations: APPaymentAllocation[]
}

export interface APPaymentPayload {
  paymentNumber: string
  supplierId: string
  branchId: string | null
  date: string
  supplierContactNo: string
  paymentMode: string
  currencyId: string
  amount: string
  isAdvance: boolean
  bankAccountId: string | null
  referenceNumber: string
  notes: string
  allocations: Array<{ invoiceId: string; amount: string }>
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API}/accounts-payable/payments${path}`, {
    ...init,
    headers: { ...getOrgHeader(), ...(init?.headers ?? {}) },
  })
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(result.message ?? 'Accounts Payable Payments request failed.')
  return result.data as T
}

export const getAPPayments = () => request<APPayment[]>('')
export const getAPPaymentLookups = () => request<APPaymentLookups>('/lookups')
export const getAPPaymentNextNumber = () => request<string>('/next-number')
export const getAPPaymentInvoices = (supplierId: string) =>
  request<APPaymentInvoice[]>(`/invoices?supplierId=${encodeURIComponent(supplierId)}`)
export const createAPPayment = (payload: APPaymentPayload) =>
  request<APPayment>('', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
