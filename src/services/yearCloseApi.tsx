/**
 * Year close API
 */

import { apiFetch } from './api'
import { FINANCE_ENDPOINTS } from '@/constants/apiEndpoints'

export interface CloseAccountingYearRequest {
  org_id: string
  closing_fiscal_year_id: string
  opening_fiscal_year_id: string
  remarks?: string
  created_by?: string
}

export interface CloseAccountingYearResult {
  journal_id: string
  voucher_no: string
  line_count: number
  closing_fiscal_year_id: string
  opening_fiscal_year_id: string
}

export async function closeAccountingYear(
  payload: CloseAccountingYearRequest,
): Promise<CloseAccountingYearResult> {
  // User id is sent via apiFetch → X-User-Id (do not add a second x-user-id header)
  const res = await apiFetch(FINANCE_ENDPOINTS.YEAR_CLOSE, {
    method: 'POST',
    body: JSON.stringify(payload),
  })

  if (!res?.success) {
    throw new Error(res?.message || 'Failed to close accounting year')
  }

  return res.data as CloseAccountingYearResult
}
