import { API } from '../../config/api'
import { getOrgHeader } from '../../utils/apiHeaders'
import type { DirectSales } from '../../mock/db'

export type DirectSaleMode = 'tonage' | 'tonagePercentage' | 'lessing'

export interface DirectSaleVoucherLine {
  accountId: string
  accountCode: string
  accountName: string
  branchId: string
  costCenter: string | null
  narration: string
  debit: string
  credit: string
}

export interface DirectSaleVoucher {
  id: string | null
  saleId: string
  directSaleNo: string
  customerName: string
  branchId: string
  branchName: string
  voucherNumber: string
  date: string
  reference: string
  description: string
  status: string
  canPost: boolean
  lines: DirectSaleVoucherLine[]
  debitTotal: string
  creditTotal: string
}

export async function getDirectSales(): Promise<DirectSales[]> {
  const response = await fetch(`${API}/direct-sales`, { headers: getOrgHeader() })
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    throw new Error(data.message ?? `Failed to load direct sales (${response.status})`)
  }
  return response.json()
}

export async function getDirectSaleVoucher(id: string): Promise<DirectSaleVoucher> {
  const response = await fetch(`${API}/direct-sales/${encodeURIComponent(id)}/voucher`, {
    headers: getOrgHeader(),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.message ?? 'Failed to load direct sale voucher')
  return data
}

export async function postDirectSale(id: string): Promise<DirectSaleVoucher> {
  const response = await fetch(`${API}/direct-sales/${encodeURIComponent(id)}/post`, {
    method: 'POST',
    headers: getOrgHeader(),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.message ?? 'Failed to post direct sale')
  return data
}

export async function createDirectSale(payload: DirectSales): Promise<DirectSales> {
  const response = await fetch(`${API}/direct-sales`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getOrgHeader() },
    body: JSON.stringify(payload),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.message ?? 'Failed to save direct sale')
  return data
}

export async function updateDirectSale(id: string, payload: DirectSales): Promise<DirectSales> {
  const response = await fetch(`${API}/direct-sales/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...getOrgHeader() },
    body: JSON.stringify(payload),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.message ?? 'Failed to update direct sale')
  return data
}

export async function approveDirectSale(id: string): Promise<void> {
  const response = await fetch(`${API}/direct-sales/${id}/approve`, {
    method: 'POST',
    headers: getOrgHeader(),
  })
  if (!response.ok) throw new Error('Failed to approve direct sale')
}

export async function deleteDirectSale(id: string): Promise<void> {
  const response = await fetch(`${API}/direct-sales/${id}`, {
    method: 'DELETE',
    headers: getOrgHeader(),
  })
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    throw new Error(data.message ?? 'Failed to delete direct sale')
  }
}