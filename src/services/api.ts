import { API } from '../config/api'
import { getAuthHeader, getBranchHeader, getOrgHeader } from '../utils/apiHeaders'

function getRequestUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path
  const normalizedPath = path.startsWith('/api/') ? path.slice(4) : path

  const parsedPath = new URL(normalizedPath, 'https://cocoper.local')
  const legacyAgingType =
    parsedPath.pathname === '/ap/aging-report' ? 'ap'
      : parsedPath.pathname === '/ar/aging-report' ? 'ar'
        : null
  if (legacyAgingType) {
    const parsed = parsedPath
    const organizationId = getStoredOrganizationId()
    const legacyOrganizationId =
      parsed.searchParams.get('businessUnitId') ??
      parsed.searchParams.get('business_unit_id')
    if (legacyOrganizationId && legacyOrganizationId !== organizationId) {
      throw new Error('Finance organization context does not match the authenticated organization.')
    }

    const unsupportedFilters = ['supplierId', 'customerId', 'currency', 'page', 'limit', 'dateFrom', 'date_from']
    if (unsupportedFilters.some((key) => parsed.searchParams.has(key))) {
      throw new Error('COCOPER aging reports do not support the requested legacy filter.')
    }

    const asOf = parsed.searchParams.get('asOf') ?? parsed.searchParams.get('dateTo')
    const branchId = parsed.searchParams.get('branchId') ?? getStoredBranchId()
    parsed.search = ''
    if (asOf) parsed.searchParams.set('asOf', asOf)
    if (branchId) parsed.searchParams.set('branchId', branchId)
    const query = parsed.searchParams.toString()
    return `${API}/finance/aging/${legacyAgingType}${query ? `?${query}` : ''}`
  }

  return `${API}${normalizedPath.startsWith('/') ? normalizedPath : `/${normalizedPath}`}`
}

function getStoredOrganizationId(): string | null {
  if (typeof localStorage === 'undefined') return null
  try {
    const state = JSON.parse(localStorage.getItem('cocoper_auth') ?? '{}')?.state
    const id = state?.selectedOrganizationId ?? state?.user?.organizationId ?? localStorage.getItem('cocoper_org_id')
    return id ? String(id) : null
  } catch {
    return localStorage.getItem('cocoper_org_id')
  }
}

function getStoredBranchId(): string | null {
  return typeof localStorage === 'undefined' ? null : localStorage.getItem('cocoper_branch_id')
}

function adaptLegacyAgingResponse(path: string, data: unknown): unknown {
  if (!data || typeof data !== 'object' || !('data' in data)) return data
  const response = data as { success?: boolean; data?: unknown }
  if (!response.success || !Array.isArray(response.data)) return data

  const normalizedPath = path.startsWith('/api/') ? path.slice(4) : path
  const pathname = new URL(normalizedPath, 'https://cocoper.local').pathname
  if (pathname === '/ap/aging-report') {
    const rows = response.data as Array<Record<string, unknown>>
    const suppliers = rows.map((row) => ({
      supplier_id: row.partyId,
      supplier_name: row.partyName,
      current: Number(row.current ?? 0),
      days_1_30: Number(row.days1To30 ?? 0),
      days_31_60: Number(row.days31To60 ?? 0),
      days_61_90: Number(row.days61To90 ?? 0),
      ninety_plus: Number(row.daysOver90 ?? 0),
      one_to_thirty: Number(row.days1To30 ?? 0),
      thirty_one_to_sixty: Number(row.days31To60 ?? 0),
      sixty_one_to_ninety: Number(row.days61To90 ?? 0),
      total_amount: Number(row.total ?? 0),
    }))
    const summary = suppliers.reduce(
      (total, supplier) => ({
        total_outstanding: total.total_outstanding + supplier.total_amount,
        total_overdue: total.total_overdue +
          supplier.one_to_thirty + supplier.thirty_one_to_sixty +
          supplier.sixty_one_to_ninety + supplier.ninety_plus,
        critical_90_plus: total.critical_90_plus + supplier.ninety_plus,
      }),
      { total_outstanding: 0, total_overdue: 0, critical_90_plus: 0 },
    )
    return { ...response, data: { suppliers, summary } }
  }

  if (pathname === '/ar/aging-report') {
    const search = new URL(path.startsWith('/api/') ? path.slice(4) : path, 'https://cocoper.local').searchParams
    const asOf = search.get('asOf') ?? search.get('dateTo') ?? new Date().toISOString().slice(0, 10)
    const asOfTime = Date.parse(`${asOf.slice(0, 10)}T00:00:00Z`)
    const invoices = (response.data as Array<Record<string, unknown>>).flatMap((party) => {
      const partyInvoices = Array.isArray(party.invoices) ? party.invoices as Array<Record<string, unknown>> : []
      return partyInvoices.map((invoice) => {
        const dueDate = String(invoice.dueDate ?? '')
        const dueTime = Date.parse(`${dueDate.slice(0, 10)}T00:00:00Z`)
        const daysPastDue = Number.isFinite(dueTime) ? Math.max(0, Math.floor((asOfTime - dueTime) / 86_400_000)) : 0
        const bucket = daysPastDue === 0 ? 'Current'
          : daysPastDue <= 30 ? '1-30'
            : daysPastDue <= 60 ? '31-60'
              : daysPastDue <= 90 ? '61-90'
                : '>90'
        return {
          id: invoice.id,
          customerId: party.partyId,
          customerName: party.partyName,
          customerCode: '',
          invoiceNo: invoice.reference,
          dueDate,
          outstanding: invoice.balance,
          bucket,
        }
      })
    })
    return { ...response, data: { invoices } }
  }

  return data
}

export async function apiFetch<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers({
    Accept: 'application/json',
    ...getOrgHeader(),
    ...getBranchHeader(),
  })
  new Headers(init.headers).forEach((value, key) => headers.set(key, value))
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const response = await fetch(getRequestUrl(path), { ...init, headers })
  const text = await response.text()
  let data: unknown = undefined
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = text
    }
  }

  if (!response.ok) {
    const message =
      typeof data === 'object' && data !== null && 'message' in data
        ? String((data as { message: unknown }).message)
        : typeof data === 'string' && data
          ? data
          : `API request failed with status ${response.status}.`
    throw Object.assign(new Error(message), { status: response.status, data })
  }

  return adaptLegacyAgingResponse(path, data) as T
}

export function apiFetchFormData<T = unknown>(path: string, init: RequestInit): Promise<T> {
  return apiFetch<T>(path, init)
}

export function getAuthHeaders(headers: HeadersInit = {}): Record<string, string> {
  const merged = { ...getAuthHeader() }
  new Headers(headers).forEach((value, key) => {
    merged[key] = value
  })
  return merged
}

export const ERP_API = {
  inventory: {
    searchProductsForPurchaseRequisition: async (
      _searchText: string,
      _organizationId: string,
      _organizationEquivalentId: string,
    ): Promise<never> => {
      throw new Error(
        'Profitability Analysis requires product-level finance data; COCOPER has no matching Finance API.',
      )
    },
  },
}
