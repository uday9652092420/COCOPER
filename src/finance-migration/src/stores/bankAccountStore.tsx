
import { create } from 'zustand'

/**
 * BankAccount - Represents a financial account (Bank, Cash, Credit Card).
 */
export interface BankAccount {
  id: string
  name: string
  accountNumber: string
  bankName: string
  type: 'Bank' | 'Cash' | 'Credit Card'
  currency: string
  balance: number
  status: 'Active' | 'Inactive'
  businessUnitId?: string
  businessUnitName?: string
  currencyId?: string
  ledgerAccountId?: string
  chartName?: string
  chartCode?: string
}

interface BankAccountState {
  accounts: BankAccount[]
  addAccount: (account: Omit<BankAccount, 'id' | 'balance'>) => void
  updateAccount: (id: string, account: Partial<BankAccount>) => void
  deleteAccount: (id: string) => void
}

/**
 * useBankAccountStore - Zustand store for managing liquidity accounts.
 */
export const useBankAccountStore = create<BankAccountState>((set) => ({
  accounts: [
    { id: '1', name: 'Main Operations - Chase', accountNumber: '**** 4422', bankName: 'JP Morgan Chase', type: 'Bank', currency: 'INR', balance: 45200.50, status: 'Active', businessUnitId: 'bu1', businessUnitName: 'Operations' },
    { id: '2', name: 'Petty Cash Office', accountNumber: '-', bankName: 'N/A', type: 'Cash', currency: 'INR', balance: 1250.00, status: 'Active', businessUnitId: 'bu2', businessUnitName: 'Admin' },
    { id: '3', name: 'Corporate Amex', accountNumber: '**** 9001', bankName: 'American Express', type: 'Credit Card', currency: 'INR', balance: -5400.25, status: 'Active', businessUnitId: 'bu1', businessUnitName: 'Operations' },
  ],
  addAccount: (acc) => set((state) => ({
    accounts: [...state.accounts, { ...acc, id: Math.random().toString(36).substr(2, 9), balance: 0 }]
  })),
  updateAccount: (id, updates) => set((state) => ({
    accounts: state.accounts.map(a => a.id === id ? { ...a, ...updates } : a)
  })),
  deleteAccount: (id) => set((state) => ({
    accounts: state.accounts.filter(a => a.id !== id)
  }))
}))
