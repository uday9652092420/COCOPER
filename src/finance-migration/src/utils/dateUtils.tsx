/**
 * File: src/utils/dateUtils.ts
 * Purpose: Date formatting and parsing utilities
 */

/**
 * normalizeDate - Extract YYYY-MM-DD from date string, ISO string, or Date object (like in QuotationModal)
 * Purpose: Avoid timezone issues by extracting the date part only, never using toISOString which applies UTC
 * Handles formats: "2026-01-27", "2026-01-27T00:00:00Z", "2026-01-27T00:00:00+05:30", etc.
 */
export function normalizeDate(date: any): string {
  if (!date) return ''
  
  return parseDateToIso(date)
}

/**
 * parseLocalDate - Parse a YYYY-MM-DD string as a LOCAL date (no timezone conversion)
 * This is critical to avoid timezone issues with HTML input[type="date"]
 * @param dateString - Date string in YYYY-MM-DD format
 * @returns Date object representing local date at midnight
 */
export function parseLocalDate(dateString: string): Date {
  const [year, month, day] = dateString.split('-').map(Number)
  return new Date(year, month - 1, day, 0, 0, 0, 0)
}

/**
 * dateToYYYYMMDD - Convert a Date to YYYY-MM-DD string (local date)
 * @param date - Date object
 * @returns Date string in YYYY-MM-DD format
 */
export function dateToYYYYMMDD(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * extractDateOnly - Extract just the date part from a date string (YYYY-MM-DD)
 * Handles ISO format with timestamps (e.g., "2026-02-10T18:30:00.00Z")
 * @param dateString - Date string in various formats
 * @returns Date string in YYYY-MM-DD format or empty string
 */
export function extractDateOnly(dateString: string | undefined | null): string {
  return normalizeDate(dateString)
}

/**
 * formatDateForDisplay - Format a date string for display as dd-mm-yyyy.
 * @param dateString - Date string in YYYY-MM-DD or ISO format
 * @returns Formatted date string or empty string
 */
export function formatDateForDisplay(dateString: string | undefined | null, _format?: 'DD-MM-YYYY' | 'MM-DD-YYYY'): string {
  if (!dateString) return ''
  return formatDateDDMMYYYY(dateString)
}

/**
 * getDateForInput - Get date string in YYYY-MM-DD format for HTML input[type="date"]
 * @param dateString - Date string in various formats
 * @returns Date string in YYYY-MM-DD format
 */
export function getDateForInput(dateString: string | undefined | null): string {
  return extractDateOnly(dateString)
}

/**
 * formatDateForHtmlInput - Value for HTML input[type="date"] (YYYY-MM-DD) without UTC shift.
 * Plain date strings pass through; ISO timestamps use local calendar date (fixes edit off-by-one).
 */
export function formatDateForHtmlInput(dateValue: unknown): string {
  if (dateValue == null || dateValue === '') return ''

  const normalized = normalizeDate(dateValue)
  if (normalized) return normalized
  const date = dateValue instanceof Date ? dateValue : new Date(dateValue as string | number)
  return Number.isNaN(date.getTime()) ? '' : dateToYYYYMMDD(date)
}

/**
 * formatDateDDMMYY - Kept as a compatibility alias; dates display with a four-digit year.
 */
export function formatDateDDMMYY(dateValue: unknown): string {
  return formatDateDDMMYYYY(dateValue) || '-'
}

/**
 * parseDDMMYYToYYYYMMDD - Parse dd-mm-yy / dd-mm-yyyy (or dd/mm/…) to YYYY-MM-DD for API/forms
 */
export function parseDDMMYYToYYYYMMDD(input: string): string {
  return parseDateToIso(input)
}
import { formatDateDDMMYYYY, parseDateToIso } from '@/utils/dateFormat'

