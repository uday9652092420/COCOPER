/**
 * Fiscal year scope for transaction list screens (excludes closed-period rows when open FY is selected).
 */

import { useCallback, useMemo } from 'react'
import { useFiscalYear } from '@/context/FiscalYearContext'
import {
  applyTransactionListFiscalFilter,
  type FiscalYearDateRange,
} from '@/utils/fiscalYearDateFilter'

export function useFiscalYearListScope() {
  const { fiscalDateRange, selectedFiscalYear, fiscalYears, selectedFiscalYearId } = useFiscalYear()

  const excludeClosedDateRanges = useMemo((): FiscalYearDateRange[] => {
    if (selectedFiscalYear?.is_closed) return []
    return fiscalYears
      .filter((fy) => fy.is_closed && fy.startDate && fy.endDate)
      .map((fy) => ({
        dateFrom: fy.startDate.slice(0, 10),
        dateTo: fy.endDate.slice(0, 10),
      }))
  }, [fiscalYears, selectedFiscalYear?.is_closed])

  const applyListFilter = useCallback(
    <T,>(rows: T[], getDate: (row: T) => unknown): T[] =>
      applyTransactionListFiscalFilter(
        rows,
        fiscalDateRange,
        excludeClosedDateRanges,
        getDate,
        selectedFiscalYear?.is_closed,
      ),
    [fiscalDateRange, excludeClosedDateRanges, selectedFiscalYear?.is_closed],
  )

  return {
    fiscalDateRange,
    excludeClosedDateRanges,
    selectedFiscalYearId,
    selectedIsClosed: Boolean(selectedFiscalYear?.is_closed),
    applyListFilter,
  }
}
