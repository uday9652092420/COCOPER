/**
 * Format and parse monetary amounts using localization settings.
 */

import type { LocalizationState } from '../stores/localizationStore'

export type AmountFormatSettings = Pick<
  LocalizationState,
  'decimalPlaces' | 'decimalSeparator' | 'thousandSeparator'
>

export type CurrencyFormatSettings = AmountFormatSettings &
  Pick<LocalizationState, 'currencyPosition' | 'currencySymbol'>

/**
 * formatLocalizedAmount - display a number with thousand separators and decimal places.
 */
export function formatLocalizedAmount(
  value: number | null | undefined,
  settings: AmountFormatSettings
): string {
  const num = Number(value)
  if (!Number.isFinite(num)) return ''

  const fixed = num.toFixed(settings.decimalPlaces)
  const [intPart, fracPart = ''] = fixed.split('.')
  const thousandChar = settings.thousandSeparator === ' ' ? '\u00A0' : settings.thousandSeparator
  const intGrouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, thousandChar)

  return `${intGrouped}${settings.decimalSeparator}${fracPart}`
}

/**
 * formatLocalizedCurrency - amount with symbol and position from global_localization.
 */
export function formatLocalizedCurrency(
  value: number | null | undefined,
  settings: CurrencyFormatSettings,
): string {
  const num = Number(value)
  if (!Number.isFinite(num)) return ''

  const amount = formatLocalizedAmount(Math.abs(num), settings)
  const symbol = (settings.currencySymbol || '').trim()
  if (!symbol) return num < 0 ? `-${amount}` : amount

  const gap = symbol.length >= 3 ? ' ' : ''
  const negative = num < 0

  if (settings.currencyPosition === 'after') {
    return negative
      ? `${amount}${gap}-${symbol}`.trim()
      : `${amount}${gap}${symbol}`.trim()
  }

  return negative
    ? `${symbol}${gap}-${amount}`.trim()
    : `${symbol}${gap}${amount}`.trim()
}

/**
 * parseLocalizedAmount - parse user input that may include grouping separators.
 */
export function parseLocalizedAmount(input: string, settings: AmountFormatSettings): number {
  if (!input || !String(input).trim()) return 0

  let normalized = String(input).trim()
  const thousandPattern =
    settings.thousandSeparator === ' '
      ? /[\s\u00A0]/g
      : new RegExp(settings.thousandSeparator.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')

  normalized = normalized.replace(thousandPattern, '')

  if (settings.decimalSeparator === ',') {
    normalized = normalized.replace(',', '.')
  }

  normalized = normalized.replace(/[^\d.-]/g, '')
  const parsed = parseFloat(normalized)
  return Number.isFinite(parsed) ? parsed : 0
}
