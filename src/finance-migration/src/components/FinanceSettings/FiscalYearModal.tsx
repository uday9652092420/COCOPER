/**
 * File: src/components/FinanceSettings/FiscalYearModal.tsx
 * Purpose: Modal form to create or edit a Fiscal Year and auto-generate monthly periods.
 *
 * Extended: Adds optional Business Unit selection for scoping the fiscal year.
 */

import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X, Lock, Unlock, CalendarPlus, Save } from 'lucide-react'
import DateInput from '@/components/common/DateInput'
import { parseDateToIso } from '@/utils/dateFormat'
import { normalizeDate, formatDateForDisplay, parseLocalDate, dateToYYYYMMDD } from '../../utils/dateUtils'
import { checkDateOverlap } from '../../services/financeSettingsApi'
import { getResourcesAsArray, getDefaultResources } from '../../services/orgSettingsApi'
import { useAuth } from '../../context/AuthContext'
import type { BusinessUnitData } from '../../services/businessUnitsApi'

/**
 * Props for FiscalYearModal.
 */
interface Props {
  open: boolean
  readonly?: boolean
  businessUnits?: BusinessUnitData[]
  viewerScopeType?: 'organization' | 'businessUnit' | 'branch'
  initial?: {
    id?: string
    name?: string
    startDate?: string
    endDate?: string
    businessUnitId?: string | null
    businessUnitName?: string | null
    is_closed?: boolean
    periods?: Array<{
      name: string
      startDate: string
      endDate: string
      locked?: boolean
    }>
  } | null
  onSave: (payload: { name: string; startDate: string; endDate: string; periods?: any[]; businessUnitId?: string | null; businessUnitName?: string | null; is_closed?: boolean }, id?: string) => void
  onClose: () => void
}

/**
 * partitionIntoMonths - helper to create monthly periods between start and end dates (inclusive).
 * Uses LOCAL dates (no timezone conversion) to avoid off-by-one errors.
 * @param startStr YYYY-MM-DD date string
 * @param endStr YYYY-MM-DD date string
 * @returns array of { name, startDate, endDate, locked }
 */
function partitionIntoMonths(startStr: string, endStr: string) {
  // Parse dates as LOCAL dates (no timezone conversion)
  const start = parseLocalDate(startStr)
  const end = parseLocalDate(endStr)
  
  const periods: { name: string; startDate: string; endDate: string; locked: boolean }[] = []
  
  // Start from the first of the start month
  let currentDate = new Date(start.getFullYear(), start.getMonth(), 1)
  
  while (currentDate <= end) {
    const year = currentDate.getFullYear()
    const month = currentDate.getMonth()
    
    // Calculate period start
    let periodStart: Date
    if (month === start.getMonth() && year === start.getFullYear()) {
      // First month: start from the selected start date
      periodStart = new Date(start)
    } else {
      // Other months: start from the 1st
      periodStart = new Date(year, month, 1)
    }
    
    // Calculate period end
    let periodEnd: Date
    if (month === end.getMonth() && year === end.getFullYear()) {
      // Last month: end on the selected end date
      periodEnd = new Date(end)
    } else {
      // Other months: end on the last day of the month (day 0 of next month)
      periodEnd = new Date(year, month + 1, 0)
    }
    
    // Format as YYYY-MM-DD for storage
    const startDateStr = dateToYYYYMMDD(periodStart)
    const endDateStr = dateToYYYYMMDD(periodEnd)
    
    // Month name (short format)
    const monthName = periodStart.toLocaleString(undefined, { month: 'short', year: 'numeric' })
    
    periods.push({
      name: monthName,
      startDate: startDateStr,
      endDate: endDateStr,
      locked: false
    })
    
    // Move to next month
    currentDate = new Date(year, month + 1, 1)
    
    // Safety limit
    if (periods.length > 240) break
  }
  
  return periods
}

/**
 * FiscalYearModal - modal component to create/edit fiscal year and generate monthly periods.
 */
export default function FiscalYearModal({
  open,
  readonly = false,
  businessUnits = [],
  viewerScopeType = 'organization',
  initial = null,
  onSave,
  onClose,
}: Props) {
  const { language, organization } = useAuth()

  const [name, setName] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const startDateInputRef = useRef<HTMLInputElement>(null)
  const endDateInputRef = useRef<HTMLInputElement>(null)
  const [generatedPeriods, setGeneratedPeriods] = useState<{ name: string; startDate: string; endDate: string; locked: boolean }[]>([])
  const [businessUnitId, setBusinessUnitId] = useState<string | null>(null)
  const [isClosed, setIsClosed] = useState(false)
  const [overlapError, setOverlapError] = useState<string | null>(null)
  const [isCheckingOverlap, setIsCheckingOverlap] = useState(false)
  const [dateError, setDateError] = useState<string | null>(null)
  const [resources, setResources] = useState<any[]>([])

  /**
   * Get resource value by key (with fallback to English text)
   */
  const getResource = (key: string, fallback: string = ''): string => {
    const resource = resources.find(r => r.resource_key === key)
    return resource?.resource_value || fallback
  }

  /**
   * Load resources from database for Fiscal Year Modal
   */
  async function loadResources() {
    try {
      const lang = language || 'en'
      const menuId = 3011 // Finance Settings menu ID
      const orgId = organization?.id?.toString()
      
      if (!orgId) {
        console.warn('[FiscalYearModal] No organization ID, loading defaults...')
        const defaultResources = await getDefaultResources(lang, menuId)
        setResources(defaultResources)
        return
      }

      // Load org-specific resources first
      const orgResources = await getResourcesAsArray(orgId, lang, menuId)
      
      if (orgResources.length > 0) {
        setResources(orgResources)
        console.log('[FiscalYearModal] Loaded', orgResources.length, 'org-specific resources')
      } else {
        // Fallback to defaults
        const defaultResources = await getDefaultResources(lang, menuId)
        setResources(defaultResources)
      }
    } catch (err) {
      console.error('[FiscalYearModal] Failed to load resources:', err)
      setResources([])
    }
  }

  useEffect(() => {
    // Load resources when modal opens or language changes
    if (open) {
      loadResources()
    }
  }, [open, language, organization?.id])

  useEffect(() => {
    if (initial) {
      console.log('[FiscalYearModal] Setting initial data:', initial)
      setName(initial.name ?? '')
      // Normalize dates to clean YYYY-MM-DD format (same as QuotationModal)
      const startDateValue = normalizeDate(initial.startDate)
      const endDateValue = normalizeDate(initial.endDate)
      
      console.log('[FiscalYearModal] Dates (normalized):', { startDateValue, endDateValue })
      setStartDate(startDateValue)
      setEndDate(endDateValue)
      
      // Load existing periods if available
      if (initial.periods && Array.isArray(initial.periods) && initial.periods.length > 0) {
        console.log('[FiscalYearModal] Loading', initial.periods.length, 'existing periods')
        const loadedPeriods = initial.periods.map((p: any) => ({
          name: p.name,
          startDate: normalizeDate(p.startDate),
          endDate: normalizeDate(p.endDate),
          locked: p.locked ?? false,
        }))
        setGeneratedPeriods(loadedPeriods)
      } else {
        setGeneratedPeriods([])
      }
      
      setBusinessUnitId(initial.businessUnitId ?? null)
      setIsClosed(initial.is_closed ?? false)
    } else {
      console.log('[FiscalYearModal] Clearing form (new fiscal year)')
      setName('')
      setStartDate('')
      setEndDate('')
      setGeneratedPeriods([])
      setBusinessUnitId(null)
      setIsClosed(false)
    }
  }, [initial?.id, initial?.name, initial?.startDate, initial?.endDate, initial?.businessUnitId, initial?.periods, open])

  // Align with EInvoiceDetails scope behavior: BU/branch-scoped users are fixed to assigned BU.
  useEffect(() => {
    if (!open || readonly || initial) return
    if (!businessUnits.length) {
      setBusinessUnitId(null)
      return
    }

    setBusinessUnitId((current) => (
      current && businessUnits.some((businessUnit) => String(businessUnit.id) === current)
        ? current
        : String(businessUnits[0].id)
    ))
  }, [open, readonly, initial?.id, viewerScopeType, businessUnits])

  if (!open || typeof document === 'undefined') return null

  /**
   * validateDateOverlap - check if the date range overlaps with existing fiscal periods
   */
  async function validateDateOverlap(newStartDate: string, newEndDate: string) {
    if (!newStartDate || !newEndDate) {
      setOverlapError(null)
      return true
    }

    setIsCheckingOverlap(true)
    console.log('[FiscalYearModal.validateDateOverlap] Checking overlap for:', {
      businessUnitId,
      newStartDate,
      newEndDate,
    })

    try {
      const result = await checkDateOverlap(businessUnitId || null, newStartDate, newEndDate)
      
      if (result && result.overlaps) {
        console.log('[FiscalYearModal.validateDateOverlap] ⚠️ Overlap detected:', result.message)
        setOverlapError(result.message)
        // Show popup error
        window.alert(result.message)
        return false
      } else {
        console.log('[FiscalYearModal.validateDateOverlap] ✓ No overlap detected')
        setOverlapError(null)
        return true
      }
    } catch (err) {
      console.error('[FiscalYearModal.validateDateOverlap] Error:', err)
      setOverlapError(null)
      return true // Allow if check fails
    } finally {
      setIsCheckingOverlap(false)
    }
  }

  /**
   * handleStartDateChange - handle start date change with date and overlap validation
   */
  async function handleStartDateChange(newStartDate: string) {
    setStartDate(newStartDate)
    if (!newStartDate || !endDate) {
      setDateError(null)
      setOverlapError(null)
      return
    }

    // Validate date range
    if (parseLocalDate(newStartDate) >= parseLocalDate(endDate)) {
      setDateError(getResource('dateErrorEndGreaterThanStart', 'End date must be greater than start date.'))
      setOverlapError(null)
      return
    }
    setDateError(null)
    await validateDateOverlap(newStartDate, endDate)
  }

  /**
   * handleEndDateChange - handle end date change with date and overlap validation
   */
  async function handleEndDateChange(newEndDate: string) {
    setEndDate(newEndDate)
    if (!startDate || !newEndDate) {
      setDateError(null)
      setOverlapError(null)
      return
    }

    // Validate date range
    if (parseLocalDate(newEndDate) <= parseLocalDate(startDate)) {
      setDateError(getResource('dateErrorEndGreaterThanStart', 'End date must be greater than start date.'))
      setOverlapError(null)
      return
    }
    setDateError(null)
    await validateDateOverlap(startDate, newEndDate)
  }

  /**
   * handleGenerate - generate monthly periods between start and end
   */
  function handleGenerate() {
    if (!startDate || !endDate) {
      window.alert(getResource('selectStartEndDates', 'Select start and end dates first.'))
      return
    }
    if (parseLocalDate(startDate) >= parseLocalDate(endDate)) {
      setDateError(getResource('dateErrorEndGreaterThanStart', 'End date must be greater than start date.'))
      return
    }
    const p = partitionIntoMonths(startDate, endDate)
    // If fiscal year is closed, lock all generated periods
    if (isClosed) {
      setGeneratedPeriods(p.map((period) => ({ ...period, locked: true })))
    } else {
      setGeneratedPeriods(p)
    }
  }

  /**
   * togglePeriodLock - toggle the locked status of a specific period by index
   */
  function togglePeriodLock(index: number) {
    setGeneratedPeriods((prev) =>
      prev.map((p, i) => (i === index ? { ...p, locked: !p.locked } : p))
    )
  }

  /**
   * handleSave - validate and call onSave
   */
  function handleSave() {
    const startDateValue = parseDateToIso(startDateInputRef.current?.value)
    const endDateValue = parseDateToIso(endDateInputRef.current?.value)

    if (!name.trim()) {
      window.alert(getResource('nameLabel', 'Name') + ' ' + getResource('isRequired', 'is required'))
      return
    }
    if (!startDateValue || !endDateValue) {
      window.alert(getResource('dateInvalidFormat', 'Enter valid dates in dd-mm-yyyy format.'))
      return
    }
    // Check for date validation error
    if (dateError) {
      window.alert(dateError)
      return
    }
    // Check for overlap error
    if (overlapError) {
      window.alert('Cannot save: ' + overlapError)
      return
    }
    // Use parseLocalDate to avoid timezone issues
    if (parseLocalDate(startDateValue) >= parseLocalDate(endDateValue)) {
      window.alert(getResource('invalidDateRange', 'End date must be after start date.'))
      return
    }
    const payload = {
      name: name.trim(),
      startDate: startDateValue,
      endDate: endDateValue,
      periods: generatedPeriods.map((p) => ({ name: p.name, startDate: p.startDate, endDate: p.endDate, locked: p.locked })),
      businessUnitId: businessUnitId ?? null,
      businessUnitName: businessUnitId ? (businessUnits.find((b) => b.id === businessUnitId)?.name ?? null) : null,
      is_closed: isClosed
    }
    onSave(payload, initial?.id)
  }

  return createPortal((
    <div role="dialog" aria-modal="true" aria-labelledby="fiscal-year-dialog-title" className="finance-theme-portal fixed inset-0 z-50 flex items-center justify-center p-3 font-[var(--aq-font-sans)] text-[var(--aq-color-text)]">
      <div className="absolute inset-0 bg-[var(--aq-color-overlay)] backdrop-blur-[2px]" onClick={onClose} />
      <div className="aq-surface relative z-10 flex max-h-[calc(100vh-1.5rem)] w-full max-w-4xl flex-col !rounded-[var(--aq-radius-dialog)] !shadow-[var(--aq-shadow-popover)]">
        <div className="flex items-center justify-between border-b border-[var(--aq-color-border)] px-4 py-3">
          <div>
            <h3 id="fiscal-year-dialog-title" className="aq-heading text-lg font-semibold">
              {readonly ? getResource('viewFiscalYearTitle', 'View Finacal Year') : (initial ? getResource('editFiscalYearTitle', 'Edit Finacal Year') : getResource('createFiscalYearTitle', 'Create Finacal Year'))}
            </h3>
            <p className="aq-muted mt-1 text-xs leading-[18px]">
              {readonly ? getResource('viewFiscalYearTitle', 'View Finacal year details and periods.') : getResource('createFiscalYearDescription', 'Define Finacal year range, scope by Business Unit and optionally generate monthly periods.')}
            </p>
          </div>
          <button type="button" onClick={onClose} className="aq-button aq-button--secondary grid h-8 w-8 !min-h-0 place-items-center !p-0">
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 space-y-3 overflow-y-auto p-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="md:col-span-2">
              <label className="aq-muted mb-1 block text-xs">{getResource('nameLabel', 'Name')}</label>
              <input 
                value={name} 
                onChange={(e) => setName(e.target.value)} 
                disabled={readonly}
                required
                className={`aq-input h-[38px] !min-h-[38px] w-full !px-[10px] !py-[8px] !text-[13px] !leading-[19.5px] ${readonly ? '!bg-[var(--aq-color-surface-subtle)] !text-[var(--aq-color-muted)]' : ''}`} 
                placeholder={getResource('enterFiscalYearName', 'Enter Finacal year name')} 
                onInvalid={(e) => {
                  e.preventDefault()
                  const elem = e.target as HTMLInputElement
                  elem.setCustomValidity(getResource('nameLabel', 'Name') + ' ' + getResource('isRequired', 'is required'))
                }}
                onInput={(e) => {
                  const elem = e.target as HTMLInputElement
                  elem.setCustomValidity('')
                }}
              />
            </div>

            <div className="md:col-span-2">
              <label className="aq-muted mb-1 block text-xs">{getResource('businessUnitScopeLabel', 'Business Unit (scope)')}</label>
              <select 
                value={businessUnitId ?? ''} 
                onChange={(e) => setBusinessUnitId(e.target.value || null)} 
                disabled={readonly || viewerScopeType === 'businessUnit' || viewerScopeType === 'branch'}
                className={`aq-input h-[38px] !min-h-[38px] w-full !px-[10px] !py-[8px] !text-[13px] !leading-[19.5px] ${readonly ? '!bg-[var(--aq-color-surface-subtle)] !text-[var(--aq-color-muted)]' : ''}`}
              >
                <option value="">{getResource('allBusinessUnitsOption', '-- All Business Units --')}</option>
                {businessUnits.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="aq-muted mb-1 block text-xs">{getResource('startDateLabel', 'Start Date')}</label>
              <DateInput
                ref={startDateInputRef}
                value={startDate}
                onChange={(e) => void handleStartDateChange(e.target.value)}
                max={endDate || undefined}
                disabled={readonly || isCheckingOverlap}
                autoComplete="off"
                className={`aq-input h-[38px] !min-h-[38px] w-full !px-[10px] !pr-9 !py-[8px] !text-[13px] !leading-[19.5px] ${readonly ? '!bg-[var(--aq-color-surface-subtle)] !text-[var(--aq-color-muted)]' : ''} ${dateError || overlapError ? '!border-[var(--aq-color-danger)]' : ''}`}
              />
            </div>

            <div>
              <label className="aq-muted mb-1 block text-xs">{getResource('endDateLabel', 'End Date')}</label>
              <DateInput
                ref={endDateInputRef}
                value={endDate}
                onChange={(e) => void handleEndDateChange(e.target.value)}
                min={startDate || undefined}
                disabled={readonly || isCheckingOverlap}
                autoComplete="off"
                className={`aq-input h-[38px] !min-h-[38px] w-full !px-[10px] !pr-9 !py-[8px] !text-[13px] !leading-[19.5px] ${readonly ? '!bg-[var(--aq-color-surface-subtle)] !text-[var(--aq-color-muted)]' : ''} ${dateError || overlapError ? '!border-[var(--aq-color-danger)]' : ''}`}
              />
            </div>
          </div>

          {dateError && (
            <div className="rounded-[var(--aq-radius-control)] border border-[var(--aq-color-danger-soft)] bg-[var(--aq-color-danger-soft)] px-3 py-2 text-sm text-[var(--aq-color-danger)]">
              <strong>❌ {getResource('dateErrorLabel', 'Date Error')}:</strong> {dateError}
            </div>
          )}

          {overlapError && (
            <div className="rounded-[var(--aq-radius-control)] border border-[var(--aq-color-danger-soft)] bg-[var(--aq-color-danger-soft)] px-3 py-2 text-sm text-[var(--aq-color-danger)]">
              <strong>⚠️ {getResource('dateOverlapLabel', 'Date Overlap')}:</strong> {overlapError}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between">
              <div className="aq-muted text-[13px] leading-[19.5px]">{getResource('generatedPeriodsHeader', 'Generated Periods')}</div>
              {!readonly && (
                <div className="flex items-center gap-2">
                  <button 
                    type="button"
                    onClick={handleGenerate}
                    className="aq-button aq-button--primary inline-flex h-8 !min-h-0 items-center gap-1.5 !px-3 !py-1 !text-xs"
                  >
                    <CalendarPlus size={14} aria-hidden="true" />
                    {getResource('generateMonthlyButton', 'Generate Monthly')}
                  </button>
                  {generatedPeriods.length > 0 && !isClosed && (
                    <button
                      type="button"
                      onClick={() => {
                        const anyOpen = generatedPeriods.some((p) => !p.locked)
                        setGeneratedPeriods((prev) =>
                          prev.map((p) => ({ ...p, locked: anyOpen }))
                        )
                      }}
                      className="aq-button aq-button--secondary inline-flex h-8 !min-h-0 items-center gap-1.5 !px-3 !py-1 !text-xs"
                      title={generatedPeriods.some((p) => !p.locked) ? getResource('lockAllPeriods', 'Lock all periods') : getResource('unlockAllPeriods', 'Unlock all periods')}
                    >
                      {generatedPeriods.some((p) => !p.locked)
                        ? <Lock size={13} aria-hidden="true" />
                        : <Unlock size={13} aria-hidden="true" />}
                      {getResource('toggleLockAllButton', 'Toggle Lock All')}
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="mt-2 max-h-48 overflow-auto rounded-[var(--aq-radius-control)] border border-[var(--aq-color-border)]">
              {generatedPeriods.length === 0 && <div className="aq-muted p-3 text-sm">{getResource('noPeriodsGenerated', 'No periods generated yet')}</div>}
              {generatedPeriods.map((p, idx) => {
                // If fiscal year is closed, force all periods to show as locked
                const isLockedDisplay = isClosed ? true : p.locked
                return (
                  <div key={`${p.startDate}_${p.endDate}`} className="grid grid-cols-12 items-center gap-2 border-t border-[var(--aq-color-border)] px-3 py-2 text-[13px] leading-[19.5px]">
                    <div className="col-span-8">
                      <div className="font-medium">{p.name}</div>
                      <div className="aq-muted text-xs">{formatDateForDisplay(p.startDate)} → {formatDateForDisplay(p.endDate)}</div>
                    </div>
                    <div className="col-span-4 flex justify-end">
                      {readonly || isClosed ? (
                        <div className={`flex items-center gap-2 rounded-[var(--aq-radius-control)] px-3 py-1 text-xs ${isLockedDisplay ? 'bg-[var(--aq-color-danger-soft)] text-[var(--aq-color-danger)]' : 'bg-[var(--aq-color-surface-subtle)] text-[var(--aq-color-text)]'}`}>
                          {isLockedDisplay ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                          <span>{isLockedDisplay ? getResource('statusLocked', 'Locked') : getResource('statusOpen', 'Open')}</span>
                        </div>
                      ) : (
                        <button
                          onClick={() => togglePeriodLock(idx)}
                          className={`aq-button inline-flex h-8 items-center gap-2 !min-h-0 rounded-[var(--aq-radius-control)] !px-3 !py-1 !text-xs ${isLockedDisplay ? 'aq-button--danger' : 'aq-button--secondary'}`}
                          title={isLockedDisplay ? getResource('endDateLabel', 'Unlock period') : getResource('startDateLabel', 'Lock period')}
                        >
                          {isLockedDisplay ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                          <span>{isLockedDisplay ? getResource('statusLocked', 'Locked') : getResource('statusOpen', 'Open')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="border-t border-[var(--aq-color-border)] pt-3">
            <button
              type="button"
              onClick={() => setIsClosed(!isClosed)}
              disabled={readonly}
              className={`aq-button inline-flex h-[38px] !min-h-[38px] items-center gap-2 !px-3 !py-2 !text-xs transition ${
                isClosed
                  ? 'border-[var(--aq-color-danger-soft)] bg-[var(--aq-color-danger-soft)] text-[var(--aq-color-danger)]'
                  : 'aq-button--secondary'
              } ${readonly ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
            >
              {isClosed ? (
                <>
                  <Lock className="w-4 h-4" />
                  <span className="font-medium">{getResource('statusLocked', 'Locked')}</span>
                </>
              ) : (
                <>
                  <Unlock className="w-4 h-4" />
                  <span className="font-medium">{getResource('statusOpen', 'Open')}</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-[var(--aq-color-border)] px-4 py-3">
          <button type="button" onClick={onClose} className="aq-button aq-button--secondary h-[38px] !min-h-[38px] !px-[13px] !text-xs">{getResource('closeButton', 'Close')}</button>
          {!readonly && (
            <button type="button" onClick={handleSave} disabled={isCheckingOverlap} className="aq-button aq-button--success inline-flex h-[38px] !min-h-[38px] items-center gap-[7px] !px-[13px] !text-xs disabled:cursor-not-allowed disabled:opacity-50">
              <Save size={14} aria-hidden="true" />
              {getResource('saveFiscalYearButton', 'Save Finacal Year')}
            </button>
          )}
        </div>
      </div>
    </div>
  ), document.body)
}