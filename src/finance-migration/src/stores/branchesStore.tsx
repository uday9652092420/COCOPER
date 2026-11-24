
/**
 * File: src/stores/branchesStore.ts
 * Purpose: Manage branch state with database persistence via API.
 */

import { create } from 'zustand'
import { apiFetch } from '@/services/api'
import { MASTERS_ENDPOINTS } from '@/constants/apiEndpoints'

export interface Branch {
  id: string
  code: string
  orgId?: string
  organizationId?: string
  businessUnitId: string
  businessUnitName: string
  name: string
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
  status: 'Active' | 'Inactive'
  reportsLogo?: string | null
  priceListId?: string 
  priceListName?: string
  files?: { name: string; size: number; type?: string }[]
  createdAt: string
}

interface BranchesState {
  branches: Branch[]
  loading: boolean
  error: string | null
  addBranch: (b: Omit<Branch, 'id' | 'createdAt'>) => Promise<Branch>
  updateBranch: (id: string, patch: Partial<Branch>) => Promise<Branch | undefined>
  deleteBranch: (id: string) => Promise<boolean>
  loadFromServer: () => Promise<void>
  loadFromSession: () => void
  clearBranches: () => void
  reset: () => void
}

const sessionKey = 'dev:branches'
let latestBranchLoadRequest = 0

export const useBranchesStore = create<BranchesState>((set, get) => ({
  branches: [],
  loading: false,
  error: null,

  addBranch: async (b) => {
    try {
      const newBranch = await apiFetch(MASTERS_ENDPOINTS.BRANCHES.CREATE, {
        method: 'POST',
        body: JSON.stringify({
          code: b.code,
          businessUnitId: b.businessUnitId,
          businessUnitName: b.businessUnitName,
          name: b.name,
          allowNegativeStock: b.allowNegativeStock ?? false,
          registrationNumber: b.registrationNumber || '',
          vatNumber: b.vatNumber || '',
          buildingNo: b.buildingNo || '',
          streetName: b.streetName || '',
          district: b.district || '',
          city: b.city || '',
          postalCode: b.postalCode || '',
          country: b.country || '',
          email: b.email || '',
          phone: b.phone || '',
          status: b.status,
          priceListId: b.priceListId || '',
          reportsLogo: b.reportsLogo || null,
          files: b.files || []
        })
      })
      // Extract branch from wrapped response { data: {...}, status: '...' }
      const branchData = newBranch?.data || newBranch
      console.log('[branchesStore] Created branch:', branchData)
      set({ branches: [...get().branches, branchData] })
      return branchData
    } catch (err: any) {
      set({ error: err.message })
      throw err
    }
  },

  updateBranch: async (id, patch) => {
    try {
      // Convert frontend format (status) to backend format (isActive)
      const payload = { ...patch } as any
      if (payload.status) {
        payload.isActive = payload.status === 'Active'
        delete payload.status
      }
      const updated = await apiFetch(MASTERS_ENDPOINTS.BRANCHES.UPDATE(id), {
        method: 'PUT',
        body: JSON.stringify(payload)
      })
      const list = get().branches
      const idx = list.findIndex((x) => x.id === id)
      if (idx === -1) return undefined

      const next = [...list]
      next[idx] = { ...list[idx], ...patch }
      set({ branches: next })
      return next[idx]
    } catch (err: any) {
      set({ error: err.message })
      throw err
    }
  },

  deleteBranch: async (id) => {
    try {
      await apiFetch(MASTERS_ENDPOINTS.BRANCHES.DELETE(id), {
        method: 'DELETE'
      })

      const list = get().branches
      const next = list.filter((x) => x.id !== id)
      set({ branches: next })
      return true
    } catch (err: any) {
      set({ error: err.message })
      throw err
    }
  },

  loadFromServer: async () => {
    const requestId = ++latestBranchLoadRequest
    set({ loading: true, error: null })
    try {
      const responseData = await apiFetch(MASTERS_ENDPOINTS.BRANCHES.LIST)
      if (requestId !== latestBranchLoadRequest) return
      console.log('[branchesStore] Response data:', responseData)
      // Handle both wrapped { data: [...], status: 'success' } and direct array formats
      let branches = Array.isArray(responseData) ? responseData : Array.isArray(responseData.data) ? responseData.data : []
      console.log('[branchesStore] Extracted branches:', branches)
      // Map isActive to status for frontend display
      branches = branches.map((b: any) => {
        // Handle both 'isActive' and 'status' properties from different API versions
        const isActive = b.isActive !== false && b.status !== 'Inactive'
        const branchFields = Object.fromEntries(
          Object.entries(b).filter(([key]) => key !== 'nameAr' && key !== 'name_ar'),
        )
        const mapped = {
          ...branchFields,
          allowNegativeStock: b.allowNegativeStock ?? b.allow_negative_stock ?? false,
          status: isActive ? 'Active' : 'Inactive'
        }
        console.log('[branchesStore] Mapped branch:', mapped)
        return mapped
      })
      console.log('[branchesStore] Final branches:', branches)
      set({ branches, loading: false })
    } catch (err: any) {
      console.error('[branchesStore] Error loading branches:', err)
      if (requestId === latestBranchLoadRequest) {
        set({ error: err.message, loading: false })
      }
      throw err
    }
  },

  loadFromSession: () => {
    try {
      const raw = sessionStorage.getItem(sessionKey)
      if (raw) set({ branches: JSON.parse(raw) })
    } catch {}
  },

  clearBranches: () => {
    latestBranchLoadRequest += 1
    set({ branches: [], error: null, loading: false })
  },

  reset: () => {
    latestBranchLoadRequest += 1
    set({ branches: [], error: null, loading: false })
    sessionStorage.removeItem(sessionKey)
  }
}))
