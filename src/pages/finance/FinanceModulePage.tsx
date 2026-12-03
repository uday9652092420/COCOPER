import DateInput from '@/components/common/DateInput'
import { Fragment, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import {
  CalendarDays,
  Download,
  Eye,
  Landmark,
  ListTree,
  Plus,
  Printer,
  Search,
  Settings2,
  Trash2,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { formatDateDDMMYYYY } from '@/utils/dateFormat'
import { isSystemFinanceAccount } from '@/utils/financeAccounts'
import { toast } from 'sonner'
import { PageHeader } from '../../components/common/PageHeader'
import { ResponsiveModal } from '../../components/common/ResponsiveModal'
import { getBranches, getMyAssignedBranches, type Branch } from '../../services/branchesservices/branches.service'
import { useAuthStore } from '../../store/authStore'
import { usePermissions } from '../../hooks/usePermissions'
import { onScopeChange } from '../../utils/scopeEvents'
import {
  createFinanceAccount,
  createFinanceBudget,
  createFinanceAllocation,
  createFinanceJournal,
  createFinancePeriod,
  approveFinanceBudget,
  closeFinancePeriod,
  copyFinanceBudget,
  getBudgetActuals,
  getFinanceAccountMappings,
  getFinanceAccounts,
  getFinanceAging,
  getFinanceAllocationData,
  getFinanceBudgets,
  getFinanceBankAccounts,
  getFinanceCurrencies,
  getFinanceJournal,
  getFinanceJournals,
  getFinanceMasters,
  getFinancePeriods,
  getFinanceFiscalYears,
  createFinanceFiscalYear,
  getFinanceReport,
  getFinanceTaxCategories,
  postFinanceJournal,
  rejectFinanceBudget,
  reverseFinanceJournal,
  saveFinanceAccountMappings,
  saveFinanceBankAccount,
  saveFinanceCurrency,
  saveFinanceSettings,
  saveFinanceTaxCategory,
  submitFinanceBudget,
  updateFinanceFiscalYear,
  updateFinanceJournal,
} from '../../services/finance.service'
import type { FinanceAccount, FinanceJournalDetail } from '../../services/finance.service'

function getVatLedgerAccounts(accounts: FinanceAccount[], isReceivable: boolean): FinanceAccount[] {
  const accountType = isReceivable ? 'Assets' : 'Liabilities'
  const ledgerTerm = isReceivable ? 'receivable' : 'payable'
  return accounts.filter((account) => {
    const name = account.name.trim().toLowerCase()
    return account.isActive &&
      account.subType === 'Account' &&
      account.accountType === accountType &&
      name.includes('vat') &&
      name.includes(ledgerTerm)
  })
}

type FieldType = 'text' | 'number' | 'date' | 'select' | 'textarea'
type FinanceField = { name: string; label: string; type?: FieldType; options?: string[]; required?: boolean }
type ScreenKind = 'chart' | 'entry' | 'allocation' | 'period-close' | 'budget' | 'settings' | 'mapping' | 'master' | 'report' | 'aging' | 'not-found'
type FinanceScreen = {
  title: string
  breadcrumb: string[]
  kind: ScreenKind
  columns?: string[]
  fields?: FinanceField[]
  formTitle?: string
  actionLabel?: string
}

const masterScreen = (title: string, fields: FinanceField[], columns: string[]): FinanceScreen => ({
  title,
  breadcrumb: ['Finance Masters', title],
  kind: 'master',
  fields,
  columns,
  formTitle: `New ${title.replace(/s$/, '')}`,
  actionLabel: title === 'Bank & Cash Accounts' ? 'Add Account' : 'Add New',
})

const reportScreen = (title: string, columns: string[]): FinanceScreen => ({
  title,
  breadcrumb: ['Finance Reports', title],
  kind: 'report',
  columns,
})

const financeScreens: Record<string, FinanceScreen> = {
  '/reports/ap-aging': {
    title: 'AP Aging Report', breadcrumb: ['Operations', 'Accounts Payable', 'AP Aging Report'],
    kind: 'aging', columns: ['Supplier', 'Current', '1 - 30 Days', '31 - 60 Days', '61 - 90 Days', '90+ Days', 'Total'],
  },
  '/reports/ar-aging': {
    title: 'AR Aging Report', breadcrumb: ['Operations', 'Accounts Receivable', 'AR Aging Report'],
    kind: 'aging', columns: ['Customer', 'Current', '1 - 30 Days', '31 - 60 Days', '61 - 90 Days', '90+ Days', 'Total'],
  },
  '/finance/settings': {
    title: 'Financial Years', breadcrumb: ['Finance', 'Finance Settings'], kind: 'settings',
  },
  '/finance/accounts-mapping': {
    title: 'Accounts Mapping', breadcrumb: ['Finance', 'Finance Settings', 'Accounts Mapping'], kind: 'mapping',
  },
  '/finance/masters/bank-cash-accounts': masterScreen('Bank & Cash Accounts', [
    { name: 'name', label: 'Account Name', required: true },
    { name: 'type', label: 'Account Type', type: 'select', options: ['Bank', 'Cash'], required: true },
    { name: 'bankName', label: 'Bank Name' },
    { name: 'accountNumber', label: 'Account Number' },
    { name: 'currency', label: 'Currency', type: 'select', required: true },
    { name: 'ledgerAccountId', label: 'Ledger Account', type: 'select' },
    { name: 'openingBalance', label: 'Opening Balance', type: 'number' },
  ], ['Account Name', 'Type', 'Bank', 'Account Number', 'Currency', 'Opening Balance', 'Status']),
  '/finance/masters/currencies': masterScreen('Currencies', [
    { name: 'code', label: 'Currency Code', required: true },
    { name: 'name', label: 'Currency Name', required: true },
    { name: 'symbol', label: 'Symbol', required: true },
    { name: 'decimalPlaces', label: 'Decimal Places', type: 'number' },
  ], ['Code', 'Currency Name', 'Symbol', 'Decimal Places', 'Status']),
  '/finance/masters/vat-categories': masterScreen('VAT Categories', [
    { name: 'name', label: 'VAT Name', required: true },
    { name: 'rate', label: 'Tax Percentage', type: 'number', required: true },
    { name: 'startDate', label: 'Start Date', type: 'date', required: true },
    { name: 'endDate', label: 'End Date', type: 'date' },
    { name: 'accountReceivableId', label: 'Account Receivable', type: 'select', required: true },
    { name: 'accountPayableId', label: 'Account Payable', type: 'select', required: true },
    { name: 'description', label: 'Description', type: 'textarea' },
    { name: 'isActive', label: 'Status', type: 'select', options: ['true', 'false'], required: true },
  ], ['VAT Name', 'Description', 'Tax Percentage', 'Start Date', 'End Date', 'Status']),
  '/finance/transactions/chart-of-accounts': {
    title: 'Chart of Accounts', breadcrumb: ['Finance', 'Chart of Accounts'], kind: 'chart',
    columns: ['Code', 'Name', 'Account Type', 'Sub Type', 'Status'],
    formTitle: 'New Account', actionLabel: 'New',
    fields: [
      { name: 'code', label: 'Account Code', required: true },
      { name: 'name', label: 'Account Name', required: true },
      { name: 'accountType', label: 'Account Type', type: 'select', options: ['Assets', 'Liabilities', 'Equity', 'Income', 'Expenses', 'Other Accounts'], required: true },
      { name: 'subType', label: 'Sub Type', type: 'select', options: ['Group', 'Sub Group', 'Account'], required: true },
      { name: 'parentId', label: 'Parent Account' },
      { name: 'description', label: 'Description', type: 'textarea' },
    ],
  },
  '/finance/transactions/opening-balance': {
    title: 'Opening Balance', breadcrumb: ['Finance', 'Opening Balance'], kind: 'entry',
    columns: ['Voucher Number', 'Voucher Date', 'Description', 'Debit', 'Credit', 'Status'],
    formTitle: 'Create Opening Balance', actionLabel: 'New',
    fields: [
      { name: 'branch', label: 'Branch', type: 'select', options: ['Select branch'] },
      { name: 'date', label: 'Voucher Date', type: 'date', required: true },
      { name: 'description', label: 'Remarks', type: 'textarea' },
    ],
  },
  '/finance/transactions/journal-entry': {
    title: 'Journal Entry', breadcrumb: ['Finance', 'Journal Entry'], kind: 'entry',
    columns: ['Voucher No', 'Transaction Date', 'Reference No', 'Entry Type', 'Status', 'Amount'],
    formTitle: 'New Journal Entry', actionLabel: 'New',
    fields: [
      { name: 'branch', label: 'Branch', type: 'select', options: ['Select branch'] },
      { name: 'date', label: 'Date', type: 'date', required: true },
      { name: 'reference', label: 'Reference' },
      { name: 'description', label: 'Description', type: 'textarea' },
    ],
  },
  '/finance/transactions/petty-cash': {
    title: 'Petty Cash', breadcrumb: ['Finance', 'Petty Cash'], kind: 'entry',
    columns: ['Date', 'Voucher Number', 'Description', 'Debit', 'Credit', 'Status'],
    formTitle: 'New Petty Cash Entry', actionLabel: 'New Entry',
    fields: [
      { name: 'date', label: 'Date', type: 'date', required: true },
      { name: 'branch', label: 'Branch', type: 'select', options: ['Select branch'] },
      { name: 'reference', label: 'Reference' },
      { name: 'description', label: 'Description', type: 'textarea' },
    ],
  },
  '/finance/transactions/invoice-allocation': {
    title: 'Invoice Allocation', breadcrumb: ['Finance', 'Invoice Allocation'], kind: 'allocation',
  },
  '/finance/transactions/period-close': {
    title: 'Finance Period Close', breadcrumb: ['Finance', 'Finance Period Close'], kind: 'period-close',
    formTitle: 'New Financial Period', actionLabel: 'Add Period',
    fields: [
      { name: 'fiscalYear', label: 'Fiscal Year', required: true },
      { name: 'periodNumber', label: 'Period Number', type: 'number', required: true },
      { name: 'periodName', label: 'Period Name', required: true },
      { name: 'startDate', label: 'Period Start', type: 'date', required: true },
      { name: 'endDate', label: 'Period End', type: 'date', required: true },
    ],
  },
  '/finance/transactions/budget': {
    title: 'Budget', breadcrumb: ['Finance', 'Budget'], kind: 'budget',
    columns: ['Budget Name', 'Financial Year', 'Period', 'Cost Center', 'Amount', 'Status'],
    fields: [
      { name: 'name', label: 'Budget Name', required: true },
      { name: 'financialYear', label: 'Financial Year', required: true },
    ],
    formTitle: 'New Budget', actionLabel: 'New Budget',
  },
  '/finance/reports/general-ledger': reportScreen('General Ledger', ['Date', 'Voucher', 'Account', 'Description', 'Debit', 'Credit', 'Balance']),
  '/finance/reports/trial-balance': reportScreen('Trial Balance', ['Account Code', 'Account Name', 'Debit', 'Credit']),
  '/finance/reports/profit-loss': reportScreen('Profit & Loss', ['Account', 'Current Period', 'Previous Period', 'Variance']),
  '/finance/reports/balance-sheet': reportScreen('Balance Sheet', ['Account', 'Current Balance', 'Previous Balance']),
  '/finance/reports/cash-flow-statement': reportScreen('Cash Flow Statement', ['Category', 'Cash Inflow', 'Cash Outflow', 'Net Cash Flow']),
  '/finance/reports/tax-summary': reportScreen('Tax Summary Report', ['Tax Code', 'Taxable Amount', 'Tax Amount']),
  '/finance/reports/profitability-analysis': reportScreen('Profitability Analysis', ['Cost Center', 'Revenue', 'Expenses', 'Profit Margin']),
}

const transactionLine = () => ({ account: '', costCenter: '', narration: '', debit: '0', credit: '0', taxCategoryId: '', taxableAmount: '0', taxAmount: '0' })
const isManualJournal = (journal: Pick<FinanceJournalDetail, 'sourceType' | 'voucherNumber'>) =>
  journal.sourceType === 'journal-entry' || (!journal.sourceType && journal.voucherNumber.startsWith('JV-'))
const MONEY_SCALE = BigInt(10_000)
const ZERO_MONEY_UNITS = BigInt(0)
const parseMoneyUnits = (value: string): bigint | null => {
  if (!/^\d{1,16}(?:\.\d{1,4})?$/.test(value)) return null
  const [whole, fraction = ''] = value.split('.')
  return BigInt(whole) * MONEY_SCALE + BigInt(fraction.padEnd(4, '0'))
}
const formatMoneyUnits = (value: bigint | null) => value === null
  ? '—'
  : `${value / MONEY_SCALE}.${String(value % MONEY_SCALE).padStart(4, '0')}`
const sumLineAmounts = (lines: Array<{ debit: string; credit: string }>, field: 'debit' | 'credit') => {
  let total = ZERO_MONEY_UNITS
  for (const line of lines) {
    const amount = parseMoneyUnits(line[field])
    if (amount === null) return null
    total += amount
  }
  return total
}
const formatFinanceDate = (value: unknown) => {
  return formatDateDDMMYYYY(value)
}

const formatJournalAmount = (value: string) => {
  const amount = Number(value)
  return Number.isFinite(amount)
    ? amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
    : value
}

function normalizeTaxRate(value: unknown): string {
  if (value === null || value === undefined || value === '') return ''
  const rate = Number(String(value).trim().replace(/%$/, ''))
  return Number.isFinite(rate) ? String(rate) : String(value)
}

function formatTaxRate(value: unknown): string {
  const rate = normalizeTaxRate(value)
  return rate ? `${rate}%` : ''
}

function FinanceFieldControl({ field, branches, initialValue }: { field: FinanceField; branches: Branch[]; initialValue?: string }) {
  const controlClass = 'mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100'
  if (field.type === 'textarea') {
    return <textarea name={field.name} required={field.required} rows={2} defaultValue={initialValue} className={controlClass} />
  }
  if (field.type === 'select') {
    return (
      <select name={field.name} required={field.required} defaultValue={initialValue ?? (field.name === 'branch' ? localStorage.getItem('cocoper_branch_id') ?? '' : '')} className={controlClass}>
        <option value="">Select</option>
        {field.name === 'branch'
          ? branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.branch_name}</option>)
          : field.options?.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    )
  }
  if (field.type === 'date') {
    return <DateInput name={field.name} required={field.required} defaultValue={initialValue} className={controlClass} />
  }
  return <input name={field.name} type={field.type ?? 'text'} required={field.required} defaultValue={initialValue} className={controlClass} />
}

function FinanceTable({ columns, message, rows, loading, expandedRowId, onRowClick, renderActions }: {
  columns: string[]
  message: string
  rows?: Record<string, unknown>[]
  loading?: boolean
  expandedRowId?: string
  onRowClick?: (row: Record<string, unknown>) => void
  renderActions?: (row: Record<string, unknown>) => ReactNode
}) {
  const { t } = useTranslation()
  const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '')
  const aliases: Record<string, string> = {
    supplier: 'partyName', customer: 'partyName', date: 'date', account: 'accountName',
    branch: 'branchName',
    accountname: 'name', budgetname: 'name', categoryname: 'name', bank: 'bankName',
    voucherdate: 'date',
    voucherno: 'voucherNumber', voucher: 'voucherNumber', vouchernumber: 'voucherNumber',
    transactiondate: 'date', referenceno: 'reference', period: 'periodStart',
    fiscalyear: 'fiscalYear', amount: 'amount', '130days': 'days1To30',
    '3160days': 'days31To60', '6190days': 'days61To90', '90days': 'daysOver90',
    variance: 'variance', variancepercent: 'variancePercent', status: 'isActive',
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
        <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
          <tr>{columns.map((column) => <th key={column} className="whitespace-nowrap px-4 py-3">{t(column)}</th>)}{renderActions && <th className="whitespace-nowrap px-4 py-3">{t('Actions')}</th>}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {loading ? (
            <tr><td colSpan={columns.length + (renderActions ? 1 : 0)} className="px-4 py-12 text-center text-sm text-slate-500">{t('Loading finance data...')}</td></tr>
          ) : !rows?.length ? (
            <tr><td colSpan={columns.length + (renderActions ? 1 : 0)} className="px-4 py-12 text-center text-sm text-slate-500">{t(message)}</td></tr>
          ) : rows.map((row, rowIndex) => {
            const rowId = String(row.partyId ?? row.id ?? `${row.accountId ?? ''}-${row.periodStart ?? ''}-${row.reference ?? ''}-${rowIndex}`)
            const invoiceDetails = Array.isArray(row.invoices) ? row.invoices as Record<string, unknown>[] : []
            return (
              <Fragment key={rowId}>
                <tr onClick={() => onRowClick?.(row)} className={`${onRowClick ? 'cursor-pointer ' : ''}hover:bg-slate-50`}>
                  {columns.map((column) => {
                    const normalizedColumn = normalize(column)
                    const matchingKey = Object.keys(row).find((candidate) => normalize(candidate) === normalizedColumn)
                    const key = column.includes('%') ? 'variancePercent' : matchingKey ?? aliases[normalizedColumn]
                    const value = key ? row[key] : ''
                    const displayValue = typeof value === 'boolean'
                      ? t(value ? 'Active' : 'Inactive')
                      : normalizedColumn.endsWith('date') && value != null
                        ? formatFinanceDate(value) || value
                        : value
                    return <td key={column} className="whitespace-nowrap px-4 py-3 text-slate-700">{displayValue == null ? '' : typeof displayValue === 'object' ? '' : String(displayValue)}</td>
                  })}
                  {renderActions && <td className="whitespace-nowrap px-4 py-3">{renderActions(row)}</td>}
                </tr>
                {expandedRowId === rowId && invoiceDetails.length > 0 && (
                  <tr key={`${rowId}-details`}>
                    <td colSpan={columns.length + (renderActions ? 1 : 0)} className="bg-slate-50 px-6 py-3">
                      <div className="space-y-2">
                        {invoiceDetails.map((invoice) => <div key={String(invoice.id)} className="flex flex-wrap justify-between gap-2 text-xs text-slate-700">
                          <span>{String(invoice.reference ?? '')} · {String(invoice.dueDate ?? '')}</span>
                          <span>{String(invoice.balance ?? '')}</span>
                        </div>)}
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export default function FinanceModulePage() {
  const { pathname } = useLocation()
  const { t } = useTranslation()
  const { can } = usePermissions()
  const user = useAuthStore((state) => state.user)
  const selectedOrganizationId = useAuthStore((state) => state.selectedOrganizationId)
  const canPostJournal = can('finance-transactions', 'post')
  const screen = financeScreens[pathname] ?? {
    title: 'Finance module unavailable',
    breadcrumb: ['Finance'],
    kind: 'not-found' as const,
  }
  const [formOpen, setFormOpen] = useState(false)
  const [treeMode, setTreeMode] = useState(false)
  const [search, setSearch] = useState('')
  const [bankAccountTypeFilter, setBankAccountTypeFilter] = useState('')
  const [lineItems, setLineItems] = useState([transactionLine()])
  const [reportGenerated, setReportGenerated] = useState(false)
  const [branches, setBranches] = useState<Branch[]>([])
  const [accounts, setAccounts] = useState<FinanceAccount[]>([])
  const [taxCategories, setTaxCategories] = useState<Record<string, unknown>[]>([])
  const [vatCategoryToEdit, setVatCategoryToEdit] = useState<Record<string, unknown> | null>(null)
  const [records, setRecords] = useState<Record<string, unknown>[]>([])
  const [financeMasters, setFinanceMasters] = useState<Record<string, unknown>>({})
  const [fiscalYears, setFiscalYears] = useState<Record<string, unknown>[]>([])
  const [financePeriods, setFinancePeriods] = useState<Record<string, unknown>[]>([])
  const [fiscalYearSearch, setFiscalYearSearch] = useState('')
  const [fiscalYearModalOpen, setFiscalYearModalOpen] = useState(false)
  const [fiscalYearToEdit, setFiscalYearToEdit] = useState<Record<string, unknown> | null>(null)
  const [selectedFiscalYear, setSelectedFiscalYear] = useState<Record<string, unknown> | null>(null)
  const [settingsTab, setSettingsTab] = useState<'fiscal-years' | 'preferences'>('fiscal-years')
  const [accountMappings, setAccountMappings] = useState<Record<string, unknown>[]>([])
  const [mappingSearch, setMappingSearch] = useState('')
  const [mappingSaving, setMappingSaving] = useState(false)
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [selectedJournalId, setSelectedJournalId] = useState('')
  const [editingJournal, setEditingJournal] = useState<FinanceJournalDetail | null>(null)
  const [viewJournalOpen, setViewJournalOpen] = useState(false)
  const [viewJournalLoading, setViewJournalLoading] = useState(false)
  const [viewJournalError, setViewJournalError] = useState('')
  const [viewedJournal, setViewedJournal] = useState<FinanceJournalDetail | null>(null)
  const [reportFrom, setReportFrom] = useState('')
  const [reportTo, setReportTo] = useState('')
  const [reportBranch, setReportBranch] = useState('')
  const [reportAccount, setReportAccount] = useState('')
  const [reportFiscalYear, setReportFiscalYear] = useState('')
  const [reportPeriod, setReportPeriod] = useState('')
  const [reportCostCenter, setReportCostCenter] = useState('')
  const [asOfDate, setAsOfDate] = useState(new Date().toISOString().slice(0, 10))
  const [budgetLines, setBudgetLines] = useState([{ accountId: '', periodStart: '', costCenter: '', amount: '' }])
  const [budgetActuals, setBudgetActuals] = useState<Record<string, unknown>[]>([])
  const [activeActualBudgetId, setActiveActualBudgetId] = useState('')
  const [budgetCopyYear, setBudgetCopyYear] = useState(String(new Date().getFullYear() + 1))
  const [budgetActionLoading, setBudgetActionLoading] = useState(false)
  const [budgetActualsLoading, setBudgetActualsLoading] = useState(false)
  const [expandedAgingParty, setExpandedAgingParty] = useState('')
  const [collapsedAccountIds, setCollapsedAccountIds] = useState<Set<string>>(new Set())
  const [allocationType, setAllocationType] = useState<'AP' | 'AR'>('AP')
  const [allocationInvoices, setAllocationInvoices] = useState<Record<string, unknown>[]>([])
  const [allocationPayments, setAllocationPayments] = useState<Record<string, unknown>[]>([])
  const [allocationInvoiceId, setAllocationInvoiceId] = useState('')
  const [allocationPaymentId, setAllocationPaymentId] = useState('')
  const [allocationAmount, setAllocationAmount] = useState('')

  useEffect(() => {
    setBranches([])
    let active = true
    const loadBranches = async () => {
      if (!user) return
      try {
        const availableBranches = user.isSuperAdmin
          ? await getBranches()
          : (await getMyAssignedBranches()).branches
        if (active) setBranches(availableBranches.filter((branch) => branch.status.toLowerCase() === 'active'))
      } catch {
        if (active) setBranches([])
      }
    }
    void loadBranches()
    const unsubscribe = onScopeChange(() => void loadBranches())
    return () => {
      active = false
      unsubscribe()
    }
  }, [user, selectedOrganizationId])

  useEffect(() => {
    setFormOpen(false)
    setTreeMode(false)
    setSearch('')
    setLineItems([transactionLine()])
    setReportGenerated(false)
    setRecords([])
    setAccounts([])
    setTaxCategories([])
    setFinanceMasters({})
    setFiscalYears([])
    setLoadError('')
    setSelectedJournalId('')
    setEditingJournal(null)
    setViewJournalOpen(false)
    setViewJournalLoading(false)
    setViewJournalError('')
    setViewedJournal(null)
    setExpandedAgingParty('')
    setReportFrom('')
    setReportTo('')
    setReportBranch('')
    setReportAccount('')
    setReportFiscalYear('')
    setReportPeriod('')
    setReportCostCenter('')
    setFinancePeriods([])
    setAccountMappings([])
    setAllocationInvoices([])
    setAllocationPayments([])
    setAllocationInvoiceId('')
    setAllocationPaymentId('')
    setAllocationAmount('')
    setBudgetLines([{ accountId: '', periodStart: '', costCenter: '', amount: '' }])
    setBudgetActuals([])
    setActiveActualBudgetId('')
    setBudgetCopyYear(String(new Date().getFullYear() + 1))
    setFiscalYearSearch('')
    setFiscalYearModalOpen(false)
    setFiscalYearToEdit(null)
    setSelectedFiscalYear(null)
    setSettingsTab('fiscal-years')
    setMappingSearch('')
    setBankAccountTypeFilter('')
    setVatCategoryToEdit(null)
  }, [pathname, selectedOrganizationId])

  useEffect(() => {
    let active = true
    const loadData = async () => {
      setLoading(true)
      setLoadError('')
      setRecords([])
      try {
        if (screen.kind === 'chart' || screen.kind === 'entry' || screen.kind === 'mapping' || screen.kind === 'budget' || screen.kind === 'report') {
          const rows = await getFinanceAccounts()
          if (active) setAccounts(rows)
        }
        if (screen.kind === 'report') {
          const rows = await getFinancePeriods()
          if (active) setFinancePeriods(rows)
        }
        if (screen.kind === 'entry') {
          const rows = await getFinanceTaxCategories()
          if (active) setTaxCategories(rows)
        }
        if (screen.kind === 'chart') {
          const rows = await getFinanceAccounts()
          if (active) setRecords(rows as unknown as Record<string, unknown>[])
        } else if (screen.kind === 'entry') {
          const rows = await getFinanceJournals()
          const visibleJournals = pathname.endsWith('/journal-entry')
            ? rows.filter((journal) => (
                journal.status === 'Posted'
                || journal.sourceType === 'journal-entry'
                || (!journal.sourceType && journal.voucherNumber.startsWith('JV-'))
              ))
            : rows
          if (active) setRecords(visibleJournals as unknown as Record<string, unknown>[])
        } else if (screen.kind === 'budget') {
          const rows = await getFinanceBudgets()
          if (active) setRecords(rows)
        } else if (screen.kind === 'period-close') {
          const rows = await getFinancePeriods()
          if (active) setRecords(rows)
        } else if (screen.kind === 'settings') {
          const [masters, years] = await Promise.all([getFinanceMasters(), getFinanceFiscalYears()])
          if (active) {
            setFinanceMasters(masters)
            setFiscalYears(years)
          }
        } else if (screen.kind === 'mapping') {
          const rows = await getFinanceAccountMappings()
          if (active) setAccountMappings(rows)
        } else if (screen.kind === 'master') {
          if (pathname.endsWith('/bank-cash-accounts')) {
            const [bankAccounts, currencies, chartOfAccounts] = await Promise.all([
              getFinanceBankAccounts(),
              getFinanceCurrencies(),
              getFinanceAccounts(),
            ])
            if (active) {
              setFinanceMasters({ currencies })
              setAccounts(chartOfAccounts)
              setRecords(bankAccounts)
            }
          } else if (pathname.endsWith('/vat-categories')) {
            const [taxRows, chartOfAccounts] = await Promise.all([getFinanceTaxCategories(), getFinanceAccounts()])
            if (active) {
              setRecords(taxRows)
              setAccounts(chartOfAccounts)
            }
          } else {
            const rows = await getFinanceMasters()
            if (active) {
              setFinanceMasters(rows)
              const items = pathname.endsWith('/currencies') ? rows.currencies : rows.taxCategories
              setRecords(Array.isArray(items) ? items as Record<string, unknown>[] : [])
            }
          }
        }
      } catch (error) {
        if (active) setLoadError(error instanceof Error ? error.message : t('Unable to load finance data.'))
      } finally {
        if (active) setLoading(false)
      }
    }
    void loadData()
    return () => { active = false }
  }, [screen.kind, pathname, selectedOrganizationId, refreshKey, t])

  const saveNotice = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const values = Object.fromEntries(formData.entries())
    try {
      if (screen.kind === 'chart') {
        await createFinanceAccount({
          ...values,
          parentId: values.parentId || null,
        })
      } else if (screen.kind === 'entry') {
        const payload = {
          journalType: pathname.endsWith('/opening-balance')
            ? 'opening-balance'
            : pathname.endsWith('/petty-cash') ? 'petty-cash' : 'journal-entry',
          date: values.date,
          branchId: values.branch || null,
          reference: values.reference,
          description: values.description ?? values.remarks,
          lines: lineItems.map((line) => ({
            accountId: line.account,
            costCenter: line.costCenter,
            narration: line.narration,
            debit: line.debit,
            credit: line.credit,
            taxCategoryId: line.taxCategoryId || null,
            taxableAmount: line.taxableAmount,
            taxAmount: line.taxAmount,
          })),
        }
        const journal = editingJournal
          ? await updateFinanceJournal(editingJournal.id, payload)
          : await createFinanceJournal(payload)
        setSelectedJournalId(journal.id)
      } else if (screen.kind === 'period-close') {
        await createFinancePeriod(values)
      } else if (screen.kind === 'settings') {
        const monthByName: Record<string, number> = { January: 1, February: 2, March: 3, April: 4, May: 5, June: 6, July: 7, August: 8, September: 9, October: 10, November: 11, December: 12 }
        await saveFinanceSettings({
          baseCurrencyId: values.currency || null,
          fiscalYearStartMonth: monthByName[String(values.financialYearStart)] ?? Number(values.financialYearStart ?? 1),
          voucherPrefix: values.voucherPrefix,
          decimalPlaces: values.decimalPlaces,
          approvalRequired: values.approvalRequired === 'on',
        })
      } else if (screen.kind === 'master' && pathname.endsWith('/currencies')) {
        await saveFinanceCurrency(values)
      } else if (screen.kind === 'master' && pathname.endsWith('/vat-categories')) {
        await saveFinanceTaxCategory({
          ...values,
          code: values.code || vatCategoryToEdit?.code,
          isActive: values.isActive === 'true',
        })
      } else if (screen.kind === 'master' && pathname.endsWith('/bank-cash-accounts')) {
        const currency = Array.isArray(financeMasters.currencies)
          ? (financeMasters.currencies as Record<string, unknown>[]).find((item) => item.code === values.currency)
          : undefined
        if (!currency?.id) throw new Error(t('Select a configured currency before saving this account.'))
        await saveFinanceBankAccount({ ...values, currencyId: currency?.id })
      } else if (screen.kind === 'budget') {
        await createFinanceBudget({
          name: values.name,
          fiscalYear: values.financialYear,
          lines: budgetLines,
        })
        setBudgetLines([{ accountId: '', periodStart: '', costCenter: '', amount: '' }])
      } else {
        throw new Error(t('This finance screen does not support saving yet.'))
      }
      toast.success(t(screen.kind === 'entry' && editingJournal ? 'Journal draft updated.' : 'Saved successfully.'))
      setFormOpen(false)
      setEditingJournal(null)
      setVatCategoryToEdit(null)
      setRefreshKey((key) => key + 1)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('Unable to save finance data.'))
    }
  }

  const saveFiscalYear = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const values = Object.fromEntries(formData.entries())
    setLoading(true)
    setLoadError('')
    try {
      const payload = {
        fiscalYear: values.fiscalYear,
        startDate: values.startDate,
        endDate: values.endDate,
      }
      if (fiscalYearToEdit) {
        await updateFinanceFiscalYear(String(fiscalYearToEdit.fiscalYear), payload)
        toast.success(t('Financial year updated.'))
      } else {
        await createFinanceFiscalYear(payload)
        toast.success(t('Financial year created with periods.'))
      }
      setFiscalYearModalOpen(false)
      setFiscalYearToEdit(null)
      setRefreshKey((key) => key + 1)
    } catch (error) {
      const message = error instanceof Error ? error.message : t('Unable to create financial year.')
      setLoadError(message)
      toast.error(message)
    } finally {
      setLoading(false)
    }
  }

  const postJournalById = async (journalId: string) => {
    try {
      await postFinanceJournal(journalId)
      toast.success(t('Journal posted successfully.'))
      if (journalId === selectedJournalId) setSelectedJournalId('')
      setRefreshKey((key) => key + 1)
    } catch (error) {
      const message = error instanceof Error ? error.message : t('Unable to post journal.')
      if (message.includes('exceed one or more approved budget limits')) {
        if (!window.confirm(t('This journal exceeds an approved budget. Do you want to post it anyway?'))) return
        try {
          await postFinanceJournal(journalId, true)
          toast.success(t('Journal posted with budget override.'))
          if (journalId === selectedJournalId) setSelectedJournalId('')
          setRefreshKey((key) => key + 1)
        } catch (confirmationError) {
          toast.error(confirmationError instanceof Error ? confirmationError.message : t('Unable to post journal.'))
        }
        return
      }
      toast.error(message)
    }
  }

  const postEntry = async () => {
    if (totalDebit === null || totalCredit === null || totalDebit <= ZERO_MONEY_UNITS || totalDebit !== totalCredit) {
      toast.error(t('Entries must have equal, non-zero debit and credit totals before posting.'))
      return
    }
    if (!selectedJournalId) {
      toast.error(t('Save the journal as a draft before posting.'))
      return
    }
    await postJournalById(selectedJournalId)
  }

  const reverseJournalRow = async (journalId: string) => {
    const date = window.prompt(t('Enter reversal date (YYYY-MM-DD)'), new Date().toISOString().slice(0, 10))
    if (!date) return
    try {
      await reverseFinanceJournal(journalId, date)
      toast.success(t('Reversal posted.'))
      setRefreshKey((key) => key + 1)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('Unable to reverse journal.'))
    }
  }

  const openJournalView = async (journalId: string) => {
    setViewJournalOpen(true)
    setViewJournalLoading(true)
    setViewJournalError('')
    setViewedJournal(null)
    try {
      setViewedJournal(await getFinanceJournal(journalId))
    } catch (error) {
      const message = error instanceof Error ? error.message : t('Unable to load journal details.')
      setViewJournalError(message)
      toast.error(message)
    } finally {
      setViewJournalLoading(false)
    }
  }

  const closeJournalView = () => {
    setViewJournalOpen(false)
    setViewedJournal(null)
    setViewJournalError('')
  }

  const runBudgetAction = async (action: 'submit' | 'approve' | 'reject' | 'copy', budgetId: string) => {
    setBudgetActionLoading(true)
    try {
      if (action === 'submit') await submitFinanceBudget(budgetId)
      else if (action === 'approve') await approveFinanceBudget(budgetId)
      else if (action === 'reject') await rejectFinanceBudget(budgetId)
      else {
        const fiscalYear = budgetCopyYear.trim()
        if (!fiscalYear) {
          toast.error(t('Enter the target fiscal year before copying this budget.'))
          return
        }
        await copyFinanceBudget(budgetId, fiscalYear)
      }
      toast.success(t(action === 'copy' ? 'Budget copied.' : 'Budget status updated.'))
      setRefreshKey((key) => key + 1)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('Unable to update budget.'))
    } finally {
      setBudgetActionLoading(false)
    }
  }

  const showBudgetActuals = async (budgetId: string) => {
    setActiveActualBudgetId(budgetId)
    setBudgetActuals([])
    setBudgetActualsLoading(true)
    try {
      setBudgetActuals(await getBudgetActuals(budgetId))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('Unable to load budget actuals.'))
    } finally {
      setBudgetActualsLoading(false)
    }
  }

  const closeFinancePeriodRow = async (periodId: string) => {
    if (!window.confirm(t('Close this financial period? New journals cannot be posted to a closed period.'))) return
    try {
      await closeFinancePeriod(periodId)
      toast.success(t('Financial period closed.'))
      setRefreshKey((key) => key + 1)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('Unable to close financial period.'))
    }
  }

  const openJournalEdit = async (journalId: string) => {
    try {
      const journal = await getFinanceJournal(journalId)
      if (journal.status !== 'Draft' || !isManualJournal(journal)) {
        throw new Error(t('Only draft Journal Entry records can be edited.'))
      }
      setEditingJournal(journal)
      setLineItems(journal.lines.map((line) => ({
        account: line.accountId,
        costCenter: line.costCenterId ?? '',
        narration: line.narration ?? '',
        debit: line.debit,
        credit: line.credit,
        taxCategoryId: line.taxCategoryId ?? '',
        taxableAmount: line.taxableAmount ?? '0',
        taxAmount: line.taxAmount ?? '0',
      })))
      setFormOpen(true)
    } catch (error) {
      const message = error instanceof Error ? error.message : t('Unable to load journal details.')
      toast.error(message)
      setRefreshKey((key) => key + 1)
    }
  }

  const loadAllocationData = async () => {
    setLoading(true)
    setLoadError('')
    try {
      const data = await getFinanceAllocationData(allocationType)
      setAllocationInvoices(data.invoices)
      setAllocationPayments(data.payments)
      setAllocationInvoiceId('')
      setAllocationPaymentId('')
      setAllocationAmount('')
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : t('Unable to load invoices and available payments.'))
    } finally {
      setLoading(false)
    }
  }

  const saveAllocation = async () => {
    try {
      await createFinanceAllocation({
        accountType: allocationType,
        invoiceId: allocationInvoiceId,
        paymentId: allocationPaymentId,
        amount: allocationAmount,
      })
      toast.success(t('Invoice allocation saved.'))
      await loadAllocationData()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('Unable to allocate payment.'))
    }
  }

  const runReport = async () => {
    setLoading(true)
    setLoadError('')
    setReportGenerated(false)
    const filters = {
      ...(reportFrom ? { from: reportFrom } : {}),
      ...(reportTo ? { to: reportTo } : {}),
      ...(reportBranch ? { branchId: reportBranch } : {}),
      ...(reportAccount ? { accountId: reportAccount } : {}),
      ...(reportCostCenter.trim() ? { costCenter: reportCostCenter.trim() } : {}),
    }
    try {
      const rows = screen.kind === 'aging'
        ? await getFinanceAging(pathname.endsWith('ap-aging') ? 'ap' : 'ar', { asOf: asOfDate, ...(reportBranch ? { branchId: reportBranch } : {}) })
        : await getFinanceReport(pathname.split('/').pop() ?? '', filters)
      setRecords(rows)
      setReportGenerated(true)
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : t('Unable to generate finance report.'))
    } finally {
      setLoading(false)
    }
  }

  const totalDebit = sumLineAmounts(lineItems, 'debit')
  const totalCredit = sumLineAmounts(lineItems, 'credit')
  const exportRows = () => {
    if (!records.length) return
    const columns = Object.keys(records[0]).filter((key) => key !== 'invoices')
    const escapeCell = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`
    const csv = [columns.map(escapeCell).join(','), ...records.map((record) => columns.map((key) => escapeCell(record[key])).join(','))].join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${screen.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`
    anchor.click()
    URL.revokeObjectURL(url)
  }
  const selectableAccounts = accounts.filter((account) => !isSystemFinanceAccount(account.code))
  const accountTree = (() => {
    const chartAccounts = selectableAccounts
    const childrenByParent = new Map<string | null, FinanceAccount[]>()
    chartAccounts.forEach((account) => {
      const parent = account.parentId && chartAccounts.some((candidate) => candidate.id === account.parentId)
        ? account.parentId
        : null
      childrenByParent.set(parent, [...(childrenByParent.get(parent) ?? []), account])
    })
    const flattened: Array<{ account: FinanceAccount; depth: number; hasChildren: boolean }> = []
    const visit = (parentId: string | null, depth: number) => {
      for (const account of [...(childrenByParent.get(parentId) ?? [])].sort((a, b) => a.code.localeCompare(b.code))) {
        const children = childrenByParent.get(account.id) ?? []
        flattened.push({ account, depth, hasChildren: children.length > 0 })
        if (children.length > 0 && !collapsedAccountIds.has(account.id)) visit(account.id, depth + 1)
      }
    }
    visit(null, 0)
    return flattened
  })()
  const chartRecords = screen.kind === 'chart'
    ? records.filter((row) => !isSystemFinanceAccount(String(row.code ?? '')))
    : records
  const visibleRecords = search.trim()
    ? chartRecords.filter((row) => Object.values(row).some((value) =>
      (typeof value === 'string' || typeof value === 'number') && String(value).toLowerCase().includes(search.trim().toLowerCase())))
    : chartRecords
  const viewedJournalDebitTotal = viewedJournal ? sumLineAmounts(viewedJournal.lines, 'debit') : null
  const viewedJournalCreditTotal = viewedJournal ? sumLineAmounts(viewedJournal.lines, 'credit') : null
  const viewedJournalIsBalanced = viewedJournalDebitTotal !== null
    && viewedJournalCreditTotal !== null
    && viewedJournalDebitTotal === viewedJournalCreditTotal
  const visibleVatCategories = [...visibleRecords].sort((first, second) => {
    const firstRate = Number(first.rate)
    const secondRate = Number(second.rate)
    return (Number.isFinite(secondRate) ? secondRate : 0) - (Number.isFinite(firstRate) ? firstRate : 0)
  })
  const visibleAccountTree = search.trim()
    ? accountTree.filter(({ account }) => `${account.code} ${account.name} ${account.accountType} ${account.subType}`.toLowerCase().includes(search.trim().toLowerCase()))
    : accountTree

  const toolbar = (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <label className="relative min-w-[220px] flex-1 md:max-w-sm">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('Search')} className="w-full rounded-md border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-emerald-500" />
      </label>
      {screen.kind === 'chart' && (
        <button type="button" onClick={() => setTreeMode((current) => !current)} className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
          <ListTree className="h-4 w-4" />{t(treeMode ? 'List View' : 'View Tree')}
        </button>
      )}
      {screen.kind === 'entry' && selectedJournalId && canPostJournal && (
        <button type="button" onClick={() => void postEntry()} className="rounded-md border border-emerald-700 px-3 py-2 text-sm font-medium text-emerald-700">{t('Post Saved Draft')}</button>
      )}
      {screen.actionLabel && (
        <button type="button" onClick={() => {
          if (pathname.endsWith('/vat-categories')) setVatCategoryToEdit(null)
          if (screen.kind === 'entry') {
            setEditingJournal(null)
            setSelectedJournalId('')
            setLineItems([transactionLine()])
          }
          setFormOpen(true)
        }} className="ml-auto inline-flex items-center gap-2 rounded-md bg-emerald-700 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-800">
          <Plus className="h-4 w-4" />{t(screen.actionLabel)}
        </button>
      )}
    </div>
  )

  const renderEntryLines = () => (
    <div className="mt-5 overflow-x-auto rounded-md border border-slate-200">
      <table className="min-w-[1400px] divide-y divide-slate-200 text-sm">
        <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
          <tr>{['Account', 'Cost Center', 'Narration', 'Tax Category', 'Taxable Amount', 'Tax Amount', 'Debit', 'Credit', ''].map((column, index) => <th key={`${column}-${index}`} className="px-3 py-2">{t(column)}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {lineItems.map((line, index) => (
            <tr key={index}>
              <td className="p-2"><select aria-label={t('Account')} value={line.account} onChange={(event) => setLineItems((items) => items.map((item, rowIndex) => rowIndex === index ? { ...item, account: event.target.value } : item))} className="w-48 rounded border border-slate-200 px-2 py-1.5"><option value="">{t('Select account')}</option>{selectableAccounts.map((account) => <option key={account.id} value={account.id}>{account.code} — {account.name}</option>)}</select></td>
              <td className="p-2"><input aria-label={t('Cost Center')} value={line.costCenter} onChange={(event) => setLineItems((items) => items.map((item, rowIndex) => rowIndex === index ? { ...item, costCenter: event.target.value } : item))} className="w-32 rounded border border-slate-200 px-2 py-1.5" /></td>
              <td className="p-2"><input aria-label={t('Narration')} value={line.narration} onChange={(event) => setLineItems((items) => items.map((item, rowIndex) => rowIndex === index ? { ...item, narration: event.target.value } : item))} className="w-40 rounded border border-slate-200 px-2 py-1.5" /></td>
              <td className="p-2"><select aria-label={t('Tax Category')} value={line.taxCategoryId} onChange={(event) => setLineItems((items) => items.map((item, rowIndex) => rowIndex === index ? { ...item, taxCategoryId: event.target.value } : item))} className="w-40 rounded border border-slate-200 px-2 py-1.5"><option value="">{t('No tax')}</option>{taxCategories.map((tax) => <option key={String(tax.id)} value={String(tax.id)}>{String(tax.code)} — {String(tax.name)} ({String(tax.rate)}%)</option>)}</select></td>
              {(['taxableAmount', 'taxAmount'] as const).map((field) => <td key={field} className="p-2"><input aria-label={t(field)} type="number" min="0" step="0.0001" value={line[field]} onChange={(event) => setLineItems((items) => items.map((item, rowIndex) => rowIndex === index ? { ...item, [field]: event.target.value } : item))} className="w-28 rounded border border-slate-200 px-2 py-1.5 text-right" /></td>)}
              {(['debit', 'credit'] as const).map((field) => <td key={field} className="p-2"><input aria-label={t(field)} type="number" min="0" step="0.0001" value={line[field]} onChange={(event) => setLineItems((items) => items.map((item, rowIndex) => rowIndex === index ? { ...item, [field]: event.target.value } : item))} className="w-28 rounded border border-slate-200 px-2 py-1.5 text-right" /></td>)}
              <td className="p-2"><button type="button" title={t('Delete row')} onClick={() => setLineItems((items) => items.length > 1 ? items.filter((_, rowIndex) => rowIndex !== index) : items)} className="flex h-8 w-8 items-center justify-center rounded text-rose-600 hover:bg-rose-50"><Trash2 className="h-4 w-4" /></button></td>
            </tr>
          ))}
        </tbody>
        <tfoot className="bg-slate-50 font-semibold text-slate-700">
          <tr><td colSpan={6} className="px-3 py-2">{t('Totals')}</td><td className="px-3 py-2 text-right">{formatMoneyUnits(totalDebit)}</td><td className="px-3 py-2 text-right">{formatMoneyUnits(totalCredit)}</td><td /></tr>
        </tfoot>
      </table>
      <button type="button" onClick={() => setLineItems((items) => [...items, transactionLine()])} className="m-2 rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50">{t('Add Line')}</button>
    </div>
  )

  const renderModule = () => {
    if (screen.kind === 'not-found') {
      return <p role="alert" className="rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">{t('This finance module is not available.')}</p>
    }
    if (screen.kind === 'master' && pathname.endsWith('/vat-categories')) {
      return (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">{t('VAT Categories')}</h2>
            <p className="mt-1 text-sm text-slate-500">{t('Manage organization-wide VAT rates, effective dates, and ledger accounts.')}</p>
          </div>
          {toolbar}
          {loadError && <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{loadError}</p>}
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>{['VAT Name', 'Description', 'Tax Percentage', 'Start Date', 'End Date', 'Status', 'Actions'].map((column) => <th key={column} className="whitespace-nowrap px-4 py-3">{t(column)}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? <tr><td colSpan={7} className="px-4 py-12 text-center text-slate-500">{t('Loading finance data...')}</td></tr>
                  : !visibleRecords.length ? <tr><td colSpan={7} className="px-4 py-12 text-center text-slate-500">{t('No VAT categories found.')}</td></tr>
                    : visibleVatCategories.map((category) => (
                      <tr key={String(category.id)} className="hover:bg-slate-50">
                        <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-800">{String(category.name ?? '')}</td>
                        <td className="px-4 py-3 text-slate-700">{String(category.description ?? '')}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-700">{formatTaxRate(category.rate)}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-700">{formatFinanceDate(category.startDate)}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-700">{formatFinanceDate(category.endDate)}</td>
                        <td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-xs ${category.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{t(category.isActive ? 'Active' : 'Inactive')}</span></td>
                        <td className="px-4 py-3"><button type="button" onClick={() => { setVatCategoryToEdit(category); setFormOpen(true) }} className="rounded border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">{t('Edit')}</button></td>
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>
        </div>
      )
    }
    if (screen.kind === 'master' && pathname.endsWith('/bank-cash-accounts')) {
      const bankAccountRows = visibleRecords.filter((account) =>
        !bankAccountTypeFilter || String(account.type) === bankAccountTypeFilter)
      const openingBalances = records.reduce((totals, account) => {
        const code = String(account.currencyCode ?? '')
        const amount = parseMoneyUnits(String(account.openingBalance ?? '0'))
        if (code && amount !== null) totals.set(code, (totals.get(code) ?? ZERO_MONEY_UNITS) + amount)
        return totals
      }, new Map<string, bigint>())
      const currencySymbolByCode = new Map(
        (Array.isArray(financeMasters.currencies) ? financeMasters.currencies as Record<string, unknown>[] : [])
          .map((currency) => [String(currency.code), String(currency.symbol ?? currency.code)]),
      )
      return (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">{t('Bank & Cash Accounts')}</h2>
            <p className="mt-1 text-sm text-slate-500">{t('Manage bank balances, credit cards, and cash drawers.')}</p>
          </div>
          {toolbar}
          {loadError && <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{loadError}</p>}
          <section className="rounded-lg border border-slate-200 bg-white p-4">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <p className="text-xs text-slate-500">{t('Total Opening Balance')}</p>
                {openingBalances.size === 0
                  ? <p className="mt-1 text-lg font-semibold text-slate-900">{t('No account balances')}</p>
                  : <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                    {[...openingBalances.entries()].map(([code, amount]) => (
                      <p key={code} className="text-lg font-semibold text-slate-900">{currencySymbolByCode.get(code) ?? code} {formatMoneyUnits(amount)}</p>
                    ))}
                  </div>}
              </div>
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">{t('Opening balances')}</span>
            </div>
            <div className="mb-3 flex flex-wrap gap-2">
              <select aria-label={t('Account Type')} value={bankAccountTypeFilter} onChange={(event) => setBankAccountTypeFilter(event.target.value)} className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
                <option value="">{t('All Account Types')}</option>
                <option value="Bank">{t('Bank')}</option>
                <option value="Cash">{t('Cash')}</option>
              </select>
            </div>
            <FinanceTable
              columns={['Account Name', 'Type', 'Bank', 'Account Number', 'Currency', 'Opening Balance', 'Status']}
              rows={bankAccountRows}
              loading={loading}
              message="No bank and cash accounts found. Select Add Account to create one."
            />
          </section>
        </div>
      )
    }

    if (screen.kind === 'budget') {
      return (
        <>
          {toolbar}
          <div className="mb-4 flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-4">
            <label className="text-xs font-medium text-slate-600">{t('Copy to fiscal year')}
              <input value={budgetCopyYear} onChange={(event) => setBudgetCopyYear(event.target.value)} className="mt-1 block w-40 rounded-md border border-slate-200 px-3 py-2 text-sm" />
            </label>
            <p className="text-xs text-slate-500">{t('Copy a prior-year budget, submit drafts for approval, and view budget versus actual results.')}</p>
          </div>
          {loadError && <p role="alert" className="mb-3 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{loadError}</p>}
          <FinanceTable
            columns={['Budget Name', 'Fiscal Year', 'Amount', 'Status']}
            rows={visibleRecords}
            loading={loading}
            message="No budgets found."
            renderActions={(record) => {
              const id = String(record.id ?? '')
              const status = String(record.status ?? '')
              return (
                <div className="flex flex-wrap gap-2">
                  {status === 'Draft' && <button type="button" disabled={budgetActionLoading} onClick={() => void runBudgetAction('submit', id)} className="rounded border border-slate-300 px-2 py-1 text-xs disabled:opacity-50">{t('Submit')}</button>}
                  {status === 'Pending' && <>
                    <button type="button" disabled={budgetActionLoading} onClick={() => void runBudgetAction('approve', id)} className="rounded border border-emerald-700 px-2 py-1 text-xs text-emerald-700 disabled:opacity-50">{t('Approve')}</button>
                    <button type="button" disabled={budgetActionLoading} onClick={() => void runBudgetAction('reject', id)} className="rounded border border-rose-300 px-2 py-1 text-xs text-rose-700 disabled:opacity-50">{t('Reject')}</button>
                  </>}
                  <button type="button" disabled={budgetActionLoading} onClick={() => void runBudgetAction('copy', id)} className="rounded border border-slate-300 px-2 py-1 text-xs disabled:opacity-50">{t('Copy prior year')}</button>
                  <button type="button" disabled={budgetActualsLoading} onClick={() => void showBudgetActuals(id)} className="rounded border border-sky-700 px-2 py-1 text-xs text-sky-700 disabled:opacity-50">{t('View Actuals')}</button>
                </div>
              )
            }}
          />
          {activeActualBudgetId && <section className="mt-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-800">{t('Budget vs Actual')}</h2>
            <FinanceTable columns={['Account Code', 'Account Name', 'Period', 'Cost Center', 'Budget', 'Actual', 'Variance', 'Variance %']} rows={budgetActuals} loading={budgetActualsLoading} message="No budget actuals found." />
          </section>}
        </>
      )
    }

    if (screen.kind === 'master') {
      return (
        <>
          {toolbar}
          {loadError && <p role="alert" className="mb-3 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{loadError}</p>}
          <FinanceTable columns={screen.columns ?? []} rows={visibleRecords} loading={loading} message={`No ${screen.title.toLowerCase()} found.`} />
        </>
      )
    }

    if (screen.kind === 'settings') {
      const settings = financeMasters.settings as Record<string, unknown> | null
      const currencies = Array.isArray(financeMasters.currencies) ? financeMasters.currencies as Record<string, unknown>[] : []
      const filteredFiscalYears = fiscalYears.filter((year) =>
        `${year.fiscalYear ?? ''} ${year.status ?? ''}`.toLowerCase().includes(fiscalYearSearch.trim().toLowerCase()))
      return (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 border-b border-slate-200">
            <button type="button" onClick={() => setSettingsTab('fiscal-years')} className={`border-b-2 px-3 py-2 text-sm ${settingsTab === 'fiscal-years' ? 'border-sky-700 font-semibold text-sky-800' : 'border-transparent text-slate-500'}`}>{t('Financial Years')}</button>
            <button type="button" onClick={() => setSettingsTab('preferences')} className={`border-b-2 px-3 py-2 text-sm ${settingsTab === 'preferences' ? 'border-sky-700 font-semibold text-sky-800' : 'border-transparent text-slate-500'}`}>{t('Accounting Preferences')}</button>
          </div>
          {settingsTab === 'fiscal-years' ? (
            <section className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="mt-1 text-sm text-slate-500">{t('Manage financial years and their periods. Lock periods to prevent postings.')}</p>
                </div>
                <button type="button" onClick={() => {
                  setFiscalYearToEdit(null)
                  setFiscalYearModalOpen(true)
                }} className="inline-flex items-center gap-2 rounded-md bg-sky-700 px-4 py-2 text-sm font-medium text-white hover:bg-sky-800">
                  <Plus className="h-4 w-4" />{t('New Financial Year')}
                </button>
              </div>
              {loadError && <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{loadError}</p>}
              <div className="rounded-lg border border-slate-200 bg-white p-4">
                <label className="relative block">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
                  <input value={fiscalYearSearch} onChange={(event) => setFiscalYearSearch(event.target.value)} placeholder={t('Search by name or status...')} className="w-full rounded-md border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-sky-500" />
                </label>
                <div className="mt-3 overflow-x-auto rounded-md border border-slate-200">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-semibold text-slate-500">
                      <tr>{['S.No', 'Finance Name', 'Start Date', 'End Date', 'Periods', 'Status', 'Actions'].map((column) => <th key={column} className="whitespace-nowrap px-4 py-3">{t(column)}</th>)}</tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {loading ? <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-500">{t('Loading financial years...')}</td></tr>
                        : filteredFiscalYears.length === 0 ? <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-500">{t(fiscalYears.length ? 'No financial years match your search.' : 'No financial years configured.')}</td></tr>
                          : filteredFiscalYears.map((year, index) => (
                            <tr key={String(year.fiscalYear)} className="hover:bg-slate-50">
                              <td className="px-4 py-3 text-slate-600">{index + 1}</td>
                              <td className="px-4 py-3 font-medium text-slate-800">{String(year.fiscalYear)}</td>
                              <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatFinanceDate(year.startDate)}</td>
                              <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatFinanceDate(year.endDate)}</td>
                              <td className="px-4 py-3 text-slate-600">{String(year.periodCount ?? 0)}</td>
                              <td className="px-4 py-3"><span className={`rounded-full border px-2.5 py-1 text-xs ${year.status === 'Closed' ? 'border-slate-300 bg-slate-100 text-slate-600' : 'border-emerald-300 bg-emerald-50 text-emerald-700'}`}>{t(String(year.status ?? 'Open'))}</span></td>
                              <td className="px-4 py-3">
                                <div className="flex gap-2">
                                  <button type="button" disabled={year.status === 'Closed'} onClick={() => {
                                    setFiscalYearToEdit(year)
                                    setFiscalYearModalOpen(true)
                                  }} className="inline-flex items-center gap-1 rounded px-2 py-1.5 text-xs text-sky-700 hover:bg-sky-50 disabled:opacity-40">{t('Edit')}</button>
                                  <button type="button" onClick={() => setSelectedFiscalYear(year)} className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50"><Eye className="h-3.5 w-3.5" />{t('View')}</button>
                                </div>
                              </td>
                            </tr>
                          ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-3 text-xs text-slate-500">{t('Showing')} {filteredFiscalYears.length} {t('of')} {fiscalYears.length} {t('financial years')}</p>
              </div>
            </section>
          ) : (
            <form key={JSON.stringify(settings ?? {})} onSubmit={saveNotice} className="max-w-3xl rounded-lg border border-slate-200 bg-white p-5">
              <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-800"><Settings2 className="h-4 w-4" />{t('Accounting Preferences')}</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-medium text-slate-700">{t('Base Currency')}
                  <select name="currency" defaultValue={String(settings?.baseCurrencyId ?? '')} className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm">
                    <option value="">{t('Select currency')}</option>
                    {currencies.map((currency) => <option key={String(currency.id)} value={String(currency.id)}>{String(currency.code)} — {String(currency.name)}</option>)}
                  </select>
                </label>
                <label className="text-sm font-medium text-slate-700">{t('Financial Year Starts')}
                  <select name="financialYearStart" defaultValue={String(settings?.fiscalYearStartMonth ?? 1)} className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm">
                    {['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].map((month, index) => <option key={month} value={index + 1}>{t(month)}</option>)}
                  </select>
                </label>
                <label className="text-sm font-medium text-slate-700">{t('Voucher Number Prefix')}<input name="voucherPrefix" defaultValue={String(settings?.voucherPrefix ?? 'JV')} className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm" /></label>
                <label className="text-sm font-medium text-slate-700">{t('Decimal Places')}<input name="decimalPlaces" type="number" min="0" max="4" defaultValue={String(settings?.decimalPlaces ?? 2)} className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm" /></label>
              </div>
              <label className="mt-4 flex items-center gap-2 text-sm text-slate-700"><input name="approvalRequired" type="checkbox" defaultChecked={Boolean(settings?.approvalRequired)} className="rounded border-slate-300 text-emerald-700" />{t('Require approval before posting')}</label>
              <button type="submit" className="mt-5 rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white">{t('Save Settings')}</button>
            </form>
          )}
        </div>
      )
    }

    if (screen.kind === 'mapping') {
      const mappings = ['Sales', 'Purchase', 'Customer Receipts', 'Supplier Payments', 'Inventory Adjustments', 'Petty Cash']
      const visibleMappings = mappings.filter((mapping) => mapping.toLowerCase().includes(mappingSearch.trim().toLowerCase()))
      const getMapping = (transactionType: string) => accountMappings.find((mapping) => mapping.transactionType === transactionType) ?? {}
      const setMapping = (transactionType: string, field: 'debitAccountId' | 'creditAccountId', accountId: string) => {
        setAccountMappings((current) => {
          const existing = current.find((mapping) => mapping.transactionType === transactionType)
          if (existing) return current.map((mapping) => mapping.transactionType === transactionType ? { ...mapping, [field]: accountId } : mapping)
          return [...current, { transactionType, debitAccountId: field === 'debitAccountId' ? accountId : '', creditAccountId: field === 'creditAccountId' ? accountId : '' }]
        })
      }
      return (
        <section className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">{t('Accounts Mapping')}</h2>
            <p className="mt-1 text-sm text-slate-500">{t('Map general ledger accounts for finance transactions in this organization.')}</p>
          </div>
          {loadError && <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{loadError}</p>}
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <label className="relative min-w-[220px] flex-1">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
                <input value={mappingSearch} onChange={(event) => setMappingSearch(event.target.value)} placeholder={t('Search by transaction type...')} className="w-full rounded-md border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-sky-500" />
              </label>
              <button type="button" disabled={mappingSaving || loading} onClick={async () => {
            setMappingSaving(true)
            setLoadError('')
            try {
              const mappingsToSave = mappings.map((transactionType) => {
                const mapping = getMapping(transactionType)
                return {
                  transactionType,
                  debitAccountId: String(mapping.debitAccountId ?? ''),
                  creditAccountId: String(mapping.creditAccountId ?? ''),
                }
              })
              await saveFinanceAccountMappings(mappingsToSave)
              toast.success(t('Account mappings saved.'))
              setAccountMappings(await getFinanceAccountMappings())
            } catch (error) {
              const message = error instanceof Error ? error.message : t('Unable to save account mappings.')
              setLoadError(message)
              toast.error(message)
            } finally {
              setMappingSaving(false)
            }
          }} className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{t(mappingSaving ? 'Saving...' : 'Save Mapping')}</button>
            </div>
            <div className="overflow-x-auto rounded-md border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500"><tr><th className="px-4 py-3">{t('Transaction Type')}</th><th className="px-4 py-3">{t('Debit Account')}</th><th className="px-4 py-3">{t('Credit Account')}</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? <tr><td colSpan={3} className="px-4 py-10 text-center text-slate-500">{t('Loading account mappings...')}</td></tr>
                    : visibleMappings.length === 0 ? <tr><td colSpan={3} className="px-4 py-10 text-center text-slate-500">{t('No transaction types match your search.')}</td></tr>
                      : visibleMappings.map((mapping) => <tr key={mapping} className="hover:bg-slate-50"><td className="px-4 py-3 font-medium text-slate-700">{t(mapping)}</td>{(['debitAccountId', 'creditAccountId'] as const).map((field) => <td key={field} className="px-4 py-2"><select aria-label={`${mapping} ${field}`} value={String(getMapping(mapping)[field] ?? '')} onChange={(event) => setMapping(mapping, field, event.target.value)} className="w-full min-w-48 rounded-md border border-slate-200 bg-white px-3 py-2"><option value="">{t('Select account')}</option>{selectableAccounts.map((account) => <option key={account.id} value={account.id}>{account.code} — {account.name}</option>)}</select></td>)}</tr>)}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )
    }

    if (screen.kind === 'allocation') {
      return (
        <>
          <div className="mb-4 rounded-lg border border-slate-200 bg-white p-4">
            <div className="grid gap-3 md:grid-cols-2">
              <label className="text-xs font-medium text-slate-600">{t('Account Type')}<select value={allocationType} onChange={(event) => {
                setAllocationType(event.target.value as 'AP' | 'AR')
                setAllocationInvoices([])
                setAllocationPayments([])
                setAllocationInvoiceId('')
                setAllocationPaymentId('')
                setAllocationAmount('')
                setLoadError('')
              }} className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2"><option value="AR">{t('Customer')}</option><option value="AP">{t('Supplier')}</option></select></label>
              <label className="text-xs font-medium text-slate-600">{t('Open Invoices')}<select value={allocationInvoiceId} onChange={(event) => setAllocationInvoiceId(event.target.value)} className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2"><option value="">{t('Select invoice')}</option>{allocationInvoices.map((invoice) => <option key={String(invoice.id)} value={String(invoice.id)}>{String(invoice.partyName)} · {String(invoice.reference)} · {String(invoice.balance)}</option>)}</select></label>
              <label className="text-xs font-medium text-slate-600">{t('Unallocated Payment / Receipt')}<select value={allocationPaymentId} onChange={(event) => setAllocationPaymentId(event.target.value)} className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2"><option value="">{t('Select payment')}</option>{allocationPayments.map((payment) => <option key={String(payment.id)} value={String(payment.id)}>{String(payment.partyName)} · {String(payment.reference)} · {t('Available')}: {String(payment.available)}</option>)}</select></label>
              <label className="text-xs font-medium text-slate-600">{t('Allocation Amount')}<input type="number" min="0.0001" step="0.0001" value={allocationAmount} onChange={(event) => setAllocationAmount(event.target.value)} className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2" /></label>
            </div>
            <div className="mt-4 flex gap-2 border-t border-slate-100 pt-3">
              <button type="button" disabled={loading} onClick={() => void loadAllocationData()} className="rounded-md border border-slate-300 px-3 py-2 text-sm disabled:opacity-50">{t('Load Open Invoices and Credits')}</button>
              <button type="button" disabled={loading || !allocationInvoiceId || !allocationPaymentId || !allocationAmount} onClick={() => void saveAllocation()} className="rounded-md bg-emerald-700 px-3 py-2 text-sm font-medium text-white disabled:opacity-50">{t('Save Allocation')}</button>
            </div>
          </div>
          {loadError && <p role="alert" className="mb-3 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{loadError}</p>}
          <div className="grid gap-4 lg:grid-cols-2"><section className="rounded-lg border border-slate-200 bg-white p-4"><h2 className="mb-3 text-sm font-semibold">{t('Open Invoices')}</h2><FinanceTable columns={['Party', 'Reference', 'Date', 'Balance']} rows={allocationInvoices} loading={loading} message="No open invoices found." /></section><section className="rounded-lg border border-slate-200 bg-white p-4"><h2 className="mb-3 text-sm font-semibold">{t('Unallocated Payments / Receipts')}</h2><FinanceTable columns={['Party', 'Reference', 'Date', 'Available']} rows={allocationPayments} loading={loading} message="No unallocated credits found." /></section></div>
        </>
      )
    }

    if (screen.kind === 'period-close') {
      return (
        <div className="space-y-4">
          {toolbar}
          <section className="rounded-lg border border-slate-200 bg-white p-4">
            <p className="mb-3 text-sm text-slate-600">{t('Close a period only after all draft journals are posted or removed. Posted journals remain immutable.')}</p>
            {loadError && <p role="alert" className="mb-3 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{loadError}</p>}
            <FinanceTable
              columns={['Fiscal Year', 'Period Number', 'Period Name', 'Start Date', 'End Date', 'Status']}
              rows={visibleRecords}
              loading={loading}
              message="No financial periods configured."
              renderActions={(period) => String(period.status) === 'Open'
                ? <button type="button" onClick={() => void closeFinancePeriodRow(String(period.id))} className="rounded border border-amber-600 px-2 py-1 text-xs text-amber-700">{t('Close Period')}</button>
                : <span className="text-xs text-slate-500">{t('Closed')}</span>}
            />
          </section>
        </div>
      )
    }

    if (screen.kind === 'report' || screen.kind === 'aging') {
      const reportYears = [...new Set(financePeriods.map((period) => String(period.fiscalYear ?? '')))].filter(Boolean)
      const periodsForYear = financePeriods
        .filter((period) => String(period.fiscalYear ?? '') === reportFiscalYear)
        .sort((first, second) => Number(first.periodNumber) - Number(second.periodNumber))
      const setYearRange = (fiscalYear: string) => {
        const periods = financePeriods.filter((period) => String(period.fiscalYear ?? '') === fiscalYear)
        if (!periods.length) {
          setReportFrom('')
          setReportTo('')
          return
        }
        const sorted = [...periods].sort((first, second) => String(first.startDate).localeCompare(String(second.startDate)))
        setReportFrom(String(sorted[0].startDate).slice(0, 10))
        setReportTo(String(sorted[sorted.length - 1].endDate).slice(0, 10))
      }
      return (
        <>
          <section className="mb-4 rounded-lg border border-slate-200 bg-white p-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs font-medium text-slate-600">{t('Branch')}<select value={reportBranch} onChange={(event) => setReportBranch(event.target.value)} className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2"><option value="">{t('All Branches')}</option>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.branch_name}</option>)}</select></label>
              {screen.kind === 'aging' ? (
                <label className="text-xs font-medium text-slate-600">{t('As of Date')}<DateInput value={asOfDate} onChange={(event) => setAsOfDate(event.target.value)} className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2" /></label>
              ) : pathname.endsWith('/balance-sheet') ? (
                <label className="text-xs font-medium text-slate-600">{t('As of Date')}<DateInput value={reportTo} onChange={(event) => {
                  setReportFiscalYear('')
                  setReportPeriod('')
                  setReportTo(event.target.value)
                }} className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2" /></label>
              ) : (
                <>
                  <label className="text-xs font-medium text-slate-600">{t('From Date')}<DateInput value={reportFrom} onChange={(event) => {
                    setReportFiscalYear('')
                    setReportPeriod('')
                    setReportFrom(event.target.value)
                  }} className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2" /></label>
                  <label className="text-xs font-medium text-slate-600">{t('To Date')}<DateInput value={reportTo} onChange={(event) => {
                    setReportFiscalYear('')
                    setReportPeriod('')
                    setReportTo(event.target.value)
                  }} className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2" /></label>
                </>
              )}
              {screen.kind === 'report' && (
                <>
                  <label className="text-xs font-medium text-slate-600">{t('Financial Year')}
                    <select value={reportFiscalYear} onChange={(event) => {
                      const fiscalYear = event.target.value
                      setReportFiscalYear(fiscalYear)
                      setReportPeriod('')
                      setYearRange(fiscalYear)
                    }} className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2">
                      <option value="">{t('All Financial Years')}</option>
                      {reportYears.map((year) => <option key={year} value={year}>{year}</option>)}
                    </select>
                  </label>
                  <label className="text-xs font-medium text-slate-600">{t('Period')}
                    <select value={reportPeriod} disabled={!reportFiscalYear} onChange={(event) => {
                      const periodNumber = event.target.value
                      setReportPeriod(periodNumber)
                      const period = periodsForYear.find((item) => String(item.periodNumber) === periodNumber)
                      if (period) {
                        setReportFrom(String(period.startDate).slice(0, 10))
                        setReportTo(String(period.endDate).slice(0, 10))
                      } else if (reportFiscalYear) {
                        setYearRange(reportFiscalYear)
                      }
                    }} className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 disabled:bg-slate-100">
                      <option value="">{t('All Periods')}</option>
                      {periodsForYear.map((period) => <option key={String(period.periodNumber)} value={String(period.periodNumber)}>{String(period.periodName)}</option>)}
                    </select>
                  </label>
                  <label className="text-xs font-medium text-slate-600">{t('Cost Center')}
                    <input value={reportCostCenter} onChange={(event) => setReportCostCenter(event.target.value)} maxLength={120} className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2" />
                  </label>
                </>
              )}
              {screen.kind === 'report' && <label className="text-xs font-medium text-slate-600">{t('Account')}<select value={reportAccount} onChange={(event) => setReportAccount(event.target.value)} className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2"><option value="">{t('All Accounts')}</option>{selectableAccounts.map((account) => <option key={account.id} value={account.id}>{account.code} — {account.name}</option>)}</select></label>}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" disabled={loading} onClick={() => void runReport()} className="rounded-md bg-emerald-700 px-3 py-2 text-sm font-medium text-white disabled:opacity-50">{t(loading ? 'Generating...' : 'Generate Report')}</button>
              <button type="button" onClick={exportRows} disabled={!reportGenerated || !records.length} className="inline-flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-600 disabled:opacity-50"><Download className="h-4 w-4" />{t('Export')}</button>
              <button type="button" onClick={() => window.print()} disabled={!reportGenerated} className="rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-600 disabled:opacity-50">{t('Print')}</button>
            </div>
          </section>
          {loadError && <p role="alert" className="mb-3 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{loadError}</p>}
          <FinanceTable
            columns={screen.columns ?? []}
            rows={visibleRecords}
            loading={loading}
            message={reportGenerated ? 'No report data found for these filters.' : 'Set filters and generate the report.'}
            expandedRowId={expandedAgingParty}
            onRowClick={screen.kind === 'aging' ? (row) => setExpandedAgingParty((current) => current === String(row.partyId) ? '' : String(row.partyId)) : undefined}
          />
        </>
      )
    }

    return (
      <>
        {toolbar}
        {screen.kind === 'entry' && selectedJournalId && canPostJournal && (
          <div className="mb-3 flex items-center justify-between rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            <span>{t('Journal saved as draft. Post it only after review.')}</span>
            <button type="button" onClick={() => void postEntry()} className="rounded bg-emerald-700 px-3 py-1.5 text-white">{t('Post Journal')}</button>
          </div>
        )}
        {loadError && <p role="alert" className="mb-3 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{loadError}</p>}
        {screen.kind === 'chart' && treeMode ? (
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500"><tr>{(screen.columns ?? []).map((column) => <th key={column} className="px-4 py-3">{t(column)}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? <tr><td colSpan={screen.columns?.length ?? 1} className="p-8 text-center">{t('Loading finance data...')}</td></tr>
                  : !visibleAccountTree.length ? <tr><td colSpan={screen.columns?.length ?? 1} className="p-8 text-center">{t('No account hierarchy available.')}</td></tr>
                    : visibleAccountTree.map(({ account, depth, hasChildren }) => (
                      <tr key={account.id}>
                        <td className="px-4 py-3"><span style={{ paddingInlineStart: `${depth * 20}px` }} className="inline-flex items-center gap-2"><button type="button" disabled={!hasChildren} onClick={() => setCollapsedAccountIds((current) => {
                          const next = new Set(current)
                          if (next.has(account.id)) next.delete(account.id)
                          else next.add(account.id)
                          return next
                        })} aria-label={t(hasChildren ? 'Expand or collapse account' : 'Account')} className="w-4 text-slate-500 disabled:opacity-0">{hasChildren ? (collapsedAccountIds.has(account.id) ? '+' : '-') : ''}</button>{account.code}</span></td>
                        <td className="px-4 py-3">{account.name}</td>
                        <td className="px-4 py-3">{account.accountType}</td>
                        <td className="px-4 py-3">{account.subType}</td>
                        <td className="px-4 py-3">{account.isActive ? t('Active') : t('Inactive')}</td>
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>
        ) : <FinanceTable
          columns={screen.columns ?? []}
          rows={visibleRecords}
          loading={loading}
          message="No finance records found."
          renderActions={screen.kind === 'entry' ? (journal) => (
            <div className="flex gap-2">
              {String(journal.status) === 'Draft' && pathname.endsWith('/journal-entry') && isManualJournal({
                sourceType: journal.sourceType ? String(journal.sourceType) : null,
                voucherNumber: String(journal.voucherNumber ?? ''),
              }) && <button type="button" onClick={() => void openJournalEdit(String(journal.id))} className="rounded border border-slate-300 px-2 py-1 text-xs text-slate-700">{t('Edit')}</button>}
              {String(journal.status) === 'Draft' && canPostJournal && <button type="button" onClick={() => void postJournalById(String(journal.id))} className="rounded border border-emerald-700 px-2 py-1 text-xs text-emerald-700">{t('Post')}</button>}
              {String(journal.status) === 'Posted' && pathname.endsWith('/journal-entry')
                ? <button type="button" onClick={() => void openJournalView(String(journal.id))} className="inline-flex items-center gap-1 rounded border border-sky-600 px-2 py-1 text-xs text-sky-700"><Eye className="h-3.5 w-3.5" />{t('View')}</button>
                : String(journal.status) === 'Posted' && <button type="button" onClick={() => void reverseJournalRow(String(journal.id))} className="rounded border border-amber-600 px-2 py-1 text-xs text-amber-700">{t('Reverse')}</button>}
            </div>
          ) : undefined}
        />}
      </>
    )
  }

  return (
    <div>
      <PageHeader title={screen.title} breadcrumb={screen.breadcrumb} />
      {renderModule()}
      <ResponsiveModal
        open={formOpen}
        onClose={() => { setFormOpen(false); setVatCategoryToEdit(null); setEditingJournal(null) }}
        title={pathname.endsWith('/vat-categories') ? t(vatCategoryToEdit ? 'Edit VAT Category' : 'New VAT Category') : editingJournal ? t('Edit Journal Entry') : screen.formTitle}
        maxWidth={pathname.endsWith('/journal-entry') ? 'max-w-7xl' : 'max-w-5xl'}
      >
        <form key={editingJournal?.id ?? 'new-finance-record'} onSubmit={saveNotice} className="space-y-4">
          {pathname.endsWith('/vat-categories') ? (
            <div key={String(vatCategoryToEdit?.id ?? 'new-vat')} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="code" value={String(vatCategoryToEdit?.code ?? '')} readOnly />
              {[
                { name: 'name', label: 'VAT Name', required: true },
                { name: 'rate', label: 'Tax Percentage', required: true },
                { name: 'startDate', label: 'Start Date', required: true },
                { name: 'endDate', label: 'End Date' },
                { name: 'accountReceivableId', label: 'Account Receivable', required: true },
                { name: 'accountPayableId', label: 'Account Payable', required: true },
                { name: 'isActive', label: 'Status', required: true },
                { name: 'description', label: 'Description' },
              ].map((field) => (
                <label
                  key={field.name}
                  className={`text-xs font-medium text-slate-600 ${field.name === 'isActive' ? 'sm:col-start-2' : field.name === 'description' ? 'sm:col-span-2' : ''}`}
                >
                  {t(field.label)}{field.required ? ' *' : ''}
                  {field.name === 'accountReceivableId' || field.name === 'accountPayableId' ? (
                    <select name={field.name} required defaultValue={String(vatCategoryToEdit?.[field.name] ?? '')} className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm">
                      <option value="">{t(field.name === 'accountReceivableId' ? 'Select VAT receivable account' : 'Select VAT payable account')}</option>
                      {getVatLedgerAccounts(accounts, field.name === 'accountReceivableId').map((account) => (
                        <option key={account.id} value={account.id}>{account.code} — {account.name}</option>
                      ))}
                    </select>
                  ) : field.name === 'isActive' ? (
                    <select name="isActive" required defaultValue={String(vatCategoryToEdit?.isActive ?? true)} className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm">
                      <option value="true">{t('Active')}</option><option value="false">{t('Inactive')}</option>
                    </select>
                  ) : field.name === 'description' ? (
                    <textarea name={field.name} rows={5} defaultValue={String(vatCategoryToEdit?.description ?? '')} className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm" />
                  ) : field.name === 'startDate' || field.name === 'endDate' ? (
                    <DateInput name={field.name} required={field.required} defaultValue={String(vatCategoryToEdit?.[field.name] ?? '').slice(0, 10)} className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm" />
                  ) : (
                    <input name={field.name} required={field.required} type={field.name === 'rate' ? 'number' : 'text'} min={field.name === 'rate' ? 0 : undefined} max={field.name === 'rate' ? 100 : undefined} step={field.name === 'rate' ? '0.000001' : undefined} defaultValue={field.name === 'rate' ? normalizeTaxRate(vatCategoryToEdit?.[field.name]) : String(vatCategoryToEdit?.[field.name] ?? '')} className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm" />
                  )}
                </label>
              ))}
            </div>
          ) : <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(screen.fields ?? []).map((field) => (
              <label key={field.name} className="text-xs font-medium text-slate-600">
                {t(field.label)}{field.required ? ' *' : ''}
                {field.name === 'parentId' ? (
                  <select name="parentId" className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm">
                    <option value="">{t('No parent')}</option>
                    {selectableAccounts.map((account) => <option key={account.id} value={account.id}>{account.code} — {account.name}</option>)}
                  </select>
                ) : field.name === 'ledgerAccountId' && pathname.endsWith('/bank-cash-accounts') ? (
                  <select name="ledgerAccountId" className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm">
                    <option value="">{t('No linked ledger account')}</option>
                    {selectableAccounts.map((account) => <option key={account.id} value={account.id}>{account.code} — {account.name}</option>)}
                  </select>
                ) : field.name === 'currency' && pathname.endsWith('/bank-cash-accounts') ? (
                  <select name="currency" required className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm">
                    <option value="">{t('Select currency')}</option>
                    {(Array.isArray(financeMasters.currencies) ? financeMasters.currencies as Record<string, unknown>[] : []).map((currency) => <option key={String(currency.id)} value={String(currency.code)}>{String(currency.code)} — {String(currency.name)}</option>)}
                  </select>
                ) : <FinanceFieldControl
                  field={field}
                  branches={branches}
                  initialValue={editingJournal
                    ? field.name === 'date'
                      ? editingJournal.date.slice(0, 10)
                      : field.name === 'branch'
                        ? editingJournal.branchId ?? ''
                        : field.name === 'reference'
                          ? editingJournal.reference ?? ''
                          : field.name === 'description'
                            ? editingJournal.description ?? ''
                            : undefined
                    : undefined}
                />}
              </label>
            ))}
          </div>}
          {screen.kind === 'entry' && renderEntryLines()}
          {screen.kind === 'budget' && (
            <section className="space-y-3 rounded-md border border-slate-200 p-3">
              <h3 className="text-sm font-semibold text-slate-800">{t('Budget period / account / cost center')}</h3>
              {budgetLines.map((line, index) => (
                <div key={index} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                  <select aria-label={t('Account')} required value={line.accountId} onChange={(event) => setBudgetLines((current) => current.map((item, row) => row === index ? { ...item, accountId: event.target.value } : item))} className="rounded border border-slate-200 px-2 py-2 text-sm"><option value="">{t('Select account')}</option>{selectableAccounts.map((account) => <option key={account.id} value={account.id}>{account.code} — {account.name}</option>)}</select>
                  <DateInput aria-label={t('Period start')} required value={line.periodStart} onChange={(event) => setBudgetLines((current) => current.map((item, row) => row === index ? { ...item, periodStart: event.target.value } : item))} className="rounded border border-slate-200 px-2 py-2 text-sm" />
                  <input aria-label={t('Cost center')} placeholder={t('Cost center')} value={line.costCenter} onChange={(event) => setBudgetLines((current) => current.map((item, row) => row === index ? { ...item, costCenter: event.target.value } : item))} className="rounded border border-slate-200 px-2 py-2 text-sm" />
                  <input aria-label={t('Budget amount')} required min="0" step="0.0001" type="number" value={line.amount} onChange={(event) => setBudgetLines((current) => current.map((item, row) => row === index ? { ...item, amount: event.target.value } : item))} className="rounded border border-slate-200 px-2 py-2 text-sm" />
                  <button type="button" onClick={() => setBudgetLines((current) => current.length > 1 ? current.filter((_, row) => row !== index) : current)} className="rounded border border-rose-200 px-2 py-2 text-sm text-rose-700">{t('Remove line')}</button>
                </div>
              ))}
              <button type="button" onClick={() => setBudgetLines((current) => [...current, { accountId: '', periodStart: '', costCenter: '', amount: '' }])} className="rounded border border-slate-300 px-3 py-1.5 text-sm">{t('Add budget line')}</button>
            </section>
          )}
          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
            <button type="button" onClick={() => { setFormOpen(false); setEditingJournal(null) }} className="rounded-md border border-slate-200 px-4 py-2 text-sm text-slate-700">{t('Cancel')}</button>
            <button type="submit" className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white">{t(screen.kind === 'entry' ? editingJournal ? 'Update Draft' : 'Save Draft' : 'Save')}</button>
          </div>
        </form>
      </ResponsiveModal>
      <ResponsiveModal open={fiscalYearModalOpen} onClose={() => {
        setFiscalYearModalOpen(false)
        setFiscalYearToEdit(null)
      }} title={fiscalYearToEdit ? 'Edit Financial Year' : 'New Financial Year'} maxWidth="max-w-2xl">
        <form onSubmit={saveFiscalYear} className="space-y-4">
          <p className="text-sm text-slate-600">{t(fiscalYearToEdit ? 'Edit financial year details. Periods containing journal activity cannot be renamed or have their dates changed.' : 'Create a financial year and automatically divide its date range into monthly periods. Posting is controlled by each period status.')}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-slate-700">{t('Financial Year Name')}
              <input key={`year-name-${String(fiscalYearToEdit?.fiscalYear ?? 'new')}`} name="fiscalYear" required maxLength={20} defaultValue={String(fiscalYearToEdit?.fiscalYear ?? '')} placeholder="FY2026-27" className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm" />
            </label>
            <span className="hidden sm:block" />
            <label className="text-sm font-medium text-slate-700">{t('Start Date')}
              <DateInput key={`year-start-${String(fiscalYearToEdit?.startDate ?? 'new')}`} name="startDate" required defaultValue={fiscalYearToEdit ? String(fiscalYearToEdit.startDate).slice(0, 10) : `${new Date().getFullYear()}-01-01`} className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm" />
            </label>
            <label className="text-sm font-medium text-slate-700">{t('End Date')}
              <DateInput key={`year-end-${String(fiscalYearToEdit?.endDate ?? 'new')}`} name="endDate" required defaultValue={fiscalYearToEdit ? String(fiscalYearToEdit.endDate).slice(0, 10) : `${new Date().getFullYear()}-12-31`} className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm" />
            </label>
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button type="button" onClick={() => {
              setFiscalYearModalOpen(false)
              setFiscalYearToEdit(null)
            }} className="rounded-md border border-slate-200 px-4 py-2 text-sm text-slate-700">{t('Cancel')}</button>
            <button type="submit" disabled={loading} className="rounded-md bg-sky-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{t(loading ? 'Saving...' : fiscalYearToEdit ? 'Save Changes' : 'Create Financial Year')}</button>
          </div>
        </form>
      </ResponsiveModal>
      <ResponsiveModal open={Boolean(selectedFiscalYear)} onClose={() => setSelectedFiscalYear(null)} title={selectedFiscalYear ? `${t('Financial Year')}: ${String(selectedFiscalYear.fiscalYear)}` : ''} maxWidth="max-w-4xl">
        {selectedFiscalYear && (() => {
          const periods = Array.isArray(selectedFiscalYear.periods) ? selectedFiscalYear.periods as Record<string, unknown>[] : []
          return (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-md bg-slate-50 p-3"><p className="text-xs text-slate-500">{t('Start Date')}</p><p className="mt-1 text-sm font-medium">{formatFinanceDate(selectedFiscalYear.startDate)}</p></div>
                <div className="rounded-md bg-slate-50 p-3"><p className="text-xs text-slate-500">{t('End Date')}</p><p className="mt-1 text-sm font-medium">{formatFinanceDate(selectedFiscalYear.endDate)}</p></div>
                <div className="rounded-md bg-slate-50 p-3"><p className="text-xs text-slate-500">{t('Status')}</p><p className="mt-1 text-sm font-medium">{t(String(selectedFiscalYear.status ?? 'Open'))}</p></div>
              </div>
              <FinanceTable
                columns={['Period Number', 'Period Name', 'Start Date', 'End Date', 'Status']}
                rows={periods}
                loading={false}
                message="No periods found for this financial year."
              />
            </div>
          )
        })()}
      </ResponsiveModal>
      <ResponsiveModal
        open={viewJournalOpen}
        onClose={closeJournalView}
        title="View Journal Entry"
        maxWidth="max-w-6xl"
        maxHeight="92vh"
        contentMaxHeight="80vh"
      >
        {viewJournalLoading ? (
          <p className="py-12 text-center text-sm text-slate-500">{t('Loading journal details...')}</p>
        ) : viewJournalError ? (
          <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{viewJournalError}</p>
        ) : viewedJournal ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-xs text-slate-500">{t('View mode - cannot edit')}</p>
              <span className="rounded bg-emerald-100 px-2 py-1 text-xs font-semibold text-emerald-700">{t(viewedJournal.status)}</span>
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
              <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                {[
                  { label: 'Date', value: formatFinanceDate(viewedJournal.date) },
                  { label: 'Reference', value: viewedJournal.reference || '—' },
                  { label: 'Business Unit', value: viewedJournal.businessUnitName || '—' },
                  { label: 'Branch', value: viewedJournal.branchName || '—' },
                ].map((field) => (
                  <div key={field.label}>
                    <p className="text-xs text-slate-500">{t(field.label)}</p>
                    <p className="mt-1 text-sm font-medium text-slate-800">{field.value}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4">
                <p className="text-xs text-slate-500">{t('Description')}</p>
                <p className="mt-1 text-sm font-medium text-slate-800">{viewedJournal.description || '—'}</p>
              </div>
            </div>
            <div className="overflow-x-auto rounded-md border border-slate-200">
              <table className="min-w-[900px] divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                  <tr>{['Account', 'Customer / Supplier', 'Cost Center', 'Narration', 'Debit', 'Credit', 'Action'].map((column) => <th key={column} className="whitespace-nowrap px-3 py-3">{t(column)}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {viewedJournal.lines.map((line) => (
                    <tr key={line.id}>
                      <td className="px-3 py-3 font-medium text-slate-700">{line.accountName}</td>
                      <td className="px-3 py-3 text-slate-500">{line.partyName || '—'}</td>
                      <td className="px-3 py-3 text-slate-500">{line.costCenterId || '—'}</td>
                      <td className="px-3 py-3 text-slate-700">{line.narration || '—'}</td>
                      <td className="px-3 py-3 text-right text-slate-700">{formatJournalAmount(line.debit)}</td>
                      <td className="px-3 py-3 text-right text-slate-700">{formatJournalAmount(line.credit)}</td>
                      <td className="px-3 py-3" />
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-slate-50 font-medium text-slate-700">
                  <tr>
                    <td colSpan={4} className="px-3 py-3">{t('Totals')}</td>
                    <td className="px-3 py-3 text-right">{viewedJournalDebitTotal === null ? '—' : formatJournalAmount(formatMoneyUnits(viewedJournalDebitTotal))}</td>
                    <td className="px-3 py-3 text-right">{viewedJournalCreditTotal === null ? '—' : formatJournalAmount(formatMoneyUnits(viewedJournalCreditTotal))}</td>
                    <td className={`px-3 py-3 text-right ${viewedJournalIsBalanced ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {viewedJournalIsBalanced ? '0.00' : t('Not balanced')}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
              <button type="button" onClick={closeJournalView} className="rounded-md border border-slate-300 px-4 py-2 text-sm text-slate-700">{t('Close')}</button>
              <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-md border border-slate-300 px-4 py-2 text-sm text-slate-700"><Printer className="h-4 w-4" />{t('Print')}</button>
              <button type="button" disabled className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-80">{t(viewedJournal.status)}</button>
            </div>
          </div>
        ) : null}
      </ResponsiveModal>
    </div>
  )
}