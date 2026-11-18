
/**
 * File: src/stores/paymentsStore.ts
 * Purpose: Manage vendor payment state and actions.
 */

import { create } from 'zustand'

export interface Payment {
  id: string
  businessUnitId?: string
  branchId?: string
  supplierId?: number
  supplierName: string
  paymentNo?: string
  date: string
  paymentMode: 'Bank Transfer' | 'Cheque' | 'Cash'
  supplierContactNo?: string
  currency: string
  amount: number
  accountName: string
  accountId?: string
  reference: string
  chequeDate?: string
  status: 'Draft' | 'Completed' | 'Posted' | 'Cleared' | 'Void'
  memo?: string
  isAdvancePayment?: boolean
  remainingBalance?: number
  originalAdvanceId?: string
}

interface PaymentsState {
  payments: Payment[]
  setPayments: (payments: Payment[]) => void
  addPayment: (payment: Omit<Payment, 'id' | 'status'>) => void
  updatePayment: (id: string, payment: Partial<Omit<Payment, 'id'>>) => void
  removePayment: (id: string) => void
}

export const usePaymentsStore = create<PaymentsState>((set) => ({
  payments: [
    {
      id: 'PAY-2023-001',
      businessUnitId: 'BU-001',
      branchId: 'BR-001',
      supplierId: 1,
      paymentNo: 'PAY-2023-001',
      date: '2023-12-20',
      paymentMode: 'Bank Transfer',
      supplierName: 'Global Tech Solutions LLC',
      supplierContactNo: '+971-XXX-XXXX',
      currency: 'INR',
      amount: 5000,
      accountName: 'Emirates NBD - Main Account',
      reference: 'FT992831',
      status: 'Cleared',
      memo: 'Payment for INV-1002'
    }
  ],
  setPayments: (payments) => set(() => ({ payments })),
  addPayment: (paymentData) => set((state) => ({
    payments: [
      {
        ...paymentData,
        id: `PAY-${new Date().getFullYear()}-${Math.floor(Math.random() * 1000).toString().padStart(3, '0')}`,
        status: 'Cleared'
      },
      ...state.payments
    ]
  })),
  updatePayment: (id, paymentData) => set((state) => ({
    payments: state.payments.map((p) => (p.id === id ? { ...p, ...paymentData } : p))
  })),
  removePayment: (id) => set((state) => ({
    payments: state.payments.filter((p) => p.id !== id)
  }))
}))
