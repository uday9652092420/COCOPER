/**
 * Helpers for scoping transaction lists to the header-selected fiscal year.
 */

export type FiscalYearDateRange = {
  dateFrom: string
  dateTo: string
}

export type FiscalYearLike = {
  businessUnitId?: string | null
  startDate: string
  endDate: string
  is_closed?: boolean
}

export function getTodayYmd(): string {
  return new Date().toISOString().slice(0, 10)
}

export type FiscalYearBounds = {
  startDate: string
  endDate: string
}

/** Active fiscal year start/end for a business unit (calendar bounds). */
export function resolveActiveFiscalYearBoundsForBusinessUnit(
  fiscalYears: FiscalYearLike[],
  businessUnitId: string,
  today = getTodayYmd(),
  selectedFiscalYear?: FiscalYearLike | null,
): FiscalYearBounds | null {
  if (!businessUnitId) return null

  if (selectedFiscalYear?.startDate && selectedFiscalYear?.endDate) {
    const fyBu = selectedFiscalYear.businessUnitId
    if (!fyBu || String(fyBu) === String(businessUnitId)) {
      return {
        startDate: selectedFiscalYear.startDate.slice(0, 10),
        endDate: selectedFiscalYear.endDate.slice(0, 10),
      }
    }
  }

  const buFiscalYears = fiscalYears.filter(
    (fy) => String(fy.businessUnitId || '') === String(businessUnitId),
  )
  if (buFiscalYears.length === 0) return null

  const sorted = [...buFiscalYears].sort(
    (a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime(),
  )

  let active = sorted.find((fy) => {
    const start = fy.startDate.slice(0, 10)
    const end = fy.endDate.slice(0, 10)
    return start <= today && today <= end
  })
  if (!active) active = sorted[0]
  if (!active?.startDate || !active?.endDate) return null

  return {
    startDate: active.startDate.slice(0, 10),
    endDate: active.endDate.slice(0, 10),
  }
}

/**
 * Default report date range for a business unit:
 * - From: active fiscal year start (today in range, else latest by start date)
 * - To: today when today <= FY end, otherwise FY end
 */
export function resolveDefaultFiscalDateRangeForBusinessUnit(
  fiscalYears: FiscalYearLike[],
  businessUnitId: string,
  today = getTodayYmd(),
  selectedFiscalYear?: FiscalYearLike | null,
): FiscalYearDateRange | null {
  const bounds = resolveActiveFiscalYearBoundsForBusinessUnit(
    fiscalYears,
    businessUnitId,
    today,
    selectedFiscalYear,
  )
  if (!bounds) return null

  const dateTo = today <= bounds.endDate ? today : bounds.endDate
  return { dateFrom: bounds.startDate, dateTo }
}

/** Extract YYYY-MM-DD from ISO strings, Date objects, or dd-MM-yyyy display values. */
export function parseDocumentDateYmd(value: unknown): string | null {
  if (value == null || value === '') return null
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getFullYear()
    const m = String(value.getMonth() + 1).padStart(2, '0')
    const d = String(value.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }
  const s = String(value).trim()
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`
  const dmy = s.match(/^(\d{2})-(\d{2})-(\d{4})$/)
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`
  // Journal entry list API returns TO_CHAR(..., 'DD-MM-YY')
  const dmyShort = s.match(/^(\d{2})-(\d{2})-(\d{2})$/)
  if (dmyShort) {
    const yy = parseInt(dmyShort[3], 10)
    const year = yy >= 50 ? 1900 + yy : 2000 + yy
    return `${year}-${dmyShort[2]}-${dmyShort[1]}`
  }
  return null
}

export function isDateInFiscalYearRange(
  value: unknown,
  range: FiscalYearDateRange | null | undefined,
): boolean {
  if (!range?.dateFrom || !range?.dateTo) return true
  const ymd = parseDocumentDateYmd(value)
  if (!ymd) return false
  return ymd >= range.dateFrom && ymd <= range.dateTo
}

/** Client-side fallback when an API has no date params yet. */
export function filterListByFiscalYear<T>(
  rows: T[],
  range: FiscalYearDateRange | null | undefined,
  getDate: (row: T) => unknown,
): T[] {
  if (!range?.dateFrom || !range?.dateTo) return rows
  return rows.filter((row) => isDateInFiscalYearRange(getDate(row), range))
}

export function appendFiscalYearQueryParams(
  params: URLSearchParams,
  range?: FiscalYearDateRange | null,
  excludeClosedRanges?: FiscalYearDateRange[] | null,
): void {
  if (!range?.dateFrom || !range?.dateTo) return
  params.set('dateFrom', range.dateFrom)
  params.set('dateTo', range.dateTo)
  params.set('date_from', range.dateFrom)
  params.set('date_to', range.dateTo)
  if (excludeClosedRanges?.length) {
    params.set('exclude_closed_ranges', JSON.stringify(excludeClosedRanges))
  }
}

/** True when document date falls inside any closed fiscal year (used to hide closed-period rows on open year). */
export function isDateInAnyClosedPeriod(
  value: unknown,
  closedRanges: FiscalYearDateRange[],
): boolean {
  return closedRanges.some((range) => isDateInFiscalYearRange(value, range))
}

/**
 * Filter list for header fiscal year.
 * - Closed year selected: only that year's date range.
 * - Open year selected: within open range AND not inside any other closed year's range.
 */
export function applyTransactionListFiscalFilter<T>(
  rows: T[],
  selectedRange: FiscalYearDateRange | null | undefined,
  excludeClosedRanges: FiscalYearDateRange[],
  getDate: (row: T) => unknown,
  selectedIsClosed?: boolean,
): T[] {
  let result = filterListByFiscalYear(rows, selectedRange, getDate)
  if (!selectedIsClosed && excludeClosedRanges.length > 0) {
    result = result.filter((row) => !isDateInAnyClosedPeriod(getDate(row), excludeClosedRanges))
  }
  return result
}

export function parseExcludeClosedRangesFromQuery(
  raw: string | string[] | undefined,
): FiscalYearDateRange[] {
  if (!raw || Array.isArray(raw)) return []
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .map((r: { dateFrom?: string; dateTo?: string; date_from?: string; date_to?: string }) => ({
        dateFrom: String(r.dateFrom || r.date_from || '').slice(0, 10),
        dateTo: String(r.dateTo || r.date_to || '').slice(0, 10),
      }))
      .filter((r) => r.dateFrom && r.dateTo)
  } catch {
    return []
  }
}
