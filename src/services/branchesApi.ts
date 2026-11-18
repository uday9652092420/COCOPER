import { getBranches as getOrganizationBranches, getMyAssignedBranches, type Branch } from './branchesservices/branches.service'
import { useAuthStore } from '../store/authStore'

export interface BranchData {
  id?: string
  orgId: string
  businessUnitId: string
  organizationName?: string
  businessUnitName?: string
  code: string
  name: string
  nameAr?: string
  name_ar?: string
  isActive: boolean
  allowNegativeStock?: boolean
  registrationNumber?: string
  vatNumber?: string
  buildingNo?: string
  streetName?: string
  district?: string
  city?: string
  postalCode?: string
  country?: string
  email?: string
  phone?: string
  priceListId?: string
  reportsLogo?: string | null
  files?: Array<{ name: string; size: number; type?: string }> | null
  createdAt?: string
  updatedAt?: string
}

export interface BranchPayload {
  id?: string
  code?: string
  name: string
  organizationId?: string | null
  address?: string | null
  city?: string | null
  postalCode?: string | null
  country?: string | null
  phone?: string | null
  status?: string
  [key: string]: unknown
}

function activeOrganizationId(): string | null {
  const { user, selectedOrganizationId } = useAuthStore.getState()
  return selectedOrganizationId ?? user?.organizationId ?? null
}

function toFinanceBranch(branch: Branch): BranchData {
  const organizationId = branch.organization_id ?? activeOrganizationId() ?? ''
  return {
    id: branch.id,
    orgId: organizationId,
    businessUnitId: organizationId,
    code: branch.branch_code ?? '',
    name: branch.branch_name,
    isActive: branch.status.toLowerCase() === 'active',
    updatedAt: branch.updated_at,
  }
}

async function getVisibleBranches(): Promise<BranchData[]> {
  const { user } = useAuthStore.getState()
  const branches = user?.isSuperAdmin
    ? await getOrganizationBranches()
    : (await getMyAssignedBranches()).branches
  return branches.map(toFinanceBranch)
}

function assertActiveOrganization(requestedId?: string): void {
  const currentId = activeOrganizationId()
  if (!currentId) throw new Error('An authenticated COCOPER organization is required for Finance.')
  if (requestedId && requestedId !== currentId) {
    throw new Error('Finance branch context does not match the authenticated organization.')
  }
}

const BranchesApi = {
  getAllBranches: getVisibleBranches,
  getBranchesByOrg: async (organizationId: string) => {
    assertActiveOrganization(organizationId)
    return getVisibleBranches()
  },
  getBranchesByBusinessUnit: async (organizationId: string) => {
    assertActiveOrganization(organizationId)
    const branches = await getVisibleBranches()
    const selectedBranchId = localStorage.getItem('cocoper_branch_id')
    return selectedBranchId ? branches.filter((branch) => branch.id === selectedBranchId) : branches
  },
  createBranch: async (_data: BranchData): Promise<never> => {
    throw new Error('Finance screens cannot create branches; use COCOPER Branch management.')
  },
  updateBranch: async (_id: string, _data: Partial<BranchData>): Promise<never> => {
    throw new Error('Finance screens cannot update branches; use COCOPER Branch management.')
  },
  deleteBranch: async (_id: string): Promise<never> => {
    throw new Error('Finance screens cannot delete branches; use COCOPER Branch management.')
  },
  getAllowedBranchCount: async (): Promise<never> => {
    throw new Error('Branch limits are managed by COCOPER Organization settings.')
  },
}

export async function getBranchesForFinance(): Promise<BranchPayload[]> {
  return (await getVisibleBranches()).map((branch) => ({
    id: branch.id,
    code: branch.code,
    name: branch.name,
    organizationId: branch.orgId,
    status: branch.isActive ? 'Active' : 'Inactive',
  }))
}

export async function getBranches(): Promise<BranchPayload[]> {
  return getBranchesForFinance()
}

export async function saveBranch(_payload: BranchPayload): Promise<never> {
  throw new Error('Finance screens cannot create branches; use COCOPER Branch management.')
}

export async function updateBranch(_id: string, _payload: BranchPayload): Promise<never> {
  throw new Error('Finance screens cannot update branches; use COCOPER Branch management.')
}

export async function deleteBranch(_id: string): Promise<void> {
  throw new Error('Finance screens cannot delete branches; use COCOPER Branch management.')
}

export default BranchesApi
