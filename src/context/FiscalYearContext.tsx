import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { apiFetch } from '../services/api'
import { useAuthStore } from '../store/authStore'
import {
  applyTransactionListFiscalFilter,
  type FiscalYearDateRange,
} from '../finance-migration/src/utils/fiscalYearDateFilter'

export interface FiscalYear {
  id: string
  name: string
  startDate: string
  endDate: string
  periods: Array<{ id: string; name: string; startDate: string; endDate: string; locked: boolean }>
  businessUnitId: string
  is_closed: boolean
  createdAt: string
}

interface FiscalYearContextValue {
  fiscalYears: FiscalYear[]
  selectedFiscalYear: FiscalYear | null
  selectedFiscalYearId: string | null
  fiscalDateRange: FiscalYearDateRange | null
  excludeClosedDateRanges: FiscalYearDateRange[]
  loading: boolean
  error: Error | null
  setSelectedFiscalYearId: (id: string | null) => void
  refreshFiscalYears: () => Promise<void>
  formatFiscalYearLabel: (year: FiscalYear) => string
  applyListFilter: <T,>(rows: T[], getDate: (row: T) => unknown) => T[]
}

const FiscalYearContext = createContext<FiscalYearContextValue | null>(null)

function normalizeFiscalYear(value: Record<string, unknown>, organizationId: string): FiscalYear {
  const startDate = String(value.startDate ?? value.start_date ?? '')
  const endDate = String(value.endDate ?? value.end_date ?? '')
  const id = String(value.id ?? value.fiscalYearId ?? value.fiscal_year_id ?? value.fiscalYear ?? '')
  const name = String(value.name ?? value.fiscalYear ?? value.year_label ?? id)

  if (!id || !startDate || !endDate) {
    throw new Error('Finance API returned a fiscal year without its id or date range.')
  }

  return {
    id,
    name,
    startDate,
    endDate,
    periods: Array.isArray(value.periods)
      ? value.periods.map((period) => {
          const item = period as Record<string, unknown>
          return {
            id: String(item.id ?? item.periodNumber ?? ''),
            name: String(item.name ?? item.periodName ?? ''),
            startDate: String(item.startDate ?? item.start_date ?? ''),
            endDate: String(item.endDate ?? item.end_date ?? ''),
            locked: String(item.status ?? '').toLowerCase() === 'closed' || item.locked === true,
          }
        })
      : [],
    businessUnitId: organizationId,
    is_closed: Boolean(value.is_closed ?? value.isClosed ?? String(value.status ?? '').toLowerCase() === 'closed'),
    createdAt: String(value.createdAt ?? value.created_at ?? ''),
  }
}

export function FiscalYearProvider({ children }: { children: ReactNode }) {
  const user = useAuthStore((state) => state.user)
  const selectedOrganizationId = useAuthStore((state) => state.selectedOrganizationId)
  const organizationId = selectedOrganizationId ?? user?.organizationId ?? null
  const [fiscalYears, setFiscalYears] = useState<FiscalYear[]>([])
  const [selectedFiscalYearId, setSelectedFiscalYearIdState] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<Error | null>(null)

  const setSelectedFiscalYearId = useCallback((id: string | null) => {
    setSelectedFiscalYearIdState(id)
    if (organizationId && id) {
      localStorage.setItem(`cocoper_finance_fiscal_year:${organizationId}`, id)
    }
  }, [organizationId])

  const refreshFiscalYears = useCallback(async () => {
    if (!organizationId) {
      setFiscalYears([])
      setSelectedFiscalYearIdState(null)
      return
    }

    setLoading(true)
    setError(null)
    try {
      const response = await apiFetch<{ data?: unknown } | unknown[]>('/finance/fiscal-years')
      const rows = Array.isArray(response)
        ? response
        : typeof response === 'object' && response !== null && Array.isArray(response.data)
          ? response.data
          : null
      if (!rows) throw new Error('Finance API returned an invalid fiscal-year response.')
      const normalized = rows.map((row) => normalizeFiscalYear(row as Record<string, unknown>, organizationId))
      setFiscalYears(normalized)
      const storedId = localStorage.getItem(`cocoper_finance_fiscal_year:${organizationId}`)
      const currentDate = new Date().toISOString().slice(0, 10)
      const activeYear = normalized.find((year) => year.startDate.slice(0, 10) <= currentDate && currentDate <= year.endDate.slice(0, 10))
      setSelectedFiscalYearIdState(
        (storedId && normalized.some((year) => year.id === storedId) ? storedId : activeYear?.id) ??
        normalized[0]?.id ??
        null,
      )
    } catch (cause) {
      const refreshError = cause instanceof Error ? cause : new Error(String(cause))
      setError(refreshError)
      console.error('[FiscalYearContext] Failed to load organization fiscal years.', refreshError)
    } finally {
      setLoading(false)
    }
  }, [organizationId])

  useEffect(() => {
    void refreshFiscalYears()
  }, [refreshFiscalYears])

  const selectedFiscalYear = fiscalYears.find((year) => year.id === selectedFiscalYearId) ?? null
  const fiscalDateRange = selectedFiscalYear
    ? {
        dateFrom: selectedFiscalYear.startDate.slice(0, 10),
        dateTo: selectedFiscalYear.endDate.slice(0, 10),
      }
    : null
  const excludeClosedDateRanges = useMemo(
    () => fiscalYears
      .filter((year) => year.is_closed && year.startDate && year.endDate)
      .map((year) => ({ dateFrom: year.startDate.slice(0, 10), dateTo: year.endDate.slice(0, 10) })),
    [fiscalYears],
  )

  const applyListFilter = useCallback(
    <T,>(rows: T[], getDate: (row: T) => unknown) =>
      applyTransactionListFiscalFilter(
        rows,
        fiscalDateRange,
        excludeClosedDateRanges,
        getDate,
        selectedFiscalYear?.is_closed,
      ),
    [excludeClosedDateRanges, fiscalDateRange, selectedFiscalYear?.is_closed],
  )

  const value = useMemo<FiscalYearContextValue>(() => ({
    fiscalYears,
    selectedFiscalYear,
    selectedFiscalYearId,
    fiscalDateRange,
    excludeClosedDateRanges,
    loading,
    error,
    setSelectedFiscalYearId,
    refreshFiscalYears,
    formatFiscalYearLabel: (year) => year.name,
    applyListFilter,
  }), [
    applyListFilter,
    error,
    excludeClosedDateRanges,
    fiscalDateRange,
    fiscalYears,
    loading,
    refreshFiscalYears,
    selectedFiscalYear,
    selectedFiscalYearId,
    setSelectedFiscalYearId,
  ])

  return <FiscalYearContext.Provider value={value}>{children}</FiscalYearContext.Provider>
}

export function useFiscalYear(): FiscalYearContextValue {
  const context = useContext(FiscalYearContext)
  if (!context) throw new Error('useFiscalYear must be used within FiscalYearProvider.')
  return context
}
