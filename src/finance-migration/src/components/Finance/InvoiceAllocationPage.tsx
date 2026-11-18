import DateInput from '@/components/common/DateInput'
import React, { useEffect, useMemo, useState } from 'react'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Label } from '../ui/label'
import { Badge } from '../ui/badge'
import { ChevronRight, Loader2, Search } from 'lucide-react'
import type { AccountType, OpenInvoiceDocumentKind, OpenInvoiceRow } from '../../services/invoiceAllocationApi'
import { fetchInvoices, saveAllocation } from '../../services/invoiceAllocationApi'
import { toast } from 'sonner'
import { getCustomers } from '../../services/customerApi'
import { procurementApi } from '../../services/procurementApi'
import type { BusinessUnitData } from '../../services/businessUnitsApi'
import { loadBusinessUnitsForUser } from '../../services/userScopedUnitsLoader'
import { useAuth } from '../../context/AuthContext'
import { getCurrencies, type Currency as MasterCurrency } from '../../services/currenciesApi'
import { getResourcesAsArray } from '../../services/orgSettingsApi'
import { useLocalizationStore } from '../../stores/localizationStore'
import { getOrgSettings } from '../../services/orgSettingsApi'
import dayjs from 'dayjs'

type PartyOption = { id: string; name: string; currency?: string }

function batchSeqStorageKey(orgId: string, year: number): string {
  return `invoice_allocation_batch_seq_${orgId}_${year}`
}

function readLastCommittedSeq(orgId: string, year: number): number {
  if (typeof window === 'undefined') return 0
  return Math.max(0, parseInt(window.localStorage.getItem(batchSeqStorageKey(orgId, year)) || '0', 10))
}

/** Next batch id ALB-{year}-{6-digit} (does not advance counter — commit after successful save). */
function peekNextAllocationBatchNo(orgId: string): string {
  const year = new Date().getFullYear()
  const seq = readLastCommittedSeq(orgId, year) + 1
  return `ALB-${year}-${String(seq).padStart(6, '0')}`
}

function commitAllocationBatchNo(orgId: string, batchNo: string): void {
  if (typeof window === 'undefined' || !orgId) return
  const m = /^ALB-(\d{4})-(\d{6})$/.exec(batchNo.trim())
  if (!m) return
  const year = parseInt(m[1], 10)
  const seq = parseInt(m[2], 10)
  const key = batchSeqStorageKey(orgId, year)
  const prev = readLastCommittedSeq(orgId, year)
  if (seq > prev) window.localStorage.setItem(key, String(seq))
}

// function formatMoney(n: number) {
//   const val = Number.isFinite(n) ? n : 0
//   return val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
// }

function getTodayYmd(): string {
  const dt = new Date()
  const y = dt.getFullYear()
  const m = String(dt.getMonth() + 1).padStart(2, '0')
  const d = String(dt.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function settlementLinePrefix(kind: OpenInvoiceDocumentKind | undefined, accountType: AccountType): string {
  switch (kind) {
    case 'advance':
      return 'Advance'
    case 'purchase_return':
      return 'Purchase Return'
    case 'sales_return':
      return 'Sales Return'
    case 'credit_note':
      return 'Credit Note'
    case 'journal_adjustment':
      return 'Journal Entry'
    default:
      return accountType === 'Supplier' ? 'Purchase Invoice' : 'Sales Invoice'
  }
}

/** Rows that appear in the apply-amount grid (right for customer AR, supplier AP pay-from side). */
function isAdvancesCreditsGridKind(k: OpenInvoiceDocumentKind | undefined): boolean {
  return (
    k === 'advance' ||
    k === 'purchase_return' ||
    k === 'sales_return' ||
    k === 'journal_adjustment'
  )
}

function normalizeScopeType(raw?: string | null): 'organization' | 'businessUnit' | 'branch' {
  const key = String(raw ?? 'organization').trim().toLowerCase().replace(/\s+/g, '').replace(/_/g, '')
  if (key === 'businessunit') return 'businessUnit'
  if (key === 'branch') return 'branch'
  return 'organization'
}

export default function InvoiceAllocationPage() {
  const { organization, language, user } = useAuth()
  const scopeType = normalizeScopeType(user?.scope_type)
  const buScopeLocked = scopeType === 'businessUnit' || scopeType === 'branch'
  const [resources, setResources] = useState<Record<string, string>>({})
  const [allocationBatchNo, setAllocationBatchNo] = useState('')
  const [allocationDate, setAllocationDate] = useState(() => getTodayYmd())
  const [allocationStatus, setAllocationStatus] = useState<'Draft' | 'Submitted'>('Draft')
  const [accountType, setAccountType] = useState<AccountType>('Customer')
  const [selectedBusinessUnitId, setSelectedBusinessUnitId] = useState('')
  const [partyId, setPartyId] = useState('')
  const [currency, setCurrency] = useState('INR')
  const [unpaidOnly, setUnpaidOnly] = useState(false)
  const [partiallyAllocated, setPartiallyAllocated] = useState(false)
  const [overdueOnly, setOverdueOnly] = useState(false)
  const [creditNotes, setCreditNotes] = useState(false)
  const [advances, setAdvances] = useState(false)
  const [journalAdjustments, setJournalAdjustments] = useState(false)
  const [loading, setLoading] = useState(false)
  const [loadingParties, setLoadingParties] = useState(false)
  const [loadingBusinessUnits, setLoadingBusinessUnits] = useState(false)
  const [loadingCurrencies, setLoadingCurrencies] = useState(false)
  /** Debits: open invoices from ledger. Credits: advances/returns (and journals); not ledger credit-note rows. */
  const [debitRows, setDebitRows] = useState<OpenInvoiceRow[]>([])
  const [creditRows, setCreditRows] = useState<OpenInvoiceRow[]>([])
  const [errorsById, setErrorsById] = useState<Record<string, string>>({})
  const [partyOptions, setPartyOptions] = useState<PartyOption[]>([])
  const [businessUnits, setBusinessUnits] = useState<BusinessUnitData[]>([])
  const [currencies, setCurrencies] = useState<MasterCurrency[]>([])

  const [dateFormat, setDateFormat] = useState('DD-MM-YYYY')
  const decimalPlaces = useLocalizationStore((state) => state.decimalPlaces)
  function formatMoney(n: number) {
  const val = Number.isFinite(n) ? n : 0
  return val.toLocaleString(undefined, { minimumFractionDigits: decimalPlaces || 2, maximumFractionDigits: decimalPlaces || 2 })
}

  const orgId = (organization?.id || '') as string

  // Helper function to get resource text from database
  const getResource = (key: string, fallback: string): string => {
    return resources[key] ?? fallback
  }

  // Load resources from database
  const loadResources = async () => {
    if (!organization) return
    try {
      const orgId = organization.id?.toString()
      const menuId = 1108 // Invoice Allocation menu ID
      
      if (!orgId) {
        console.warn('[InvoiceAllocationPage] No organization ID available')
        return
      }
      
      const resourcesArray = await getResourcesAsArray(orgId, language || 'en', menuId)
      const resourcesMap: Record<string, string> = {}
      resourcesArray.forEach((r: any) => {
        resourcesMap[r.resource_key] = r.resource_value
      })
      setResources(resourcesMap)
    } catch (err) {
      console.error('[InvoiceAllocationPage] Error loading resources:', err)
    }
  }

  //
  useEffect(() => {
  const loadOrganizationSettings = async () => {
    try {
      if (!organization?.id) return

      const settings = await getOrgSettings(organization.id.toString())

      if (settings?.dateFormat) {
        setDateFormat('DD-MM-YYYY')
      }
    } catch (err) {
      console.error('[InvoiceAllocationPage] Failed loading org settings', err)
    }
  }

  loadOrganizationSettings()
}, [organization])
const formatDate = (date: string | null | undefined) => {
  if (!date) return ''
  return dayjs(date).format(dateFormat)
}
//

  // Load resources when language or organization changes
  useEffect(() => {
    loadResources()
  }, [language, organization])

  const assignNewAllocationBatch = React.useCallback(() => {
    if (!orgId) {
      setAllocationBatchNo('')
      return
    }
    setAllocationBatchNo(peekNextAllocationBatchNo(orgId))
  }, [orgId])

  useEffect(() => {
    assignNewAllocationBatch()
  }, [assignNewAllocationBatch])

  /**
   * Load business units (user-scoped, same pattern as EInvoiceDetails.tsx).
   */
  useEffect(() => {
    const fetchBusinessUnits = async () => {
      setLoadingBusinessUnits(true)
      try {
        const buData = (await loadBusinessUnitsForUser()) || []
        setBusinessUnits(buData)

        if (buScopeLocked) {
          const buId = buData[0]?.id ? String(buData[0].id) : ''
          setSelectedBusinessUnitId(buId)
        } else {
          const stored =
            typeof window !== 'undefined'
              ? window.localStorage.getItem('current_business_unit_id') || ''
              : ''
          const match = buData.find((bu) => String(bu.id) === String(stored))
          const pick = match ?? buData[0]
          setSelectedBusinessUnitId(pick?.id ? String(pick.id) : '')
        }
        console.log('[InvoiceAllocationPage] Business units loaded:', {
          count: buData.length,
          scopeType,
          buScopeLocked,
        })
      } catch (err) {
        console.error('[InvoiceAllocationPage] Failed to load business units:', err)
        toast.error('Failed to load business units')
        setBusinessUnits([])
        setSelectedBusinessUnitId('')
      } finally {
        setLoadingBusinessUnits(false)
      }
    }
    fetchBusinessUnits()
  }, [scopeType, user?.id, user?.scope_type, user?.scope_value, user?.business_unit_id, buScopeLocked])

  // Persist BU selection for organization users (same key used across app)
  useEffect(() => {
    if (typeof window === 'undefined' || buScopeLocked) return
    if (selectedBusinessUnitId) {
      window.localStorage.setItem('current_business_unit_id', selectedBusinessUnitId)
    }
  }, [selectedBusinessUnitId, buScopeLocked])

  // Load currency list once (masters)
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      setLoadingCurrencies(true)
      try {
        const data = await getCurrencies()
        const list: MasterCurrency[] = Array.isArray(data) ? data : (data?.data ?? [])
        if (cancelled) return
        const normalized = Array.isArray(list) ? list : []
        setCurrencies(normalized)

        setCurrency('INR')
      } catch (err) {
        if (!cancelled) {
          setCurrencies([])
          setCurrency('INR')
        }
      } finally {
        if (!cancelled) setLoadingCurrencies(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  // Load Customer/Supplier dropdown dynamically based on Account Type
  useEffect(() => {
    const loadParties = async () => {
      setPartyId('')
      setPartyOptions([])
      setCurrency('INR')

      if (!selectedBusinessUnitId) {
        return
      }

      setLoadingParties(true)
      try {
        if (accountType === 'Customer') {
          const customers = await getCustomers(selectedBusinessUnitId, false)
          const opts = (customers || []).map((c: any) => ({
            id: String(c.id),
            name: String(c.name || c.customerName || ''),
            currency: c.currency || c.currency_code || c.currencyCode || undefined,
          }))
          setPartyOptions(opts)
        } else {
          if (!orgId) return
          const suppliers = await procurementApi.getSuppliers(orgId, selectedBusinessUnitId)
          const opts = (suppliers || []).map((s: any) => ({
            id: String(s.id),
            name: String(s.name || ''),
            currency: s.currency || s.currency_code || s.currencyCode || undefined,
          }))
          setPartyOptions(opts)
        }
      } catch (err) {
        console.error('[InvoiceAllocationPage] Failed to load parties:', err)
        toast.error('Failed to load dropdown data')
        setPartyOptions([])
      } finally {
        setLoadingParties(false)
      }
    }

    loadParties()
  }, [accountType, orgId, selectedBusinessUnitId])

  // Auto-set currency based on selected customer/supplier
  useEffect(() => {
    if (!partyId) return
    const selected = partyOptions.find((p) => p.id === partyId)
    if (selected) setCurrency('INR')
  }, [partyId, partyOptions])

  const currencyLabel = useMemo(() => {
    const code = String(currency || '').trim() || 'INR'
    const row = currencies.find((c) => String(c.code).toUpperCase() === code.toUpperCase())
    if (row?.name) return `${code} - ${row.name}`
    return code
  }, [currencies, currency])

  const [invoiceSearch, setInvoiceSearch] = useState('')
  const [targetDebitId, setTargetDebitId] = useState<string>('')
  /** Which debit rows are checked (multi-select). Target invoice for allocation is still `targetDebitId`. */
  const [selectedDebitIds, setSelectedDebitIds] = useState<string[]>([])

  const targetDebit = useMemo(
    () => debitRows.find((r) => r.id === targetDebitId) ?? null,
    [debitRows, targetDebitId]
  )

  const totals = useMemo(() => {
    const selectedDebits = debitRows.filter((r) => selectedDebitIds.includes(r.id))
    const totalDebitSum = selectedDebits.reduce(
      (s, r) => s + Number(r.balanceAmount ?? 0),
      0
    )
    const allocated = creditRows
      .filter((r) => isAdvancesCreditsGridKind(r.documentKind) && Number(r.applyAmount || 0) > 0)
      .reduce((s, r) => s + Number(r.applyAmount || 0), 0)
    const pending = Math.max(totalDebitSum - allocated, 0)
    return {
      totalInvoiceAmount: totalDebitSum,
      appliedFromCredits: allocated,
      remainingOnTarget: pending,
    }
  }, [debitRows, selectedDebitIds, creditRows])

  const getRemainingSelectedBalance = React.useCallback(
    (excludeCreditId?: string): number => {
      const selectedDebits = debitRows.filter((r) => selectedDebitIds.includes(r.id))
      const totalDebitSum = selectedDebits.reduce((s, r) => s + Number(r.balanceAmount ?? 0), 0)
      const allocatedOther = creditRows
        .filter((r) => isAdvancesCreditsGridKind(r.documentKind) && r.id !== excludeCreditId && Number(r.applyAmount || 0) > 0)
        .reduce((s, r) => s + Number(r.applyAmount || 0), 0)
      return Math.max(totalDebitSum - allocatedOther, 0)
    },
    [creditRows, debitRows, selectedDebitIds]
  )

  const hasAnyAllocation = useMemo(
    () =>
      targetDebit != null &&
      creditRows.some((r) => isAdvancesCreditsGridKind(r.documentKind) && Number(r.applyAmount || 0) > 0),
    [targetDebit, creditRows]
  )

  useEffect(() => {
    if (!debitRows.length) {
      setTargetDebitId('')
      setSelectedDebitIds([])
      return
    }
    setSelectedDebitIds((prev) => {
      const valid = prev.filter((id) => debitRows.some((r) => r.id === id))
      if (valid.length > 0) return valid
      return [debitRows[0].id]
    })
    setTargetDebitId((prev) => (prev && debitRows.some((r) => r.id === prev) ? prev : debitRows[0].id))
  }, [debitRows])

  const toggleDebitSelected = (id: string, checked: boolean) => {
    setSelectedDebitIds((prevSel) => {
      let nextSel: string[]
      if (checked) {
        nextSel = prevSel.includes(id) ? prevSel : [...prevSel, id]
      } else {
        nextSel = prevSel.filter((x) => x !== id)
        if (nextSel.length === 0 && debitRows.length > 0) {
          const fallback =
            debitRows.find((d) => d.id !== id)?.id ?? debitRows[0].id
          nextSel = [fallback]
        }
      }
      setTargetDebitId((cur) => {
        if (checked) return cur
        if (cur !== id) return cur
        return nextSel[0] ?? ''
      })
      return nextSel
    })
  }

  const filteredDebitRows = useMemo(() => {
    const term = invoiceSearch.trim().toLowerCase()
    if (!term) return debitRows
    return debitRows.filter((r) => {
      const hay = `${r.invoiceNo ?? ''} ${r.invoiceDate ?? ''} ${r.invoiceAmount ?? ''} ${r.balanceAmount ?? ''}`.toLowerCase()
      return hay.includes(term)
    })
  }, [invoiceSearch, debitRows])

  const filteredCreditRows = useMemo(() => {
    const term = invoiceSearch.trim().toLowerCase()
    if (!term) return creditRows
    return creditRows.filter((r) => {
      const hay = `${r.invoiceNo ?? ''} ${r.invoiceDate ?? ''} ${r.invoiceAmount ?? ''} ${r.balanceAmount ?? ''}`.toLowerCase()
      return hay.includes(term)
    })
  }, [invoiceSearch, creditRows])

  /** JE-only load: backend omits invoices and advances/returns while Journal adjustments is checked without Advances. */
  const journalExclusiveApplyView = journalAdjustments && !advances

  /** Supplier: only Advances **or** only Credit Notes checked — backend omits PINVs from the invoice/credits-side grid. */
  const supplierIsolatedAdvancesOrCnHideInvoicesView =
    accountType === 'Supplier' &&
    ((advances && !creditNotes && !journalAdjustments) ||
      (creditNotes && !advances && !journalAdjustments))

  /** Customer: Credit Notes alone → backend returns only Sales Returns (no invoices on debit grid). */
  const customerCreditNotesSalesReturnOnlyView =
    accountType === 'Customer' && creditNotes && !advances && !journalAdjustments

  /** Customer: Advances alone → backend returns only advance receipts (no invoices/returns). */
  const customerAdvancesOnlyView =
    accountType === 'Customer' && advances && !creditNotes && !journalAdjustments

  /** Apply grid rows: advances, returns, and posted manual journal lines. */
  const advanceCreditRows = useMemo(
    () => filteredCreditRows.filter((r) => isAdvancesCreditsGridKind(r.documentKind)),
    [filteredCreditRows]
  )

  const advanceCreditsCount = useMemo(
    () => creditRows.filter((r) => isAdvancesCreditsGridKind(r.documentKind)).length,
    [creditRows]
  )

  /** Settlement lines: allocated rows from advances grid only. */
  const settlementSourceRows = useMemo(() => {
    return creditRows.filter(
      (r) => isAdvancesCreditsGridKind(r.documentKind) && Number(r.applyAmount || 0) > 0
    )
  }, [creditRows])

  const formatWithCurrency = (n: number) => `${currency} ${formatMoney(n)}`

  const updateCreditApply = (id: string, raw: string) => {
    const next = Number(raw || 0)
    setCreditRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r
        return { ...r, applyAmount: Number.isFinite(next) ? next : 0 }
      })
    )
    setErrorsById((prev) => {
      const nextMap = { ...prev }
      delete nextMap[id]
      delete nextMap.__total__
      return nextMap
    })
  }

  const validate = (): boolean => {
    const nextErrors: Record<string, string> = {}
    let applied = 0
    for (const r of creditRows) {
      if (!isAdvancesCreditsGridKind(r.documentKind)) continue
      const apply = Number(r.applyAmount || 0)
      const bal = Number(r.balanceAmount || 0)
      applied += apply
      if (apply > bal) {
        nextErrors[r.id] = getResource('errorAllocateExceedsBalance', 'Allocate cannot exceed open credit amount')
      }
      if (apply < 0) {
        nextErrors[r.id] = getResource('errorAllocateNegative', 'Allocate cannot be negative')
      }
    }
    const selectedOpen = Number(totals.totalInvoiceAmount ?? 0)
    if (targetDebit && applied > selectedOpen + 0.0001) {
      nextErrors.__total__ = getResource('errorTotalAppliedExceeds', 'Total applied exceeds selected open balance')
    }
    setErrorsById(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const onLoad = async () => {
    if (!partyId) {
      toast.error(getResource('errorSelectCustomerSupplier', 'Please select a customer/supplier'))
      return
    }
    if (!selectedBusinessUnitId) {
      toast.error(getResource('errorSelectBusinessUnit', 'Please select a business unit'))
      return
    }
    if (!orgId) {
      toast.error(getResource('errorOrgContextRequired', 'Organization context is required to load advances and journals'))
      return
    }
    setLoading(true)
    setErrorsById({})
    try {
      const { debits, credits } = await fetchInvoices({
        accountType,
        partyId,
        businessUnitId: selectedBusinessUnitId,
        orgId,
        unpaidOnly,
        overdueOnly,
        advances,
        partiallyAllocated,
        creditNotes,
        journalAdjustments,
      })
      setDebitRows(debits.map((d) => ({ ...d, applyAmount: 0 })))
      setCreditRows(credits.map((c) => ({ ...c, applyAmount: 0 })))
      if ((!debits || debits.length === 0) && (!credits || credits.length === 0)) {
        toast.message(getResource('noOpenDebitsCredits', 'No open debits or credits found'))
      }
    } finally {
      setLoading(false)
    }
  }

  const onAutoAllocate = () => {
    if (!targetDebit || advanceCreditsCount === 0) return
    let remaining = Number(totals.totalInvoiceAmount || 0)
    const advancesOnly = creditRows.filter((r) => isAdvancesCreditsGridKind(r.documentKind))
    const sorted = [...advancesOnly].sort(
      (a, b) => new Date(a.invoiceDate).getTime() - new Date(b.invoiceDate).getTime()
    )
    const next = sorted.map((r) => {
      if (remaining <= 0) return { ...r, applyAmount: 0 }
      const bal = Number(r.balanceAmount || 0)
      const alloc = Math.min(remaining, bal)
      remaining -= alloc
      return { ...r, applyAmount: alloc }
    })
    const byId = new Map(next.map((r) => [r.id, r]))
    setCreditRows((prev) =>
      prev.map((r) =>
        isAdvancesCreditsGridKind(r.documentKind) ? byId.get(r.id) || { ...r, applyAmount: 0 } : r
      )
    )
    setErrorsById({})
  }

  const onClear = () => {
    setCreditRows((prev) =>
      prev.map((r) => (isAdvancesCreditsGridKind(r.documentKind) ? { ...r, applyAmount: 0 } : r))
    )
    setErrorsById({})
  }

  const resetLoadedData = React.useCallback(() => {
    setDebitRows([])
    setCreditRows([])
    setTargetDebitId('')
    setSelectedDebitIds([])
    setInvoiceSearch('')
    setErrorsById({})
  }, [])

  const onSave = async (statusOverride?: 'Draft' | 'Submitted') => {
    if (!hasAnyAllocation) return
    if (!allocationBatchNo.trim()) {
      toast.error(getResource('errorBatchNumberUnavailable', 'Allocation batch number is unavailable. Reload the page after signing in.'))
      return
    }
    if (!validate()) {
      toast.error(getResource('errorFixValidationErrors', 'Please fix allocation validation errors'))
      return
    }
    const effectiveStatus = statusOverride ?? allocationStatus
    if (!targetDebit) {
      toast.error(getResource('errorSelectTargetInvoice', 'Select a target invoice (debit)'))
      return
    }
    setLoading(true)
    try {
      const payload = {
        allocationBatchNo,
        allocationDate,
        status: effectiveStatus,
        accountType,
        partyId,
        orgId,
        businessUnitId: selectedBusinessUnitId,
        targetDebitId: targetDebit.id,
        targetDebitIds: selectedDebitIds,
        currency,
        unpaidOnly,
        overdueOnly,
        advances,
        partiallyAllocated,
        creditNotes,
        journalAdjustments,
        allocations: creditRows
          .filter((r) => isAdvancesCreditsGridKind(r.documentKind) && Number(r.applyAmount || 0) > 0)
          .map((r) => ({ creditId: r.id, applyAmount: Number(r.applyAmount || 0) })),
      }
      const resp = await saveAllocation(payload)
      if (resp.success) {
        toast.success(resp.message || getResource('allocationSaved', 'Allocation saved'))
        if (statusOverride) setAllocationStatus(statusOverride)
        commitAllocationBatchNo(orgId, allocationBatchNo)
        assignNewAllocationBatch()
        resetLoadedData()
      } else toast.error(resp.message || getResource('errorFailedToSave', 'Failed to save allocation'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="w-full min-w-0 space-y-4 p-4 font-[var(--aq-font-sans)] text-[var(--aq-color-text)]" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <div className="w-full min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-[7px] text-[11px] leading-[16.5px] text-[var(--aq-color-muted)]">
              <span>Workspace</span>
              <ChevronRight size={12} strokeWidth={1.65} className="shrink-0" aria-hidden="true" />
              <span>Finance</span>
              <ChevronRight size={12} strokeWidth={1.65} className="shrink-0" aria-hidden="true" />
              <strong aria-current="page" className="font-normal">{getResource('pageTitle', 'Invoice Allocation')}</strong>
            </nav>
            <h1 className="aq-heading !text-2xl">{getResource('pageTitle', 'Invoice Allocation')}</h1>
            <p className="aq-muted mt-[5px] text-xs leading-[18px]">
              {getResource('pageDescription', 'Open invoices versus apply sources (advances and posted purchase/sales returns, optional journals). Ledger credit-note lines are omitted from this apply grid.')}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            {loading && (
              <div className="aq-muted flex items-center gap-2 text-xs" role="status">
                <Loader2 className="animate-spin text-[var(--aq-color-primary)]" size={16} />
                {getResource('loading', 'Loading…')}
              </div>
            )}
            <Button
              onClick={() => onSave()}
              disabled={loading || !hasAnyAllocation}
              className="aq-button aq-button--success inline-flex h-[38px] !min-h-[38px] items-center justify-center gap-[7px] !px-[13px] !text-xs !font-medium !leading-[18px] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {getResource('saveAllocation', 'Save Allocation')}
            </Button>
          </div>
        </div>

        {/* Filters */}
        <div className="aq-surface mt-4 flex min-w-0 flex-col gap-4 overflow-hidden p-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="space-y-2 md:col-span-3">
              <Label className="aq-muted text-xs leading-[18px]">
                {getResource('allocationBatchNo', 'Allocation Batch No')}
              </Label>
              <div className="flex h-[38px] items-center rounded-[var(--aq-radius-control)] border border-[var(--aq-color-border)] bg-[var(--aq-color-surface-subtle)] px-[10px]">
                <span className="text-[13px] font-medium tabular-nums whitespace-nowrap">
                  {allocationBatchNo || (orgId ? '…' : '—')}
                </span>
              </div>
            </div>

            <div className="space-y-2 md:col-span-2">
              <Label className="aq-muted text-xs leading-[18px]">{getResource('businessUnit', 'Business Unit')}</Label>
              <select
                value={selectedBusinessUnitId}
                onChange={(e) => setSelectedBusinessUnitId(e.target.value)}
                disabled={loadingBusinessUnits || buScopeLocked}
                title={
                  buScopeLocked
                    ? `Access limited to your ${scopeType === 'branch' ? 'branch' : 'business unit'}`
                    : ''
                }
                className="aq-input h-[38px] !min-h-[38px] w-full !px-[10px] !py-[8px] !text-[13px] !font-[var(--aq-font-sans)] [&>option]:!text-[13px] [&>option]:!font-[var(--aq-font-sans)] disabled:cursor-not-allowed"
              >
                {!buScopeLocked && (
                  <option value="">
                    {loadingBusinessUnits
                      ? getResource('loading', 'Loading…')
                      : getResource('selectBusinessUnit', 'Select Business Unit')}
                  </option>
                )}
                {businessUnits.map((bu) => (
                  <option key={bu.id} value={bu.id}>
                    {bu.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2 md:col-span-2">
              <Label className="aq-muted text-xs leading-[18px]">{getResource('accountType', 'Account Type')}</Label>
              <select
                value={accountType}
                onChange={(e) => {
                  const next = e.target.value === 'Supplier' ? 'Supplier' : 'Customer'
                  setAccountType(next)
                }}
                className="aq-input h-[38px] !min-h-[38px] w-full !px-[10px] !py-[8px] !text-[13px] !font-[var(--aq-font-sans)] [&>option]:!text-[13px] [&>option]:!font-[var(--aq-font-sans)]"
              >
                <option value="Customer">{getResource('customer', 'Customer')}</option>
                <option value="Supplier">{getResource('supplier', 'Supplier')}</option>
              </select>
            </div>

            <div className="space-y-2 md:col-span-3">
              <Label className="aq-muted text-xs leading-[18px]">
                {accountType === 'Customer' ? getResource('customerName', 'Customer Name') : getResource('supplierName', 'Supplier Name')}
              </Label>
              <select
                value={partyId}
                onChange={(e) => setPartyId(e.target.value)}
                disabled={loadingParties || !selectedBusinessUnitId || (accountType === 'Supplier' && !orgId)}
                className="aq-input h-[38px] !min-h-[38px] w-full !px-[10px] !py-[8px] !text-[13px] !font-[var(--aq-font-sans)] [&>option]:!text-[13px] [&>option]:!font-[var(--aq-font-sans)] disabled:cursor-not-allowed"
              >
                <option value="">{getResource('select', '-- Select --')}</option>
                {partyOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              {loadingParties && <div className="aq-muted text-xs">{getResource('loading', 'Loading…')}</div>}
              {!loadingParties && selectedBusinessUnitId && partyOptions.length === 0 && (
                <div className="aq-muted text-xs">{getResource('noDataFound', 'No data found')}</div>
              )}
            </div>

            <div className="space-y-2 md:col-span-2">
              <Label className="aq-muted text-xs leading-[18px]">{getResource('currency', 'Currency')}</Label>
              <div className="flex h-[38px] items-center rounded-[var(--aq-radius-control)] border border-[var(--aq-color-border)] bg-[var(--aq-color-surface-subtle)] px-[10px]">
                <span className="w-full truncate text-[13px] font-medium tabular-nums whitespace-nowrap">
                  {loadingCurrencies ? getResource('loading', 'Loading…') : currencyLabel}
                </span>
              </div>
            </div>

            <div className="md:col-span-12 flex flex-col gap-3 border-t border-[var(--aq-color-border)] pt-3 md:flex-row md:items-start md:justify-between">
              <div className="w-full md:flex-1">
                <div>
                  <div className="mb-2 text-xs font-medium">{getResource('filters', 'Filters')}</div>
                  <div className="mt-2 grid grid-cols-1 gap-x-8 gap-y-2 text-[13px] sm:grid-cols-2">
                    <label className="flex items-center gap-2">
                      <input className="h-4 w-4 accent-[var(--aq-color-primary)]" type="checkbox" checked={unpaidOnly} onChange={(e) => setUnpaidOnly(e.target.checked)} />
                      {getResource('unpaidOnly', 'Unpaid Only')}
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        className="h-4 w-4 accent-[var(--aq-color-primary)]"
                        type="checkbox"
                        checked={partiallyAllocated}
                        onChange={(e) => setPartiallyAllocated(e.target.checked)}
                      />
                      {getResource('partiallyAllocated', 'Partially Allocated')}
                    </label>

                    <label className="flex items-center gap-2">
                      <input className="h-4 w-4 accent-[var(--aq-color-primary)]" type="checkbox" checked={overdueOnly} onChange={(e) => setOverdueOnly(e.target.checked)} />
                      {getResource('overdueOnly', 'Overdue Only')}
                    </label>
                    <label className="flex items-center gap-2">
                      <input className="h-4 w-4 accent-[var(--aq-color-primary)]" type="checkbox" checked={creditNotes} onChange={(e) => setCreditNotes(e.target.checked)} />
                      {getResource('creditNotes', 'Credit Notes')}
                    </label>

                    <label className="flex items-center gap-2">
                      <input className="h-4 w-4 accent-[var(--aq-color-primary)]" type="checkbox" checked={advances} onChange={(e) => setAdvances(e.target.checked)} />
                      {getResource('advances', 'Advances')}
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        className="h-4 w-4 accent-[var(--aq-color-primary)]"
                        type="checkbox"
                        checked={journalAdjustments}
                        onChange={(e) => setJournalAdjustments(e.target.checked)}
                      />
                      {getResource('journalAdjustments', 'Journal Adjustments')}
                    </label>
                  </div>
                </div>
              </div>

              <div className="w-full md:w-auto md:min-w-[280px]">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label className="aq-muted text-xs leading-[18px]">{getResource('allocationDate', 'Allocation Date')}</Label>
                    <DateInput
                      value={allocationDate}
                      onChange={(e) => setAllocationDate(e.target.value)}
                      className="aq-input h-[38px] !min-h-[38px] w-full !px-[10px] !py-[8px] !text-[13px]"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="aq-muted text-xs leading-[18px]">{getResource('status', 'Status')}</Label>
                    <select
                      value={allocationStatus}
                      onChange={(e) => setAllocationStatus(e.target.value === 'Submitted' ? 'Submitted' : 'Draft')}
                      className="aq-input h-[38px] !min-h-[38px] w-full !px-[10px] !py-[8px] !text-[13px] [&>option]:!text-[13px] [&>option]:!font-[var(--aq-font-sans)]"
                    >
                      <option value="Draft">{getResource('draft', 'Draft')}</option>
                      <option value="Submitted">{getResource('submitted', 'Submitted')}</option>
                    </select>
                  </div>
                </div>
                <div className="mt-3 flex justify-end">
                  <Button onClick={onLoad} disabled={loading} className="aq-button aq-button--primary h-[38px] !min-h-[38px] !px-[13px] !text-xs disabled:cursor-not-allowed disabled:opacity-50">
                    {getResource('loadData', 'Load Data')}
                  </Button>
                </div>
              </div>
            </div>
          </div>

        {/* Summary */}
        <div className="grid grid-cols-1 gap-4 border-y border-[var(--aq-color-border)] py-3 md:grid-cols-3">
          <div>
            <div className="aq-muted text-xs">{getResource('totalInvoiceAmount', 'Total invoice amount')}</div>
            <div className="mt-1 text-base font-semibold tabular-nums">{formatMoney(totals.totalInvoiceAmount)}</div>
          </div>
          <div>
            <div className="aq-muted text-xs">{getResource('allocated', 'Allocated')}</div>
            <div className="mt-1 text-base font-semibold tabular-nums">{formatMoney(totals.appliedFromCredits)}</div>
          </div>
          <div>
            <div className="aq-muted text-xs">{getResource('pending', 'Pending')}</div>
            <div className="mt-1 text-base font-semibold tabular-nums">{formatMoney(totals.remainingOnTarget)}</div>
          </div>
        </div>

        {/* Allocation workspace (split view) */}
        <div className="grid min-w-0 gap-4 lg:grid-cols-12">
          <div className="min-w-0 overflow-hidden border-b border-[var(--aq-color-border)] pb-4 lg:col-span-5 lg:border-b-0 lg:border-e lg:pb-0 lg:pe-4">
            <div className="border-b border-[var(--aq-color-border)] px-4 py-3">
              <div className="text-sm font-medium">
                {accountType === 'Supplier'
                  ? journalExclusiveApplyView
                    ? getResource('creditsJournalLines', 'Credits — journal lines')
                    : getResource('creditsOpenInvoices', 'Credits — open invoices')
                  : journalExclusiveApplyView
                    ? getResource('debitsJournalLines', 'Debits — journal lines')
                    : getResource('debitsOpenInvoices', 'Debits — open invoices')}
              </div>
              <p className="aq-muted mt-0.5 text-xs">
                {journalExclusiveApplyView
                  ? getResource('selectTargetJournalLines', 'Select target journal lines. Click a row to set the primary line receiving the allocation.')
                  : supplierIsolatedAdvancesOrCnHideInvoicesView
                    ? getResource('purchaseInvoicesOmitted', 'Purchase invoices are omitted when only Advances or only Credit Notes is checked (supplier). Use both filters together or Journal adjustments to include PINVs here.')
                    : getResource('useCheckboxesSelectInvoices', 'Use checkboxes to select one or more invoices. Click a row to set the target invoice that receives the allocation.')}
              </p>
              <div className="mt-2 flex h-[38px] items-center gap-2 rounded-[var(--aq-radius-control)] border border-[var(--aq-color-control-border)] bg-[var(--aq-color-surface)] px-[10px] transition-colors hover:border-[var(--aq-color-primary)] focus-within:outline focus-within:outline-2 focus-within:outline-[var(--aq-color-focus)] focus-within:outline-offset-2">
                <Search size={15} className="shrink-0 text-[var(--aq-color-muted)]" aria-hidden="true" />
                <input
                  value={invoiceSearch}
                  onChange={(e) => setInvoiceSearch(e.target.value)}
                  placeholder={getResource('searchPlaceholder', 'Doc No / PO / Ref / Amount')}
                  className="aq-input h-full !min-h-0 min-w-0 flex-1 !border-0 !bg-transparent !px-0 !py-0 !text-[13px] focus:!outline-none focus-visible:!outline-none"
                />
              </div>
            </div>

            {filteredDebitRows.length === 0 ? (
              <div className="space-y-2 p-10 text-center text-sm text-[var(--aq-color-muted)]">
                <div>
                  {loading
                    ? getResource('loading', 'Loading…')
                    : journalExclusiveApplyView
                      ? getResource('noJournalEntryLines', 'No journal entry lines')
                      : supplierIsolatedAdvancesOrCnHideInvoicesView
                        ? getResource('noPurchaseInvoicesShown', 'No purchase invoices shown')
                        : customerCreditNotesSalesReturnOnlyView
                          ? getResource('noSalesInvoicesShown', 'No sales invoices shown')
                        : customerAdvancesOnlyView
                          ? getResource('noSalesInvoicesShown', 'No sales invoices shown')
                        : getResource('noOpenInvoices', 'No open invoices')}
                </div>
                {!loading && supplierIsolatedAdvancesOrCnHideInvoicesView && (
                  <p className="mx-auto max-w-sm text-xs">
                    {getResource('advancesCreditNotesInfo', 'With only Advances or only Credit Notes checked, open purchase invoices are hidden here. Turn on both together, add Journal adjustments, or clear those filters if you need PINVs on this side.')}
                  </p>
                )}
                {!loading && customerCreditNotesSalesReturnOnlyView && (
                  <p className="mx-auto max-w-sm text-xs">
                    {getResource('creditNotesInfo', 'With Credit Notes checked (customer), sales invoices are hidden here and only Sales Returns are listed on the right. Clear Credit Notes to show invoices.')}
                  </p>
                )}
                {!loading && customerAdvancesOnlyView && (
                  <p className="mx-auto max-w-sm text-xs">
                    {getResource('advancesInfo', 'With Advances checked (customer), sales invoices and Sales Returns are hidden here. Only Advance Payments are listed on the right. Clear Advances to show invoices/returns.')}
                  </p>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="aq-table min-w-full border-collapse text-xs">
                  <thead>
                    <tr>
                      <th className="h-9 w-10 px-3 py-2 text-start text-[11px] font-normal" />
                      <th className="h-9 px-3 py-2 text-start text-[11px] font-normal">{getResource('docType', 'Doc Type')}</th>
                      <th className="h-9 px-3 py-2 text-start text-[11px] font-normal">{getResource('docNo', 'Doc No')}</th>
                      <th className="h-9 px-3 py-2 text-start text-[11px] font-normal">{getResource('date', 'Date')}</th>
                      <th className="h-9 whitespace-nowrap px-3 py-2 text-end text-[11px] font-normal">{getResource('openBalance', 'Open Balance')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDebitRows.map((r) => {
                      const isTarget = targetDebitId === r.id
                      const isSelected = selectedDebitIds.includes(r.id)
                      const docType =
                        r.documentKind === 'journal_adjustment'
                          ? settlementLinePrefix('journal_adjustment', accountType)
                          : accountType === 'Supplier'
                            ? getResource('purchaseInvoice', 'Purchase Invoice')
                            : getResource('salesInvoice', 'Sales Invoice')
                      return (
                        <tr
                          key={r.id}
                          onClick={() => {
                            setTargetDebitId(r.id)
                            setSelectedDebitIds((prev) =>
                              prev.includes(r.id) ? prev : [...prev, r.id]
                            )
                          }}
                          aria-selected={isTarget}
                          className={`cursor-pointer transition-colors ${isSelected && !isTarget ? 'bg-[var(--aq-color-surface-subtle)]' : ''}`}
                        >
                          <td className="px-3 py-2">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={(e) => {
                                e.stopPropagation()
                                toggleDebitSelected(r.id, e.target.checked)
                              }}
                              onClick={(e) => e.stopPropagation()}
                              aria-label={`${getResource('includeInSelection', 'Include')} ${r.invoiceNo} ${getResource('inSelection', 'in selection')}`}
                            />
                          </td>
                          <td className="px-3 py-2 text-[13px]">{docType}</td>
                          <td className="px-3 py-2 text-[13px] font-medium">{r.invoiceNo}</td>
                          <td className="px-3 py-2 text-[13px]">{formatDate(r.invoiceDate)}</td>
                          <td className="px-3 py-2 text-end text-[13px] font-medium tabular-nums">{formatMoney(r.balanceAmount)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="min-w-0 space-y-4 lg:col-span-7">
            <div className="border-b border-[var(--aq-color-border)] pb-4">
              <div className="aq-muted text-xs font-medium">
                {getResource('targetInvoice', 'Target invoice')} ({accountType === 'Supplier' ? getResource('credit', 'credit') : getResource('debit', 'debit')})
              </div>
              <div className="mt-1 text-base font-semibold">
                {targetDebit ? targetDebit.invoiceNo : '—'}{' '}
                <span className="aq-muted text-xs font-normal">
                  ({targetDebit?.documentKind === 'journal_adjustment'
                    ? settlementLinePrefix('journal_adjustment', accountType)
                    : accountType === 'Supplier'
                      ? getResource('purchaseInvoice', 'Purchase Invoice')
                      : getResource('salesInvoice', 'Sales Invoice')})
                </span>
              </div>
              <div className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 text-[13px] sm:grid-cols-2">
                <div className="flex items-center justify-between">
                  <span className="aq-muted">{getResource('invoiceAmount', 'Invoice Amount')}:</span>
                  <span className="font-medium tabular-nums">{formatMoney(targetDebit?.invoiceAmount ?? 0)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="aq-muted">{getResource('openBalance', 'Open Balance')}:</span>
                  <span className="font-medium tabular-nums">{formatMoney(targetDebit?.balanceAmount ?? 0)}</span>
                </div>
              </div>
            </div>

            <div className="overflow-hidden border-b border-[var(--aq-color-border)] pb-4">
              <div className="border-b border-[var(--aq-color-border)] px-4 py-3">
                <div className="aq-muted text-xs font-medium">
                  {journalExclusiveApplyView
                    ? getResource('journalEntryLinesApplyFrom', 'Journal entry lines — apply from')
                    : accountType === 'Supplier'
                      ? getResource('debitsAdvancesPurchaseReturns', 'Debits — advances & purchase returns')
                      : getResource('creditsAdvancePayments', 'Credits — advance payments')}
                </div>
                <p className="aq-muted mt-1 text-xs">
                  {journalExclusiveApplyView
                    ? getResource('postedDirectJournals', 'Posted direct journals (allocation voucher) split by line direction — allocate open amounts toward the selected target.')
                    : accountType === 'Supplier'
                      ? getResource('postedSupplierAdvances', 'Posted supplier payment advances and posted purchase returns linked to open invoices (apply to target invoice).')
                      : getResource('customerReceiptAdvances', 'Customer receipt advances and posted sales returns with open balance (apply to target invoice).')}
                </p>
              </div>

              {advanceCreditRows.length === 0 ? (
                <div className="p-10 text-center text-sm text-[var(--aq-color-muted)]">
                  {loading
                    ? getResource('loading', 'Loading…')
                    : journalExclusiveApplyView
                      ? getResource('noJournalEntryLinesSide', 'No journal entry lines on this side')
                      : accountType === 'Supplier'
                        ? getResource('noAdvancesPurchaseReturns', 'No advances or purchase returns found')
                        : getResource('noAdvancesSalesReturns', 'No advances or sales returns found')}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="aq-table min-w-full border-collapse text-xs">
                    <thead>
                      <tr>
                        <th className="h-9 w-10 px-3 py-2 text-start text-[11px] font-normal" />
                        <th className="h-9 px-3 py-2 text-start text-[11px] font-normal">{getResource('docType', 'Doc Type')}</th>
                        <th className="h-9 px-3 py-2 text-start text-[11px] font-normal">{getResource('reference', 'Reference')}</th>
                        <th className="h-9 whitespace-nowrap px-3 py-2 text-end text-[11px] font-normal">{getResource('openAmount', 'Open Amount')}</th>
                        <th className="h-9 whitespace-nowrap px-3 py-2 text-end text-[11px] font-normal">{getResource('allocate', 'Allocate')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {advanceCreditRows.map((r) => {
                        const checked = Number(r.applyAmount || 0) > 0
                        const docLabel = settlementLinePrefix(r.documentKind, accountType)
                        return (
                          <tr key={r.id}>
                            <td className="px-3 py-2">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  const cap = getRemainingSelectedBalance(r.id)
                                  const next = e.target.checked
                                    ? String(Math.min(Math.max(0, Number(r.balanceAmount || 0)), cap))
                                    : '0'
                                  updateCreditApply(r.id, next)
                                }}
                              />
                            </td>
                            <td className="px-3 py-2 text-[13px]">{docLabel}</td>
                            <td className="px-3 py-2 text-[13px] font-medium">{r.invoiceNo}</td>
                            <td className="px-3 py-2 text-end text-[13px] tabular-nums">{formatMoney(r.balanceAmount)}</td>
                            <td className="px-3 py-2 text-end">
                              <Input
                                type="number"
                                step="any"
                                value={String(r.applyAmount ?? '')}
                                onChange={(e) => updateCreditApply(r.id, e.target.value)}
                                onBlur={() => validate()}
                                className="aq-input h-8 !min-h-0 w-full min-w-[96px] !px-2 !py-1 text-end text-[13px]"
                              />
                              {errorsById[r.id] && <div className="mt-1 text-xs text-[var(--aq-color-danger)]">{errorsById[r.id]}</div>}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {errorsById.__total__ && (
                <div className="border-t border-[var(--aq-color-border)] px-4 py-2 text-sm text-[var(--aq-color-danger)]">{errorsById.__total__}</div>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-[var(--aq-color-border)] px-4 py-3">
                <Button
                  variant="outline"
                  onClick={onAutoAllocate}
                  disabled={loading || !targetDebit || advanceCreditsCount === 0}
                  className="aq-button aq-button--secondary h-[38px] !min-h-[38px] !px-[13px] !text-xs disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {getResource('autoAllocateFifo', 'Auto Allocate (FIFO)')}
                </Button>
                <Button variant="outline" onClick={onClear} disabled={loading || advanceCreditsCount === 0} className="aq-button aq-button--secondary h-[38px] !min-h-[38px] !px-[13px] !text-xs disabled:cursor-not-allowed disabled:opacity-50">
                  {getResource('clearAllocation', 'Clear Allocation')}
                </Button>
              </div>
            </div>

            <div className="min-w-0 overflow-hidden">
              <div className="border-b border-[var(--aq-color-border)] py-3">
                <div className="text-sm font-medium">{getResource('settlementTree', 'Settlement Tree')}</div>
              </div>
              <div className="space-y-3 py-4">
                {!targetDebit ? (
                  <div className="aq-muted text-center text-sm">{getResource('selectTargetInvoice', 'Select a target invoice from the debit list.')}</div>
                ) : (
                  <>
                    <div className="text-base font-semibold">
                      {targetDebit.invoiceNo}{' '}
                      <span className="font-black">{formatWithCurrency(Number(targetDebit.balanceAmount || 0))}</span>
                    </div>
                    <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                      {settlementSourceRows.length === 0 ? (
                          <div className="aq-muted rounded-[var(--aq-radius-control)] border border-dashed border-[var(--aq-color-border)] py-6 text-center text-sm">
                          {getResource('noAllocationYet', 'No allocation yet — apply amounts using the grid above.')}
                        </div>
                      ) : (
                        settlementSourceRows.map((r) => (
                          <div
                            key={r.id}
                            className="flex items-center justify-between gap-3 border-b border-[var(--aq-color-border)] py-2.5 text-[13px]"
                          >
                            <span className="font-medium">
                              {settlementLinePrefix(r.documentKind, accountType)} {r.invoiceNo}
                            </span>
                            <span className="font-medium tabular-nums whitespace-nowrap">
                              {formatWithCurrency(Number(r.applyAmount || 0))}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>

          </div>
        </div>
        </div>
      </div>
    </div>
  )
}
