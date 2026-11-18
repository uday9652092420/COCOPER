import DateInput from '@/components/common/DateInput'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { CalendarDays, Eye, Pencil, Plus, Search } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '../../components/common/PageHeader'
import { ResponsiveModal } from '../../components/common/ResponsiveModal'
import { usePermissions } from '../../hooks/usePermissions'
import {
  getFinanceCurrencies,
  getFinanceFiscalYears,
  getFinanceMasters,
  saveFinanceSettings,
  createFinanceFiscalYear,
  updateFinanceFiscalYear,
} from '../../services/finance.service'
import { useTranslation } from 'react-i18next'
import { formatDateDDMMYYYY } from '@/utils/dateFormat'

type FiscalPeriod = {
  id: string
  periodNumber: number
  periodName: string
  startDate: string
  endDate: string
  status: string
}

type FiscalYear = {
  fiscalYear: string
  startDate: string
  endDate: string
  periodCount: number
  status: string
  periods: FiscalPeriod[]
}

type FinancePreferences = {
  baseCurrencyId: string
  fiscalYearStartMonth: number
  voucherPrefix: string
  decimalPlaces: number
  approvalRequired: boolean
}

const defaultPreferences: FinancePreferences = {
  baseCurrencyId: '',
  fiscalYearStartMonth: 1,
  voucherPrefix: 'JV',
  decimalPlaces: 2,
  approvalRequired: false,
}

function formatDate(value: string) {
  return formatDateDDMMYYYY(value) || value
}

function countMonthlyPeriods(startDate: string, endDate: string) {
  if (!startDate || !endDate || startDate > endDate) return 0
  const start = new Date(`${startDate}T00:00:00Z`)
  const end = new Date(`${endDate}T00:00:00Z`)
  return (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth() + 1
}

export default function FinanceSettingsPage() {
  const { t } = useTranslation()
  const { can } = usePermissions()
  const canEdit = can('finance-settings', 'edit')
  const [activeTab, setActiveTab] = useState<'years' | 'preferences'>('years')
  const [fiscalYears, setFiscalYears] = useState<FiscalYear[]>([])
  const [currencies, setCurrencies] = useState<Record<string, unknown>[]>([])
  const [preferences, setPreferences] = useState(defaultPreferences)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [editorOpen, setEditorOpen] = useState(false)
  const [viewingYear, setViewingYear] = useState<FiscalYear | null>(null)
  const [editingYear, setEditingYear] = useState<FiscalYear | null>(null)
  const [formError, setFormError] = useState('')
  const pageSize = 10

  const loadData = async () => {
    setLoading(true)
    setError('')
    try {
      const [years, masters] = await Promise.all([getFinanceFiscalYears(), getFinanceMasters()])
      setFiscalYears(years as unknown as FiscalYear[])
      setCurrencies(Array.isArray(masters.currencies) ? masters.currencies as Record<string, unknown>[] : [])
      const settings = masters.settings as Record<string, unknown> | null
      setPreferences({
        baseCurrencyId: String(settings?.baseCurrencyId ?? ''),
        fiscalYearStartMonth: Number(settings?.fiscalYearStartMonth ?? 1),
        voucherPrefix: String(settings?.voucherPrefix ?? 'JV'),
        decimalPlaces: Number(settings?.decimalPlaces ?? 2),
        approvalRequired: Boolean(settings?.approvalRequired),
      })
    } catch (loadFailure) {
      const message = loadFailure instanceof Error ? loadFailure.message : t('Unable to load finance settings.')
      setError(message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadData()
  }, [])

  const filteredYears = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return fiscalYears
    return fiscalYears.filter((year) => `${year.fiscalYear} ${year.status}`.toLowerCase().includes(query))
  }, [fiscalYears, search])

  const totalPages = Math.max(1, Math.ceil(filteredYears.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const visibleYears = filteredYears.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  const openEditor = (year: FiscalYear | null = null) => {
    setEditingYear(year)
    setFormError('')
    setEditorOpen(true)
  }

  const saveFiscalYear = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const fiscalYear = String(values.get('fiscalYear') ?? '').trim()
    const startDate = String(values.get('startDate') ?? '')
    const endDate = String(values.get('endDate') ?? '')
    const periods = countMonthlyPeriods(startDate, endDate)
    if (!fiscalYear || !startDate || !endDate || startDate > endDate || periods > 13) {
      setFormError(t('Enter a valid financial year range containing no more than 13 monthly periods.'))
      return
    }

    setSaving(true)
    setFormError('')
    try {
      if (editingYear) {
        await updateFinanceFiscalYear(editingYear.fiscalYear, { fiscalYear, startDate, endDate })
      } else {
        await createFinanceFiscalYear({ fiscalYear, startDate, endDate })
      }
      toast.success(t('Financial year saved successfully.'))
      setEditorOpen(false)
      setEditingYear(null)
      await loadData()
    } catch (saveFailure) {
      const message = saveFailure instanceof Error ? saveFailure.message : t('Unable to save the financial year.')
      setFormError(message)
      toast.error(message)
    } finally {
      setSaving(false)
    }
  }

  const savePreferences = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await saveFinanceSettings({
        baseCurrencyId: preferences.baseCurrencyId || null,
        fiscalYearStartMonth: preferences.fiscalYearStartMonth,
        voucherPrefix: preferences.voucherPrefix,
        decimalPlaces: preferences.decimalPlaces,
        approvalRequired: preferences.approvalRequired,
      })
      toast.success(t('Accounting preferences saved successfully.'))
      await loadData()
    } catch (saveFailure) {
      const message = saveFailure instanceof Error ? saveFailure.message : t('Unable to save accounting preferences.')
      setError(message)
      toast.error(message)
    } finally {
      setSaving(false)
    }
  }

  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ]

  return (
    <div>
      <PageHeader title="Finance Settings" breadcrumb={['Finance', 'Finance Settings']} />
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2 border-b border-slate-200">
          <button type="button" onClick={() => setActiveTab('years')} className={`border-b-2 px-3 py-2 text-sm ${activeTab === 'years' ? 'border-sky-700 font-semibold text-sky-800' : 'border-transparent text-slate-500'}`}>
            {t('Financial Years')}
          </button>
          <button type="button" onClick={() => setActiveTab('preferences')} className={`border-b-2 px-3 py-2 text-sm ${activeTab === 'preferences' ? 'border-sky-700 font-semibold text-sky-800' : 'border-transparent text-slate-500'}`}>
            {t('Accounting Preferences')}
          </button>
        </div>

        {error && <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}

        {activeTab === 'years' ? (
          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <p className="text-sm text-slate-500">{t('Manage organization financial years and periods. Changes apply across the organization’s branches.')}</p>
              {canEdit && (
                <button type="button" onClick={() => openEditor()} className="inline-flex items-center gap-2 rounded-md bg-sky-700 px-4 py-2 text-sm font-medium text-white hover:bg-sky-800">
                  <Plus className="h-4 w-4" />{t('New Financial Year')}
                </button>
              )}
            </div>
            <section className="rounded-lg border border-slate-200 bg-white p-4">
              <label className="relative block">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
                <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder={t('Search by name or status...')} className="w-full rounded-md border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-sky-500" />
              </label>
              <div className="mt-3 overflow-x-auto rounded-md border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold text-slate-500">
                    <tr>{['S.No', 'Finance Name', 'Start Date', 'End Date', 'Periods', 'Status', 'Actions'].map((column) => <th key={column} className="whitespace-nowrap px-4 py-3">{t(column)}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loading ? (
                      <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-500">{t('Loading financial years...')}</td></tr>
                    ) : visibleYears.length === 0 ? (
                      <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-500">{t(fiscalYears.length ? 'No financial years match your search.' : 'No financial years configured.')}</td></tr>
                    ) : visibleYears.map((year, index) => (
                      <tr key={year.fiscalYear} className="hover:bg-slate-50">
                        <td className="px-4 py-3 text-slate-600">{(currentPage - 1) * pageSize + index + 1}</td>
                        <td className="px-4 py-3 font-medium text-slate-800">{year.fiscalYear}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatDate(year.startDate)}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatDate(year.endDate)}</td>
                        <td className="px-4 py-3 text-slate-600">{year.periodCount}</td>
                        <td className="px-4 py-3"><span className={`rounded-full border px-2.5 py-1 text-xs ${year.status === 'Closed' ? 'border-slate-300 bg-slate-100 text-slate-600' : 'border-emerald-300 bg-emerald-50 text-emerald-700'}`}>{t(year.status)}</span></td>
                        <td className="px-4 py-3">
                          <div className="flex gap-2">
                            {canEdit && <button type="button" disabled={year.status === 'Closed'} onClick={() => openEditor(year)} className="inline-flex items-center gap-1 rounded px-2 py-1.5 text-xs text-sky-700 hover:bg-sky-50 disabled:opacity-40"><Pencil className="h-3.5 w-3.5" />{t('Edit')}</button>}
                            <button type="button" onClick={() => setViewingYear(year)} className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50"><Eye className="h-3.5 w-3.5" />{t('View')}</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>{t('Showing')} {filteredYears.length ? (currentPage - 1) * pageSize + 1 : 0}–{Math.min(currentPage * pageSize, filteredYears.length)} {t('of')} {filteredYears.length} {t('financial years')}</span>
                {totalPages > 1 && <div className="flex gap-2"><button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} className="rounded border px-2 py-1 disabled:opacity-40">{t('Previous')}</button><span className="py-1">{currentPage} / {totalPages}</span><button type="button" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)} className="rounded border px-2 py-1 disabled:opacity-40">{t('Next')}</button></div>}
              </div>
            </section>
          </section>
        ) : (
          <form onSubmit={savePreferences} className="max-w-3xl rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-800"><CalendarDays className="h-4 w-4" />{t('Accounting Preferences')}</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-medium text-slate-700">{t('Base Currency')}
                <select disabled={!canEdit} value={preferences.baseCurrencyId} onChange={(event) => setPreferences((current) => ({ ...current, baseCurrencyId: event.target.value }))} className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm disabled:bg-slate-50">
                  <option value="">{t('Select currency')}</option>
                  {currencies.map((currency) => <option key={String(currency.id)} value={String(currency.id)}>{String(currency.code)} — {String(currency.name)}</option>)}
                </select>
              </label>
              <label className="text-sm font-medium text-slate-700">{t('Financial Year Starts')}
                <select disabled={!canEdit} value={preferences.fiscalYearStartMonth} onChange={(event) => setPreferences((current) => ({ ...current, fiscalYearStartMonth: Number(event.target.value) }))} className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm disabled:bg-slate-50">
                  {months.map((month, index) => <option key={month} value={index + 1}>{t(month)}</option>)}
                </select>
              </label>
              <label className="text-sm font-medium text-slate-700">{t('Voucher Number Prefix')}<input disabled={!canEdit} value={preferences.voucherPrefix} onChange={(event) => setPreferences((current) => ({ ...current, voucherPrefix: event.target.value }))} className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50" /></label>
              <label className="text-sm font-medium text-slate-700">{t('Decimal Places')}<input disabled={!canEdit} type="number" min="0" max="4" value={preferences.decimalPlaces} onChange={(event) => setPreferences((current) => ({ ...current, decimalPlaces: Number(event.target.value) }))} className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50" /></label>
            </div>
            <label className="mt-4 flex items-center gap-2 text-sm text-slate-700"><input disabled={!canEdit} type="checkbox" checked={preferences.approvalRequired} onChange={(event) => setPreferences((current) => ({ ...current, approvalRequired: event.target.checked }))} />{t('Require approval before posting journals')}</label>
            {canEdit && <div className="mt-4 flex justify-end border-t border-slate-100 pt-4"><button type="submit" disabled={saving} className="rounded-md bg-sky-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{t(saving ? 'Saving...' : 'Save Preferences')}</button></div>}
          </form>
        )}
      </div>

      <ResponsiveModal open={editorOpen} onClose={() => { setEditorOpen(false); setEditingYear(null); setFormError('') }} title={editingYear ? t('Edit Financial Year') : t('New Financial Year')} maxWidth="max-w-2xl">
        <form key={editingYear?.fiscalYear ?? 'new'} onSubmit={saveFiscalYear} className="space-y-4">
          <p className="text-sm text-slate-600">{t('Create an organization financial year. Monthly periods are generated automatically and apply to all branches.')}</p>
          {formError && <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{formError}</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-slate-700 sm:col-span-2">{t('Financial Year Name')}<input name="fiscalYear" required maxLength={20} defaultValue={editingYear?.fiscalYear ?? ''} placeholder="FY2026-27" className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm" /></label>
            <label className="text-sm font-medium text-slate-700">{t('Start Date')}<DateInput name="startDate" required defaultValue={editingYear ? editingYear.startDate.slice(0, 10) : ''} className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm" /></label>
            <label className="text-sm font-medium text-slate-700">{t('End Date')}<DateInput name="endDate" required defaultValue={editingYear ? editingYear.endDate.slice(0, 10) : ''} className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm" /></label>
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button type="button" onClick={() => { setEditorOpen(false); setEditingYear(null); setFormError('') }} className="rounded-md border border-slate-200 px-4 py-2 text-sm text-slate-700">{t('Cancel')}</button>
            <button type="submit" disabled={saving} className="rounded-md bg-sky-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{t(saving ? 'Saving...' : editingYear ? 'Save Changes' : 'Create Financial Year')}</button>
          </div>
        </form>
      </ResponsiveModal>

      <ResponsiveModal open={Boolean(viewingYear)} onClose={() => setViewingYear(null)} title={viewingYear ? `${t('Financial Year')}: ${viewingYear.fiscalYear}` : ''} maxWidth="max-w-4xl">
        {viewingYear && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-md bg-slate-50 p-3"><p className="text-xs text-slate-500">{t('Start Date')}</p><p className="mt-1 text-sm font-medium">{formatDate(viewingYear.startDate)}</p></div>
              <div className="rounded-md bg-slate-50 p-3"><p className="text-xs text-slate-500">{t('End Date')}</p><p className="mt-1 text-sm font-medium">{formatDate(viewingYear.endDate)}</p></div>
              <div className="rounded-md bg-slate-50 p-3"><p className="text-xs text-slate-500">{t('Status')}</p><p className="mt-1 text-sm font-medium">{t(viewingYear.status)}</p></div>
            </div>
            <div className="overflow-x-auto rounded-md border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-500"><tr>{['Period Number', 'Period Name', 'Start Date', 'End Date', 'Status'].map((label) => <th key={label} className="whitespace-nowrap px-4 py-3">{t(label)}</th>)}</tr></thead>
                <tbody className="divide-y divide-slate-100">{viewingYear.periods.map((period) => <tr key={period.id}><td className="px-4 py-3">{period.periodNumber}</td><td className="px-4 py-3">{period.periodName}</td><td className="px-4 py-3">{formatDate(period.startDate)}</td><td className="px-4 py-3">{formatDate(period.endDate)}</td><td className="px-4 py-3">{t(period.status)}</td></tr>)}</tbody>
              </table>
            </div>
          </div>
        )}
      </ResponsiveModal>
    </div>
  )
}
