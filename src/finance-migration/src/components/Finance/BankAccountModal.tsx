
import React, { useEffect, useState } from 'react'
import MasterModal from '../Masters/MasterModal'
import { useBankAccountStore, BankAccount } from '../../stores/bankAccountStore'
import { getCurrencies } from '../../services/currenciesApi'
import type { BusinessUnitData } from '../../services/businessUnitsApi'
import { loadBusinessUnitsForUser } from '../../services/userScopedUnitsLoader'
import { getCashBankPostingAccounts } from '../../services/chartOfAccountsApi'
import { saveBankAccount, updateBankAccount } from '../../services/bankAccountsApi'
import { useAuth } from '../../context/AuthContext'
import { getResourcesAsArray } from '../../services/orgSettingsApi'
import { normalizeUUID } from '../../utils/uuidHelpers'
import { toast } from 'sonner'

interface Props {
  open: boolean
  onClose: () => void
  account?: BankAccount | null
  defaultBusinessUnitId?: string
  onSaved?: () => void
}

interface Currency {
  id?: string
  code: string
  name: string
  symbol?: string
  decimal_places?: number
  isactive?: boolean
}

interface ChartAccountOption {
  id: string
  code: string
  name: string
  isCurrent?: boolean
}

const BANK_ACCOUNT_LABEL_CLASS = 'block text-xs leading-[18px] text-[var(--aq-color-muted)]'
const BANK_ACCOUNT_FIELD_CLASS = 'aq-input w-full !h-[38px] !min-h-[38px] !px-[10px] !py-[8px] !text-[13px] !font-[var(--aq-font-sans)] !font-normal !leading-[19.5px] placeholder:!text-[var(--aq-color-muted)] hover:!border-[var(--aq-color-primary)]'
const BANK_ACCOUNT_SELECT_CLASS = `${BANK_ACCOUNT_FIELD_CLASS} [&>option]:!font-[var(--aq-font-sans)] [&>option]:!text-[13px]`

export default function BankAccountModal({ open, onClose, account, defaultBusinessUnitId, onSaved }: Props) {
  const { language } = useAuth()
  
  // Helper function to get resource value with fallback
  const getResource = (key: string, fallback: string): string => {
    return resources[key] ?? fallback
  }
  
  // Helper function to extract and set org ID from a business unit
  const extractAndSetOrgIdFromBU = (businessUnitId: string) => {
    const bu = businessUnits.find(b => b.id === businessUnitId) as any
    if (bu) {
      const buOrgId = bu.org_id || bu.orgId || bu.organization_id || bu.organizationId
      console.log('[BankAccountModal] Extracted org ID from BU:', businessUnitId, '→', buOrgId)
      setSelectedBusinessUnitOrgId(buOrgId)
    }
  }
  
  const { addAccount, updateAccount } = useBankAccountStore()
  const [businessUnits, setBusinessUnits] = useState<BusinessUnitData[]>([])
  const [currencies, setCurrencies] = useState<Currency[]>([])
  const [cashBankAccounts, setCashBankAccounts] = useState<ChartAccountOption[]>([])
  const [loadingBusinessUnits, setLoadingBusinessUnits] = useState(false)
  const [loadingCurrencies, setLoadingCurrencies] = useState(false)
  const [loadingAccounts, setLoadingAccounts] = useState(false)
  const [saving, setSaving] = useState(false)
  const [selectedBusinessUnitOrgId, setSelectedBusinessUnitOrgId] = useState<string>('')
  
  // Database Resources State
  const [resources, setResources] = useState<Record<string, string>>({})
  
  const [form, setForm] = useState<Omit<BankAccount, 'id' | 'balance'> & { businessUnitId: string }>({
    name: '',
    accountNumber: '',
    bankName: '',
    type: 'Bank',
    currency: 'INR',
    status: 'Active',
    businessUnitId: defaultBusinessUnitId || ''
  })

  // Load translations from database using selected business unit's organization (menu_id 4032)
  const loadResources = async () => {
    if (!selectedBusinessUnitOrgId) {
      console.warn('[BankAccountModal] No business unit organization ID available')
      return
    }
    try {
      const menuId = 4032 // Bank & Cash Accounts Master menu ID
      
      console.log('[BankAccountModal] Loading resources for org:', selectedBusinessUnitOrgId)
      const resourcesArray = await getResourcesAsArray(selectedBusinessUnitOrgId, language || 'en', menuId)
      const resourcesMap: Record<string, string> = {}
      resourcesArray.forEach((r: any) => {
        resourcesMap[r.resource_key] = r.resource_value
      })
      setResources(resourcesMap)
    } catch (err) {
      console.error('[BankAccountModal] Error loading resources:', err)
    }
  }

  // Load resources when selected business unit's organization or language changes
  useEffect(() => {
    loadResources()
  }, [selectedBusinessUnitOrgId, language])

  // Load business units visible to the logged-in user (same pattern as EInvoiceDetails)
  useEffect(() => {
    const fetchBusinessUnits = async () => {
      if (!open) return
      setLoadingBusinessUnits(true)
      try {
        const data = await loadBusinessUnitsForUser()
        console.log('[BankAccountModal] Fetched user-scoped business units:', data?.length)

        if (data && Array.isArray(data)) {
          setBusinessUnits(data)

          if (!form.businessUnitId && data.length > 0) {
            const firstBU = data[0] as any
            const buOrgId = firstBU.org_id || firstBU.orgId || firstBU.organization_id || firstBU.organizationId
            console.log('[BankAccountModal] Auto-selecting first allowed BU:', firstBU.id, 'with org:', buOrgId)
            setForm((prev) => ({ ...prev, businessUnitId: String(firstBU.id) }))
            if (buOrgId) setSelectedBusinessUnitOrgId(String(buOrgId))
          }
        }
      } catch (err) {
        console.error('[BankAccountModal] Failed to load business units:', err)
        setBusinessUnits([])
      } finally {
        setLoadingBusinessUnits(false)
      }
    }
    fetchBusinessUnits()
  }, [open])

  // Load currencies from master_currencies table
  useEffect(() => {
    const fetchCurrencies = async () => {
      if (!open) return
      setLoadingCurrencies(true)
      try {
        const data = await getCurrencies()
        console.log('[BankAccountModal] Fetched currencies:', data)
        if (data && Array.isArray(data)) {
          setCurrencies(data)
          if (!account && data.length > 0) {
            const preferredCurrency = data.find((currency) => currency.code === 'INR') ?? data[0]
            setForm((prev) => ({ ...prev, currency: preferredCurrency.code }))
          }
        }
      } catch (err) {
        console.error('[BankAccountModal] Failed to load currencies:', err)
        toast.error(getResource('notificationCurrenciesLoadError', 'Failed to load currencies'))
      } finally {
        setLoadingCurrencies(false)
      }
    }
    fetchCurrencies()
  }, [open, account])

  // Load Cash and Bank posting accounts from Chart of Accounts (Query-Level Filtering)
  useEffect(() => {
    const fetchCashBankAccounts = async () => {
      if (!open || !form.businessUnitId) return
      setLoadingAccounts(true)
      try {
        // Query-level filtering: BU → Cash/Bank group → posting accounts (is_group=false)
        const data = await getCashBankPostingAccounts(form.businessUnitId)
        console.log('[BankAccountModal] Fresh query-level data fetched:', data?.length, 'posting accounts')
        
        if (!data || !Array.isArray(data)) {
          console.error('[BankAccountModal] Invalid data format')
          setCashBankAccounts([])
          return
        }
        
        // Map to dropdown format
        const mapped: ChartAccountOption[] = data.map((acc: any) => ({
          id: acc.id,
          code: acc.code,
          name: acc.nameEn || acc.name_en || acc.name
        }))
        if (account?.ledgerAccountId && !mapped.some((item) => item.id === account.ledgerAccountId)) {
          mapped.push({
            id: account.ledgerAccountId,
            code: account.chartCode || '',
            name: account.chartName || '',
            isCurrent: true,
          })
        }
        
        console.log('[BankAccountModal] Posting accounts ready for dropdown:', mapped)
        setCashBankAccounts(mapped)
        
      } catch (err) {
        console.error('[BankAccountModal] Error fetching accounts:', err)
        toast.error(getResource('notificationAccountsLoadError', 'Failed to load bank accounts'))
        setCashBankAccounts([])
      } finally {
        setLoadingAccounts(false)
      }
    }
    
    fetchCashBankAccounts()
  }, [open, form.businessUnitId, account?.ledgerAccountId, account?.chartCode, account?.chartName])

  useEffect(() => {
    if (account) {
      console.log('[BankAccountModal] Loading account for edit:', account)
      console.log('[BankAccountModal] Account keys:', Object.keys(account))
      console.log('[BankAccountModal] account.bankName =', account.bankName)
      console.log('[BankAccountModal] account.bank_name =', (account as any).bank_name)
      console.log('[BankAccountModal] account.chartName =', (account as any).chartName)
      console.log('[BankAccountModal] Available cashBankAccounts:', cashBankAccounts)
      console.log('[BankAccountModal] Looking for bankName:', account.bankName, 'in accounts:', cashBankAccounts.map(a => a.id))
      
      const buId = account.businessUnitId || defaultBusinessUnitId || ''
      const newForm = {
        name: account.name || '',
        accountNumber: account.accountNumber || '',
        bankName: account.ledgerAccountId || '',
        type: account.type || 'Bank',
        currency: account.currency || 'INR',
        status: account.status || 'Active',
        businessUnitId: buId
      }
      
      console.log('[BankAccountModal] Setting form with bankName:', newForm.bankName)
      console.log('[BankAccountModal] Form state will be:', newForm)
      setForm(newForm)
      
      // Extract org ID from the account's business unit
      if (buId) {
        extractAndSetOrgIdFromBU(buId)
      }
    } else {
      console.log('[BankAccountModal] Creating new account - resetting form')
      const buId = defaultBusinessUnitId || ''
      setForm({ 
        name: '', 
        accountNumber: '', 
        bankName: '', 
        type: 'Bank', 
        currency: 'INR', 
        status: 'Active',
        businessUnitId: buId
      })
      
      // Extract org ID if a default business unit is provided
      if (buId) {
        extractAndSetOrgIdFromBU(buId)
      }
    }
  }, [account, open, cashBankAccounts, defaultBusinessUnitId, businessUnits])

  const handleSave = async () => {
    console.log('[BankAccountModal] Save clicked, form state:', form)
    console.log('[BankAccountModal] bankName value:', form.bankName, 'Type:', typeof form.bankName, 'Length:', form.bankName?.length)
    
    // Validation - STRICT CHECKS
    if (!form.businessUnitId || form.businessUnitId.trim() === '') {
      console.log('[BankAccountModal] Validation failed - missing businessUnitId')
      toast.error(getResource('validationBusinessUnitRequired', 'Business Unit is required'))
      return
    }
    
    if (!form.name || form.name.trim() === '') {
      console.log('[BankAccountModal] Validation failed - missing name')
      toast.error(getResource('validationDisplayNameRequired', 'Display Name is required'))
      return
    }
    
    if (!form.accountNumber || form.accountNumber.trim() === '') {
      console.log('[BankAccountModal] Validation failed - missing accountNumber')
      toast.error(getResource('validationAccNumberRequired', 'Account Number is required'))
      return
    }
    
    if (!form.bankName || !cashBankAccounts.some((item) => item.id === form.bankName)) {
      toast.error(getResource('validationBankNameRequired', 'Select a linked ledger account'))
      return
    }

    const currency = currencies.find((item) => item.code === form.currency)
    if (!currency?.id) {
      toast.error(getResource('notificationCurrenciesLoadError', 'Add an active currency in Finance settings before saving an account'))
      return
    }

    setSaving(true)
    try {
      // Validate business unit is selected
      if (!form.businessUnitId) {
        throw new Error('Business Unit is required')
      }
      
      const payload = {
        name: form.name.trim(),
        accountNumber: form.accountNumber.trim(),
        bankName: cashBankAccounts.find((item) => item.id === form.bankName)?.name ?? '',
        ledgerAccountId: form.bankName,
        type: form.type as 'Bank' | 'Cash',
        currencyId: currency.id,
        openingBalance: account?.balance ?? 0,
        isActive: form.status === 'Active',
      }

      if (account?.id) {
        await updateBankAccount(account.id, payload)
        toast.success(getResource('notificationUpdateSuccess', 'Account updated successfully'))
      } else {
        await saveBankAccount(payload)
        toast.success(getResource('notificationCreateSuccess', 'Account created successfully'))
      }
      
      if (onSaved) {
        onSaved()
      } else {
        onClose()
      }
    } catch (err: any) {
      console.error('[BankAccountModal] Save error:', err)
      console.error('[BankAccountModal] Error details:', {
        message: err.message,
        status: err.status,
        response: err.response,
        stack: err.stack
      })
      toast.error(err.message || getResource('notificationSaveError', 'Failed to save account'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <MasterModal
      isOpen={open}
      title={account ? getResource('modalTitleEdit', 'Edit Account') : getResource('modalTitleNew', 'New Bank/Cash Account')}
      onClose={onClose}
      onSubmit={handleSave}
      isSubmitting={saving}
      submitLabel={getResource('buttonSaveAccount', 'Save Account')}
      cancelLabel={getResource('buttonCancel', 'Cancel')}
      submittingLabel={getResource('buttonSaving', 'Saving...')}
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4" dir={language === 'ar' ? 'rtl' : 'ltr'}>
        <div className="grid gap-1.5">
          <label className={BANK_ACCOUNT_LABEL_CLASS}>{getResource('formDisplayNameLabel', 'Display Name')}</label>
          <input
            type="text"
            value={form.name}
            onChange={e => setForm({ ...form, name: e.target.value })}
            placeholder={getResource('formDisplayNamePlaceholder', 'e.g. Petty Cash')}
            className={BANK_ACCOUNT_FIELD_CLASS}
            disabled={saving}
          />
        </div>

        <div className="grid gap-1.5">
          <label className={BANK_ACCOUNT_LABEL_CLASS}>{getResource('formBusinessUnitLabel', 'Business Unit')}</label>
          <select
            value={form.businessUnitId}
            onChange={(e) => {
              const buId = e.target.value
              const selectedBU = businessUnits.find(bu => bu.id === buId) as any
              if (selectedBU) {
                const buOrgId = selectedBU.org_id || selectedBU.orgId || selectedBU.organization_id || selectedBU.organizationId
                console.log('[BankAccountModal] Business unit selected:', buId, 'with org:', buOrgId)
                setSelectedBusinessUnitOrgId(buOrgId)
              }
              setForm({ ...form, businessUnitId: buId })
            }}
            disabled={loadingBusinessUnits || businessUnits.length === 0 || saving}
            className={BANK_ACCOUNT_SELECT_CLASS}
          >
            <option value="">{getResource('formBusinessUnitPlaceholder', 'Select Business Unit')}</option>
            {loadingBusinessUnits ? (
              <option value="" disabled>{getResource('gridLoading', 'Loading business units...')}</option>
            ) : businessUnits.length > 0 ? (
              businessUnits.map((bu) => (
                <option key={bu.id} value={bu.id}>
                  {bu.name} {bu.code ? `(${bu.code})` : ''}
                </option>
              ))
            ) : (
              <option value="" disabled>{getResource('formBusinessUnitNoOptions', 'No business units available')}</option>
            )}
          </select>
        </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <label className={BANK_ACCOUNT_LABEL_CLASS}>{getResource('formAccountTypeLabel', 'Account Type')}</label>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as 'Bank' | 'Cash' | 'Credit Card' })}
                disabled={saving}
                className={BANK_ACCOUNT_SELECT_CLASS}
              >
                <option value="Bank">{getResource('formAccountTypeBank', 'Bank Account')}</option>
                <option value="Cash">{getResource('formAccountTypeCash', 'Cash / Drawer')}</option>
                <option value="Credit Card">{getResource('formAccountTypeCreditCard', 'Credit Card')}</option>
              </select>
            </div>
            <div className="grid gap-2">
              <label className={BANK_ACCOUNT_LABEL_CLASS}>{getResource('formCurrencyLabel', 'Currency')}</label>
              <select
                value={form.currency}
                onChange={(e) => setForm({ ...form, currency: e.target.value })}
                disabled={loadingCurrencies || saving}
                className={BANK_ACCOUNT_SELECT_CLASS}
              >
                {loadingCurrencies ? (
                  <option value="">{getResource('gridLoading', 'Loading...')}</option>
                ) : currencies.length > 0 ? (
                  currencies.map((curr) => (
                    <option key={curr.code} value={curr.code}>
                      {curr.code} - {curr.name}
                    </option>
                  ))
                ) : (
                  <option value="">{getResource('notificationCurrenciesLoadError', 'No currencies available. Add one in Finance > Masters > Currencies.')}</option>
                )}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <label className={BANK_ACCOUNT_LABEL_CLASS}>{getResource('formBankNameLabel', 'Bank Name')}</label>
              <select
                value={form.bankName}
                onChange={(e) => setForm({ ...form, bankName: e.target.value })}
                disabled={loadingAccounts || saving}
                className={BANK_ACCOUNT_SELECT_CLASS}
              >
                <option value="">{getResource('formBankNamePlaceholder', 'Select Account')}</option>
                {loadingAccounts ? (
                  <option value="" disabled>{getResource('gridLoading', 'Loading accounts...')}</option>
                ) : cashBankAccounts.length > 0 ? (
                  cashBankAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id} disabled={acc.isCurrent}>
                      {acc.code} - {acc.name}
                    </option>
                  ))
                ) : (
                  <option value="" disabled>{getResource('formBankNameNoAccounts', 'No Cash/Bank accounts available')}</option>
                )}
              </select>
            </div>
            <div className="grid gap-2">
              <label className={BANK_ACCOUNT_LABEL_CLASS}>{getResource('formAccNumberLabel', 'Acc Number / Ref')}</label>
              <input
                type="text"
                value={form.accountNumber}
                onChange={e => setForm({ ...form, accountNumber: e.target.value })}
                placeholder={getResource('formAccNumberPlaceholder', 'Last 4 digits or ID')}
                className={BANK_ACCOUNT_FIELD_CLASS}
                disabled={saving}
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="bank-account-active"
              checked={form.status === 'Active'}
              onChange={e => setForm({...form, status: e.target.checked ? 'Active' : 'Inactive'})}
              className="h-4 w-4 rounded border-[var(--aq-color-control-border)]"
            />
            <label htmlFor="bank-account-active" className={BANK_ACCOUNT_LABEL_CLASS}>{getResource('formStatusLabel', 'Active')}</label>
          </div>
      </div>
    </MasterModal>
  )
}
