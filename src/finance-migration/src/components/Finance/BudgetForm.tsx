/**
 * File: src/components/Finance/BudgetForm.tsx
 * Purpose: Create/edit budget with header fields, line grid, and account picker.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Plus, Trash2, Search, ArrowLeft, Loader, Download, FileSpreadsheet, Printer, ChevronRight } from 'lucide-react'
import html2pdf from 'html2pdf.js'
import * as XLSX from 'xlsx'
import {
  SI_PRINT_OVERLAY,
  SI_PRINT_PANEL_LG,
  SI_PRINT_HEADER,
  SI_PRINT_TITLE,
  SI_PRINT_BODY_SCROLL,
} from '../../styles/salesInvoiceUiStyles'
import { Button } from '../ui/button'
import { useAuth } from '../../context/AuthContext'
import { getFinanceSettings } from '../../services/financeSettingsApi'
import { getOrgSettings } from '../../services/orgSettingsApi'
import { loadBusinessUnitsForUser, type BusinessUnitData } from '../../services/userScopedUnitsLoader'
import {
  getBudgetByScope,
  getPreviousBudgetForAccount,
  upsertBudget,
  type BudgetPayload,
} from '../../services/budgetsApi'
import { getChartOfAccountsByBusinessUnit } from '../../services/chartOfAccountsApi'
import { getTrialBalance } from '../../services/trialBalanceApi'
import { useLocalizationStore } from '../../stores/localizationStore'
import { formatDateDDMMYYYY } from '@/utils/dateFormat'

const BUDGET_STATUS_OPTIONS = ['Draft', 'Completed', 'Approved'] as const
type BudgetStatus = (typeof BUDGET_STATUS_OPTIONS)[number]

function normalizeBudgetStatus(value?: string | null): BudgetStatus {
  if (value === 'Completed' || value === 'Approved') return value
  if (value === 'Submitted') return 'Completed'
  return 'Draft'
}

interface AccountOption {
  id: string
  code: string
  name: string
}

interface BudgetGridRow {
  accountId: string
  accountCode: string
  accountName: string
  previousBudget: number
  currentBudget: number
  runningBalance: number
}

interface Props {
  budgetId?: string | null
  initialBudget?: BudgetPayload | null
  onSaved: (budget: BudgetPayload) => void
  onCancel: () => void
}

function formatAmount(value: number, decimals = 2): string {
  if (typeof value !== 'number' || Number.isNaN(value)) return '0.00'
  return value.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10)
}

const BUDGET_LABEL_CLASS = 'aq-muted mb-1 block text-xs leading-[18px]'
const BUDGET_FIELD_CLASS = 'aq-input h-[38px] !min-h-[38px] w-full !px-[10px] !py-[8px] !text-[13px] !font-[var(--aq-font-sans)] !font-normal !leading-[19.5px] placeholder:!text-[var(--aq-color-muted)] hover:!border-[var(--aq-color-primary)]'
const BUDGET_SELECT_CLASS = `${BUDGET_FIELD_CLASS} [&>option]:!font-[var(--aq-font-sans)] [&>option]:!text-[13px]`
const BUDGET_ERROR_CLASS = `${BUDGET_FIELD_CLASS} !border-[var(--aq-color-danger)] !bg-[var(--aq-color-danger-soft)]`

function formatDateForDisplay(dateStr?: string): string {
  if (!dateStr) return 'N/A'
  return formatDateDDMMYYYY(dateStr) || dateStr
}

export default function BudgetForm({ budgetId, initialBudget, onSaved, onCancel }: Props) {
  const { organization, user, language } = useAuth()
  const orgId = organization?.id?.toString() || ''
  const decimalPlaces = useLocalizationStore((s) => s.decimalPlaces)

  const [businessUnits, setBusinessUnits] = useState<BusinessUnitData[]>([])
  const [fiscalYears, setFiscalYears] = useState<any[]>([])
  const [accounts, setAccounts] = useState<AccountOption[]>([])
  const [loadingAccounts, setLoadingAccounts] = useState(false)
  const [loadingBudget, setLoadingBudget] = useState(false)
  const [loadingRunningBalances, setLoadingRunningBalances] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const [businessUnitId, setBusinessUnitId] = useState('')
  const [financialYearId, setFinancialYearId] = useState('')
  const [budgetName, setBudgetName] = useState('')
  const [status, setStatus] = useState<BudgetStatus>('Draft')
  const [isPersistedApproved, setIsPersistedApproved] = useState(false)
  const [currentBudgetId, setCurrentBudgetId] = useState<string | null>(budgetId ?? null)
  const [rows, setRows] = useState<BudgetGridRow[]>([])

  const [accountSearch, setAccountSearch] = useState('')
  const [selectedAccountId, setSelectedAccountId] = useState('')
  const [accountDropdownOpen, setAccountDropdownOpen] = useState(false)
  const accountDropdownRef = useRef<HTMLDivElement>(null)
  const [showPrintPreview, setShowPrintPreview] = useState(false)
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [baseCurrency, setBaseCurrency] = useState('INR')

  const scopeType = user?.scope_type || 'organization'
  const buScopeLocked = scopeType === 'organization' || scopeType === 'branch'

  const filteredFiscalYears = useMemo(() => {
    if (!businessUnitId) return fiscalYears
    return fiscalYears.filter(
      (fy) =>
        (!fy.businessUnitId && !fy.business_unit_id) ||
        String(fy.businessUnitId || fy.business_unit_id) === businessUnitId,
    )
  }, [fiscalYears, businessUnitId])

  const filteredAccounts = useMemo(() => {
    const q = accountSearch.trim().toLowerCase()
    const available = accounts.filter((acc) => !rows.some((r) => r.accountId === acc.id))
    if (!q) return available
    return available.filter(
      (acc) => acc.code.toLowerCase().includes(q) || acc.name.toLowerCase().includes(q),
    )
  }, [accounts, accountSearch, rows])

  const selectedAccount = accounts.find((a) => a.id === selectedAccountId)

  const selectedFy = useMemo(
    () => fiscalYears.find((fy) => String(fy.id) === financialYearId),
    [fiscalYears, financialYearId],
  )

  const fyStartDate = useMemo(
    () => String(selectedFy?.startDate || selectedFy?.start_date || '').slice(0, 10),
    [selectedFy],
  )

  const selectedBusinessUnitName = useMemo(() => {
    const bu = businessUnits.find((b) => String(b.id) === businessUnitId)
    if (!bu) return ''
    return `${bu.name}${bu.code ? ` (${bu.code})` : ''}`
  }, [businessUnits, businessUnitId])

  const financialYearLabel = useMemo(
    () => String(selectedFy?.yearLabel || selectedFy?.year_label || selectedFy?.name || ''),
    [selectedFy],
  )

  const rowAccountIdsKey = useMemo(
    () => rows.map((r) => r.accountId).sort().join(','),
    [rows],
  )

  /** Read-only only when reopening a budget already saved as Approved in the DB. */
  const isApprovedReadOnly = isPersistedApproved

  const canSave = useMemo(() => {
    return (
      !isApprovedReadOnly &&
      Boolean(businessUnitId.trim()) &&
      Boolean(financialYearId.trim()) &&
      Boolean(budgetName.trim()) &&
      rows.length > 0 &&
      !saving
    )
  }, [businessUnitId, financialYearId, budgetName, rows.length, saving, isApprovedReadOnly])

  const loadAccounts = useCallback(async (buId: string) => {
    if (!buId) {
      setAccounts([])
      return
    }
    setLoadingAccounts(true)
    try {
      const list = await getChartOfAccountsByBusinessUnit(buId)
      setAccounts(
        list.map((acc: Record<string, unknown>) => ({
          id: String(acc.id || acc.account_id || ''),
          code: String(acc.code || acc.account_code || ''),
          name: String(acc.name || acc.name_en || acc.account_name || acc.code || ''),
        })).filter((a: AccountOption) => a.id),
      )
    } catch {
      setAccounts([])
    } finally {
      setLoadingAccounts(false)
    }
  }, [])

  const applyBudget = useCallback((budget: BudgetPayload) => {
    const normalizedStatus = normalizeBudgetStatus(budget.status)
    setCurrentBudgetId(budget.budgetId ?? null)
    setBusinessUnitId(budget.businessUnitId)
    setFinancialYearId(budget.financialYearId)
    setBudgetName(budget.budgetName)
    setStatus(normalizedStatus)
    setIsPersistedApproved(normalizedStatus === 'Approved')
    setRows(
      (budget.budgetLines || []).map((line) => ({
        accountId: line.accountId,
        accountCode: line.accountCode || '',
        accountName: line.accountName || '',
        previousBudget: Number(line.previousBudget) || 0,
        currentBudget: Number(line.currentBudget) || 0,
        runningBalance: Number(line.runningBalance) || 0,
      })),
    )
  }, [])

  useEffect(() => {
    const init = async () => {
      const [bus, settings] = await Promise.all([
        loadBusinessUnitsForUser(),
        getFinanceSettings(orgId),
      ])
      setBusinessUnits(bus)
      setFiscalYears(settings?.fiscalYears || [])

      if (initialBudget) {
        applyBudget(initialBudget)
        if (initialBudget.businessUnitId) {
          await loadAccounts(initialBudget.businessUnitId)
        }
        return
      }

      if (buScopeLocked && bus.length === 1) {
        setBusinessUnitId(String(bus[0].id))
      }
    }
    init().catch(() => undefined)
  }, [orgId, initialBudget, applyBudget, loadAccounts, buScopeLocked])

  useEffect(() => {
    let mounted = true
    void (async () => {
      if (!orgId) return
      try {
        const settings = await getOrgSettings(orgId)
        if (mounted && settings) {
          setBaseCurrency('INR')
        }
        const settingsWithLogo = settings as { logoUrl?: string }
        if (mounted && settingsWithLogo?.logoUrl) {
          setLogoUrl(`${settingsWithLogo.logoUrl}?v=${Date.now()}`)
        } else if (mounted) {
          setLogoUrl(null)
        }
      } catch {
        if (mounted) setBaseCurrency('INR')
      }
    })()
    return () => {
      mounted = false
    }
  }, [orgId])

  useEffect(() => {
    if (initialBudget || !businessUnitId || !financialYearId) return

    const loadExisting = async () => {
      setLoadingBudget(true)
      setError(null)
      try {
        const existing = await getBudgetByScope(businessUnitId, financialYearId)
        if (existing) {
          applyBudget(existing)
        } else {
          setCurrentBudgetId(null)
          setRows([])
          setStatus('Draft')
          setIsPersistedApproved(false)
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to load budget')
      } finally {
        setLoadingBudget(false)
      }
    }
    loadExisting()
  }, [businessUnitId, financialYearId, initialBudget, applyBudget])

  useEffect(() => {
    if (businessUnitId) {
      loadAccounts(businessUnitId)
    } else {
      setAccounts([])
    }
    setSelectedAccountId('')
    setAccountSearch('')
  }, [businessUnitId, loadAccounts])

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (accountDropdownRef.current && !accountDropdownRef.current.contains(e.target as Node)) {
        setAccountDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  useEffect(() => {
    if (!orgId || !businessUnitId || !fyStartDate || !rowAccountIdsKey) return

    let cancelled = false
    const loadRunningBalances = async () => {
      setLoadingRunningBalances(true)
      try {
        const tb = await getTrialBalance(orgId, {
          businessUnitId,
          dateFrom: fyStartDate,
          dateTo: todayIsoDate(),
          level: 'account',
        })
        if (cancelled || !tb.success) return

        const balanceByAccount = new Map(
          tb.data.map((entry) => [entry.account_id, Number(entry.balance) || 0]),
        )

        setRows((prev) =>
          prev.map((row) => ({
            ...row,
            runningBalance: balanceByAccount.get(row.accountId) ?? 0,
          })),
        )
      } catch {
        if (!cancelled) {
          setRows((prev) => prev.map((row) => ({ ...row, runningBalance: 0 })))
        }
      } finally {
        if (!cancelled) setLoadingRunningBalances(false)
      }
    }

    void loadRunningBalances()
    return () => {
      cancelled = true
    }
  }, [orgId, businessUnitId, fyStartDate, rowAccountIdsKey])

  const updateRowCurrentBudget = (accountId: string, value: number) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.accountId !== accountId) return row
        const currentBudget = Number.isFinite(value) ? value : 0
        return { ...row, currentBudget }
      }),
    )
  }

  const removeRow = (accountId: string) => {
    setRows((prev) => prev.filter((r) => r.accountId !== accountId))
  }

  const handleAddAccount = async () => {
    if (!selectedAccountId || !businessUnitId || !financialYearId) return
    if (rows.some((r) => r.accountId === selectedAccountId)) {
      setFieldErrors({ account: 'Account already added to the grid' })
      return
    }

    const acc = accounts.find((a) => a.id === selectedAccountId)
    if (!acc) return

    setFieldErrors({})
    let previousBudget = 0
    try {
      previousBudget = await getPreviousBudgetForAccount(businessUnitId, financialYearId, selectedAccountId)
    } catch {
      previousBudget = 0
    }

    setRows((prev) => [
      ...prev,
      {
        accountId: acc.id,
        accountCode: acc.code,
        accountName: acc.name,
        previousBudget,
        currentBudget: 0,
        runningBalance: 0,
      },
    ])
    setSelectedAccountId('')
    setAccountSearch('')
    setAccountDropdownOpen(false)
  }

  const validate = (): boolean => {
    const errors: Record<string, string> = {}
    if (!businessUnitId) errors.businessUnitId = 'Business Unit is required'
    if (!financialYearId) errors.financialYearId = 'Financial Year is required'
    if (!budgetName.trim()) errors.budgetName = 'Budget Name is required'
    if (rows.length === 0) errors.rows = 'Add at least one account to the budget grid'
    setFieldErrors(errors)
    return Object.keys(errors).length === 0
  }

  const handleSave = async () => {
    if (!validate()) return
    setSaving(true)
    setError(null)
    try {
      const saved = await upsertBudget({
        budgetId: currentBudgetId,
        orgId,
        businessUnitId,
        financialYearId,
        budgetName: budgetName.trim(),
        status: status as BudgetPayload['status'],
        createdBy: user?.id?.toString() || null,
        budgetLines: rows.map((row) => ({
          accountId: row.accountId,
          accountCode: row.accountCode,
          accountName: row.accountName,
          previousBudget: row.previousBudget,
          currentBudget: row.currentBudget,
          runningBalance: row.runningBalance,
        })),
      })
      onSaved(saved)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save budget')
    } finally {
      setSaving(false)
    }
  }

  const totalPrevious = rows.reduce((s, r) => s + r.previousBudget, 0)
  const totalCurrent = rows.reduce((s, r) => s + r.currentBudget, 0)
  const totalRunning = rows.reduce((s, r) => s + r.runningBalance, 0)

  const hasPrintData = rows.length > 0

  const formatBalance = (value: number): string => {
    const n = Number(value) || 0
    if (n < 0) {
      const abs = Math.abs(n).toLocaleString(undefined, {
        minimumFractionDigits: decimalPlaces,
        maximumFractionDigits: decimalPlaces,
      })
      return `(${abs})`
    }
    return n.toLocaleString(undefined, {
      minimumFractionDigits: decimalPlaces,
      maximumFractionDigits: decimalPlaces,
    })
  }

  const formatRunningBalance = (value: number): string => {
    return `${baseCurrency} ${formatBalance(value)}`
  }

  const isRunningBalanceOverBudget = (runningBalance: number, currentBudget: number): boolean => {
    return (Number(runningBalance) || 0) > (Number(currentBudget) || 0)
  }

  const runningBalanceColorClass = (runningBalance: number, currentBudget: number): string => {
    return isRunningBalanceOverBudget(runningBalance, currentBudget)
      ? 'text-[var(--aq-color-danger)]'
      : 'text-[var(--aq-color-success)]'
  }

  const formatPrintAmount = (value: number) => {
    const n = Number(value) || 0
    return n !== 0 ? formatBalance(n) : '-'
  }

  const runningBalancePeriodLabel =
    fyStartDate && todayIsoDate()
      ? `${formatDateForDisplay(fyStartDate)} to ${formatDateForDisplay(todayIsoDate())}`
      : '—'

  const handlePrintPreview = () => {
    if (loadingBudget || loadingRunningBalances) return
    if (!hasPrintData) {
      setError('No data to print. Add at least one account line.')
      return
    }
    setShowPrintPreview(true)
  }

  const exportToXl = () => {
    if (!hasPrintData) {
      setError('No data to export. Add at least one account line.')
      return
    }
    const buSlug = selectedBusinessUnitName.replace(/\s+/g, '_')
    const budgetSlug = budgetName.trim().replace(/\s+/g, '_') || 'Budget'
    const fileName = `Budget_${budgetSlug}_${buSlug}_${new Date().toISOString().slice(0, 10)}.xlsx`

    const lineRows: Record<string, string | number>[] = rows.map((row, index) => ({
      'S.No': index + 1,
      'Account No': row.accountCode,
      'Account Name': row.accountName,
      'Previous Budget': row.previousBudget,
      'Current Budget': row.currentBudget,
      'Running Balance': row.runningBalance,
    }))
    lineRows.push({
      'S.No': '',
      'Account No': '',
      'Account Name': 'Total',
      'Previous Budget': totalPrevious,
      'Current Budget': totalCurrent,
      'Running Balance': totalRunning,
    })

    const infoRows = [
      { Label: 'Business Unit', Value: selectedBusinessUnitName },
      { Label: 'Financial Year', Value: financialYearLabel },
      { Label: 'Budget Name', Value: budgetName },
      { Label: 'Status', Value: status },
      { Label: 'Running Balance Period', Value: runningBalancePeriodLabel },
      { Label: 'Currency', Value: baseCurrency },
      { Label: 'Generated', Value: new Date().toLocaleString() },
    ]

    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(lineRows), 'Budget Lines')
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(infoRows), 'Info')
    XLSX.writeFile(wb, fileName)
  }

  const downloadPrintPdf = () => {
    const scrollEl = document.querySelector('.print-budget-scroll') as HTMLElement | null
    const element = document.querySelector('.print-budget-container') as HTMLElement | null
    if (!element) return
    if (scrollEl) scrollEl.scrollTop = 0

    const buSlug = selectedBusinessUnitName.replace(/\s+/g, '_')
    const budgetSlug = budgetName.trim().replace(/\s+/g, '_') || 'Budget'
    const contentHeight = element.scrollHeight
    const canvasScale = contentHeight > 1400 ? 1.35 : contentHeight > 1000 ? 1.55 : 1.85

    html2pdf()
      .set({
        margin: 8,
        filename: `Budget_${budgetSlug}_${buSlug}_${new Date().toISOString().split('T')[0]}.pdf`,
        image: { type: 'jpeg' as const, quality: 0.98 },
        html2canvas: {
          scale: canvasScale,
          useCORS: true,
          scrollY: 0,
          scrollX: 0,
          height: contentHeight,
          windowHeight: contentHeight,
        },
        jsPDF: { orientation: 'landscape' as const, unit: 'mm' as const, format: 'a4' as const },
        pagebreak: {
          mode: ['css', 'legacy'] as const,
          avoid: ['tfoot', '.print-table-summary-row'],
        },
      })
      .from(element)
      .save()
  }

  const printTableStyle: React.CSSProperties = {
    width: '100%',
    borderCollapse: 'collapse',
    pageBreakInside: 'auto',
  }

  const printTheadStyle: React.CSSProperties = { display: 'table-header-group' }
  const printTfootStyle: React.CSSProperties = {
    display: 'table-footer-group',
    pageBreakInside: 'avoid',
    breakInside: 'avoid',
  }

  const printThStyle = (align: 'left' | 'right' = 'left'): React.CSSProperties => ({
    backgroundColor: '#2563eb',
    color: '#ffffff',
    border: '1px solid #cbd5e1',
    padding: '8px 12px',
    fontWeight: 600,
    textAlign: align,
  })

  const printPdfCss = `
    .print-report-table thead { display: table-header-group; }
    .print-report-table tfoot { display: table-footer-group; page-break-inside: avoid; break-inside: avoid; }
    .print-report-table tbody tr { page-break-inside: avoid; break-inside: avoid; }
    .print-table-summary-row { page-break-inside: avoid; break-inside: avoid; }
  `

  const renderPrintTable = () => {
    const tdPrint = 'border border-slate-300 px-3 py-2 text-slate-700'
    const tdPrintNum = 'border border-slate-300 px-3 py-2 text-right font-mono text-slate-700'

    return (
      <table className="w-full text-sm print-report-table" style={printTableStyle}>
        <thead style={printTheadStyle}>
          <tr>
            <th style={printThStyle('left')}>S.No</th>
            <th style={printThStyle('left')}>Account No</th>
            <th style={printThStyle('left')}>Account Name</th>
            <th style={printThStyle('right')}>Previous Budget</th>
            <th style={printThStyle('right')}>Current Budget</th>
            <th style={printThStyle('right')}>Running Balance</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.accountId} className={index % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
              <td className={tdPrint}>{index + 1}</td>
              <td className={`${tdPrint} font-mono`}>{row.accountCode}</td>
              <td className={tdPrint}>{row.accountName}</td>
              <td className={tdPrintNum}>{formatPrintAmount(row.previousBudget)}</td>
              <td className={tdPrintNum}>{formatPrintAmount(row.currentBudget)}</td>
              <td className={`${tdPrintNum} font-bold ${runningBalanceColorClass(row.runningBalance, row.currentBudget)}`}>
                {formatRunningBalance(row.runningBalance)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot style={printTfootStyle}>
          <tr className="bg-slate-200 font-bold print-table-summary-row">
            <td colSpan={3} className={`${tdPrint} text-right`}>
              Total
            </td>
            <td className={tdPrintNum}>{formatBalance(totalPrevious)}</td>
            <td className={tdPrintNum}>{formatBalance(totalCurrent)}</td>
            <td className={`${tdPrintNum} ${runningBalanceColorClass(totalRunning, totalCurrent)}`}>
              {formatRunningBalance(totalRunning)}
            </td>
          </tr>
        </tfoot>
      </table>
    )
  }

  return (
    <div className="w-full min-w-0 space-y-4 p-4 font-[var(--aq-font-sans)] text-[var(--aq-color-text)]" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onCancel}
            className="aq-button--quiet grid h-8 w-8 shrink-0 place-items-center border-0 bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-focus)]"
            aria-label="Back to list"
          >
            <ArrowLeft size={16} aria-hidden="true" />
          </button>
          <div className="min-w-0">
            <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-[7px] text-[11px] leading-[16.5px] text-[var(--aq-color-muted)]">
              <span>Workspace</span>
              <ChevronRight size={12} strokeWidth={1.65} className="shrink-0" aria-hidden="true" />
              <span>Finance</span>
              <ChevronRight size={12} strokeWidth={1.65} className="shrink-0" aria-hidden="true" />
              <span>Budgets</span>
              <ChevronRight size={12} strokeWidth={1.65} className="shrink-0" aria-hidden="true" />
              <strong aria-current="page" className="font-normal">{currentBudgetId ? 'Edit Budget' : 'New Budget'}</strong>
            </nav>
            <h1 className="aq-heading !text-2xl">
              {currentBudgetId ? 'Edit Budget' : 'New Budget'}
            </h1>
            <p className="aq-muted mt-[5px] text-xs leading-[18px]">
              Define budget by business unit, financial year, and account lines.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap justify-end">
          <Button
            variant="outline"
            size="sm"
            className="aq-button aq-button--secondary inline-flex h-9 !min-h-[36px] items-center justify-center gap-[7px] !px-[13px] !text-xs"
            onClick={handlePrintPreview}
            disabled={loadingBudget || loadingRunningBalances || !hasPrintData}
          >
            <Printer size={14} className="mr-2" /> Print
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="aq-button aq-button--secondary inline-flex h-9 !min-h-[36px] items-center justify-center gap-[7px] !px-[13px] !text-xs"
            onClick={exportToXl}
            disabled={loadingBudget || loadingRunningBalances || !hasPrintData}
          >
            <FileSpreadsheet size={14} className="mr-2" /> Export xl
          </Button>
          <button type="button" onClick={onCancel} className="aq-button aq-button--secondary h-[38px] !min-h-[38px] !px-[13px] !text-xs">
            Cancel
          </button>
          {!isApprovedReadOnly && (
            <button
              type="button"
              onClick={handleSave}
              disabled={!canSave}
              className="aq-button aq-button--success inline-flex h-[38px] !min-h-[38px] items-center justify-center gap-[7px] !px-[13px] !text-xs !font-medium disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? <Loader className="w-4 h-4 animate-spin" /> : null}
              Save
            </button>
          )}
        </div>
      </div>

      <div className="aq-surface flex min-w-0 flex-col gap-4 overflow-hidden p-4">
      {error && <div className="rounded-[var(--aq-radius-control)] border border-[var(--aq-color-danger-soft)] bg-[var(--aq-color-danger-soft)] px-3 py-2 text-sm text-[var(--aq-color-danger)]">{error}</div>}

      <div className="border-b border-[var(--aq-color-border)] pb-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className={BUDGET_LABEL_CLASS}>
              Business Unit <span className="text-[var(--aq-color-danger)]">*</span>
            </label>
            <select
              value={businessUnitId}
              onChange={(e) => {
                setBusinessUnitId(e.target.value)
                setFinancialYearId('')
                setRows([])
                setCurrentBudgetId(null)
                setIsPersistedApproved(false)
              }}
              disabled={isApprovedReadOnly || (buScopeLocked && businessUnits.length === 1)}
              className={fieldErrors.businessUnitId ? BUDGET_ERROR_CLASS : BUDGET_SELECT_CLASS}
            >
              <option value="">Select Business Unit</option>
              {businessUnits.map((bu) => (
                <option key={bu.id} value={String(bu.id)}>
                  {bu.name} {bu.code ? `(${bu.code})` : ''}
                </option>
              ))}
            </select>
            {fieldErrors.businessUnitId && (
              <p className="mt-1 text-xs text-[var(--aq-color-danger)]">{fieldErrors.businessUnitId}</p>
            )}
          </div>

          <div>
            <label className={BUDGET_LABEL_CLASS}>
              Financial Year <span className="text-[var(--aq-color-danger)]">*</span>
            </label>
            <select
              value={financialYearId}
              onChange={(e) => setFinancialYearId(e.target.value)}
              disabled={isApprovedReadOnly || !businessUnitId}
              className={fieldErrors.financialYearId ? BUDGET_ERROR_CLASS : BUDGET_SELECT_CLASS}
            >
              <option value="">Select Financial Year</option>
              {filteredFiscalYears.map((fy) => (
                <option key={fy.id} value={String(fy.id)}>
                  {fy.yearLabel || fy.year_label || fy.name || fy.id}
                </option>
              ))}
            </select>
            {fieldErrors.financialYearId && (
              <p className="mt-1 text-xs text-[var(--aq-color-danger)]">{fieldErrors.financialYearId}</p>
            )}
          </div>

          <div>
            <label className={BUDGET_LABEL_CLASS}>
              Budget Name <span className="text-[var(--aq-color-danger)]">*</span>
            </label>
            <input
              type="text"
              value={budgetName}
              onChange={(e) => setBudgetName(e.target.value)}
              placeholder="e.g. Operations Budget 2026"
              disabled={isApprovedReadOnly}
              className={fieldErrors.budgetName ? BUDGET_ERROR_CLASS : BUDGET_FIELD_CLASS}
            />
            {fieldErrors.budgetName && (
              <p className="mt-1 text-xs text-[var(--aq-color-danger)]">{fieldErrors.budgetName}</p>
            )}
          </div>

          <div>
            <label className={BUDGET_LABEL_CLASS}>Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as BudgetStatus)}
              disabled={isApprovedReadOnly}
              className={BUDGET_SELECT_CLASS}
            >
              {BUDGET_STATUS_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="max-h-[420px] overflow-auto border-y border-[var(--aq-color-border)]">
        {loadingBudget ? (
          <div className="aq-muted flex items-center justify-center gap-2 py-12 text-sm">
            <Loader className="h-5 w-5 animate-spin text-[var(--aq-color-primary)]" /> Loading budget...
          </div>
        ) : (
          <table className="aq-table w-full min-w-[900px] border-collapse text-xs">
            <thead className="sticky top-0 z-10">
              <tr>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal">S.No</th>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal">Account No</th>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal">Account Name</th>
                <th className="h-9 px-[17px] py-[9px] text-end text-[11px] font-normal">Previous Budget</th>
                <th className="h-9 px-[17px] py-[9px] text-end text-[11px] font-normal">Current Budget</th>
                <th className="h-9 px-[17px] py-[9px] text-end text-[11px] font-normal">
                  Running Balance
                  {loadingRunningBalances && (
                    <Loader className="ms-1 inline h-3.5 w-3.5 animate-spin text-[var(--aq-color-muted)]" />
                  )}
                </th>
                {!isApprovedReadOnly && <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal" />}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={isApprovedReadOnly ? 6 : 7} className="px-[17px] py-8 text-center text-sm text-[var(--aq-color-muted)]">
                    No accounts added. Select an account below and click + Add.
                  </td>
                </tr>
              ) : (
                rows.map((row, index) => (
                  <tr key={row.accountId}>
                    <td className="px-[17px] py-2 text-[13px]">{index + 1}</td>
                    <td className="px-[17px] py-2 font-[var(--aq-font-mono)] text-[13px]">{row.accountCode}</td>
                    <td className="px-[17px] py-2 text-[13px]">{row.accountName}</td>
                    <td className="px-[17px] py-2 text-end text-[13px] tabular-nums">
                      {formatAmount(row.previousBudget, decimalPlaces)}
                    </td>
                    <td className="px-[17px] py-2">
                      {isApprovedReadOnly ? (
                        <span className="block text-end text-[13px] tabular-nums">
                          {formatAmount(row.currentBudget, decimalPlaces)}
                        </span>
                      ) : (
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={row.currentBudget}
                          onChange={(e) =>
                            updateRowCurrentBudget(row.accountId, parseFloat(e.target.value) || 0)
                          }
                          className="aq-input h-8 !min-h-0 w-full min-w-[120px] !px-2 !py-1 text-end text-[13px]"
                        />
                      )}
                    </td>
                    <td
                      className={`px-[17px] py-2 text-end font-[var(--aq-font-mono)] text-[13px] font-medium tabular-nums ${runningBalanceColorClass(row.runningBalance, row.currentBudget)}`}
                    >
                      {formatRunningBalance(row.runningBalance)}
                    </td>
                    {!isApprovedReadOnly && (
                      <td className="px-[17px] py-2">
                        <button
                          type="button"
                          onClick={() => removeRow(row.accountId)}
                          className="grid h-8 w-8 place-items-center rounded-[var(--aq-radius-control)] border-0 bg-transparent p-0 text-[var(--aq-color-danger)] transition-colors hover:bg-[var(--aq-color-danger-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-danger)]"
                          aria-label="Remove row"
                        >
                          <Trash2 size={16} strokeWidth={1.65} />
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
              {rows.length > 0 && (
                <tr className="sticky bottom-0 border-t border-[var(--aq-color-border)] bg-[var(--aq-color-surface-subtle)] font-medium">
                  <td className="px-[17px] py-2 text-[13px]" colSpan={3}>
                    Total
                  </td>
                  <td className="px-[17px] py-2 text-end text-[13px] tabular-nums">
                    {formatAmount(totalPrevious, decimalPlaces)}
                  </td>
                  <td className="px-[17px] py-2 text-end text-[13px] tabular-nums">
                    {formatAmount(totalCurrent, decimalPlaces)}
                  </td>
                  <td
                    className={`px-[17px] py-2 text-end font-[var(--aq-font-mono)] text-[13px] tabular-nums ${runningBalanceColorClass(totalRunning, totalCurrent)}`}
                  >
                    {formatRunningBalance(totalRunning)}
                  </td>
                  {!isApprovedReadOnly && <td className="px-[17px] py-2" />}
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
      {fieldErrors.rows && <p className="text-xs text-[var(--aq-color-danger)]">{fieldErrors.rows}</p>}

      {!isApprovedReadOnly && (
      <div className="border-t border-[var(--aq-color-border)] pt-4">
        <label className={BUDGET_LABEL_CLASS}>Accounts</label>
        <div className="flex flex-col sm:flex-row gap-2 items-start sm:items-end">
          <div ref={accountDropdownRef} className="relative flex-1 w-full">
            <div className="flex h-[38px] items-center gap-2 rounded-[var(--aq-radius-control)] border border-[var(--aq-color-control-border)] bg-[var(--aq-color-surface)] px-[10px] transition-colors hover:border-[var(--aq-color-primary)] focus-within:outline focus-within:outline-2 focus-within:outline-[var(--aq-color-focus)] focus-within:outline-offset-2">
              <Search size={15} className="shrink-0 text-[var(--aq-color-muted)]" aria-hidden="true" />
              <input
                type="text"
                value={accountSearch}
                onChange={(e) => {
                  setAccountSearch(e.target.value)
                  setAccountDropdownOpen(true)
                  if (!e.target.value) setSelectedAccountId('')
                }}
                onFocus={() => setAccountDropdownOpen(true)}
                disabled={!businessUnitId || loadingAccounts}
                placeholder={
                  !businessUnitId
                    ? 'Select a Business Unit first'
                    : loadingAccounts
                      ? 'Loading accounts...'
                      : 'Search by account code or name...'
                }
                className="aq-input h-full !min-h-0 min-w-0 flex-1 !border-0 !bg-transparent !px-0 !py-0 !text-[13px] focus:!outline-none focus-visible:!outline-none"
              />
            </div>
            {accountDropdownOpen && businessUnitId && !loadingAccounts && (
              <div className="absolute inset-x-0 top-full z-50 mt-1 flex max-h-56 flex-col overflow-hidden rounded-[var(--aq-radius-control)] border border-[var(--aq-color-border)] bg-[var(--aq-color-surface-raised)] shadow-[var(--aq-shadow-popover)]">
                <div className="overflow-y-auto max-h-48">
                  {filteredAccounts.length === 0 ? (
                    <div className="aq-muted px-3 py-2 text-[13px]">No accounts found</div>
                  ) : (
                    filteredAccounts.slice(0, 50).map((acc) => (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => {
                          setSelectedAccountId(acc.id)
                          setAccountSearch(`${acc.code} - ${acc.name}`)
                          setAccountDropdownOpen(false)
                        }}
                        className={`w-full px-3 py-2 text-start text-[13px] transition-colors hover:bg-[var(--aq-color-primary-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--aq-color-focus)] ${
                          selectedAccountId === acc.id ? 'bg-[var(--aq-color-primary-soft)] text-[var(--aq-color-primary)]' : ''
                        }`}
                      >
                        <span className="font-medium">{acc.code}</span>
                        <span className="aq-muted ms-2">{acc.name}</span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={handleAddAccount}
            disabled={!selectedAccountId || !businessUnitId || !financialYearId}
            className="aq-button aq-button--primary inline-flex h-[38px] !min-h-[38px] shrink-0 items-center justify-center gap-[7px] !px-[13px] !text-xs disabled:cursor-not-allowed disabled:opacity-50"
            title={selectedAccount ? `Add ${selectedAccount.code}` : 'Add account'}
          >
            <Plus className="w-4 h-4" /> Add
          </button>
        </div>
        {fieldErrors.account && (
          <p className="mt-1 text-xs text-[var(--aq-color-danger)]">{fieldErrors.account}</p>
        )}
      </div>
      )}

      </div>

      {showPrintPreview && (
        <div className={`${SI_PRINT_OVERLAY} !bg-[var(--aq-color-overlay)]`}>
          <div className={`${SI_PRINT_PANEL_LG} !rounded-[var(--aq-radius-dialog)] !border-[var(--aq-color-border)] !bg-[var(--aq-color-surface)] !shadow-[var(--aq-shadow-popover)]`}>
            <div className={`${SI_PRINT_HEADER} border-[var(--aq-color-border)] bg-[var(--aq-color-surface)]`}>
              <h3 className={SI_PRINT_TITLE}>Print Budget Preview</h3>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setShowPrintPreview(false)} className="aq-button aq-button--secondary h-[38px] !min-h-[38px] !px-[13px] !text-xs">
                  Close
                </button>
                <button type="button" onClick={downloadPrintPdf} className="aq-button aq-button--primary inline-flex h-[38px] !min-h-[38px] items-center justify-center gap-[7px] !px-[13px] !text-xs">
                  <Download size={14} className="mr-2" />
                  Download PDF
                </button>
              </div>
            </div>

            <div className={`${SI_PRINT_BODY_SCROLL} min-h-0 print-budget-scroll`}>
              <div className="print-budget-container">
                <style>{printPdfCss}</style>
                <div className="mb-8 pb-6">
                  <div className="flex justify-between items-start mb-6 pb-6 border-b-2 border-slate-300">
                    <div className="flex-1 flex justify-start">
                      {logoUrl ? (
                        <img src={logoUrl} alt="Company Logo" style={{ maxHeight: '80px', width: 'auto' }} />
                      ) : (
                        <div style={{ width: 150, height: 80 }} />
                      )}
                    </div>
                    <div className="flex-1 text-center">
                      <h1 className="text-2xl font-bold text-slate-900 mb-1">BUDGET</h1>
                      <p className="text-slate-500 text-xs uppercase tracking-widest">FINANCIAL REPORT</p>
                      <p className="text-slate-600 text-sm mt-2">{budgetName || 'Budget'}</p>
                    </div>
                    <div className="flex-1 flex justify-end">
                      {logoUrl ? (
                        <img src={logoUrl} alt="Company Logo" style={{ maxHeight: '80px', width: 'auto' }} />
                      ) : (
                        <div style={{ width: 150, height: 80 }} />
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-6">
                    <div className="space-y-2 text-sm">
                      <div className="flex">
                        <span className="font-semibold text-slate-700 w-40">Business Unit:</span>
                        <span className="text-slate-600">{selectedBusinessUnitName}</span>
                      </div>
                      <div className="flex">
                        <span className="font-semibold text-slate-700 w-40">Financial Year:</span>
                        <span className="text-slate-600">{financialYearLabel}</span>
                      </div>
                      <div className="flex">
                        <span className="font-semibold text-slate-700 w-40">Budget Name:</span>
                        <span className="text-slate-600">{budgetName}</span>
                      </div>
                      <div className="flex">
                        <span className="font-semibold text-slate-700 w-40">Status:</span>
                        <span className="text-slate-600">{status}</span>
                      </div>
                    </div>
                    <div className="space-y-2 text-sm">
                      <div className="flex">
                        <span className="font-semibold text-slate-700 w-40">Generated:</span>
                        <span className="text-slate-600">{new Date().toLocaleString()}</span>
                      </div>
                      <div className="flex">
                        <span className="font-semibold text-slate-700 w-40">Running Balance Period:</span>
                        <span className="text-slate-600">{runningBalancePeriodLabel}</span>
                      </div>
                      <div className="flex">
                        <span className="font-semibold text-slate-700 w-40">Currency:</span>
                        <span className="text-slate-600 font-mono">{baseCurrency}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {renderPrintTable()}

                <div className="mt-6 pt-4 border-t text-center text-xs text-slate-500">
                  <p>
                    This is a computer-generated report. Data printed from Budget on{' '}
                    {new Date().toLocaleString()}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[var(--aq-color-border)] bg-[var(--aq-color-surface)] p-4">
              <button type="button" onClick={() => setShowPrintPreview(false)} className="aq-button aq-button--secondary h-[38px] !min-h-[38px] !px-[13px] !text-xs">
                Close Preview
              </button>
              <button type="button" onClick={downloadPrintPdf} className="aq-button aq-button--primary inline-flex h-[38px] !min-h-[38px] items-center justify-center gap-[7px] !px-[13px] !text-xs">
                <Download size={14} className="mr-2" />
                Download PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
