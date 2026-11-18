import { getCurrentOrganization } from './organizationservices/organization.service'
import { useAuthStore } from '../store/authStore'

export interface BusinessUnitData {
  id: string
  code: string
  org_id: string
  organization_name: string
  name: string
  name_ar?: string
  registration_number?: string
  vat_number?: string
  building_no?: string
  street_name?: string
  street_ar?: string
  district?: string
  district_ar?: string
  city?: string
  postal_code?: string
  country?: string
  email?: string
  phone?: string
  is_active: boolean
  business_category?: string
  environment?: 'SANDBOX' | 'SIM' | 'PROD'
  reports_logo?: string | null
  dashboard_logo?: string | null
  reports_footer?: string | null
  files?: Array<{ name: string; size: number; type?: string }> | null
  updated_at: string
}

export interface OrganizationData {
  id: string
  code: string
  name: string
}

export interface CountryData {
  id: string
  name: string
  code: string
}

export interface CityData {
  id: string
  name: string
  country_id: string
}

function getCurrentOrganizationId(): string | null {
  const { user, selectedOrganizationId } = useAuthStore.getState()
  return selectedOrganizationId ?? user?.organizationId ?? null
}

async function getOrganizationEquivalent(requestedOrganizationId?: string): Promise<BusinessUnitData[]> {
  const organizationId = getCurrentOrganizationId()
  if (!organizationId) return []
  if (requestedOrganizationId && requestedOrganizationId !== organizationId) {
    throw new Error('Finance organization context does not match the authenticated organization.')
  }

  const organization = await getCurrentOrganization(organizationId)
  return [{
    id: organization.id,
    code: organization.organization_code,
    org_id: organization.id,
    organization_name: organization.organization_name,
    name: organization.organization_name,
    is_active: organization.status.toLowerCase() === 'active',
    updated_at: organization.updated_at,
  }]
}

function unsupportedBusinessUnitOperation(): never {
  throw new Error('Business Unit management is not available in COCOPER; use Organization management.')
}

export const BusinessUnitsApi = {
  getAllBusinessUnits: () => getOrganizationEquivalent(),
  getBusinessUnitsByOrg: (organizationId: string) => getOrganizationEquivalent(organizationId),
  createBusinessUnit: async (_data: unknown): Promise<never> => unsupportedBusinessUnitOperation(),
  updateBusinessUnit: async (_id: string, _data: unknown): Promise<never> => unsupportedBusinessUnitOperation(),
  deleteBusinessUnit: async (_id: string): Promise<never> => unsupportedBusinessUnitOperation(),
  getAllowedBusinessUnitCount: async (_organizationId: string): Promise<never> => unsupportedBusinessUnitOperation(),
  getOrganizations: async (): Promise<never> => unsupportedBusinessUnitOperation(),
  getCountries: async (): Promise<never> => unsupportedBusinessUnitOperation(),
  getCitiesByCountry: async (_countryId: string): Promise<never> => unsupportedBusinessUnitOperation(),
  createBusinessUnitWithFiles: async (..._args: unknown[]): Promise<never> => unsupportedBusinessUnitOperation(),
}

export default BusinessUnitsApi
