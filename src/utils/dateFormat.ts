export function parseDateToIso(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return [
      value.getFullYear(),
      String(value.getMonth() + 1).padStart(2, '0'),
      String(value.getDate()).padStart(2, '0'),
    ].join('-')
  }

  if (typeof value !== 'string') return ''
  const trimmed = value.trim()
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})(?:$|T|\s)/.exec(trimmed)
  if (isoMatch) return isValidDate(isoMatch[1], isoMatch[2], isoMatch[3])
    ? `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`
    : ''

  const displayMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{2}|\d{4})$/.exec(trimmed)
  if (!displayMatch) return ''
  const [, day, month, inputYear] = displayMatch
  const year = inputYear.length === 2 ? `20${inputYear}` : inputYear
  const normalizedDay = day.padStart(2, '0')
  const normalizedMonth = month.padStart(2, '0')
  return isValidDate(year, normalizedMonth, normalizedDay)
    ? `${year}-${normalizedMonth}-${normalizedDay}`
    : ''
}

export function formatDateDDMMYYYY(value: unknown): string {
  const iso = parseDateToIso(value)
  if (!iso) return ''
  const [year, month, day] = iso.split('-')
  return `${day}-${month}-${year}`
}

function isValidDate(year: string, month: string, day: string): boolean {
  const parsedYear = Number(year)
  const parsedMonth = Number(month)
  const parsedDay = Number(day)
  const date = new Date(Date.UTC(parsedYear, parsedMonth - 1, parsedDay))
  return date.getUTCFullYear() === parsedYear
    && date.getUTCMonth() === parsedMonth - 1
    && date.getUTCDate() === parsedDay
}
