/**
 * File: src/services/documentSequencingApi.ts
 * Purpose: API client for Document Sequencing configuration.
 *          Uses stored procedures: sp_get_numberings / sp_save_numbering
 */

import { apiFetch } from './api'

export interface DocumentSequencingRow {
  id?: string | null
  org_id?: string
  business_unit_id?: string | null
  fiscal_year_id?: string | null
  documentid: number
  document_type: string
  prefix: string
  seed_value: string
  increment_value: number
  branch_wise: boolean
  branch_id?: string | null
  menu_id?: number | null
  is_visible?: boolean
}

/**
 * Fetch document sequencing config for a given org + optional BU + optional branch.
 * Priority: branch-level > BU-level > org-level > numberings_meta default.
 * Calls: sp_get_numberings(p_org_id, p_business_unit_id, p_branch_id)
 * When branch_wise=true, pass branchId to get the branch's own counter.
 */
export async function getDocumentSequencing(
  orgId: string,
  businessUnitId?: string,
  branchId?: string,
  fiscalYearId?: string,
): Promise<DocumentSequencingRow[]> {
  const params = new URLSearchParams({ orgId })
  if (businessUnitId) params.set('businessUnitId', businessUnitId)
  if (branchId) params.set('branchId', branchId)
  if (fiscalYearId) params.set('fiscalYearId', fiscalYearId)
  const response = await apiFetch(`/api/settings/document-sequencing?${params.toString()}`)
  return response?.data || response || []
}

/**
 * Bulk-save (upsert) document sequencing config.
 * Pass branchId when branch_wise=true so each branch gets its own counter row.
 * Calls: sp_save_numbering(...) per row
 */
export async function saveDocumentSequencing(payload: {
  orgId: string
  businessUnitId?: string
  branchId?: string
  fiscalYearId?: string
  rows: DocumentSequencingRow[]
}): Promise<void> {
  await apiFetch('/api/settings/document-sequencing/save', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

/**
 * Generate the next number based on menu_id, business_unit_id, and optional branch_id.
 * When branch_wise=true on the matching row, pass branchId for branch-isolated counters.
 * 
 * @param orgId - Organization ID (required)
 * @param menuId - Menu ID for the document type
 * @param businessUnitId - Business Unit ID (optional)
 * @param branchId - Branch ID (optional; used when branch_wise=true)
 * @returns Formatted next number (e.g., "PT-01") or empty string if not configured
 */
export async function getNumber(
  orgId: string,
  menuId: number,
  businessUnitId?: string,
  branchId?: string,
  fiscalYearId?: string
): Promise<string> {
  try {
    // Fetch all document sequencing rows for this org/BU/branch
    const seqRows = await getDocumentSequencing(orgId, businessUnitId, branchId, fiscalYearId)
    
    if (!seqRows || seqRows.length === 0) {
      console.warn(`[getNumber] No sequencing rows found for org: ${orgId}, BU: ${businessUnitId}, branch: ${branchId}`)
      return ''
    }

    // Find matching row by menu_id
    let matchingRow = seqRows.find(r => r.menu_id === menuId)
    
    if (!matchingRow) {
      console.warn(`[getNumber] No sequencing row found for menu_id: ${menuId}`)
      return ''
    }

    // Extract components
    const prefix = (matchingRow.prefix || '').trim()
    const seedStr = (matchingRow.seed_value || '').trim()
    const seedNum = parseInt(seedStr, 10) || 0
    const width = seedStr.length || 1

    // Format the next number
    const seedPadded = String(seedNum).padStart(width, '0')
    const nextNumber = prefix && seedStr ? `${prefix}-${seedPadded}` : prefix || seedPadded || ''

    console.log(`[getNumber] Generated number for menu_id ${menuId}:`, {
      prefix,
      seedStr,
      seedNum,
      width,
      seedPadded,
      nextNumber,
      businessUnitId: businessUnitId || 'N/A',
      branchId: branchId || 'N/A',
      fiscalYearId: fiscalYearId || 'N/A',
      branch_wise: matchingRow.branch_wise,
    })

    return nextNumber
  } catch (err) {
    console.error(`[getNumber] Error generating number for menu_id ${menuId}:`, err)
    return ''
  }
}

