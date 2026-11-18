/**
 * File: src/components/FinanceSettings/FinanceSettingsPage.tsx
 * Purpose: Finance Settings page focusing on Fiscal Years & Periods.
 *
 * Updated: Shows fiscal years in a responsive grid card view and allows associating a Fiscal Year with a Business Unit.
 *          Now wired to src/services/financeSettingsApi to fetch and persist finance settings (fiscal years).
 */

import React, { useEffect, useState, useMemo } from 'react'
import { Plus, Eye, Search, X, Pencil } from 'lucide-react'
import { useFiscalYearsStore, FiscalYear, Period } from '../../stores/fiscalYearsStore'
import FiscalYearModal from './FiscalYearModal'
import PeriodRowReadOnly from './PeriodRowReadOnly'
import { useUserPermissions } from '../../hooks/useUserPermissions'
import { getFinanceSettings, saveFinanceSettings, FinanceSettingsPayload } from '../../services/financeSettingsApi'
import { getResourcesAsArray, getDefaultResources } from '../../services/orgSettingsApi'
import { useAuth } from '../../context/AuthContext'
import { useFiscalYear } from '../../context/FiscalYearContext'
import { formatDateForDisplay } from '../../utils/dateUtils'
import { toast } from 'sonner'
import { loadBusinessUnitsForUser } from '../../services/userScopedUnitsLoader'
import type { BusinessUnitData } from '../../services/businessUnitsApi'
import { AqPagination } from '../ui/AqPagination'

/**
 * FinanceSettingsPage - UI to manage fiscal years and lock/unlock periods.
 */
const FinanceSettingsPage: React.FC = () => {
  // User permissions for Finance Settings screen
  const { canCreate, canEdit } = useUserPermissions('Finance Settings')
  const { language, organization, user } = useAuth()
  const { refreshFiscalYears } = useFiscalYear()
  const scopeType = user?.scope_type || 'organization'
  
  const fiscalYears = useFiscalYearsStore((s) => s.fiscalYears)
  const addFiscalYear = useFiscalYearsStore((s) => s.addFiscalYear)
  const updateFiscalYear = useFiscalYearsStore((s) => s.updateFiscalYear)
  const setFiscalYears = useFiscalYearsStore((s) => s.setFiscalYears)

  const [scopedBusinessUnits, setScopedBusinessUnits] = useState<BusinessUnitData[]>([])

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<FiscalYear | null>(null)
  const [viewing, setViewing] = useState<FiscalYear | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 10
  const [resources, setResources] = useState<any[]>([])
  const [fiscalYearsOrganizationId, setFiscalYearsOrganizationId] = useState<string | null>(null)
  const organizationId = organization?.id?.toString() ?? null
  const organizationFiscalYears = organizationId && fiscalYearsOrganizationId === organizationId ? fiscalYears : []
  /**
   * Get resource value by key (with fallback to English text)
   */
  const getResource = (key: string, fallback: string = ''): string => {
    const resource = resources.find(r => r.resource_key === key)
    return resource?.resource_value || fallback
  }

  /**
   * Load resources from database for Finance Settings screen
   */
  async function loadResources() {
    try {
      const lang = language || 'en'
      const menuId = 3011 // Finance Settings menu ID
      const orgId = organization?.id?.toString()
      
      if (!orgId) {
        console.warn('[FinanceSettingsPage] No organization ID, loading defaults...')
        const defaultResources = await getDefaultResources(lang, menuId)
        setResources(defaultResources)
        return
      }

      // Load org-specific resources first
      const orgResources = await getResourcesAsArray(orgId, lang, menuId)
      
      if (orgResources.length > 0) {
        setResources(orgResources)
        console.log('[FinanceSettingsPage] Loaded', orgResources.length, 'org-specific resources')
      } else {
        // Fallback to defaults
        const defaultResources = await getDefaultResources(lang, menuId)
        setResources(defaultResources)
      }
    } catch (err) {
      console.error('[FinanceSettingsPage] Failed to load resources:', err)
      setResources([])
    }
  }

  useEffect(() => {
    // Load resources from database
    loadResources()
    
    // Debug: Check if org ID is set
    const orgId = typeof window !== 'undefined' ? window.localStorage.getItem('current_org_id') : null
    console.log('[FinanceSettingsPage] Current Org ID from localStorage:', orgId)
  }, [language, organization?.id])

  /**
   * Load business units with shared user-scoped loader (same pattern as EInvoiceDetails.tsx).
   */
  useEffect(() => {
    let active = true
    setScopedBusinessUnits([])
    if (!organization?.id) return () => { active = false }

    const loadScopedBusinessUnits = async () => {
      try {
        const buData = await loadBusinessUnitsForUser()
        if (active) setScopedBusinessUnits(Array.isArray(buData) ? buData : [])
      } catch (err) {
        console.error('[FinanceSettingsPage] Failed loading scoped business units:', err)
        if (active) {
          toast.error('Failed to load business units')
          setScopedBusinessUnits([])
        }
      }
    }
    void loadScopedBusinessUnits()
    return () => { active = false }
  }, [scopeType, organization?.id])

  /**
   * Reload fiscal years whenever the selected organization changes.
   */
  useEffect(() => {
    let active = true
    const orgId = organizationId
    setFiscalYearsOrganizationId(null)
    setFiscalYears([])
    setError(null)
    if (!orgId) {
      setLoading(false)
      return () => { active = false }
    }

    const fetchFiscalYearsFromDB = async () => {
      setLoading(true)
      try {
        console.log('[FinanceSettingsPage] 🔄 Fetching fiscal years from database...')
        const server = await getFinanceSettings(orgId)
        console.log('[FinanceSettingsPage] API Response:', server)
        
        if (!active) return
        
        if (!server) {
          console.warn('[FinanceSettingsPage] ⚠️ API returned null or undefined')
          setError(getResource('failedLoadFiscalYears', 'Failed to fetch Finacal years'))
          setLoading(false)
          return
        }
        
        if (server?.fiscalYears && Array.isArray(server.fiscalYears) && server.fiscalYears.length > 0) {
          console.log('[FinanceSettingsPage] ✓ Received', server.fiscalYears.length, 'fiscal years from database')
          
          // Convert API response to FiscalYear objects with proper typing
          const fiscalYearsToLoad = server.fiscalYears.map((fy: any) => ({
            id: fy.id,
            name: fy.name,
            startDate: fy.startDate,
            endDate: fy.endDate,
            periods: fy.periods ?? [],
            businessUnitId: fy.businessUnitId ?? null,
            businessUnitName: fy.businessUnitName ?? null,
            is_closed: fy.is_closed ?? false,
            createdAt: fy.created_at ?? new Date().toISOString(),
          }))
          
          console.log('[FinanceSettingsPage] 💾 Setting fiscal years in store:', fiscalYearsToLoad.length)
          
          // Replace ALL fiscal years at once (not appending)
          setFiscalYears(fiscalYearsToLoad)
          setFiscalYearsOrganizationId(orgId)
          
          console.log('[FinanceSettingsPage] ✅ Data loaded successfully. Total:', fiscalYearsToLoad.length)
        } else {
          console.warn('[FinanceSettingsPage] ⚠️ No fiscal years in response or empty array')
          // Set empty array to clear any old data
          setFiscalYears([])
          setFiscalYearsOrganizationId(orgId)
        }
      } catch (err) {
        console.error('[FinanceSettingsPage] ❌ Failed to load fiscal years:', err)
        if (active) {
          setError(getResource('failedLoadFiscalYears', 'Failed to load Finacal years from database'))
          toast.error(getResource('failedLoadFiscalYears', 'Failed to load Finacal years from database'))
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void fetchFiscalYearsFromDB()
    return () => { active = false }
  }, [organizationId, setFiscalYears])

  /**
   * Compute filtered fiscal years based on search term
   */
  const filteredFiscalYears = useMemo(() => {
    if (!searchTerm.trim()) {
      return organizationFiscalYears
    }
    
    const term = searchTerm.toLowerCase()
    return organizationFiscalYears.filter((fy) => {
      return (
        fy.name.toLowerCase().includes(term) ||
        (fy.businessUnitName && fy.businessUnitName.toLowerCase().includes(term)) ||
        (fy.is_closed ? 'locked' : 'open').includes(term)
      )
    })
  }, [organizationFiscalYears, searchTerm])

  const safeCurrentPage = Math.min(currentPage, Math.max(1, Math.ceil(filteredFiscalYears.length / itemsPerPage)))
  const paginatedFiscalYears = filteredFiscalYears.slice(
    (safeCurrentPage - 1) * itemsPerPage,
    safeCurrentPage * itemsPerPage
  )

  /**
   * handleCreate - open modal for new fiscal year
   */
  function handleCreate() {
    setEditing(null)
    setModalOpen(true)
  }

  /**
   * handleEdit - open modal with fiscal year
   */
  function handleEdit(fy: FiscalYear) {
    setEditing(fy)
    setViewing(null)
    setModalOpen(true)
  }

  /**
   * handleView - open modal with fiscal year in readonly mode
   */
  function handleView(fy: FiscalYear) {
    setViewing(fy)
    setEditing(null)
    setModalOpen(true)
  }

  /**
   * handleSave - add/update fiscal year based on modal payload
   */
  async function handleSave(payload: any, id?: string) {
    const orgId = organization?.id?.toString()
    if (!orgId || fiscalYearsOrganizationId !== orgId || loading) {
      toast.error(getResource('failedLoadFiscalYears', "Wait for this organization's financial years to load before saving."))
      return
    }

    try {
      if (id) {
        updateFiscalYear(id, {
          name: payload.name,
          startDate: payload.startDate,
          endDate: payload.endDate,
          periods: payload.periods ?? [],
          businessUnitId: payload.businessUnitId ?? null,
          businessUnitName: payload.businessUnitName ?? null,
          is_closed: payload.is_closed ?? false
        })
      } else {
        addFiscalYear({
          name: payload.name,
          startDate: payload.startDate,
          endDate: payload.endDate,
          periods: payload.periods ?? [],
          businessUnitId: payload.businessUnitId ?? null,
          businessUnitName: payload.businessUnitName ?? null,
          is_closed: payload.is_closed ?? false
        })
      }

      // Get the LATEST fiscal years from store after the add/update
      const latestFiscalYears = useFiscalYearsStore.getState().fiscalYears
      console.log('[FinanceSettingsPage.handleSave] Saving fiscal years count:', latestFiscalYears.length)
      console.log('[FinanceSettingsPage.handleSave] Fiscal years:', JSON.stringify(latestFiscalYears, null, 2))
      
      // Persist entire finance settings (fiscal years) to server
      const payloadToSave: FinanceSettingsPayload = { fiscalYears: latestFiscalYears }
      const result = await saveFinanceSettings(payloadToSave, orgId)
      console.log('[FinanceSettingsPage.handleSave] Save result:', result)

      await refreshFiscalYears()
      
      // Refresh data from server to ensure UI is in sync with database
      const refreshedData = await getFinanceSettings(orgId)
      if (refreshedData?.fiscalYears && Array.isArray(refreshedData.fiscalYears)) {
        const updatedFiscalYears = refreshedData.fiscalYears.map((fy: any) => ({
          id: fy.id,
          name: fy.name,
          startDate: fy.startDate,
          endDate: fy.endDate,
          periods: fy.periods ?? [],
          businessUnitId: fy.businessUnitId ?? null,
          businessUnitName: fy.businessUnitName ?? null,
          is_closed: fy.is_closed ?? false,
          createdAt: fy.created_at ?? new Date().toISOString(),
        }))
        setFiscalYears(updatedFiscalYears)
        setFiscalYearsOrganizationId(orgId)
      }
      
      toast.success(getResource('financeSettingsSaved', 'Finance settings saved'))
    } catch (err) {
      console.error('Failed saving finance settings', err)
      toast.error(getResource('failedSaveFiscalYears', 'Failed to save finance settings'))
    } finally {
      setModalOpen(false)
    }
  }

  return (
    <div className="w-full min-w-0 space-y-4 p-4 font-[var(--aq-font-sans)] text-[var(--aq-color-text)]" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <div className="mb-[7px]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="aq-heading !text-2xl">{getResource('financeSettingsPageTitle', 'Finance Settings — Finacal Years')}</h2>
            <p className="aq-muted mt-[5px] text-xs leading-[18px]">{getResource('financeSettingsPageDescription', 'Manage Finacal years and periods. Lock periods to prevent postings.')}</p>
          </div>
          <div className="flex items-center gap-3">
            {canCreate && (
              <button
                type="button"
                onClick={handleCreate}
                disabled={!organizationId || loading}
                className="aq-button aq-button--primary flex h-[38px] min-h-[38px] shrink-0 items-center justify-center gap-[7px] !px-[13px] text-xs leading-[18px]"
              >
                <Plus className="w-4 h-4" /> {getResource('newFiscalYearButton', 'New Finacal Year')}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Error Display */}
      {error && (
        <div className="rounded-[var(--aq-radius-control)] border border-[var(--aq-color-danger-soft)] bg-[var(--aq-color-danger-soft)] p-3 text-sm text-[var(--aq-color-danger)]" role="alert">
          {error}
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="aq-surface p-8 text-center text-sm text-[var(--aq-color-muted)]">
          {getResource('loadingFiscalYears', 'Loading Finacal years from database...')}
        </div>
      )}

      {/* Table View of Fiscal Years */}
      {!loading && (
        <div className="aq-surface flex min-w-0 flex-col gap-4 p-4">
          <div className="flex h-[38px] min-w-0 items-center gap-2 rounded-[var(--aq-radius-control)] border border-[var(--aq-color-control-border)] bg-[var(--aq-color-surface)] px-[10px] transition-colors hover:border-[var(--aq-color-primary)] focus-within:outline focus-within:outline-2 focus-within:outline-[var(--aq-color-focus)] focus-within:outline-offset-2">
            <Search size={15} strokeWidth={1.65} className="shrink-0 text-[var(--aq-color-muted)]" aria-hidden="true" />
            <input
              type="search"
              placeholder={getResource('searchPlaceHolder', 'Search by name, business unit, or status...')}
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value)
                setCurrentPage(1)
              }}
              aria-label={getResource('searchPlaceHolder', 'Search fiscal years')}
              className="aq-input h-full !min-h-0 min-w-0 flex-1 !border-0 !bg-transparent !px-0 !py-0 !text-xs !text-[var(--aq-color-text)] placeholder:!text-[var(--aq-color-muted)] focus:!outline-none focus-visible:!outline-none"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="aq-button--quiet grid h-7 w-7 shrink-0 place-items-center rounded-[var(--aq-radius-control)] border-0 bg-transparent p-0"
                title={getResource('clearSearch', 'Clear search')}
                aria-label={getResource('clearSearch', 'Clear search')}
              >
                <X size={15} aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="min-w-0 overflow-x-auto rounded-[var(--aq-radius-control)] border border-[var(--aq-color-border)] bg-[var(--aq-color-surface)]">
              <table className="aq-table w-full min-w-[760px] border-collapse whitespace-nowrap !text-xs">
                <thead className="sticky top-0 z-10">
                  <tr>
                    <th className="h-9 px-[17px] py-[9px] text-left text-[11px] font-normal leading-[16.5px]">{getResource('sNoHeader', 'S.No')}</th>
                    <th className="h-9 px-[17px] py-[9px] text-left text-[11px] font-normal leading-[16.5px]">{getResource('financeNameHeader', 'Finance Name')}</th>
                    <th className="h-9 px-[17px] py-[9px] text-left text-[11px] font-normal leading-[16.5px]">{getResource('startDateHeader', 'Start Date')}</th>
                    <th className="h-9 px-[17px] py-[9px] text-left text-[11px] font-normal leading-[16.5px]">{getResource('endDateHeader', 'End Date')}</th>
                    <th className="h-9 px-[17px] py-[9px] text-left text-[11px] font-normal leading-[16.5px]">{getResource('businessUnitHeader', 'Business Unit')}</th>
                    <th className="h-9 px-[17px] py-[9px] text-left text-[11px] font-normal leading-[16.5px]">{getResource('statusHeader', 'Status')}</th>
                    <th className="h-9 px-[17px] py-[9px] text-center text-[11px] font-normal leading-[16.5px]">{getResource('actionsHeader', 'Actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredFiscalYears.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-[17px] py-12 text-center !text-xs text-[var(--aq-color-muted)]">
                        {searchTerm ? getResource('noFiscalYearsMatched', `No Finacal years match "${searchTerm}". Try different search terms.`) : getResource('noFiscalYearsDefined', 'No Finacal years defined. Click "New Finacal Year" to create one.')}
                      </td>
                    </tr>
                  ) : (
                    paginatedFiscalYears.map((fy, idx) => (
                      <tr key={fy.id}>
                        <td className="px-[17px] py-2 !text-xs">{(safeCurrentPage - 1) * itemsPerPage + idx + 1}</td>
                        <td className="px-[17px] py-2 !text-xs font-medium">{fy.name}</td>
                        <td className="px-[17px] py-2 !text-xs">{formatDateForDisplay(fy.startDate)}</td>
                        <td className="px-[17px] py-2 !text-xs">{formatDateForDisplay(fy.endDate)}</td>
                        <td className="px-[17px] py-2 !text-xs">{fy.businessUnitName ?? getResource('allBusinessUnits', 'All Business Units')}</td>
                        <td className="px-[17px] py-2 !text-xs">
                          <span
                            className={`aq-badge inline-flex items-center ${
                              fy.is_closed
                                ? 'border-[var(--aq-color-danger-soft)] bg-[var(--aq-color-danger-soft)] text-[var(--aq-color-danger)]'
                                : 'aq-badge--success'
                            }`}
                          >
                            {fy.is_closed ? getResource('statusLocked', 'Locked') : getResource('statusOpen', 'Open')}
                          </span>
                        </td>
                        <td className="px-[17px] py-2 !text-xs">
                          <div className="flex items-center justify-center gap-1">
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => handleEdit(fy)}
                                disabled={fy.is_closed}
                                className="aq-button aq-button--quiet inline-flex h-8 !min-h-0 items-center gap-1 !px-3 !py-1 text-xs disabled:cursor-not-allowed"
                                title={getResource('cannotEditLockedFiscalYear', 'Cannot edit locked Finacal year')}
                              >
                                <Pencil size={13} aria-hidden="true" />
                                {getResource('editButton', 'Edit')}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleView(fy)}
                              className="aq-button aq-button--secondary flex h-8 !min-h-0 items-center gap-1 !px-3 !py-1 text-xs"
                              title={getResource('viewFiscalYearTooltip', 'View Finacal year')}
                            >
                              <Eye size={14} aria-hidden="true" /> {getResource('viewButton', 'View')}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
          </div>
          {filteredFiscalYears.length > 0 && (
            <AqPagination
              currentPage={safeCurrentPage}
              pageSize={itemsPerPage}
              totalItems={filteredFiscalYears.length}
              onPageChange={setCurrentPage}
              onInvalidPage={(message) => toast.error(message)}
              labels={{
                showing: getResource('pagination.showing', 'Showing'),
                of: getResource('pagination.of', 'of'),
                itemLabel: getResource('pagination.fiscalYears', 'Fiscal years'),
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
      )}

      <FiscalYearModal
        open={modalOpen}
        readonly={viewing !== null}
        businessUnits={scopedBusinessUnits}
        viewerScopeType={scopeType}
        initial={
          editing || viewing
            ? { 
                id: (editing || viewing)!.id, 
                name: (editing || viewing)!.name, 
                startDate: (editing || viewing)!.startDate, 
                endDate: (editing || viewing)!.endDate, 
                businessUnitId: (editing || viewing)!.businessUnitId ?? null, 
                businessUnitName: (editing || viewing)!.businessUnitName ?? null,
                periods: (editing || viewing)!.periods ?? [],
                is_closed: (editing || viewing)!.is_closed ?? false
              }
            : null
        }
        onSave={handleSave}
        onClose={() => {
          setModalOpen(false)
          setEditing(null)
          setViewing(null)
        }}
      />
    </div>
  )
}

export default FinanceSettingsPage