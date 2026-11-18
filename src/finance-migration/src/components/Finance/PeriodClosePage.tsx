/**
 * Financial Year Close — layout aligned with legacy Year Closing screen.
 * Uses trial balance API for account balances (fiscal period start → current date).
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronRight, FileSpreadsheet, Printer, Search } from 'lucide-react'
import * as XLSX from 'xlsx'
import { useAuth } from '@/context/AuthContext'
import { getFinanceSettings } from '@/services/financeSettingsApi'
import { getTrialBalance, type TrialBalanceEntry } from '@/services/trialBalanceApi'
import { type FiscalYearRecord } from '@/services/fiscalYearsApi'
import { closeAccountingYear } from '@/services/yearCloseApi'
import {
  fetchUnpostedVoucherSummary,
  type UnpostedVoucherSummary,
} from '@/services/unpostedVouchersApi'
import { getCustomers } from '@/services/customerApi'
import { procurementApi } from '@/services/procurementApi'
import { useLocalizationStore } from '@/stores/localizationStore'
import { formatLocalizedAmount, type CurrencyFormatSettings } from '@/utils/amountFormat'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

import { getResourcesAsArray, getOrgSettings } from '../../services/orgSettingsApi'
import dayjs from 'dayjs'

function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

function formatFyOptionLabel(startDate: string, endDate: string): string {
  const fmt = (iso: string) => {
    const d = new Date(`${iso}T00:00:00`)
    if (Number.isNaN(d.getTime())) return iso
    const day = String(d.getDate()).padStart(2, '0')
    const mon = d.toLocaleString('en-GB', { month: 'short' })
    const yy = String(d.getFullYear()).slice(-2)
    return `${day} ${mon} ${yy}`
  }
  return `${fmt(startDate)} - ${fmt(endDate)}`
}

function periodEndDate(fyEnd: string): string {
  const today = todayIso()
  return today < fyEnd ? today : fyEnd
}

function dayAfter(iso: string): string {
  const d = new Date(`${iso}T12:00:00`)
  d.setDate(d.getDate() + 1)
  return d.toISOString().slice(0, 10)
}

type FiscalYearOption = {
  id: string
  startDate: string
  endDate: string
  is_closed?: boolean
  businessUnitId?: string | null
}

/** Opening year must start the day after the closing fiscal year end date. */
function isValidNextOpeningFiscalYear(
  closingFy: FiscalYearOption,
  candidate: FiscalYearOption,
): boolean {
  if (candidate.id === closingFy.id) return false
  if (candidate.is_closed) return false
  if (
    closingFy.businessUnitId &&
    candidate.businessUnitId &&
    candidate.businessUnitId !== closingFy.businessUnitId
  ) {
    return false
  }
  return candidate.startDate === dayAfter(closingFy.endDate)
}

/** Display order: Assets → Liabilities → Equity → Income → Expenses → Other */
function accountTypeSortOrder(accountType: string): number {
  const t = String(accountType || '').trim().toLowerCase()
  if (t === 'assets' || t === 'asset' || t.includes('asset')) return 1
  if (t === 'liabilities' || t === 'liability' || t.includes('liabilit')) return 2
  if (t === 'equity' || t.includes('equity')) return 3
  if (t === 'income' || t === 'revenue' || t.includes('income') || t.includes('revenue')) return 4
  if (t === 'expenses' || t === 'expense' || t.includes('expense')) return 5
  return 6
}

function isAssetOrLiabilityAccountType(accountType: string): boolean {
  const order = accountTypeSortOrder(accountType)
  return order === 1 || order === 2
}

function isEquityAccountType(accountType: string): boolean {
  return accountTypeSortOrder(accountType) === 3
}

function isIncomeAccountType(accountType: string): boolean {
  return accountTypeSortOrder(accountType) === 4
}

function isExpenseAccountType(accountType: string): boolean {
  return accountTypeSortOrder(accountType) === 5
}

function periodBalanceFromTrialRow(row: TrialBalanceEntry): number {
  return row.balance != null && !Number.isNaN(Number(row.balance))
    ? Number(row.balance)
    : Number(row.debit ?? 0) - Number(row.credit ?? 0)
}

/** Net profit/loss = total income − total expenses (matches P&L net profit amount). */
function retainedEarningsFromTrialBalance(rows: TrialBalanceEntry[]): number {
  let totalIncome = 0
  let totalExpenses = 0
  for (const row of rows) {
    const periodBal = periodBalanceFromTrialRow(row)
    if (isIncomeAccountType(row.account_type)) {
      totalIncome += -periodBal
    } else if (isExpenseAccountType(row.account_type)) {
      totalExpenses += periodBal
    }
  }
  return Math.round((totalIncome - totalExpenses) * 10000) / 10000
}

/**
 * Opening-balance closing net for retained earnings (same as A/L rows):
 * positive → debit, negative → credit (profit is credit → negative net).
 */
function retainedEarningsClosingNet(rows: TrialBalanceEntry[]): number {
  return Math.round(-retainedEarningsFromTrialBalance(rows) * 10000) / 10000
}

function isRetainedEarningsAccount(row: {
  account_name?: string
  account_code?: string
}): boolean {
  const name = String(row.account_name || '').toLowerCase()
  const code = String(row.account_code || '').toLowerCase()
  return /retained/.test(name) || /retained/.test(code)
}

function closingNetFromTrialRow(row: TrialBalanceEntry): number {
  const openingBal =
    row.opening_balance != null && !Number.isNaN(Number(row.opening_balance))
      ? Number(row.opening_balance)
      : Number(row.opening_debit ?? 0) - Number(row.opening_credit ?? 0)
  const periodBal =
    row.balance != null && !Number.isNaN(Number(row.balance))
      ? Number(row.balance)
      : Number(row.debit ?? 0) - Number(row.credit ?? 0)
  return openingBal + periodBal
}

function rowMatchesAccountSearch(
  row: {
    account_type?: string
    account_name?: string
    account_code?: string
    particular?: string
    partner?: string
  },
  query: string,
): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return false
  const haystack = [
    row.account_type,
    row.account_name,
    row.account_code,
    row.particular,
    row.partner,
  ]
    .map((s) => String(s ?? '').toLowerCase())
    .join(' ')
  return haystack.includes(q)
}

const PeriodClosePage: React.FC = () => {
  const { organization, user, language } = useAuth()
  const MENU_ID = 1107

  const [resources, setResources] = useState<Record<string, string>>({})
  const getResource = (key: string, fallback: string): string => resources[key] ?? fallback
  const orgId = organization?.id?.toString() || user?.organization_id?.toString() || ''

  const [fiscalYears, setFiscalYears] = useState<FiscalYearRecord[]>([])
  const [selectedFyId, setSelectedFyId] = useState('')
  const [remarks, setRemarks] = useState('')
  const [accounts, setAccounts] = useState<TrialBalanceEntry[]>([])
  const [loadingFy, setLoadingFy] = useState(true)
  const [loadingTb, setLoadingTb] = useState(false)
  const [closing, setClosing] = useState(false)
  const [unpostedSummary, setUnpostedSummary] = useState<UnpostedVoucherSummary>({
    hasUnposted: false,
    items: [],
    totalPending: 0,
  })
  const [unpostedModalOpen, setUnpostedModalOpen] = useState(false)
  const [accountSearch, setAccountSearch] = useState('')
  const [closeYearModalOpen, setCloseYearModalOpen] = useState(false)
  const [closeYearValidation, setCloseYearValidation] = useState<string | null>(null)
  const [modalClosingFyId, setModalClosingFyId] = useState('')
  const [modalOpeningFyId, setModalOpeningFyId] = useState('')
  const [modalAccounts, setModalAccounts] = useState<TrialBalanceEntry[]>([])
  const [loadingModalTb, setLoadingModalTb] = useState(false)
  const [partnerByAccountId, setPartnerByAccountId] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)

  const [dateFormat, setDateFormat] = useState('DD-MM-YYYY')
  
  const decimalPlaces = useLocalizationStore((s) => s.decimalPlaces)
  const decimalSeparator = useLocalizationStore((s) => s.decimalSeparator)
  const thousandSeparator = useLocalizationStore((s) => s.thousandSeparator)
  const currencyPosition = useLocalizationStore((s) => s.currencyPosition)
  const currencySymbol = useLocalizationStore((s) => s.currencySymbol)

  const currencyFormatSettings = useMemo<CurrencyFormatSettings>(
    () => ({
      decimalPlaces,
      decimalSeparator,
      thousandSeparator,
      currencyPosition,
      currencySymbol: (currencySymbol || '₹').trim(),
    }),
    [decimalPlaces, decimalSeparator, thousandSeparator, currencyPosition, currencySymbol],
  )

  const formatNum = useCallback(
    (value: number) => formatLocalizedAmount(value, currencyFormatSettings),
    [currencyFormatSettings],
  )

  /** closingNet sign: negative (credit/profit) → leading minus; positive (debit/loss) → plain amount. */
  const formatRetainedEarningClosingNet = useCallback(
    (closingNet: number) => {
      if (Math.abs(closingNet) < 0.0001) return formatNum(0)
      if (closingNet < 0) return `-${formatNum(Math.abs(closingNet))}`
      return formatNum(closingNet)
    },
    [formatNum],
  )

  const selectedFy = useMemo(
    () => fiscalYears.find((fy) => fy.id === selectedFyId) ?? null,
    [fiscalYears, selectedFyId],
  )

  const activeFiscalYears = useMemo(
    () => fiscalYears.filter((fy) => fy.is_closed !== true),
    [fiscalYears],
  )

  const modalClosingFy = useMemo(
    () => fiscalYears.find((fy) => fy.id === modalClosingFyId) ?? null,
    [fiscalYears, modalClosingFyId],
  )

  const modalOpeningFy = useMemo(
    () => fiscalYears.find((fy) => fy.id === modalOpeningFyId) ?? null,
    [fiscalYears, modalOpeningFyId],
  )

  const requiredOpeningStartDate = useMemo(
    () => (modalClosingFy ? dayAfter(modalClosingFy.endDate) : ''),
    [modalClosingFy],
  )

  const nextFiscalYearOptions = useMemo(() => {
    if (!modalClosingFy) return []
    return fiscalYears
      .filter((fy) => isValidNextOpeningFiscalYear(modalClosingFy, fy))
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
  }, [fiscalYears, modalClosingFy])

  const isOpeningYearInvalid = useMemo(() => {
    if (!modalClosingFy || !closeYearModalOpen) return false
    if (!modalOpeningFyId || nextFiscalYearOptions.length === 0) return true
    if (!modalOpeningFy) return true
    return modalOpeningFy.startDate !== requiredOpeningStartDate
  }, [
    modalClosingFy,
    closeYearModalOpen,
    modalOpeningFyId,
    nextFiscalYearOptions.length,
    modalOpeningFy,
    requiredOpeningStartDate,
  ])

  const hasUnposted = unpostedSummary.hasUnposted

  const loadFiscalYears = useCallback(async () => {
    if (!orgId) return
    setLoadingFy(true)
    setError(null)
    try {
      const settings = await getFinanceSettings(orgId)
      const rows = (settings?.fiscalYears || []).map((fy: Record<string, unknown>) => ({
        id: String(fy.id),
        name: String(fy.name || fy.year_label || ''),
        startDate: String(fy.startDate || fy.start_date || '').slice(0, 10),
        endDate: String(fy.endDate || fy.end_date || '').slice(0, 10),
        is_closed: Boolean(fy.is_closed),
        businessUnitId: fy.businessUnitId != null ? String(fy.businessUnitId) : null,
        businessUnitName: fy.businessUnitName != null ? String(fy.businessUnitName) : null,
      }))
      setFiscalYears(rows)
      const open = rows.filter((fy) => fy.is_closed !== true)
      setSelectedFyId((prev) => {
        if (prev && open.some((fy) => fy.id === prev)) return prev
        return open[0]?.id ?? ''
      })
    } catch {
      setError(getResource('error.loadFiscalYears', 'Failed to load fiscal years'))
      setFiscalYears([])
    } finally {
      setLoadingFy(false)
    }
  }, [orgId])

  useEffect(() => {
    void loadFiscalYears()
  }, [loadFiscalYears])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      if (!organization) return
      try {
        const orgId = organization.id?.toString()
        const rows = await getResourcesAsArray(orgId || '', language || 'en', MENU_ID)
        const map: Record<string, string> = {}
        rows.forEach((r: any) => {
          if (r?.resource_key) map[String(r.resource_key)] = String(r.resource_value ?? '')
        })
        if (!cancelled) setResources(map)
      } catch (err) {
        console.warn('[PeriodClosePage] Failed to load resources', err)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [organization, language])

  //
  //Load organization settings
    useEffect(() => {
    const loadOrganizationSettings = async () => {
      try {
        if (!organization?.id) return
  
        const settings = await getOrgSettings(
          organization.id.toString()
        )
  
        console.log(
          '[SalesReturnPage] Org Settings:',
          settings
        )
  
        if (settings?.dateFormat) {
          setDateFormat('DD-MM-YYYY')
        }
      } catch (err) {
        console.error(
          '[SalesReturnPage] Failed loading org settings',
          err
        )
      }
    }
  
    loadOrganizationSettings()
  }, [organization])
  
  const formatDate = (dateValue: any) => {
    if (!dateValue) return ''
    return dayjs(dateValue).format(dateFormat)
  }
  //

  const loadTrialBalance = useCallback(async () => {
    if (!orgId || !selectedFy) return
    setLoadingTb(true)
    setError(null)
    try {
      const dateFrom = selectedFy.startDate
      const dateTo = periodEndDate(selectedFy.endDate)
      const buId = selectedFy.businessUnitId || undefined

      const tb = await getTrialBalance(orgId, {
        businessUnitId: buId,
        dateFrom,
        dateTo,
        level: 'account',
      })

      if (tb.success) {
        setAccounts(tb.data || [])
      } else {
        setAccounts([])
        setError('Failed to load account balances')
      }

      const partnerMap: Record<string, string> = {}
      try {
        const customersRaw = await getCustomers(buId || undefined)
        const customers = Array.isArray(customersRaw) ? customersRaw : []
        for (const c of customers) {
          const accountId = c.glAccountId || c.gl_account_id
          const name = c.name
          if (accountId && name) partnerMap[String(accountId)] = String(name)
        }
      } catch {
        /* partner names optional */
      }
      if (buId) {
        try {
          const suppliers = await procurementApi.getSuppliers(orgId, buId)
          for (const s of suppliers) {
            const accountId = s.account_id || s.gl_account
            const name = s.name
            if (accountId && name && !partnerMap[String(accountId)]) {
              partnerMap[String(accountId)] = String(name)
            }
          }
        } catch {
          /* partner names optional */
        }
      }
      setPartnerByAccountId(partnerMap)

      const unposted = await fetchUnpostedVoucherSummary(orgId, buId, {
        dateFrom: selectedFy.startDate,
        dateTo: periodEndDate(selectedFy.endDate),
      })
      setUnpostedSummary(unposted)
    } catch {
      setError('Failed to load trial balance')
      setAccounts([])
      setPartnerByAccountId({})
      setUnpostedSummary({ hasUnposted: false, items: [], totalPending: 0 })
    } finally {
      setLoadingTb(false)
    }
  }, [orgId, selectedFy])

  const loadModalTrialBalance = useCallback(async () => {
    if (!orgId || !modalClosingFy) return
    setLoadingModalTb(true)
    try {
      const dateFrom = modalClosingFy.startDate
      const dateTo = periodEndDate(modalClosingFy.endDate)
      const buId = modalClosingFy.businessUnitId || undefined
      const tb = await getTrialBalance(orgId, {
        businessUnitId: buId,
        dateFrom,
        dateTo,
        level: 'account',
      })
      setModalAccounts(tb.success ? tb.data || [] : [])
    } catch {
      setModalAccounts([])
    } finally {
      setLoadingModalTb(false)
    }
  }, [orgId, modalClosingFy])

  useEffect(() => {
    if (closeYearModalOpen && modalClosingFy) {
      void loadModalTrialBalance()
    } else {
      setModalAccounts([])
    }
  }, [closeYearModalOpen, modalClosingFy, loadModalTrialBalance])

  useEffect(() => {
    if (!closeYearModalOpen || !modalClosingFy) return
    if (nextFiscalYearOptions.length === 0) {
      setModalOpeningFyId('')
      return
    }
    if (!nextFiscalYearOptions.some((fy) => fy.id === modalOpeningFyId)) {
      setModalOpeningFyId(nextFiscalYearOptions[0].id)
    }
  }, [closeYearModalOpen, modalClosingFy, nextFiscalYearOptions, modalOpeningFyId])

  useEffect(() => {
    setAccountSearch('')
    setCloseYearValidation(null)
    if (selectedFy) void loadTrialBalance()
    else {
      setAccounts([])
      setPartnerByAccountId({})
      setUnpostedSummary({ hasUnposted: false, items: [], totalPending: 0 })
    }
  }, [selectedFy, loadTrialBalance])

  const gridRows = useMemo(() => {
    const rows = accounts.map((row) => {
      const rawDebit = Number(row.debit ?? 0)
      const rawCredit = Number(row.credit ?? 0)
      // Same as Trial Balance API: balance = debit − credit (positive → debit column)
      const balance =
        row.balance != null && !Number.isNaN(Number(row.balance))
          ? Number(row.balance)
          : rawDebit - rawCredit
      const displayDebit = balance > 0 ? balance : 0
      const displayCredit = balance < 0 ? Math.abs(balance) : 0
      return {
        ...row,
        balance,
        displayDebit,
        displayCredit,
        particular: `${row.account_name}(${row.account_code})`,
        partner: partnerByAccountId[row.account_id] || '',
      }
    })
    return rows
      .filter((r) => Math.abs(r.balance) >= 0.0001)
      .sort((a, b) => {
      const typeOrder = accountTypeSortOrder(a.account_type) - accountTypeSortOrder(b.account_type)
      if (typeOrder !== 0) return typeOrder
      return String(a.account_code || '').localeCompare(String(b.account_code || ''), undefined, {
        numeric: true,
      })
    })
  }, [accounts, partnerByAccountId])

  /** Net column totals — matches Trial Balance grand totals */
  const totals = useMemo(() => {
    return gridRows.reduce(
      (acc, r) => ({
        debit: acc.debit + (r.balance > 0 ? r.balance : 0),
        credit: acc.credit + (r.balance < 0 ? Math.abs(r.balance) : 0),
      }),
      { debit: 0, credit: 0 },
    )
  }, [gridRows])

  /** Permanent balances — Assets, Liabilities, and non-retained Equity. */
  const openingBalanceRows = useMemo(() => {
    const retainedSource = modalAccounts.find(isRetainedEarningsAccount)
    const rows = modalAccounts
      .filter(
        (row) =>
          (isAssetOrLiabilityAccountType(row.account_type) ||
            isEquityAccountType(row.account_type)) &&
          row.account_id !== retainedSource?.account_id,
      )
      .map((row) => {
        const closingNet = closingNetFromTrialRow(row)
        return {
          ...row,
          closingNet,
          particular: `${row.account_name}(${row.account_code})`,
          partner: partnerByAccountId[row.account_id] || '',
        }
      })
      .filter((r) => Math.abs(r.closingNet) >= 0.0001)

    return rows.sort((a, b) => {
      const typeOrder = accountTypeSortOrder(a.account_type) - accountTypeSortOrder(b.account_type)
      if (typeOrder !== 0) return typeOrder
      return String(a.account_code || '').localeCompare(String(b.account_code || ''), undefined, {
        numeric: true,
      })
    })
  }, [modalAccounts, partnerByAccountId])

  /** Retained Earnings — actual closing balance plus current-year income − expenses. */
  const retainedEarningsModalRow = useMemo(() => {
    const retainedSource = modalAccounts.find(isRetainedEarningsAccount)
    const closingNet =
      Math.round(
        ((retainedSource ? closingNetFromTrialRow(retainedSource) : 0) +
          retainedEarningsClosingNet(modalAccounts)) *
          10000,
      ) / 10000
    if (Math.abs(closingNet) < 0.0001) return null

    const accountName = retainedSource?.account_name || 'Retained Earnings'
    const accountCode = retainedSource?.account_code || ''
    return {
      ...(retainedSource || {}),
      account_id: retainedSource?.account_id || 'retained-earnings-modal',
      account_type: retainedSource?.account_type || 'Equity',
      account_name: accountName,
      account_code: accountCode,
      closingNet,
      particular: accountCode
        ? `${accountName}(${accountCode})`
        : `${accountName} (year close balance)`,
      partner: retainedSource
        ? partnerByAccountId[retainedSource.account_id] || ''
        : '',
    }
  }, [modalAccounts, partnerByAccountId])

  /** Modal grid: permanent account balances + Retained Earnings year-end transfer. */
  const modalGridRows = useMemo(() => {
    const rows = [...openingBalanceRows]
    if (retainedEarningsModalRow) {
      rows.push(retainedEarningsModalRow as (typeof openingBalanceRows)[number])
    }
    return rows.sort((a, b) => {
      const typeOrder = accountTypeSortOrder(a.account_type) - accountTypeSortOrder(b.account_type)
      if (typeOrder !== 0) return typeOrder
      return String(a.account_code || '').localeCompare(String(b.account_code || ''), undefined, {
        numeric: true,
      })
    })
  }, [openingBalanceRows, retainedEarningsModalRow])

  const modalGridTotals = useMemo(() => {
    return modalGridRows.reduce(
      (acc, r) => ({
        debit: acc.debit + (r.closingNet > 0 ? r.closingNet : 0),
        credit: acc.credit + (r.closingNet < 0 ? Math.abs(r.closingNet) : 0),
      }),
      { debit: 0, credit: 0 },
    )
  }, [modalGridRows])

  const modalRetainedEarningClosingNet = useMemo(
    () => retainedEarningsClosingNet(modalAccounts),
    [modalAccounts],
  )

  const retainedEarningClosingNet = useMemo(
    () => retainedEarningsClosingNet(accounts),
    [accounts],
  )

  const exportExcel = () => {
    if (!selectedFy || gridRows.length === 0) return
    const rows = gridRows.map((r) => ({
      'Account Type': r.account_type,
      Particular: r.particular,
      Debit: r.displayDebit || '',
      Credit: r.displayCredit || '',
      Partner: r.partner || '',
    }))
    rows.push({
      'Account Type': '',
      Particular: 'TOTAL',
      Debit: totals.debit,
      Credit: totals.credit,
      Partner: '',
    })
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Year Close')
    const info = [
      { Label: 'Closing Year', Value: formatFyOptionLabel(selectedFy.startDate, selectedFy.endDate) },
      { Label: 'From', Value: selectedFy.startDate },
      { Label: 'To', Value: periodEndDate(selectedFy.endDate) },
      { Label: 'Total Debits', Value: totals.debit },
      { Label: 'Total Credits', Value: totals.credit },
      { Label: 'Difference (Credit - Debit)', Value: totals.credit - totals.debit },
      { Label: 'Retained Earning', Value: formatRetainedEarningClosingNet(retainedEarningClosingNet) },
      { Label: 'Unposted Voucher', Value: hasUnposted ? 'Yes' : 'No' },
      { Label: 'Remarks', Value: remarks },
    ]
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(info), 'Info')
    XLSX.writeFile(
      wb,
      `Year_Close_${selectedFy.name.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.xlsx`,
    )
  }

  const handlePrint = () => {
    window.print()
  }

  const handleCloseYearClick = () => {
    if (!selectedFy || !orgId) return
    setCloseYearValidation(null)
    if (hasUnposted) {
      setCloseYearValidation(
        getResource('message.cannotCloseUnposted', 'Can not close Accounting Year, As there are Unposted Vouchers.'),
      )
      return
    }
    setModalClosingFyId(selectedFyId)
    const nextFy = fiscalYears
      .filter((fy) => isValidNextOpeningFiscalYear(selectedFy, fy))
      .sort((a, b) => a.startDate.localeCompare(b.startDate))[0]
    setModalOpeningFyId(nextFy?.id ?? '')
    setCloseYearModalOpen(true)
  }

  const confirmCloseYear = async () => {
    if (!modalClosingFy || !modalOpeningFy || !orgId) return
    if (isOpeningYearInvalid) {
      const msg = nextFiscalYearOptions.length === 0
        ? getResource('alert.noNextYearConfigured', 'No opening year is configured starting on {date} (next day after closing year end {endDate}). Add the fiscal year in Finance Settings.')
            .replace('{date}', requiredOpeningStartDate)
            .replace('{endDate}', modalClosingFy.endDate)
        : getResource('alert.invalidOpeningYearStartDate', 'Opening year must start on {date} (next day after closing year end date {endDate}).')
            .replace('{date}', requiredOpeningStartDate)
            .replace('{endDate}', modalClosingFy.endDate)
      window.alert(msg)
      return
    }
    if (!modalGridRows.length) {
      window.alert(getResource('message.noOpeningBalances', 'No opening balances to post.'))
      return
    }
    setClosing(true)
    try {
      const result = await closeAccountingYear({
        org_id: orgId,
        closing_fiscal_year_id: modalClosingFy.id,
        opening_fiscal_year_id: modalOpeningFy.id,
        remarks: remarks || undefined,
      })
      setCloseYearModalOpen(false)
      const successMsg = getResource('alert.closeYearSuccess', 'Accounting year closed successfully.\nJournal: {voucherNo} ({lineCount} lines)')
        .replace('{voucherNo}', result.voucher_no)
        .replace('{lineCount}', String(result.line_count))
      window.alert(successMsg)
      setRemarks('')
      setModalClosingFyId('')
      setModalOpeningFyId('')
      await loadFiscalYears()
      setSelectedFyId('')
      setAccounts([])
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : getResource('alert.closeYearFailed', 'Failed to close year')
      window.alert(errMsg)
    } finally {
      setClosing(false)
    }
  }

  return (
    <div className="w-full min-w-0 space-y-4 p-4 font-[var(--aq-font-sans)] text-[var(--aq-color-text)] print:p-2" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <div className="flex flex-wrap items-start justify-between gap-4 print:hidden">
        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-[7px] text-[11px] leading-[16.5px] text-[var(--aq-color-muted)]">
            <span>Workspace</span>
            <ChevronRight size={12} strokeWidth={1.65} className="shrink-0" aria-hidden="true" />
            <span>Finance</span>
            <ChevronRight size={12} strokeWidth={1.65} className="shrink-0" aria-hidden="true" />
            <strong aria-current="page" className="font-normal">{getResource('page.title', 'Year Closing')}</strong>
          </nav>
          <h1 className="aq-heading !text-2xl">{getResource('page.title', 'Year Closing')}</h1>
          <p className="aq-muted mt-[5px] text-xs leading-[18px]">
            {getResource('page.description', 'Review balances and close the selected financial year.')}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={exportExcel}
            disabled={!gridRows.length}
            title="Export Excel"
            className="aq-button aq-button--secondary grid h-9 w-9 !min-h-0 place-items-center !p-0 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileSpreadsheet size={16} aria-hidden="true" />
            <span className="sr-only">Export Excel</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handlePrint}
            disabled={!gridRows.length}
            title="Print"
            className="aq-button aq-button--secondary grid h-9 w-9 !min-h-0 place-items-center !p-0 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Printer size={16} aria-hidden="true" />
            <span className="sr-only">Print</span>
          </Button>
          <Button
            type="button"
            onClick={handleCloseYearClick}
            disabled={!selectedFy || closing || loadingTb}
            className="aq-button aq-button--primary h-[38px] !min-h-[38px] !px-[13px] !text-xs disabled:cursor-not-allowed disabled:opacity-50"
          >
            {closing ? getResource('buttons.closing', 'Closing…') : getResource('buttons.close', 'Close Year')}
          </Button>
        </div>
      </div>

      <div className="aq-surface flex min-w-0 flex-col gap-4 overflow-hidden p-4">
      {error && (
        <div className="rounded-[var(--aq-radius-control)] border border-[var(--aq-color-danger-soft)] bg-[var(--aq-color-danger-soft)] px-4 py-3 text-sm text-[var(--aq-color-danger)]">
          {error}
        </div>
      )}

      {closeYearValidation && (
        <div className="rounded-[var(--aq-radius-control)] border border-[var(--aq-color-danger-soft)] bg-[var(--aq-color-danger-soft)] px-4 py-3 text-sm font-medium text-[var(--aq-color-danger)]">
          {closeYearValidation}
        </div>
      )}

      <div className="border-b border-[var(--aq-color-border)] pb-4 print:hidden">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          <div>
            <label className="aq-muted mb-1 block text-xs leading-[18px]">{getResource('label.closingYear', 'Closing Year')}</label>
            <select
              className="aq-input h-[38px] !min-h-[38px] w-full !px-[10px] !py-[8px] !text-[13px] [&>option]:!text-[13px] [&>option]:!font-[var(--aq-font-sans)] disabled:cursor-not-allowed"
              value={selectedFyId}
              onChange={(e) => setSelectedFyId(e.target.value)}
              disabled={loadingFy || activeFiscalYears.length === 0}
            >
              <option value="">
                {loadingFy ? 'Loading…' : activeFiscalYears.length === 0 ? 'No open years' : 'Select year'}
              </option>
              {activeFiscalYears.map((fy) => (
                <option key={fy.id} value={fy.id}>
                  {formatFyOptionLabel(fy.startDate, fy.endDate)}
                  {fy.name ? ` (${fy.name})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="aq-muted mb-1 block text-xs leading-[18px]">{getResource('label.retainedEarning', 'Retained Earning')}</label>
            <input
              readOnly
              className="aq-input h-[38px] !min-h-[38px] w-full !px-[10px] !py-[8px] text-end font-[var(--aq-font-mono)] text-[13px]"
              value={formatRetainedEarningClosingNet(retainedEarningClosingNet)}
            />
          </div>

          <div>
            <label className="aq-muted mb-1 block text-xs leading-[18px]">{getResource('label.unpostedVoucher', 'Unposted Voucher')}</label>
            <button
              type="button"
              disabled={!hasUnposted}
              onClick={() => hasUnposted && setUnpostedModalOpen(true)}
              className={`aq-button inline-flex h-[38px] !min-h-[38px] w-full items-center px-[10px] !text-start text-[13px] font-medium ${
                hasUnposted
                  ? 'border-[var(--aq-color-danger-soft)] bg-[var(--aq-color-danger-soft)] text-[var(--aq-color-danger)] hover:opacity-90'
                  : 'cursor-default border-[var(--aq-color-success-soft)] bg-[var(--aq-color-success-soft)] text-[var(--aq-color-success)]'
              }`}
              title={hasUnposted ? 'Click to view pending documents' : undefined}
            >
              {hasUnposted ? 'Yes' : 'No'}
            </button>
          </div>

          <div className="md:col-span-2 lg:col-span-1">
            <label className="aq-muted mb-1 block text-xs leading-[18px]">{getResource('label.remarks', 'Remarks')}</label>
            <input
              type="text"
              className="aq-input h-[38px] !min-h-[38px] w-full !px-[10px] !py-[8px] !text-[13px]"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder={getResource('placeholder.remarks', 'Optional remarks')}
            />
          </div>
        </div>

        {selectedFy && (
              <p className="aq-muted mt-3 text-xs">
            {getResource('label.period', 'Period')}: {formatDate(selectedFy.startDate)} to {formatDate(periodEndDate(selectedFy.endDate))}
            {selectedFy.businessUnitName ? ` · ${selectedFy.businessUnitName}` : ''}
          </p>
        )}
      </div>

      <Dialog open={unpostedModalOpen} onOpenChange={setUnpostedModalOpen}>
        <DialogContent className="aq-surface sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{getResource('modal.unpostedTitle', 'Unposted Vouchers')}</DialogTitle>
          </DialogHeader>
          <p className="aq-muted mb-3 text-[13px]">
            {getResource('modal.unpostedDescription', 'Pending documents (status is not Posted):')}
          </p>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{getResource('modal.table.screen', 'Screen')}</TableHead>
                <TableHead className="w-24 text-end text-[11px] font-normal">{getResource('modal.table.count', 'Count')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {unpostedSummary.items.map((item) => (
                <TableRow key={item.key}>
                  <TableCell className="text-[13px]">{item.label}</TableCell>
                  <TableCell
                    className={`text-end font-[var(--aq-font-mono)] text-[13px] font-medium ${
                      item.count > 0 ? 'text-[var(--aq-color-danger)]' : 'aq-muted'
                    }`}
                  >
                    {item.count}
                  </TableCell>
                </TableRow>
              ))}
              <TableRow className="bg-[var(--aq-color-surface-subtle)] font-medium">
                <TableCell className="text-[13px]">{getResource('modal.totalPending', 'Total pending')}</TableCell>
                <TableCell className="text-end font-[var(--aq-font-mono)] text-[13px]">
                  {unpostedSummary.totalPending}
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </DialogContent>
      </Dialog>

      <Dialog open={closeYearModalOpen} onOpenChange={setCloseYearModalOpen}>
        <DialogContent className="aq-surface max-h-[92vh] max-w-5xl flex flex-col gap-0 p-0">
          <DialogHeader className="px-6 pt-6 pb-2 shrink-0">
            <DialogTitle>{getResource('modal.closeYearTitle', 'Close Accounting Year')}</DialogTitle>
            <DialogDescription>
              {getResource('modal.closeYearDescription', 'Review opening balances for the next financial year (Assets, Liabilities, and Retained Earnings).')}
            </DialogDescription>
          </DialogHeader>

          {modalClosingFy && (
            <div className="px-6 pb-3 shrink-0">
              <div className="bg-[var(--aq-color-surface-subtle)] border border-[var(--aq-color-border)] rounded-[var(--aq-radius-control)] p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-3">
                  <div className="flex flex-col gap-1 min-w-0">
                    <label className="aq-muted min-h-5 text-xs leading-[18px]">
                      Closing Year
                    </label>
                    <select
                      className="aq-input h-[38px] !min-h-[38px] w-full !px-[10px] !py-[8px] !text-[13px] [&>option]:!text-[13px] [&>option]:!font-[var(--aq-font-sans)]"
                      value={modalClosingFyId}
                      onChange={(e) => setModalClosingFyId(e.target.value)}
                    >
                      {activeFiscalYears.map((fy) => (
                        <option key={fy.id} value={fy.id}>
                          {formatFyOptionLabel(fy.startDate, fy.endDate)}
                          {fy.name ? ` (${fy.name})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-col gap-1 min-w-0">
                    <label
                      className={`aq-muted min-h-5 text-xs leading-[18px] ${
                        isOpeningYearInvalid ? 'text-[var(--aq-color-danger)]' : ''
                      }`}
                    >
                      {getResource('label.openingYear', 'Opening Year (Next)')}
                    </label>
                    <select
                      className={`aq-input h-[38px] !min-h-[38px] w-full !px-[10px] !py-[8px] !text-[13px] ${
                        isOpeningYearInvalid
                          ? '!border-[var(--aq-color-danger)] !bg-[var(--aq-color-danger-soft)] !text-[var(--aq-color-danger)]'
                          : ''
                      }`}
                      value={modalOpeningFyId}
                      onChange={(e) => setModalOpeningFyId(e.target.value)}
                      disabled={nextFiscalYearOptions.length === 0}
                      aria-invalid={isOpeningYearInvalid}
                    >
                      {nextFiscalYearOptions.length === 0 ? (
                        <option value="">{getResource('message.noOpeningYearConfigured', 'No next year configured')}</option>
                      ) : (
                        nextFiscalYearOptions.map((fy) => (
                          <option key={fy.id} value={fy.id}>
                            {formatFyOptionLabel(fy.startDate, fy.endDate)}
                            {fy.name ? ` (${fy.name})` : ''}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                  <div className="flex flex-col gap-1 min-w-0">
                    <label className="aq-muted min-h-5 text-xs leading-[18px]">
                      {getResource('label.retainedEarning', 'Retained Earning')}
                    </label>
                    <div className="flex h-[38px] w-full items-center justify-end rounded-[var(--aq-radius-control)] border border-[var(--aq-color-border)] bg-[var(--aq-color-surface-subtle)] px-[10px] text-end font-[var(--aq-font-mono)] text-[13px]">
                      {formatRetainedEarningClosingNet(modalRetainedEarningClosingNet)}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1 min-w-0">
                    <label className="aq-muted min-h-5 text-xs leading-[18px]">
                      {getResource('label.unpostedVoucher', 'Unposted Voucher')}
                    </label>
                    <div className="flex h-[38px] w-full items-center rounded-[var(--aq-radius-control)] border border-[var(--aq-color-success-soft)] bg-[var(--aq-color-success-soft)] px-[10px] text-[13px] font-medium text-[var(--aq-color-success)]">
                      No
                    </div>
                  </div>
                </div>

                {isOpeningYearInvalid && (
                  <p className="rounded-[var(--aq-radius-control)] border border-[var(--aq-color-danger-soft)] bg-[var(--aq-color-danger-soft)] px-3 py-2 text-xs leading-snug text-[var(--aq-color-danger)]">
                    {nextFiscalYearOptions.length === 0
                      ? getResource('message.configureOpeningYear', 'Configure an open fiscal year starting {date} (day after closing year ends {endDate}).')
                          .replace('{date}', requiredOpeningStartDate)
                          .replace('{endDate}', modalClosingFy.endDate)
                      : getResource('alert.invalidOpeningYearStartDate', 'Opening year must start on {date} (next day after closing year end date {endDate}).')
                          .replace('{date}', requiredOpeningStartDate)
                          .replace('{endDate}', modalClosingFy.endDate)}
                  </p>
                )}

                <div className="flex flex-col gap-1">
                  <label className="aq-muted text-xs leading-[18px]">{getResource('label.remarks', 'Remarks')}</label>
                  <div className="flex h-[38px] w-full items-center truncate rounded-[var(--aq-radius-control)] border border-[var(--aq-color-border)] bg-[var(--aq-color-surface-subtle)] px-[10px] text-[13px]">
                    {remarks || '—'}
                  </div>
                </div>

                <p className="aq-muted border-t border-[var(--aq-color-border)] pt-2 text-xs leading-relaxed">
                  {getResource('label.closingPeriod', 'Closing period')}: {formatDate(modalClosingFy.startDate)} to {formatDate(periodEndDate(modalClosingFy.endDate))}
                  {modalClosingFy.businessUnitName ? ` · ${modalClosingFy.businessUnitName}` : ''}
                  {modalOpeningFy && !isOpeningYearInvalid
                    ? ` · Opening year starts ${formatDate(modalOpeningFy.startDate)}`
                    : isOpeningYearInvalid
                      ? ` · Required opening year start: ${requiredOpeningStartDate}`
                      : ' · Select an opening year'}
                </p>
              </div>
            </div>
          )}

          <div className="flex-1 min-h-0 overflow-auto px-6 pb-4">
            <div className="overflow-hidden rounded-[var(--aq-radius-control)] border border-[var(--aq-color-border)]">
              <Table className="aq-table w-full min-w-[760px] table-fixed">
                <TableHeader className="sticky top-0 z-10">
                  <TableRow>
                    <TableHead className="w-[100px] text-start text-[11px] font-normal">{getResource('table.accountType', 'Account Type')}</TableHead>
                    <TableHead className="text-start text-[11px] font-normal">{getResource('table.particular', 'Particular')}</TableHead>
                    <TableHead className="w-[130px] px-3 text-end text-[11px] font-normal">
                      {getResource('modal.table.openingDebit', 'Opening Debit')}
                    </TableHead>
                    <TableHead className="w-[130px] px-3 text-end text-[11px] font-normal">
                      {getResource('modal.table.openingCredit', 'Opening Credit')}
                    </TableHead>
                    <TableHead className="w-[140px] px-3 text-start text-[11px] font-normal">{getResource('table.partner', 'Partner')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingModalTb ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-8 text-center text-sm text-[var(--aq-color-muted)]">
                        {getResource('message.loadingOpeningBalances', 'Loading opening balances…')}
                      </TableCell>
                    </TableRow>
                  ) : modalGridRows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-8 text-center text-sm text-[var(--aq-color-muted)]">
                        {getResource('message.noModalOpeningBalances', 'No opening balance accounts for this period')}
                      </TableCell>
                    </TableRow>
                  ) : (
                    <>
                      {modalGridRows.map((row) => {
                        const isRetainedRow =
                          row.account_id === retainedEarningsModalRow?.account_id ||
                          isRetainedEarningsAccount(row)
                        return (
                        <TableRow
                          key={row.account_id}
                          className={
                            isRetainedRow ? 'bg-[var(--aq-color-warning-soft)]' : ''
                          }
                        >
                          <TableCell className="align-middle text-[13px]">{row.account_type}</TableCell>
                          <TableCell className="truncate align-middle text-[13px]" title={row.particular}>
                            {row.particular}
                          </TableCell>
                          <TableCell className="align-middle px-3 text-end font-[var(--aq-font-mono)] text-[13px] tabular-nums text-[var(--aq-color-primary)]">
                            {row.closingNet > 0 ? formatNum(row.closingNet) : '—'}
                          </TableCell>
                          <TableCell className="align-middle px-3 text-end font-[var(--aq-font-mono)] text-[13px] tabular-nums text-[var(--aq-color-muted)]">
                            {row.closingNet < 0 ? formatNum(Math.abs(row.closingNet)) : '—'}
                          </TableCell>
                          <TableCell className="truncate align-middle px-3 text-[13px]" title={row.partner}>
                            {row.partner || ''}
                          </TableCell>
                        </TableRow>
                        )
                      })}
                      <TableRow className="bg-[var(--aq-color-surface-subtle)] font-medium">
                        <TableCell colSpan={2} className="text-end text-xs uppercase">
                          {getResource('footer.totalLabel', 'TOTAL')}
                        </TableCell>
                        <TableCell className="px-3 text-end font-[var(--aq-font-mono)] text-[13px] tabular-nums">
                          {modalGridTotals.debit > 0 ? formatNum(modalGridTotals.debit) : '—'}
                        </TableCell>
                        <TableCell className="px-3 text-end font-[var(--aq-font-mono)] text-[13px] tabular-nums">
                          {modalGridTotals.credit > 0 ? formatNum(modalGridTotals.credit) : '—'}
                        </TableCell>
                        <TableCell className="px-3" />
                      </TableRow>
                    </>
                  )}
                </TableBody>
              </Table>
            </div>
          </div>

          <DialogFooter className="shrink-0 gap-2 border-t border-[var(--aq-color-border)] px-6 py-4 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={closing}
              onClick={() => setCloseYearModalOpen(false)}
            >
              {getResource('buttons.cancel', 'Cancel')}
            </Button>
            <Button
              type="button"
              className="aq-button aq-button--primary h-[38px] !min-h-[38px] !px-[13px] !text-xs disabled:cursor-not-allowed disabled:opacity-50"
              disabled={
                closing ||
                isOpeningYearInvalid ||
                loadingModalTb ||
                !modalGridRows.length
              }
              onClick={() => void confirmCloseYear()}
            >
              {closing ? getResource('buttons.closing', 'Closing…') : getResource('buttons.confirmClose', 'Confirm Close Year')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="min-w-0 overflow-hidden print-year-close-container">
        <div className="border-b border-[var(--aq-color-border)] px-4 py-3 print:hidden">
          <div className="relative max-w-md">
            <Search
              className="pointer-events-none absolute top-1/2 -translate-y-1/2 text-[var(--aq-color-muted)]"
              size={16}
              aria-hidden
              style={{ insetInlineStart: '10px' }}
            />
            <input
              type="search"
              value={accountSearch}
              onChange={(e) => setAccountSearch(e.target.value)}
              placeholder={getResource('placeholder.searchAccounts', 'Search accounts by code, name, type, or partner…')}
              disabled={!gridRows.length || loadingTb}
              className="aq-input h-[38px] !min-h-[38px] w-full !px-3 !py-[8px] !ps-9 !text-[13px] disabled:cursor-not-allowed"
            />
          </div>
        </div>
        <div className="overflow-x-auto max-h-[calc(100vh-360px)]">
          <Table className="aq-table min-w-[760px]">
            <TableHeader className="sticky top-0 z-10">
              <TableRow>
                <TableHead className="whitespace-nowrap text-start text-[11px] font-normal">{getResource('table.accountType', 'Account Type')}</TableHead>
                <TableHead className="min-w-[280px] text-start text-[11px] font-normal">{getResource('table.particular', 'Particular')}</TableHead>
                <TableHead className="min-w-[7.5rem] whitespace-nowrap px-4 text-end text-[11px] font-normal">
                  {getResource('table.debit', 'Debit')}
                </TableHead>
                <TableHead className="min-w-[9rem] whitespace-nowrap px-4 pe-12 text-end text-[11px] font-normal">
                  {getResource('table.credit', 'Credit')}
                </TableHead>
                <TableHead className="min-w-[10rem] whitespace-nowrap px-4 ps-8 text-start text-[11px] font-normal">
                  {getResource('table.partner', 'Partner')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loadingTb ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-sm text-[var(--aq-color-muted)]">
                    {getResource('message.loadingAccounts', 'Loading accounts…')}
                  </TableCell>
                </TableRow>
              ) : !selectedFyId ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-sm text-[var(--aq-color-muted)]">
                    {getResource('message.selectClosingYear', 'Select a closing year')}
                  </TableCell>
                </TableRow>
              ) : gridRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-sm text-[var(--aq-color-muted)]">
                    {getResource('message.noAccountsThisPeriod', 'No accounts for this period')}
                  </TableCell>
                </TableRow>
              ) : (
                <>
                  {gridRows.map((row) => {
                    const isHighlighted =
                      accountSearch.trim() !== '' && rowMatchesAccountSearch(row, accountSearch)
                    return (
                    <TableRow
                      key={row.account_id}
                      className={
                        isHighlighted
                          ? 'bg-[var(--aq-color-warning-soft)] ring-1 ring-inset ring-[var(--aq-color-warning)]'
                          : ''
                      }
                    >
                      <TableCell className="text-[13px]">{row.account_type}</TableCell>
                      <TableCell className="text-[13px]">{row.particular}</TableCell>
                      <TableCell className="min-w-[7.5rem] px-4 text-end font-[var(--aq-font-mono)] text-[13px] tabular-nums text-[var(--aq-color-primary)]">
                        {row.balance > 0 ? formatNum(row.balance) : '—'}
                      </TableCell>
                      <TableCell className="min-w-[9rem] px-4 pe-12 text-end font-[var(--aq-font-mono)] text-[13px] tabular-nums text-[var(--aq-color-muted)]">
                        {row.balance < 0 ? formatNum(Math.abs(row.balance)) : '—'}
                      </TableCell>
                      <TableCell className="min-w-[10rem] px-4 ps-8 text-[13px]">
                        {row.partner || ''}
                      </TableCell>
                    </TableRow>
                    )
                  })}
                  <TableRow className="bg-[var(--aq-color-surface-subtle)] font-medium">
                    <TableCell colSpan={2} className="text-end text-xs uppercase">
                      {getResource('footer.totalLabel', 'TOTAL')}
                    </TableCell>
                    <TableCell className="min-w-[7.5rem] px-4 text-end font-[var(--aq-font-mono)] text-[13px] tabular-nums">
                      {totals.debit > 0 ? formatNum(totals.debit) : '—'}
                    </TableCell>
                    <TableCell className="min-w-[9rem] px-4 pe-12 text-end font-[var(--aq-font-mono)] text-[13px] tabular-nums">
                      {totals.credit > 0 ? formatNum(totals.credit) : '—'}
                    </TableCell>
                    <TableCell className="min-w-[10rem] pl-8 pr-4" />
                  </TableRow>
                </>
              )}
            </TableBody>
          </Table>
        </div>
      </div>
      </div>
    </div>
  )
}

export default PeriodClosePage
