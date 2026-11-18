/**
 * SQL helpers for fiscal-year list filtering (exclude closed periods when viewing open year).
 */

export type FiscalYearDateRange = {
  dateFrom: string
  dateTo: string
}

export function parseExcludeClosedRanges(raw: unknown): FiscalYearDateRange[] {
  if (!raw || typeof raw !== 'string') return []
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .map((r: Record<string, string>) => ({
        dateFrom: String(r.dateFrom || r.date_from || '').slice(0, 10),
        dateTo: String(r.dateTo || r.date_to || '').slice(0, 10),
      }))
      .filter((r) => r.dateFrom && r.dateTo)
  } catch {
    return []
  }
}

export function appendExcludeClosedDateSql(
  dateColumnExpr: string,
  excludeRanges: FiscalYearDateRange[] | undefined,
  params: unknown[],
  startParamIndex: number,
): { sql: string; paramIndex: number } {
  let sql = ''
  let paramIndex = startParamIndex
  for (const range of excludeRanges || []) {
    if (!range.dateFrom || !range.dateTo) continue
    sql += ` AND NOT (${dateColumnExpr}::date >= $${paramIndex}::date AND ${dateColumnExpr}::date <= $${paramIndex + 1}::date)`
    params.push(range.dateFrom, range.dateTo)
    paramIndex += 2
  }
  return { sql, paramIndex }
}
