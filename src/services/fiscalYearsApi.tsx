/**
 * Fiscal years API helpers
 */

import { apiFetch } from './api'
import { FINANCE_ENDPOINTS } from '@/constants/apiEndpoints'

export interface FiscalYearRecord {
  id: string
  name: string
  startDate: string
  endDate: string
  is_closed?: boolean
  businessUnitId?: string | null
  businessUnitName?: string | null
}

export async function patchFiscalYear(
  id: string,
  payload: {
    year_label?: string
    start_date?: string
    end_date?: string
    business_unit_id?: string | null
    business_unit_name?: string | null
    is_closed?: boolean
  },
): Promise<unknown> {
  return apiFetch(FINANCE_ENDPOINTS.FISCAL_YEARS.UPDATE(id), {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}
