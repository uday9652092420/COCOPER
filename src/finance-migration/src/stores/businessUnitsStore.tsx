/**
 * File: src/stores/businessUnitsStore.ts
 * Purpose: Zustand store to manage Business Units with API backend integration.
 *
 * Now uses database-driven CRUD operations via stored procedures instead of sessionStorage.
 * Fetches data from /api/business-units endpoints.
 */
 
import { create } from 'zustand'
import { BusinessUnitsApi, BusinessUnitData } from '../services/businessUnitsApi'
 
/**
 * BusinessUnit - describes a single business unit entry (maps to API response).
 */
export interface BusinessUnit {
  id: string
  code: string
  organizationId: string
  organizationName: string
  name: string
  nameAr?: string
  registrationNumber?: string
  vatNumber?: string
  buildingNo?: string
  streetName?: string
  streetAr?: string
  district?: string
  districtAr?: string
  city?: string
  postalCode?: string
  country?: string
  email?: string
  phone?: string
  isActive: boolean
  businessCategory?: string
  environment?: 'SANDBOX' | 'SIM' | 'PROD'
  reportsLogo?: string | null
  dashboardLogo?: string | null
  reportsFooter?: string | null
  files?: Array<{ name: string; size: number; type?: string }> | null
  updatedAt: string
}
 
/**
 * Helper: Convert API response to internal format
 */
function convertApiToInternal(apiData: BusinessUnitData): BusinessUnit {
  console.log('[Store] Converting API data, logo fields:', {
    reports_logo: apiData.reports_logo,
    dashboard_logo: apiData.dashboard_logo,
    reports_footer: apiData.reports_footer
  })
  return {
    id: apiData.id,
    code: apiData.code,
    organizationId: apiData.org_id,
    organizationName: apiData.organization_name,
    name: apiData.name,
    nameAr: apiData.name_ar,
    registrationNumber: apiData.registration_number,
    vatNumber: apiData.vat_number,
    buildingNo: apiData.building_no,
    streetName: apiData.street_name,
    streetAr: apiData.street_ar,
    district: apiData.district,
    districtAr: apiData.district_ar,
    city: apiData.city,
    postalCode: apiData.postal_code,
    country: apiData.country,
    email: apiData.email,
    phone: apiData.phone,
    isActive: apiData.is_active,
    businessCategory: apiData.business_category,
    environment: apiData.environment as 'SANDBOX' | 'SIM' | 'PROD' || 'SANDBOX',
    reportsLogo: apiData.reports_logo,
    dashboardLogo: apiData.dashboard_logo,
    reportsFooter: apiData.reports_footer,
    files: apiData.files && Array.isArray(apiData.files) ? apiData.files : [],
    updatedAt: apiData.updated_at
  }
}
 
/**
 * Helper: Convert internal format to API format
 */
function convertInternalToApi(bu: Omit<BusinessUnit, 'id' | 'createdAt' | 'organizationName'>): Omit<BusinessUnitData, 'id' | 'created_at' | 'organization_name'> {
  return {
    code: bu.code,
    org_id: bu.organizationId,
    name: bu.name,
    name_ar: bu.nameAr,
    registration_number: bu.registrationNumber,
    vat_number: bu.vatNumber,
    building_no: bu.buildingNo,
    street_name: bu.streetName,
    street_ar: bu.streetAr,
    district: bu.district,
    district_ar: bu.districtAr,
    city: bu.city,
    postal_code: bu.postalCode,
    country: bu.country,
    email: bu.email,
    phone: bu.phone,
    is_active: bu.isActive,
    business_category: bu.businessCategory,
    environment: bu.environment || 'SANDBOX',
    reports_logo: bu.reportsLogo,
    dashboard_logo: bu.dashboardLogo,
    reports_footer: bu.reportsFooter,
    files: bu.files && Array.isArray(bu.files) ? bu.files : [],
    updated_at: bu.updatedAt
  }
}
 
/**
 * BusinessUnitsState - Zustand state & actions for business units.
 */
interface BusinessUnitsState {
  businessUnits: BusinessUnit[]
  isLoading: boolean
  error: string | null
 
  // Fetch from API
  fetchAll: () => Promise<void>
  fetchByOrganization: (orgId: string) => Promise<void>
 
  // Create via API
  addBusinessUnit: (b: Omit<BusinessUnit, 'id' | 'createdAt'>) => Promise<BusinessUnit>
 
  // Update via API
  updateBusinessUnit: (id: string, patch: Partial<BusinessUnit>) => Promise<BusinessUnit | undefined>
 
  // Delete via API
  deleteBusinessUnit: (id: string) => Promise<boolean>
 
  // Local state management
  reset: () => void
}
 
/**
 * useBusinessUnitsStore - hook exposing business units and actions.
 */
export const useBusinessUnitsStore = create<BusinessUnitsState>((set, get) => ({
  businessUnits: [],
  isLoading: false,
  error: null,
 
  /**
   * Fetch all business units from API
   */
  fetchAll: async () => {
    set({ isLoading: true, error: null })
    try {
      console.log('[Store] Fetching all business units from API...')
      const apiData = await BusinessUnitsApi.getAllBusinessUnits()
      const converted = apiData.map(convertApiToInternal)
      set({ businessUnits: converted, isLoading: false })
    } catch (err: any) {
      const message = err.message || 'Failed to fetch business units'
      console.error('[Store] Error fetching business units:', message)
      set({ error: message, isLoading: false })
      throw err
    }
  },
 
  /**
   * Fetch business units for specific organization
   */
  fetchByOrganization: async (orgId: string) => {
    set({ isLoading: true, error: null })
    try {
      console.log(`[Store] Fetching business units for org ${orgId}...`)
      const apiData = await BusinessUnitsApi.getBusinessUnitsByOrg(orgId)
      const converted = apiData.map(convertApiToInternal)
      set({ businessUnits: converted, isLoading: false })
    } catch (err: any) {
      const message = err.message || 'Failed to fetch organization business units'
      console.error('[Store] Error fetching organization business units:', message)
      set({ error: message, isLoading: false })
      throw err
    }
  },
 
  /**
   * Create new business unit via API
   */
  addBusinessUnit: async (b: Omit<BusinessUnit, 'id' | 'createdAt'>) => {
    set({ isLoading: true, error: null })
    try {
      console.log('[Store] Creating business unit:', b.code)
      const apiPayload = convertInternalToApi(b)
      const apiResponse = await BusinessUnitsApi.createBusinessUnit(apiPayload)
      const converted = convertApiToInternal(apiResponse)
     
      // Add to local state
      set((state) => ({
        businessUnits: [...state.businessUnits, converted],
        isLoading: false
      }))
     
      return converted
    } catch (err: any) {
      const message = err.message || 'Failed to create business unit'
      console.error('[Store] Error creating business unit:', message)
      set({ error: message, isLoading: false })
      throw err
    }
  },
 
  /**
   * Update existing business unit via API
   */
  updateBusinessUnit: async (id: string, patch: Partial<BusinessUnit>) => {
    set({ isLoading: true, error: null })
    try {
      console.log('[Store] Updating business unit:', id)
     
      // Filter out non-updatable fields and convert to API format
      const { id: _, createdAt: __, organizationName: ___, ...updateData } = patch as any
      const apiPayload = convertInternalToApi(updateData as any)
     
      const apiResponse = await BusinessUnitsApi.updateBusinessUnit(id, apiPayload)
      const converted = convertApiToInternal(apiResponse)
     
      // Update in local state
      set((state) => ({
        businessUnits: state.businessUnits.map((bu) => (bu.id === id ? converted : bu)),
        isLoading: false
      }))
     
      return converted
    } catch (err: any) {
      const message = err.message || 'Failed to update business unit'
      console.error('[Store] Error updating business unit:', message)
      set({ error: message, isLoading: false })
      throw err
    }
  },
 
  /**
   * Delete business unit via API
   */
  deleteBusinessUnit: async (id: string) => {
    set({ isLoading: true, error: null })
    try {
      console.log('[Store] Deleting business unit:', id)
      const result = await BusinessUnitsApi.deleteBusinessUnit(id)
      const success =
        typeof result?.success === 'boolean'
          ? result.success
          : Boolean(result?.data?.success)
     
      if (success) {
        // Remove from local state
        set((state) => ({
          businessUnits: state.businessUnits.filter((bu) => bu.id !== id),
          isLoading: false
        }))
        return true
      }
     
      throw new Error('Delete operation failed')
    } catch (err: any) {
      const message = err.message || 'Failed to delete business unit'
      console.error('[Store] Error deleting business unit:', message)
      set({ error: message, isLoading: false })
      throw err
    }
  },
 
  /**
   * Reset store state
   */
  reset: () => {
    set({ businessUnits: [], error: null, isLoading: false })
  }
}))
 
 