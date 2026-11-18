/**
 * @file format.ts
 * @description Utility helpers for formatting currency, dates and generic display values.
 */
import { formatDateDDMMYYYY } from './dateFormat'

/**
 * @description Format number as INR currency with grouping.
 */
export const formatCurrency = (value: number): string =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(value)

/**
 * @description Format rounded line amounts as INR with Indian grouping and the requested suffix.
 */
export const formatAmount = (value: number): string =>
  `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(value || 0))}/-`

/**
 * @description Format a date as dd-mm-yyyy while preserving date-only values.
 */
export const formatDate = (value: string): string => {
  if (!value) return ''

  const trimmed = value.trim()
  return formatDateDDMMYYYY(trimmed) || trimmed
}

/**
 * @description Capitalize first letter of a string.
 */
export const capitalize = (value: string): string =>
  value ? value.charAt(0).toUpperCase() + value.slice(1) : value