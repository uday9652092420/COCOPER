/**
 * File: src/stores/chartOfAccountsStore.ts
 * Purpose: Zustand store to manage Chart of Accounts per Business Unit persisted to sessionStorage.
 */

//import * as zustand from 'zustand'
import { create } from 'zustand'
import { getChartOfAccounts } from '../services/chartOfAccountsApi'



/**
 * Resolve create export from zustand module to handle bundler differences.
 */
//const createStore: <T>(fn: (set: any, get: any) => T) => T =
  //(zustand as any).create ?? (zustand as any).default ?? (zustand as any)

/**
 * AccountType - union of supported top-level account types.
 */
export type AccountType = 'Assets' | 'Liabilities' | 'Equity' | 'Income' | 'Expenses' | 'Other Accounts'

/**
 * ChartAccount - describes a chart of account record.
 */
export interface ChartAccount {
  id: string
  orgId?: string  // Organization ID - used to set localStorage for API calls
  businessUnitId: string
  businessUnitName: string
  /** Account Type (Assets, Liabilities ...) */
  type: AccountType
  /** Sub account type or subtype label */
  subType?: string
  /** Parent account ID for hierarchical structure */
  parentAccountId?: string
  /** Numeric portion of the account code (e.g. 1001) */
  number: number
  /** Full code including prefix (e.g. AS1001) */
  code: string
  name: string
  nameAr?: string
  description?: string
  createdAt: string
  /** Whether account was cloned from template (true = cannot delete) */
  isClonedFromTemplate?: boolean
  /** Whether account is a group (has children, cannot post transactions directly) */
  isGroup?: boolean
  /** Whether account is active (inactive accounts sort last in grid) */
  isActive?: boolean
}

/**
 * ChartAccountsState - store shape & actions.
 */
interface ChartAccountsState {
  accounts: ChartAccount[]
  loading: boolean
  error: string | null
  addAccount: (a: Omit<ChartAccount, 'id' | 'createdAt' | 'code'>) => ChartAccount | undefined
  updateAccount: (id: string, patch: Partial<ChartAccount>) => ChartAccount | undefined
  deleteAccount: (id: string) => void
  loadFromSession: () => void
  fetchAccounts: (businessUnitId?: string) => Promise<void>
  generateDefaultAccounts: (buId: string, buName: string) => void
  reset: () => void
}

const sessionKey = 'dev:chartOfAccounts'

/**
 * map of account type to prefix and numeric range.
 */
export const ACCOUNT_RANGES: Record<
  AccountType,
  { prefix: string; start: number; end: number }
> = {
  Assets: { prefix: 'AS', start: 1000, end: 2999 },
  Liabilities: { prefix: 'LB', start: 3000, end: 4999 },
  Equity: { prefix: 'EQ', start: 5000, end: 5999 },
  Income: { prefix: 'IN', start: 6000, end: 6999 },
  Expenses: { prefix: 'EX', start: 7000, end: 8999 },
  'Other Accounts': { prefix: 'OA', start: 9000, end: 9999 }
}



/**
 * useChartOfAccountsStore - zustand hook for chart accounts.
 */
export const useChartOfAccountsStore = create<ChartAccountsState>((set, get) => ({
  accounts: [],
  loading: false,
  error: null,


  
  generateDefaultAccounts: () => {
  const defaults: ChartAccount[] = [
    {
      id: `ca_${Date.now()}_1000`,
      businessUnitId: '',         
      businessUnitName: '', 
      createdAt: new Date().toISOString(),
      type: 'Assets',
      number: 1000,
      code: 'A1000',
      name: 'Cash'
    },
    {
      id: `ca_${Date.now()}_2000`,
      businessUnitId: '',          // ❌ missing
      businessUnitName: '', 
      createdAt: new Date().toISOString(),
      type: 'Liabilities',
      number: 2000,
      code: 'L2000',
      name: 'Accounts Payable'
    }
  ]

  set({ accounts: defaults })

  try {
    sessionStorage.setItem(sessionKey, JSON.stringify(defaults))
  } catch {}
},


  addAccount: (a) => {
    // validate range
    const range = ACCOUNT_RANGES[a.type]
    if (!range) return undefined
    if (typeof a.number !== 'number' || a.number < range.start || a.number > range.end) {
      // invalid number; caller should validate further
      return undefined
    }
    const id = `ca_${Date.now()}`
    const code = `${range.prefix}${a.number}`
    const createdAt = new Date().toISOString()
    const newAcc: ChartAccount = { id, createdAt, code, ...a } as ChartAccount
    const newList = [...get().accounts, newAcc]
    set({ accounts: newList })
    try {
      sessionStorage.setItem(sessionKey, JSON.stringify(newList))
    } catch {}
    return newAcc
  },

  updateAccount: (id, patch) => {
    const list = get().accounts
    const idx = list.findIndex((x) => x.id === id)
    if (idx === -1) return undefined
    const existing = list[idx]
    const merged = { ...existing, ...patch }
    // if type or number changed, recompute code and validate
    const range = ACCOUNT_RANGES[merged.type]
    if (!range) return undefined
    if (typeof merged.number !== 'number' || merged.number < range.start || merged.number > range.end) {
      return undefined
    }
    merged.code = `${range.prefix}${merged.number}`
    const next = [...list]
    next[idx] = merged
    set({ accounts: next })
    try {
      sessionStorage.setItem(sessionKey, JSON.stringify(next))
    } catch {}
    return merged
  },

  deleteAccount: (id) => {
    const next = get().accounts.filter((x) => x.id !== id)
    set({ accounts: next })
    try {
      sessionStorage.setItem(sessionKey, JSON.stringify(next))
    } catch {}
  },

  fetchAccounts: async (businessUnitId?: string) => {
    set({ loading: true, error: null })
    try {
      const data = await getChartOfAccounts(businessUnitId)
      if (data) {
        // First pass: Map API response to ChartAccount interface
        const accounts: ChartAccount[] = data.map((acc: any) => ({
          id: acc.id || `acc_${acc.code}`,
          orgId: acc.orgId,  // Preserve org ID from API response
          businessUnitId: acc.businessUnitId || businessUnitId || '',
          businessUnitName: acc.businessUnitName || '',
          type: acc.accountType as AccountType || 'Other Accounts',
          subType: acc.subType || acc.sub_account_type,  // Support both field names
          parentAccountId: acc.parentId || acc.parent_id,  // Support both field names
          number: parseInt(acc.code?.replace(/[^0-9]/g, '') || '0'),
          code: acc.code,
          name: acc.nameEn || acc.name,
          nameAr: acc.nameAr,
          description: acc.description,
          createdAt: acc.createdAt || new Date().toISOString(),
          isClonedFromTemplate: acc.isClonedFromTemplate === true,
          isGroup: acc.isGroup ?? (acc.subType === 'Group' || acc.subType === 'Sub Group'),
          isActive: (acc.isActive ?? acc.is_active ?? true) !== false
        }))
        
        // Second pass: Derive subType from hierarchy if not provided
        const accountsWithDerivedTypes = accounts.map(account => {
          // If subType is already provided, use it
          if (account.subType && account.subType.trim()) {
            return account
          }
          
          // Derive subType from is_group flag OR from hierarchy structure
          let derivedSubType = 'Account'  // Default
          
          // Method 1: Use is_group flag if available
          if (account.isGroup) {
            const hasParent = !!account.parentAccountId
            derivedSubType = hasParent ? 'Sub Group' : 'Group'
          } else {
            // Method 2: Derive from hierarchy structure (fallback)
            const hasParent = !!account.parentAccountId
            const hasChildren = accounts.some(a => a.parentAccountId === account.id)
            
            if (!hasParent) {
              derivedSubType = 'Group'  // Root level
            } else if (hasParent && hasChildren) {
              derivedSubType = 'Sub Group'  // Has parent but also has children
            }
          }
          
          return { ...account, subType: derivedSubType }
        })
        
        set({ accounts: accountsWithDerivedTypes, loading: false })
      } else {
        set({ accounts: [], error: 'Failed to fetch accounts', loading: false })
      }
    } catch (err: any) {
      console.error('Failed to fetch chart of accounts:', err)
      set({ error: err.message || 'Failed to fetch accounts', loading: false })
    }
  },

  loadFromSession: () => {
    try {
      const raw = sessionStorage.getItem(sessionKey)
      if (raw) {
        const parsed = JSON.parse(raw) as ChartAccount[]
        set({ accounts: parsed })
      }
    } catch {
      // ignore
    }
  },

  reset: () => {
    set({ accounts: [] })
    try {
      sessionStorage.removeItem(sessionKey)
    } catch {}
  }
}))