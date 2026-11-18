/**
 * File: src/components/Finance/AccountsMappingPage.tsx
 * Purpose: Accounts Mapping screen allowing users to map accounts between business units
 * Features: Business Unit selector dropdown, inline editable table, save per row
 */

import React, { useState, useEffect } from 'react'
import { Search, Loader, Save, Pencil } from 'lucide-react'
import Select from 'react-select'
import { useAuth } from '../../context/AuthContext'
import { toast } from 'sonner'
import { getAccountsMappingGrid, getAvailableAccounts, saveAccountMapping } from '../../services/api/accountsMappingApi'
import { getResourcesAsArray, getDefaultResources } from '../../services/orgSettingsApi'
import { loadBusinessUnitsForUser } from '../../services/userScopedUnitsLoader'
import type { BusinessUnitData } from '../../services/businessUnitsApi'
import { AqPagination } from '../ui/AqPagination'

/**
 * AccountMapping interface - represents one debit or credit leg of a Finance mapping
 */
interface AccountMapping {
  account_mapping_id: string
  account_type: string
  account_code: string
  account_name: string
  account_id: string | null
}

/**
 * AvailableAccount interface - for account dropdown
 */
interface AvailableAccount {
  id: string
  code: string
  name: string
  type: string
}

/**
 * AccountsMappingPage - Main component for managing account mappings with business unit dropdown
 */
export default function AccountsMappingPage() {
  const { language, organization, user } = useAuth()
  const scopeType = user?.scope_type || 'organization'
  
  // State management
  const [selectedBusinessUnitId, setSelectedBusinessUnitId] = useState<string>('')
  const [businessUnits, setBusinessUnits] = useState<BusinessUnitData[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 10
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [loadingBusinessUnits, setLoadingBusinessUnits] = useState(true)
  const [accountMappings, setAccountMappings] = useState<AccountMapping[]>([])
  const [availableAccounts, setAvailableAccounts] = useState<AvailableAccount[]>([])
  const [editingRow, setEditingRow] = useState<Record<string, any>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [resources, setResources] = useState<any[]>([])

  /**
   * Get resource value by key (with fallback to English text)
   */
  const getResource = (key: string, fallback: string = ''): string => {
    const resource = resources.find(r => r.resource_key === key)
    return resource?.resource_value || fallback
  }

  /**
   * Load resources from database for Accounts Mapping screen
   */
  async function loadResources() {
    try {
      const lang = language || 'en'
      const menuId = 302 // Accounts Mapping menu ID
      const orgId = organization?.id?.toString()
      
      if (!orgId) {
        console.warn('[AccountsMappingPage] No organization ID, loading defaults...')
        const defaultResources = await getDefaultResources(lang, menuId)
        setResources(defaultResources)
        return
      }

      // Load org-specific resources first
      const orgResources = await getResourcesAsArray(orgId, lang, menuId)
      
      if (orgResources.length > 0) {
        setResources(orgResources)
        console.log('[AccountsMappingPage] Loaded', orgResources.length, 'org-specific resources')
      } else {
        // Fallback to defaults
        const defaultResources = await getDefaultResources(lang, menuId)
        setResources(defaultResources)
        console.log('[AccountsMappingPage] Loaded', defaultResources.length, 'default resources')
      }
    } catch (err) {
      console.error('[AccountsMappingPage] Failed to load resources:', err)
      setResources([])
    }
  }

  /**
   * Load resources when component mounts or language changes
   */
  useEffect(() => {
    loadResources()
  }, [language, organization?.id])

  /**
   * Load business units using shared user-scoped loader (same as EInvoiceDetails.tsx).
   */
  useEffect(() => {
    const loadBusinessUnits = async () => {
      try {
        setLoadingBusinessUnits(true)
        const buData = await loadBusinessUnitsForUser()
        setBusinessUnits(Array.isArray(buData) ? buData : [])
        if (scopeType === 'organization' || scopeType === 'branch') {
          // Scoped users are fixed to the first allowed BU returned by loader.
          setSelectedBusinessUnitId(buData[0]?.id ? String(buData[0].id) : '')
        } else {
          setSelectedBusinessUnitId((prev) =>
            buData.some((bu) => String(bu.id) === prev)
              ? prev
              : (buData[0]?.id ? String(buData[0].id) : '')
          )
        }
      } catch (error) {
        console.error('[AccountsMappingPage] Failed to load business units:', error)
        toast.error(getResource('failedLoadBusinessUnits', 'Failed to load business units'))
        setBusinessUnits([])
      } finally {
        setLoadingBusinessUnits(false)
      }
    }
    loadBusinessUnits()
  }, [scopeType])

  /**
   * Load active posting accounts for the authenticated organization
   */
  useEffect(() => {
    let active = true
    const loadAccounts = async () => {
      if (!selectedBusinessUnitId) {
        setAvailableAccounts([])
        return
      }

      try {
        const data = await getAvailableAccounts(selectedBusinessUnitId)
        if (active) setAvailableAccounts(data)
      } catch (error) {
        console.error('Failed to load available accounts:', error)
        if (active) {
          toast.error(getResource('failedLoadAccounts', 'Failed to load available accounts'))
          setAvailableAccounts([])
        }
      }
    }
    setAvailableAccounts([])
    void loadAccounts()
    return () => {
      active = false
    }
  }, [selectedBusinessUnitId])

  /**
   * Load account mappings when business unit is selected
   */
  useEffect(() => {
    let active = true
    if (!selectedBusinessUnitId) {
      setAccountMappings([])
      setEditingRow({})
      setLoading(false)
      return
    }

    const loadMappings = async () => {
      setLoading(true)
      setAccountMappings([])
      setEditingRow({})
      try {
        // Fetch data using fn_get_accounts_mapping_grid function
        const data = await getAccountsMappingGrid(selectedBusinessUnitId)
        if (active) setAccountMappings(data)
      } catch (error) {
        console.error('Failed to load account mappings:', error)
        if (active) {
          const fallback = getResource('failedLoadMappings', 'Failed to load account mappings')
          toast.error(error instanceof Error ? `${fallback}: ${error.message}` : fallback)
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadMappings()
    return () => {
      active = false
    }
  }, [selectedBusinessUnitId])

  /**
   * Handle account selection in dropdown
   */
  const handleAccountChange = (rowId: string, accountId: string) => {
    const selectedAccount = availableAccounts.find(acc => acc.id === accountId)
    if (selectedAccount) {
      setEditingRow({
        ...editingRow,
        [rowId]: {
          ...editingRow[rowId],
          account_id: selectedAccount.id || '',
          account_code: selectedAccount.code || '',
          account_name: selectedAccount.name || ''
          // Keep the original account_type - don't change it
        }
      })
    }
  }

  /**
   * Handle Save All button - Save all edited rows at once
   */
  const handleSaveAll = async () => {
    if (!selectedBusinessUnitId) {
      toast.error(getResource('selectBusinessUnitError', 'Please select a business unit'))
      return
    }

    const editedRowKeys = Object.keys(editingRow)
    if (editedRowKeys.length === 0) {
      toast.info(getResource('noChangesToSave', 'No changes to save'))
      return
    }

    setSaving(true)
    let successCount = 0
    let failCount = 0

    try {
      // Save each edited row
      for (const rowKey of editedRowKeys) {
        try {
          const rowData = editingRow[rowKey]
          const originalMapping = accountMappings.find(m => m.account_mapping_id.toString() === rowKey)
          
          if (originalMapping?.account_mapping_id && rowData.account_id) {
            console.log(`[Component] Saving mapping ${originalMapping.account_mapping_id} with account ${rowData.account_id}`)
            
            await saveAccountMapping({
              businessUnitId: selectedBusinessUnitId,
              accountMappingId: originalMapping.account_mapping_id,
              accountId: rowData.account_id
            })
            
            successCount++
          } else {
            console.warn(`[Component] Skipping row - missing mapping ID or account ID`, { originalMapping, rowData })
            failCount++
          }
        } catch (error) {
          console.error(`Error saving row ${rowKey}:`, error)
          failCount++
        }
      }

      if (failCount === 0) {
        const successMessage = getResource('saveSuccessMessage', `All ${successCount} account mapping(s) saved successfully`)
        toast.success(successMessage.replace('${successCount}', successCount.toString()))
        setEditingRow({})
        
        // Refresh the mappings
        const updatedMappings = await getAccountsMappingGrid(selectedBusinessUnitId)
        setAccountMappings(updatedMappings)
      } else {
        const failMessage = getResource('savePartialFailMessage', `Saved ${successCount} row(s), failed to save ${failCount} row(s)`)
        toast.error(failMessage.replace('${successCount}', successCount.toString()).replace('${failCount}', failCount.toString()))
      }
    } catch (error) {
      console.error('Error saving all mappings:', error)
      toast.error(getResource('failedSaveMappings', 'Failed to save account mappings'))
    } finally {
      setSaving(false)
    }
  }

  /**
   * Get selected business unit name
   */
  const getSelectedBUName = () => {
    if (!selectedBusinessUnitId) return null
    const bu = businessUnits?.find(b => String(b.id) === selectedBusinessUnitId)
    return bu ? `${bu.name} (${bu.code})` : null
  }

  /**
   * Filter mappings based on search term
   */
  const filteredMappings = accountMappings.filter(mapping =>
    (mapping.account_code || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (mapping.account_name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (mapping.account_type || '').toLowerCase().includes(searchTerm.toLowerCase())
  )
  const safeCurrentPage = Math.min(currentPage, Math.max(1, Math.ceil(filteredMappings.length / itemsPerPage)))
  const paginatedMappings = filteredMappings.slice(
    (safeCurrentPage - 1) * itemsPerPage,
    safeCurrentPage * itemsPerPage
  )

  return (
    <div className="w-full min-w-0 space-y-4 p-4 font-[var(--aq-font-sans)] text-[var(--aq-color-text)]" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <div className="mb-[7px]">
        <div>
          <h1 className="aq-heading !text-2xl">{getResource('accountsMappingPageTitle', 'Accounts Mapping')}</h1>
          <p className="aq-muted mt-[5px] text-xs leading-[18px]">{getResource('accountsMappingPageDescription', 'Map GL accounts between business units')}</p>
        </div>
      </div>

      <div className="aq-surface flex min-w-0 flex-col gap-4 p-4">
          <div className="rounded-[var(--aq-radius-control)] border border-[var(--aq-color-border)] bg-[var(--aq-color-surface-subtle)] p-4">
            <label className="aq-muted mb-3 block text-xs font-medium">
              {getResource('selectBusinessUnitLabel', 'Select Business Unit')}
            </label>
            <select
              value={selectedBusinessUnitId}
              onChange={(e) => {
                setSelectedBusinessUnitId(e.target.value)
                setCurrentPage(1)
              }}
              disabled={loadingBusinessUnits || scopeType === 'organization' || scopeType === 'branch'}
              className="aq-input h-[38px] !min-h-[38px] w-full !px-[10px] !py-[8px] !text-[13px] !leading-[19.5px] disabled:cursor-not-allowed disabled:bg-[var(--aq-color-surface-subtle)]"
            >
              <option value="">{getResource('selectBusinessUnitPlaceholder', '-- Select a Business Unit --')}</option>
              {businessUnits && businessUnits.length > 0 ? (
                businessUnits.map((bu: any) => (
                  <option key={bu.id} value={bu.id}>
                    {bu.name} ({bu.code})
                  </option>
                ))
              ) : (
                <option disabled>{getResource('noBusinessUnitsAvailable', 'No business units available')}</option>
              )}
            </select>
            {selectedBusinessUnitId && (
              <p className="aq-text-primary mt-3 text-xs font-medium">
                {getResource('selectedBUConfirmation', '✓ Selected: ')} {getSelectedBUName()}
              </p>
            )}
          </div>

          <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
            <div className="flex h-[38px] min-w-[220px] flex-1 items-center gap-2 rounded-[var(--aq-radius-control)] border border-[var(--aq-color-control-border)] bg-[var(--aq-color-surface)] px-[10px] transition-colors hover:border-[var(--aq-color-primary)] focus-within:outline focus-within:outline-2 focus-within:outline-[var(--aq-color-focus)] focus-within:outline-offset-2">
              <Search size={15} strokeWidth={1.65} className="shrink-0 text-[var(--aq-color-muted)]" aria-hidden="true" />
              <input
                type="search"
                placeholder={getResource('searchPlaceHolder', 'Search by account code or name...')}
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value)
                  setCurrentPage(1)
                }}
                aria-label={getResource('searchPlaceHolder', 'Search account mappings')}
                className="aq-input h-full !min-h-0 min-w-0 flex-1 !border-0 !bg-transparent !px-0 !py-0 !text-xs !text-[var(--aq-color-text)] placeholder:!text-[var(--aq-color-muted)] focus:!outline-none focus-visible:!outline-none"
              />
            </div>
              <button
                type="button"
                onClick={handleSaveAll}
                disabled={saving || Object.keys(editingRow).length === 0}
                className="aq-button aq-button--success inline-flex h-[38px] !min-h-[38px] shrink-0 items-center justify-center gap-[7px] !px-[13px] !text-xs !font-medium !leading-[18px] transition-colors whitespace-nowrap disabled:cursor-not-allowed"
              >
                <Save size={15} aria-hidden="true" />
                {getResource('saveButton', 'Save')}
              </button>
        </div>
        {loading && (
            <div className="flex items-center justify-center py-12 text-sm text-[var(--aq-color-muted)]">
              <Loader className="h-6 w-6 animate-spin text-[var(--aq-color-primary)]" />
              <span className="ms-3">{getResource('loadingMappings', 'Loading mappings...')}</span>
            </div>
          )}

        {!loading && (
          <div className="min-w-0 overflow-x-auto rounded-[var(--aq-radius-control)] border border-[var(--aq-color-border)] bg-[var(--aq-color-surface)]">
            <table className="aq-table w-full min-w-[600px] border-collapse !text-xs">
              <thead className="sticky top-0 z-10">
                <tr>
                  <th className="h-9 px-[17px] py-[9px] text-left text-[11px] font-normal leading-[16.5px]">{getResource('accountTypeHeader', 'Account Type')}</th>
                  <th className="h-9 px-[17px] py-[9px] text-left text-[11px] font-normal leading-[16.5px]">{getResource('accountHeader', 'Account')}</th>
                  <th className="h-9 px-[17px] py-[9px] text-left text-[11px] font-normal leading-[16.5px]">{getResource('accountNameHeader', 'Account Name')}</th>
                  {/* <th className="px-4 py-3 text-center font-semibold text-gray-900">Action</th> */}
                </tr>
              </thead>
              <tbody>
                      {paginatedMappings.length > 0 ? (
                        paginatedMappings.map((mapping) => {
                          // Use account_mapping_id as unique key
                          const rowKey = mapping.account_mapping_id.toString()
                          const rowData = editingRow[rowKey]
                          const isEditing = !!rowData
                          const currentAccountCode = isEditing ? rowData.account_code : (mapping.account_code || '')
                          const currentAccountType = isEditing ? rowData.account_type : (mapping.account_type || '')
                          const currentMappedAccountOption = mapping.account_id &&
                            !availableAccounts.some((account) => account.id === mapping.account_id)
                            ? {
                                id: mapping.account_id,
                                code: mapping.account_code || '',
                                name: mapping.account_name || '',
                                type: '',
                                value: mapping.account_id,
                                label: `${mapping.account_code} - ${mapping.account_name}`,
                                isDisabled: true,
                              }
                            : null
                          const currentAccountName = isEditing ? rowData.account_name : (mapping.account_name || '')
                          
                          return (
                            <tr key={rowKey} className={isEditing ? '[&>td]:bg-[var(--aq-color-primary-soft)]' : ''}>
                              <td className="px-[17px] py-2 !text-xs">{currentAccountType || '—'}</td>
                              <td className="aq-code px-[17px] py-2 !text-xs font-semibold">
                                {isEditing ? (
                                  <Select
                                    options={availableAccounts
                                      .map((acc) => ({
                                        value: acc.id,
                                        label: `${acc.code} - ${acc.name}`,
                                        ...acc,
                                      }))
                                      .concat(currentMappedAccountOption ? [currentMappedAccountOption] : [])}
                                    placeholder={getResource('selectAccountPlaceholder', '-- Select Account --')}
                                    isClearable
                                    isSearchable
                                    onChange={(option) => {
                                      if (option) {
                                        handleAccountChange(rowKey, option.value)
                                      } else {
                                        // Clear the selection when X is clicked
                                        setEditingRow({
                                          ...editingRow,
                                          [rowKey]: {
                                            ...editingRow[rowKey],
                                            account_id: '',
                                            account_code: '',
                                            account_name: ''
                                          }
                                        })
                                      }
                                    }}
                                    value={
                                      rowData.account_id
                                        ? availableAccounts
                                            .filter(acc => acc.id === rowData.account_id)
                                            .map(acc => ({
                                              value: acc.id,
                                              label: `${acc.code} - ${acc.name}`
                                            }))[0] ?? currentMappedAccountOption
                                        : null
                                    }
                                    styles={{
                                      control: (base, state) => ({
                                        ...base,
                                        minHeight: '32px',
                                        fontSize: '0.75rem',
                                        borderColor: state.isFocused ? 'var(--aq-color-focus)' : 'var(--aq-color-control-border)',
                                        boxShadow: state.isFocused ? '0 0 0 2px var(--aq-color-focus)' : 'none',
                                        backgroundColor: 'var(--aq-color-surface)',
                                      })
                                    }}
                                  />
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingRow({
                                        ...editingRow,
                                        [rowKey]: {
                                          account_id: mapping.account_id || '',
                                          account_code: mapping.account_code || '',
                                          account_type: mapping.account_type || '',
                                          account_name: mapping.account_name || ''
                                        }
                                      })
                                    }}
                                    className="aq-button--quiet inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-left font-medium hover:underline"
                                  >
                                    <Pencil size={12} aria-hidden="true" />
                                    {currentAccountCode || '—'}
                                  </button>
                                )}
                              </td>
                              <td className="px-[17px] py-2 !text-xs">{currentAccountName || '—'}</td>
                              {/* <td className="px-4 py-3 flex items-center justify-center">
                                <span className="text-gray-500 text-xs">-</span>
                              </td> */}
                            </tr>
                          )
                        })
                      ) : (
                        <tr>
                          <td colSpan={3} className="px-[17px] py-12 text-center text-xs text-[var(--aq-color-muted)]">
                            {getResource('noAccountMappingsFound', 'No account mappings found for this business unit.')}
                          </td>
                        </tr>
                      )}
              </tbody>
            </table>
          </div>
        )}
        {!loading && filteredMappings.length > 0 && (
          <AqPagination
            currentPage={safeCurrentPage}
            pageSize={itemsPerPage}
            totalItems={filteredMappings.length}
            onPageChange={setCurrentPage}
            onInvalidPage={(message) => toast.error(message)}
            labels={{
              showing: getResource('pagination.showing', 'Showing'),
              of: getResource('pagination.of', 'of'),
              itemLabel: getResource('pagination.accountMappings', 'Account mappings'),
              previous: getResource('pagination.previous', 'Previous'),
              next: getResource('pagination.next', 'Next'),
              page: getResource('pagination.page', 'Page'),
              goToPage: getResource('pagination.goToPage', 'Go to page'),
              goToPagePlaceholder: 'Go to page.',
              go: getResource('pagination.go', 'Go'),
              invalidPage: (totalPages) =>
                getResource('pagination.invalidPage', `Please enter a page between 1 and ${totalPages}`),
            }}
          />
        )}
      </div>
    </div>
  )
}
