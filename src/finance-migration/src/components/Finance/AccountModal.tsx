/**
 * File: src/components/Finance/AccountModal.tsx
 * Purpose: Modal to create or edit a Chart of Account entry. Validates account number ranges.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import {
  SI_ERROR_BANNER,
} from '../../styles/salesInvoiceUiStyles'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
} from '../ui/alert-dialog'
import { ACCOUNT_RANGES, AccountType } from '../../stores/chartOfAccountsStore'
import { useChartOfAccountsStore } from '../../stores/chartOfAccountsStore'
import { useAccountTypes } from '../../hooks/useAccountTypes'
import { useAuth } from '../../context/AuthContext'
import type { BusinessUnitData } from '../../services/businessUnitsApi'
import { loadBusinessUnitsForUser } from '../../services/userScopedUnitsLoader'
import { getResourcesAsArray } from '../../services/orgSettingsApi'
import type { AccountTypeOption, SubAccountTypeOption } from '../../services/accountTypesApi'
import {
  addNewAccount,
  getParentAccountsForDropdown,
  getLastAccountNumber,
  updateFinanceChartAccount,
  type ParentAccountForDropdown,
} from '../../services/chartOfAccountsApi'

import { useLockBodyScroll } from '../../hooks/useLockBodyScroll'

const ACCOUNT_FIELD_CLASS = 'aq-input mt-1 !h-[38px] !min-h-[38px] w-full !px-[10px] !py-[8px] !text-[13px] !font-[var(--aq-font-sans)] !font-normal !leading-[19.5px] placeholder:!text-[var(--aq-color-muted)] hover:!border-[var(--aq-color-primary)]'
const ACCOUNT_SELECT_CLASS = `${ACCOUNT_FIELD_CLASS} [&>option]:!font-[var(--aq-font-sans)] [&>option]:!text-[13px]`
const ACCOUNT_READONLY_CLASS = `${ACCOUNT_FIELD_CLASS} !bg-[var(--aq-color-surface-subtle)] disabled:!cursor-not-allowed`
const ACCOUNT_TEXTAREA_CLASS = 'aq-input mt-1 min-h-[96px] w-full resize-y !px-[10px] !py-2 !text-[13px] !font-[var(--aq-font-sans)] !font-normal !leading-[19.5px] placeholder:!text-[var(--aq-color-muted)] hover:!border-[var(--aq-color-primary)]'
const ACCOUNT_LABEL_CLASS = 'aq-muted !text-xs !font-normal !leading-[18px]'

/**
 * Props for AccountModal
 */
interface Props {
  open: boolean
  initial?: {
    id?: string
    businessUnitId?: string
    businessUnitName?: string
    type?: AccountType
    subType?: string
    parentAccountId?: string
    number?: number
    name?: string
    nameAr?: string
    description?: string
    isActive?: boolean
    currencyCode?: string
    isClonedFromTemplate?: boolean
  }
  onClose: () => void
  onSave: (payload: {
    id?: string
    businessUnitId: string
    businessUnitName: string
    type: AccountType
    subType?: string
    parentAccountId?: string
    number: number
    name: string
    nameAr?: string
    description?: string
  }) => void
  onAccountCreated?: (account: {
    businessUnitId: string
    type: AccountType
    parentAccountId?: string
  }) => void
  /**
   * If true, disables Business Unit, Account Type, Sub Account Type, and Parent Account fields.
   * Used when AccountModal is opened from AccountsTreeModal via the "+" button.
   * @optional - defaults to false, so existing usage is not affected
   */
  openedFromTree?: boolean
}

/**
 * AccountModal - modal form component.
 */
const AccountModal: React.FC<Props> = ({ open, initial, onClose, onSave, onAccountCreated, openedFromTree = false }) => {
  const { organization, language, user } = useAuth()
  const organizationId = organization?.id?.toString() || ''
  const viewerScopeType = user?.scope_type || 'organization'
  const [scopedBusinessUnits, setScopedBusinessUnits] = useState<BusinessUnitData[]>([])
  const [loadingScopedBusinessUnits, setLoadingScopedBusinessUnits] = useState(false)
  const accounts = useChartOfAccountsStore((s) => s.accounts)
  const { accountTypes, subAccountTypes, loading } = useAccountTypes()
  const [businessUnitId, setBusinessUnitId] = useState<string>(initial?.businessUnitId ?? '')
  const [type, setType] = useState<AccountType>(initial?.type ?? 'Assets')
  const [subType, setSubType] = useState<string>(initial?.subType ?? '')
  const [parentAccountId, setParentAccountId] = useState<string>(initial?.parentAccountId ?? '')
  const [number, setNumber] = useState<number | ''>(initial?.number ?? '')
  const [name, setName] = useState<string>(initial?.name ?? '')
  const [nameAr, setNameAr] = useState<string>(initial?.nameAr ?? '')
  const [description, setDescription] = useState<string>(initial?.description ?? '')
  const [isActive, setIsActive] = useState<boolean>(initial?.isActive ?? true)
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [parentAccountsLoading, setParentAccountsLoading] = useState(false)
  const [parentAccountsError, setParentAccountsError] = useState<string | null>(null)
  const [apiParentAccounts, setApiParentAccounts] = useState<ParentAccountForDropdown[]>([])
  const [resources, setResources] = useState<Record<string, string>>({})
  const [validationAlert, setValidationAlert] = useState<{ isOpen: boolean; message: string }>({ isOpen: false, message: '' })
  const [successAlert, setSuccessAlert] = useState<{ isOpen: boolean; message: string }>({ isOpen: false, message: '' })
  const [errorAlert, setErrorAlert] = useState<{ isOpen: boolean; message: string }>({ isOpen: false, message: '' })
  const [pendingSaveData, setPendingSaveData] = useState<any>(null)
  const [lastAccountNumber, setLastAccountNumber] = useState<any>(null)
  const [lastAccountLoading, setLastAccountLoading] = useState(false)
  const isEditMode = !!initial?.id
  const previousOrganizationId = useRef(organizationId)

   // Lock background scroll while modal is open
  useLockBodyScroll(open)

  // Helper function to format field names for display
  const formatFieldName = (field: string): string => {
    const fieldLabels: Record<string, string> = {
      'account_number': 'Account Number',
      'account_type': 'Account Type',
      'sub_account_type': 'Sub Account Type',
      'name_en': 'Account Name',
      'name_ar': 'Account Name (Arabic)',
      'description': 'Description',
      'business_unit_id': 'Business Unit',
      'parent_id': 'Parent Account',
      'is_active': 'Active Status',
      'org_id': 'Organization',
      'general': 'Error'
    }
    return fieldLabels[field] || field.replace(/_/g, ' ').charAt(0).toUpperCase() + field.replace(/_/g, ' ').slice(1)
  }

  // Helper function to extract clean error message from JSON or plain text
  const getCleanErrorMessage = (message: string): string => {
    if (!message) return ''
    
    // If message starts with { or [, it's likely JSON - try to parse it
    if ((message.startsWith('{') || message.startsWith('['))) {
      try {
        const parsed = JSON.parse(message)
        if (parsed.message) {
          return parsed.message
        } else if (parsed.statusMessage) {
          return parsed.statusMessage
        }
      } catch (e) {
        // Not valid JSON, return as-is
      }
    }
    
    return message
  }

  // Helper function to get resource value with fallback
  const getResource = (key: string, fallback: string): string => {
    return resources[key] ?? fallback
  }

  const clearParentSelection = () => {
    setParentAccountId('')
    setApiParentAccounts([])
    setParentAccountsError(null)
    setFieldErrors((previous) => ({ ...previous, parent_id: '' }))
  }

  // Load translations from database
  const loadResources = async () => {
    if (!organizationId) return
    try {
      const menuId = 1101 // Chart of Accounts menu ID

      const resourcesArray = await getResourcesAsArray(organizationId, language || 'en', menuId)
      const resourcesMap: Record<string, string> = {}
      resourcesArray.forEach((r: any) => {
        resourcesMap[r.resource_key] = r.resource_value
      })
      setResources(resourcesMap)
    } catch (err) {
      console.error('[AccountModal] Error loading resources:', err)
    }
  }

  // Load resources when organization or language changes  
  useEffect(() => {
    void loadResources()
  }, [language, organizationId])

  /** Business units visible to the logged-in user (EInvoiceDetails / BankAccountModal pattern). */
  const businessUnitsForDropdown = useMemo(() => {
    const list = [...scopedBusinessUnits]
    const savedBuId = initial?.businessUnitId
    if (savedBuId && !list.some((b) => String(b.id) === String(savedBuId))) {
      list.push({
        id: String(savedBuId),
        name: initial?.businessUnitName || '— Saved business unit —',
        code: '—',
        org_id: organization?.id?.toString() || '',
      } as BusinessUnitData)
    }
    return list
  }, [scopedBusinessUnits, initial?.businessUnitId, initial?.businessUnitName, organization?.id])

  useEffect(() => {
    if (!open) return
    let cancelled = false
    const fetchScopedBusinessUnits = async () => {
      setLoadingScopedBusinessUnits(true)
      try {
        const data = await loadBusinessUnitsForUser()
        if (cancelled) return
        setScopedBusinessUnits(Array.isArray(data) ? data : [])

        if (!initial?.id && !initial?.businessUnitId && data.length > 0) {
          if (viewerScopeType === 'organization' || viewerScopeType === 'branch') {
            setBusinessUnitId(data[0]?.id ? String(data[0].id) : '')
          }
        }
      } catch (err) {
        console.error('[AccountModal] Failed to load scoped business units:', err)
        if (!cancelled) setScopedBusinessUnits([])
      } finally {
        if (!cancelled) setLoadingScopedBusinessUnits(false)
      }
    }
    fetchScopedBusinessUnits()
    return () => {
      cancelled = true
    }
  }, [open, viewerScopeType, initial?.id, initial?.businessUnitId])

  useEffect(() => {
    // Clear all alerts when modal opens/closes
    if (!open) {
      setSuccessAlert({ isOpen: false, message: '' })
      setErrorAlert({ isOpen: false, message: '' })
      setValidationAlert({ isOpen: false, message: '' })
      setFieldErrors({})
      setSaveError(null)
      setPendingSaveData(null)
      setLastAccountNumber(null)
      return
    }
    
    // Reset form fields based on initial data
    if (initial) {
      setBusinessUnitId(initial.businessUnitId ?? '')
      setType(initial.type ?? 'Assets')
      setSubType(initial.subType ?? '')
      setParentAccountId(initial.parentAccountId ?? '')
      setNumber(initial.number ?? '')
      setName(initial.name ?? '')
      setNameAr(initial.nameAr ?? '')
      setDescription(initial.description ?? '')
      setIsActive(initial.isActive ?? true)
    } else {
      setBusinessUnitId('')
      setType('Assets')
      setSubType('')
      setParentAccountId('')
      setNumber('')
      setName('')
      setNameAr('')
      setDescription('')
      setIsActive(true)
    }
    
    // Clear alerts and errors for fresh state
    setSuccessAlert({ isOpen: false, message: '' })
    setErrorAlert({ isOpen: false, message: '' })
    setValidationAlert({ isOpen: false, message: '' })
    setFieldErrors({})
    setSaveError(null)
  }, [initial, open])

  useEffect(() => {
    if (previousOrganizationId.current === organizationId) return
    previousOrganizationId.current = organizationId
    setParentAccountId('')
    setApiParentAccounts([])
    setParentAccountsError(null)
    setFieldErrors((previous) => ({ ...previous, parent_id: '' }))
  }, [organizationId])

  // Load parent accounts from API when sub account type changes to 'Sub Group' or 'Account'
  useEffect(() => {
    let cancelled = false

    const loadParentAccounts = async () => {
      setApiParentAccounts([])
      setParentAccountsError(null)

      try {
        if (!open) {
          setParentAccountsLoading(false)
          return
        }

        // Only load if:
        // 1. Sub account type is 'Sub Group' or 'Account'
        // 2. Business unit is selected
        // 3. Account type is selected
        if (!businessUnitId || !type || (subType !== 'Sub Group' && subType !== 'Account')) {
          setParentAccountsLoading(false)
          return
        }

        if (!organizationId) {
          setParentAccountsError(getResource('messageOrgIdNotFound', 'Organization ID not found in context'))
          setParentAccountsLoading(false)
          return
        }

        setParentAccountsLoading(true)

        console.log('[AccountModal] Loading parent accounts for:', {
          orgId: organizationId,
          businessUnitId,
          type,
          subType
        })

        let parentAccounts = await getParentAccountsForDropdown(organizationId, businessUnitId, type, subType)
        if (isEditMode && initial?.id) {
          const descendants = new Set<string>([initial.id])
          let foundDescendant = true
          while (foundDescendant) {
            foundDescendant = false
            for (const account of accounts) {
              if (account.parentAccountId && descendants.has(account.parentAccountId) && !descendants.has(account.id)) {
                descendants.add(account.id)
                foundDescendant = true
              }
            }
          }
          parentAccounts = parentAccounts.filter((account) =>
            account.id !== initial.id && !descendants.has(account.id)
          )
        }
        console.log('[AccountModal] Loaded parent accounts:', parentAccounts)
        if (!cancelled) setApiParentAccounts(parentAccounts)
      } catch (error) {
        console.error('[AccountModal] Error loading parent accounts:', error)
        if (!cancelled) {
          const message = error instanceof Error
            ? getCleanErrorMessage(error.message)
            : ''
          setParentAccountsError(message || getResource('messageParentAccountsLoadFailed', 'Unable to load parent accounts. Please try again.'))
        }
      } finally {
        if (!cancelled) setParentAccountsLoading(false)
      }
    }

    void loadParentAccounts()
    return () => {
      cancelled = true
    }
  }, [open, businessUnitId, type, subType, organizationId, isEditMode, initial?.id, accounts])

  // Load last account number from API when business unit, type, or subType changes
  useEffect(() => {
    let cancelled = false

    const loadLastAccount = async () => {
      try {
        if (!open) {
          setLastAccountNumber(null)
          setLastAccountLoading(false)
          return
        }

        // Only load if:
        // 1. Business unit is selected
        // 2. Account type is selected
        // 3. Sub account type is selected
        if (!businessUnitId || !type || !subType) {
          setLastAccountNumber(null)
          setLastAccountLoading(false)
          return
        }

        if (!organizationId) {
          console.warn('[AccountModal] Organization ID not found in context')
          setLastAccountNumber(null)
          setLastAccountLoading(false)
          return
        }

        setLastAccountLoading(true)
        console.log('[AccountModal] Loading last account for:', {
          orgId: organizationId,
          businessUnitId,
          type,
          subType,
          parentAccountId
        })

        const lastAccount = await getLastAccountNumber(organizationId, businessUnitId, type, subType as 'Group' | 'Sub Group' | 'Account', parentAccountId)
        if (!cancelled) {
          console.log('[AccountModal] Loaded last account:', lastAccount)
          setLastAccountNumber(lastAccount)
        }
      } catch (error) {
        console.error('[AccountModal] Error loading last account:', error)
        if (!cancelled) setLastAccountNumber(null)
      } finally {
        if (!cancelled) setLastAccountLoading(false)
      }
    }

    void loadLastAccount()
    return () => {
      cancelled = true
    }
  }, [open, businessUnitId, type, subType, parentAccountId, organizationId])

  const resolveRange = (accountTypeValue?: string) => {
    const normalizedValue = accountTypeValue?.trim()
    if (!normalizedValue) return undefined

    const normalizedKey = normalizedValue.toLowerCase()
    const matchedType = accountTypes.find((at) => {
      const id = String(at.id ?? '').trim().toLowerCase()
      const name = String(at.name ?? '').trim().toLowerCase()
      return id === normalizedKey || name === normalizedKey
    })

    if (matchedType) {
      return {
        start: Number(matchedType.start),
        end: Number(matchedType.end),
        prefix: matchedType.prefix
      }
    }

    const directMatch = Object.entries(ACCOUNT_RANGES).find(([key]) => key.toLowerCase() === normalizedKey)
    return directMatch ? directMatch[1] : undefined
  }

  const range = useMemo(() => resolveRange(type), [type, accountTypes])

  /**
   * validate - basic client validation for required fields and range.
   * @returns boolean
   */
  function validate() {
    if (!businessUnitId) {
      setValidationAlert({ isOpen: true, message: getResource('validationBusinessUnitRequired', 'Please select a Business Unit') })
      return false
    }
    if (!name || name.trim() === '') {
      setValidationAlert({ isOpen: true, message: getResource('validationAccountNameRequired', 'Account name is required') })
      return false
    }
    if (number === '' || typeof number !== 'number') {
      setValidationAlert({ isOpen: true, message: getResource('validationAccountNumberMustBeNumber', 'Account number must be a number') })
      return false
    }
    if (!range) {
      setValidationAlert({ isOpen: true, message: getResource('validationAccountTypeNotFound', `Account type ${type || 'selected'} is not configured for validation`) })
      return false
    }
    if (number < range.start || number > range.end) {
      const msg = getResource('validationAccountNumberRange', 'For {accountType} the account number must be between {min} and {max} (prefix {prefix})')
      const formattedMsg = msg
        .replace('{accountType}', type)
        .replace('{min}', String(range.start))
        .replace('{max}', String(range.end))
        .replace('{prefix}', range.prefix)
      setValidationAlert({ isOpen: true, message: formattedMsg })
      return false
    }
    if ((subType === 'Sub Group' || subType === 'Account') && !parentAccountId) {
      const message = getResource('validationParentAccountRequired', 'Parent account is required for Sub Groups and Accounts')
      setFieldErrors((previous) => ({ ...previous, parent_id: message }))
      setValidationAlert({ isOpen: true, message })
      return false
    }
    return true
  }

  async function handleSave() {
    console.log('[AccountModal] handleSave called - isEditMode:', isEditMode)
    
    if (!validate()) {
      console.log('[AccountModal] Validation failed')
      return
    }
    
    try {
      setSaveError(null)
      setFieldErrors({})
      setIsSaving(true)
      
      const bu = businessUnitsForDropdown.find((b) => String(b.id) === String(businessUnitId))
      const parentIdForSave = subType === 'Group' ? null : parentAccountId || null
      
      // Get the organization ID from AuthContext
      const orgId = organization?.id?.toString() || ''
      
      if (!orgId) {
        setFieldErrors({ org_id: getResource('messageOrgIdNotFound', 'Organization ID not found in context') })
        setIsSaving(false)
        return
      }
      
      console.log('[AccountModal] ========== FORM STATE DEBUG ==========')
      console.log('[AccountModal] isEditMode:', isEditMode)
      console.log('[AccountModal] businessUnitId:', businessUnitId)
      console.log('[AccountModal] type:', type)
      console.log('[AccountModal] subType:', subType)
      console.log('[AccountModal] number:', number)
      console.log('[AccountModal] name:', name)
      console.log('[AccountModal] isActive:', isActive)
      console.log('[AccountModal] orgId:', orgId)
      console.log('[AccountModal] ====================================')
      
      let result: any
      
      if (isEditMode && initial?.id) {
        if (!range) throw new Error('The selected account type has no valid account-number range.')
        result = await updateFinanceChartAccount(initial.id, orgId, {
          code: `${range.prefix}${Number(number)}`,
          name: name.trim(),
          accountType: type,
          subType: subType as 'Group' | 'Sub Group' | 'Account',
          parentId: parentIdForSave,
          description: description.trim(),
          nameAr: nameAr.trim(),
          isActive,
        })
        console.log('[AccountModal] Account updated successfully:', result)
        const successMessage = getResource('toastAccountUpdatedSuccess', 'Account updated successfully')
        setSuccessAlert({ isOpen: true, message: successMessage })
      } else {
        // Create mode - call addNewAccount
        console.log('[AccountModal] Calling addNewAccount')
        const createPayload = {
          org_id: orgId,
          business_unit_id: businessUnitId,
          account_type: type,
          sub_account_type: subType as 'Group' | 'Sub Group' | 'Account',
          account_number: Number(number),
          name_en: name.trim(),
          name_ar: nameAr.trim() || undefined,
          description: description.trim() || undefined,
          parent_id: parentIdForSave,
          is_active: true,
        }
        console.log('[AccountModal] Create payload:', JSON.stringify(createPayload))
        result = await addNewAccount(createPayload)
        console.log('[AccountModal] Account created successfully:', result)
        onAccountCreated?.({
          businessUnitId,
          type,
          parentAccountId: parentIdForSave ?? undefined,
        })
        const successMessage = getResource('toastAccountCreatedSuccess', 'Account created successfully')
        setSuccessAlert({ isOpen: true, message: successMessage })
      }
      
      // Refresh the accounts list
      const { fetchAccounts } = useChartOfAccountsStore.getState()
      await fetchAccounts(businessUnitId)
      
      // Store the save data to be called after user clicks OK on success alert
      const savePayload = {
        id: result?.data?.id ?? result?.id ?? result?.data?.account_id ?? result?.account_id ?? initial?.id,
        businessUnitId,
        businessUnitName: bu?.name ?? '',
        type,
        subType,
        parentAccountId: parentAccountId || undefined,
        number: Number(number),
        name: name.trim(),
        nameAr: nameAr.trim() || undefined,
        description: description.trim() || undefined
      }
      setPendingSaveData(savePayload)
      
      setIsSaving(false)
    } catch (error: any) {
      let msg = error instanceof Error ? error.message : getResource('messageFailedSaveAccount', 'Failed to save account')
      console.error('[AccountModal] Error saving account:', error)
      console.error('[AccountModal] Error message:', msg)
      
      // Initialize field errors object
      const translatedFieldErrors: Record<string, string> = {}
      let hasFieldErrors = false
      
      // Try to parse error message if it's a JSON string
      let errorData: any = null
      try {
        // Check if message is a JSON string
        if (typeof msg === 'string' && msg.startsWith('{')) {
          errorData = JSON.parse(msg)
          console.log('[AccountModal] Parsed error data:', errorData)
        }
      } catch (parseErr) {
        console.log('[AccountModal] Error message is not JSON, treating as plain text')
      }
      
      // Use parsed error data if available, otherwise use error object properties
      const sourceData = errorData || error
      
      // Check if error response contains field-level validation errors
      if (sourceData.fieldErrors && typeof sourceData.fieldErrors === 'object' && Object.keys(sourceData.fieldErrors).length > 0) {
        // Parse fieldErrors which is an object like { "Code uniqueness violation": "AS1020" }
        for (const [fieldErrorKey, fieldValue] of Object.entries(sourceData.fieldErrors)) {
          // fieldErrorKey is the error message (e.g., "Code uniqueness violation")
          // fieldValue is the value that failed (e.g., "AS1020")
          const errorMsg = `${fieldErrorKey}: ${fieldValue}`
          
          // Try to map the error to a field name or use a generic field
          let fieldName = 'account_number'
          if (fieldErrorKey.toLowerCase().includes('code') || fieldErrorKey.toLowerCase().includes('number')) {
            fieldName = 'account_number'
          } else if (fieldErrorKey.toLowerCase().includes('name')) {
            fieldName = 'name_en'
          }
          
          translatedFieldErrors[fieldName] = errorMsg
          hasFieldErrors = true
        }
      } else if (sourceData.errors && Array.isArray(sourceData.errors) && sourceData.errors.length > 0) {
        // Parse array of errors into field errors
        sourceData.errors.forEach((errStr: string) => {
          const match = errStr.match(/^([^:]+):\s*(.*)$/)
          if (match) {
            const field = match[1]
            const errorMsg = match[2]
            translatedFieldErrors[field] = errorMsg
            hasFieldErrors = true
          } else {
            // If not in expected format, add as generic field
            translatedFieldErrors['general'] = errStr
            hasFieldErrors = true
          }
        })
      }
      
      // If we found field errors, use the main message from error response or a generic message
      /* if (hasFieldErrors) {
        setFieldErrors(translatedFieldErrors)
        setSaveError(getResource('messageFixValidationErrors', 'Please fix the validation errors below'))
      } else {
        // Use message from parsed data if available
        if (errorData && errorData.message) {
          setSaveError(errorData.message)
        } else {
          setSaveError(msg)
        }
      } */
        if (hasFieldErrors) {
          // Check for duplicate account number error
          const accountNumberError = translatedFieldErrors.account_number
        
          if (
            accountNumberError &&
            (
              accountNumberError.toLowerCase().includes('uniqueness') ||
              accountNumberError.toLowerCase().includes('already exists')
            )
          ) {
            // Show popup alert instead of inline modal error
            setErrorAlert({
              isOpen: true,
              message: 'Account Code already exists'
            })
        
            // Optional: highlight field only
            setFieldErrors({
              account_number: accountNumberError
            })
          } else {
            // Normal validation errors
            setFieldErrors(translatedFieldErrors)
        
            setSaveError(
              getResource(
                'messageFixValidationErrors',
                'Please fix the validation errors below'
              )
            )
          }
        } else {
          setErrorAlert({
            isOpen: true,
            message:
              errorData?.message ||
              msg ||
              'Failed to save account'
          })
        }
    } finally {
      setIsSaving(false)
    }
  }

  if (!open) return null

  return (
    <>
      {createPortal(
        <div role="dialog" aria-modal="true" className="finance-theme-portal fixed inset-0 z-50 flex items-center justify-center bg-[var(--aq-color-overlay)] p-4 backdrop-blur-[2px] font-[var(--aq-font-sans)] text-[var(--aq-color-text)]">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div className="aq-surface relative z-10 flex max-h-[calc(100vh-2rem)] w-full max-w-2xl flex-col overflow-hidden !rounded-[var(--aq-radius-dialog)] !shadow-[var(--aq-shadow-popover)]">
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-[var(--aq-color-border)] px-5 py-4">
          <div className="min-w-0">
            <div className="aq-heading !m-0 !text-[18px] !leading-[27px]">{isEditMode ? getResource('modalTitleEditAccount', 'Edit Account') : getResource('modalTitleNewAccount', 'New Account')}</div>
            <div className="aq-muted mt-1 text-xs">{getResource('modalSectionText', 'Create or update a Chart of Account entry')}</div>
          </div>
          <button type="button" onClick={onClose} className="aq-button--quiet grid h-8 w-8 shrink-0 place-items-center border-0 bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-focus)]" aria-label={getResource('buttonClose', 'Close')}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="flex-none space-y-3 overflow-y-auto p-5 max-h-[calc(100vh-11rem)]">
          {/*{saveError && Object.keys(fieldErrors).length > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-md p-4">
              <p className="text-sm font-semibold text-red-800 mb-2">{getResource('messageFixValidationErrorsHeader', '❌ Please fix the validation errors below:')}</p>
              <ul className="space-y-2">
                {Object.entries(fieldErrors).map(([field, error]) => (
                  <li key={field} className="text-sm text-red-700">
                    <strong>{formatFieldName(field)}:</strong> {error}
                  </li>
                ))}
              </ul>
            </div>
          )}*/}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label className={ACCOUNT_LABEL_CLASS}>{getResource('formLabelBusinessUnit', 'Business Unit')}</label>
              <select value={businessUnitId} onChange={(e) => {
                clearParentSelection()
                setBusinessUnitId(e.target.value)
                setFieldErrors(prev => ({ ...prev, business_unit_id: '' }))
              }} className={`${ACCOUNT_SELECT_CLASS} ${fieldErrors.business_unit_id ? '!border-[var(--aq-color-danger)] !bg-[var(--aq-color-danger-soft)]' : ''}`} disabled={loading || loadingScopedBusinessUnits || isEditMode || openedFromTree || viewerScopeType === 'organization' || viewerScopeType === 'branch'}>
                <option value="">{getResource('placeholderBusinessUnit', '-- select business unit --')}</option>
                {businessUnitsForDropdown.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} 
                  </option>
                ))}
              </select>
              {fieldErrors.business_unit_id && (
                <p className="text-xs text-red-600 mt-1">{fieldErrors.business_unit_id}</p>
              )}
            </div>

            <div>
              <label className={ACCOUNT_LABEL_CLASS}>{getResource('formLabelAccountType', 'Account Type')}</label>
              <select value={type} onChange={(e) => {
                const nextType = e.target.value as AccountType
                clearParentSelection()
                setType(nextType)
                setNumber((currentNumber) => {
                  if (typeof currentNumber !== 'number') return ''
                  const nextRange = resolveRange(nextType)
                  if (!nextRange) return currentNumber
                  return currentNumber >= nextRange.start && currentNumber <= nextRange.end ? currentNumber : ''
                })
                setFieldErrors(prev => ({ ...prev, account_type: '' }))
              }} className={`${ACCOUNT_SELECT_CLASS} ${fieldErrors.account_type ? '!border-[var(--aq-color-danger)] !bg-[var(--aq-color-danger-soft)]' : ''}`} disabled={loading || openedFromTree || initial?.isClonedFromTemplate === true}>
                {accountTypes.length > 0 ? (
                  accountTypes.map((at) => (
                    <option key={at.id} value={at.id}>
                      {at.name} ({at.prefix})
                    </option>
                  ))
                ) : (
                  <>
                    <option value="Assets">Assets (AS)</option>
                    <option value="Liabilities">Liabilities (LB)</option>
                    <option value="Equity">Equity (EQ)</option>
                    <option value="Income">Income (IN)</option>
                    <option value="Expenses">Expenses (EX)</option>
                    <option value="Other Accounts">Other Accounts (OA)</option>
                  </>
                )}
              </select>
              {fieldErrors.account_type && (
                <p className="text-xs text-red-600 mt-1">{fieldErrors.account_type}</p>
              )}
            </div>

            <div>
              <label className={ACCOUNT_LABEL_CLASS}>{getResource('formLabelSubAccountType', 'Sub Account Type')}</label>
              <select value={subType} onChange={(e) => {
                clearParentSelection()
                setSubType(e.target.value)
                setFieldErrors(prev => ({ ...prev, sub_account_type: '' }))
              }} className={`${ACCOUNT_SELECT_CLASS} ${fieldErrors.sub_account_type ? '!border-[var(--aq-color-danger)] !bg-[var(--aq-color-danger-soft)]' : ''}`} disabled={loading || openedFromTree || initial?.isClonedFromTemplate === true}>
                <option value="">{getResource('placeholderSubAccountType', '-- select sub account type --')}</option>
                {subAccountTypes.length > 0 ? (
                  subAccountTypes.map((sat) => (
                    <option key={sat.id} value={sat.id}>
                      {sat.name}
                    </option>
                  ))
                ) : (
                  <>
                    <option value="Group">Group</option>
                    <option value="Sub Group">Sub Group</option>
                    <option value="Account">Account</option>
                  </>
                )}
              </select>
              {fieldErrors.sub_account_type && (
                <p className="text-xs text-red-600 mt-1">{fieldErrors.sub_account_type}</p>
              )}
            </div>

            {(subType === 'Sub Group' || subType === 'Account') && (
              <div>
                <label className={ACCOUNT_LABEL_CLASS}>
                  {getResource('formLabelParentAccount', 'Parent Account (optional)').replace(/\s*\(optional\)\s*$/i, '')}
                  <span aria-hidden="true" className="text-red-600"> *</span>
                  <span className="sr-only">{getResource('formRequired', 'required')}</span>
                </label>
                <select value={parentAccountId} onChange={(e) => {
                  setParentAccountId(e.target.value)
                  setFieldErrors(prev => ({ ...prev, parent_id: '' }))
                }} required disabled={parentAccountsLoading || !!parentAccountsError || openedFromTree || initial?.isClonedFromTemplate === true} className={`${ACCOUNT_SELECT_CLASS} ${fieldErrors.parent_id ? '!border-[var(--aq-color-danger)] !bg-[var(--aq-color-danger-soft)]' : ''}`}>
                  <option value="">
                    {parentAccountsLoading ? getResource('formPlaceholderLoading', '-- loading parent accounts --') : getResource('placeholderSelectParentAccount', '-- select parent account --')}
                  </option>
                  {apiParentAccounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.code} - {account.name_en}
                    </option>
                  ))}
                </select>
                {parentAccountsError && (
                  <p role="alert" className="mt-1 text-xs text-red-600">{parentAccountsError}</p>
                )}
                {!parentAccountsLoading && !parentAccountsError && organizationId && businessUnitId && apiParentAccounts.length === 0 && (
                  <p className="mt-1 text-xs text-[var(--aq-color-muted)]">
                    {getResource('messageNoParentAccountsAvailable', 'No eligible parent accounts are available for the selected filters.')}
                  </p>
                )}
                {fieldErrors.parent_id && (
                  <p className="text-xs text-red-600 mt-1">{fieldErrors.parent_id}</p>
                )}
              </div>
            )}

            <div>
              <label className={ACCOUNT_LABEL_CLASS}>{getResource('formLabelAccountNumber', 'Account Number')} ({range?.prefix ?? '—'} {range?.start ?? ''}-{range?.end ?? ''})</label>
              <input
                value={number === '' ? '' : String(number)}
                onChange={(e) => {
                  setNumber(e.target.value === '' ? '' : Number(e.target.value))
                  setFieldErrors(prev => ({ ...prev, account_number: '' }))
                }}
                type="number"
                disabled={initial?.isClonedFromTemplate === true}
                className={`${ACCOUNT_FIELD_CLASS} ${fieldErrors.account_number ? '!border-[var(--aq-color-danger)] !bg-[var(--aq-color-danger-soft)]' : ''}`}
                min={range?.start}
                max={range?.end}
              />
              {fieldErrors.account_number && (
                <p className="text-xs text-red-600 mt-1">{fieldErrors.account_number}</p>
              )}
              {/* Display last existing account number for reference */}
              {lastAccountNumber && !lastAccountLoading && (
                <div className="mt-2 p-2 bg-slate-50 rounded border border-slate-200">
                  <p className="text-xs text-slate-600 font-medium">
                    {getResource(
                      subType === 'Group' ? 'labelLastExistingGroup' :
                      subType === 'Sub Group' ? 'labelLastExistingSubGroup' :
                      'labelLastExistingAccount',
                      subType === 'Group' ? 'Last Existing Group:' :
                      subType === 'Sub Group' ? 'Last Existing Sub Group:' :
                      'Last Existing Account:'
                    )}
                  </p>
                  <p className="text-xs text-slate-700 mt-1">
                    <span className="font-mono font-bold text-sky-600">{lastAccountNumber.code || lastAccountNumber.account_number || 'N/A'}</span>
                    {lastAccountNumber.name_en && (
                      <>
                        <span className="mx-1">-</span>
                        <span>{lastAccountNumber.name_en}</span>
                      </>
                    )}
                  </p>
                </div>
              )}
              {lastAccountLoading && (
                <div className="mt-2 p-2 bg-slate-50 rounded border border-slate-200">
                  <p className="text-xs text-slate-500">{getResource('labelLoadingLastAccount', 'Loading reference...')}</p>
                </div>
              )}
            </div>

            <div>
              <label className={ACCOUNT_LABEL_CLASS}>{getResource('formLabelAccountName', 'Account Name')}</label>
              <input value={name} onChange={(e) => {
                setName(e.target.value)
                setFieldErrors(prev => ({ ...prev, name_en: '' }))
              }} className={`${ACCOUNT_FIELD_CLASS} ${fieldErrors.name_en ? '!border-[var(--aq-color-danger)] !bg-[var(--aq-color-danger-soft)]' : ''}`} />
              {fieldErrors.name_en && (
                <p className="text-xs text-red-600 mt-1">{fieldErrors.name_en}</p>
              )}
            </div>

            <div className="md:col-span-2">
              <label className={ACCOUNT_LABEL_CLASS}>{getResource('formLabelDescription', 'Description')}</label>
              <textarea value={description} onChange={(e) => {
                setDescription(e.target.value)
                setFieldErrors(prev => ({ ...prev, description: '' }))
              }} rows={4} className={`${ACCOUNT_TEXTAREA_CLASS} ${fieldErrors.description ? '!border-[var(--aq-color-danger)] !bg-[var(--aq-color-danger-soft)]' : ''}`} placeholder={getResource('placeholderAccountDescription', 'Enter account description or notes...')} />
              {fieldErrors.description && (
                <p className="text-xs text-red-600 mt-1">{fieldErrors.description}</p>
              )}
            </div>
          </div>
        </div>

        {saveError && Object.keys(fieldErrors).length === 0 && (
          <div className={SI_ERROR_BANNER + ' mb-3'}>
            {getCleanErrorMessage(saveError)}
          </div>
        )}

        <div className="flex shrink-0 justify-end gap-2 border-t border-[var(--aq-color-border)] bg-[var(--aq-color-surface-subtle)] px-5 py-4">
          <button type="button" onClick={onClose} disabled={isSaving} className="aq-button aq-button--secondary h-[38px] !min-h-[38px] !px-[13px] !text-xs !font-medium !leading-[18px] disabled:opacity-50">{getResource('buttonCancel', 'Cancel')}</button>
          <button type="button" onClick={handleSave} disabled={isSaving || loading} className="aq-button aq-button--success h-[38px] !min-h-[38px] !px-[13px] !text-xs !font-medium !leading-[18px] disabled:opacity-50">
            {isSaving ? getResource('buttonSaving', 'Saving...') : getResource('buttonSave', 'Save')}
          </button>
        </div>
        </div>,
        </div>,
        document.body,
      )}

      {/* Validation Error Alert */}
      <AlertDialog open={validationAlert.isOpen}>
          <AlertDialogContent className="aq-surface !top-[5%] !translate-y-0">
          <AlertDialogHeader>
            <AlertDialogDescription className="text-slate-600">
              {validationAlert.message}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setValidationAlert({ isOpen: false, message: '' })} className="aq-button aq-button--primary">
              {getResource('buttonOK', 'OK')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Success Message Alert */}
      <AlertDialog open={successAlert.isOpen}>
        <AlertDialogContent className="aq-surface !top-[5%] !translate-y-0">
          <AlertDialogHeader>
            <AlertDialogDescription className="text-slate-600">
              {successAlert.message}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => {
              setSuccessAlert({ isOpen: false, message: '' })
              // Call onSave with the pending data before closing
              if (pendingSaveData) {
                onSave(pendingSaveData)
                setPendingSaveData(null)
              }
              onClose()
            }} className="aq-button aq-button--primary">
              {getResource('buttonOK', 'OK')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Error Message Alert */}
      <AlertDialog open={errorAlert.isOpen}>
        <AlertDialogContent className="aq-surface !top-[5%] !translate-y-0">
          <AlertDialogHeader>
            <AlertDialogDescription className="text-slate-600">
              {errorAlert.message}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setErrorAlert({ isOpen: false, message: '' })} className="aq-button aq-button--primary">
              {getResource('buttonOK', 'OK')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

export default AccountModal