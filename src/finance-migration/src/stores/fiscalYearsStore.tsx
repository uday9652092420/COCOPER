/**
 * File: src/stores/fiscalYearsStore.ts
 * Purpose: Zustand store to manage Fiscal Years and their Periods persisted to localStorage.
 *
 * Extended: Each FiscalYear can be optionally scoped to a Business Unit (businessUnitId / businessUnitName).
 */

//import * as zustand from 'zustand'
import { create } from 'zustand';


/**
 * Resolve create export from zustand to handle bundler differences.
 */
//const createStore = (zustand as any).create ?? (zustand as any).default ?? (zustand as any)

/**
 * Period - single accounting period inside a fiscal year.
 */
export interface Period {
  /** Unique id */
  id: string
  /** Display name (e.g. "Jan 2025") */
  name: string
  /** Period start date (ISO yyyy-mm-dd) */
  startDate: string
  /** Period end date (ISO yyyy-mm-dd) */
  endDate: string
  /** Whether period is locked (no posting allowed) */
  locked: boolean
}

/**
 * FiscalYear - contains meta and an ordered list of periods.
 * Each fiscal year can optionally be associated with a Business Unit.
 */
export interface FiscalYear {
  /** Unique id */
  id: string
  /** Name (e.g. "FY 2025") */
  name: string
  /** Start date (ISO) */
  startDate: string
  /** End date (ISO) */
  endDate: string
  /** Array of periods */
  periods: Period[]
  /** Optional Business Unit scope id (empty => applies to all BUs) */
  businessUnitId?: string | null
  /** Optional cached Business Unit name for display */
  businessUnitName?: string | null
  /** Whether fiscal year is closed (locked from changes) */
  is_closed?: boolean
  /** Created timestamp */
  createdAt: string
}

/**
 * FiscalYearsState - store interface with CRUD actions.
 */
interface FiscalYearsState {
  fiscalYears: FiscalYear[]
  addFiscalYear: (fy: Omit<FiscalYear, 'id' | 'createdAt' | 'periods'> & { periods?: Period[] }) => FiscalYear
  updateFiscalYear: (id: string, patch: Partial<FiscalYear>) => FiscalYear | undefined
  deleteFiscalYear: (id: string) => boolean
  setFiscalYears: (fiscalYears: FiscalYear[]) => void
  addPeriod: (fiscalYearId: string, period: Omit<Period, 'id'>) => Period | undefined
  updatePeriod: (fiscalYearId: string, periodId: string, patch: Partial<Period>) => Period | undefined
  toggleLockPeriod: (fiscalYearId: string, periodId: string, locked?: boolean) => Period | undefined
  loadFromStorage: () => void
  reset: () => void
}

const STORAGE_KEY = 'fiscal_years_v1'

/**
 * useFiscalYearsStore - zustand store managing fiscal years & periods.
 */
export const useFiscalYearsStore = create<FiscalYearsState>((set, get) => ({
  fiscalYears: [],

  /**
   * addFiscalYear - create and persist a new fiscal year
   */
  addFiscalYear: (fy) => {
    const id = `fy_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    const createdAt = new Date().toISOString()
    const newFy: FiscalYear = {
      id,
      createdAt,
      name: fy.name,
      startDate: fy.startDate,
      endDate: fy.endDate,
      periods: fy.periods ?? [],
      businessUnitId: fy.businessUnitId ?? null,
      businessUnitName: fy.businessUnitName ?? null,
      is_closed: (fy as any).is_closed ?? false
    }
    const next = [...get().fiscalYears, newFy]
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {}
    set({ fiscalYears: next })
    return newFy
  },

  /**
   * updateFiscalYear - update fiscal year meta (not periods)
   */
  updateFiscalYear: (id, patch) => {
    const list = get().fiscalYears
    const idx = list.findIndex((x) => x.id === id)
    if (idx === -1) return undefined
    const merged = { ...list[idx], ...patch }
    const next = [...list]
    next[idx] = merged
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {}
    set({ fiscalYears: next })
    return merged
  },

  /**
   * deleteFiscalYear - remove a fiscal year
   */
  deleteFiscalYear: (id) => {
    const list = get().fiscalYears
    const next = list.filter((x) => x.id !== id)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {}
    set({ fiscalYears: next })
    return true
  },

  /**
   * setFiscalYears - replace all fiscal years (used for loading from database)
   */
  setFiscalYears: (fiscalYears) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fiscalYears))
    } catch {}
    set({ fiscalYears })
  },

  /**
   * addPeriod - append a period to a fiscal year
   */
  addPeriod: (fiscalYearId, period) => {
    const list = get().fiscalYears
    const idx = list.findIndex((x) => x.id === fiscalYearId)
    if (idx === -1) return undefined
    const pId = `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
    const newPeriod: Period = { id: pId, locked: !!period.locked, name: period.name, startDate: period.startDate, endDate: period.endDate }
    const next = [...list]
    next[idx] = { ...next[idx], periods: [...next[idx].periods, newPeriod] }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {}
    set({ fiscalYears: next })
    return newPeriod
  },

  /**
   * updatePeriod - patch a period inside a fiscal year
   */
  updatePeriod: (fiscalYearId, periodId, patch) => {
    const list = get().fiscalYears
    const fyIdx = list.findIndex((x) => x.id === fiscalYearId)
    if (fyIdx === -1) return undefined
    const periods = list[fyIdx].periods.map((p) => (p.id === periodId ? { ...p, ...patch } : p))
    const next = [...list]
    next[fyIdx] = { ...next[fyIdx], periods }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {}
    set({ fiscalYears: next })
    return periods.find((p) => p.id === periodId)
  },

  /**
   * toggleLockPeriod - set locked state for a period
   */
  toggleLockPeriod: (fiscalYearId, periodId, locked = undefined) => {
    const list = get().fiscalYears
    const fyIdx = list.findIndex((x) => x.id === fiscalYearId)
    if (fyIdx === -1) return undefined
    const periods = list[fyIdx].periods.map((p) =>
      p.id === periodId ? { ...p, locked: typeof locked === 'boolean' ? locked : !p.locked } : p
    )
    const next = [...list]
    next[fyIdx] = { ...next[fyIdx], periods }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {}
    set({ fiscalYears: next })
    return periods.find((p) => p.id === periodId)
  },

  /**
   * loadFromStorage - load persisted fiscal years
   */
  loadFromStorage: () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (!raw) return
      const parsed = JSON.parse(raw) as FiscalYear[]
      set({ fiscalYears: parsed })
    } catch {
      // ignore parse errors
    }
  },

  /**
   * reset - clear store and storage (dev helper)
   */
  reset: () => {
    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch {}
    set({ fiscalYears: [] })
  }
}))