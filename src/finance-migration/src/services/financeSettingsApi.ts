import { apiFetch } from './api'

export interface FinanceSettingsPayload {
  fiscalYears?: Array<{
    id?: string
    name: string
    startDate: string
    endDate: string
    periods?: Array<Record<string, unknown>>
    is_closed?: boolean
    [key: string]: unknown
  }>
}

interface ApiFiscalYear {
  fiscalYear: string
  startDate: string
  endDate: string
  status: string
  periods: Array<{
    id: string
    periodNumber: number
    periodName: string
    startDate: string
    endDate: string
    status: string
  }>
}

async function getApiFiscalYears(organizationId?: string): Promise<ApiFiscalYear[]> {
  assertActiveOrganization(organizationId)
  const response = await apiFetch<{ success: boolean; data: ApiFiscalYear[] }>(
    '/finance/fiscal-years',
    organizationId ? { headers: { 'x-organization-id': organizationId } } : undefined,
  )
  if (!response?.success || !Array.isArray(response.data)) {
    throw new Error('COCOPER returned an invalid fiscal-year response.')
  }
  return response.data
}

function assertActiveOrganization(organizationId?: string): void {
  if (!organizationId) return
  const activeOrganizationId = typeof localStorage === 'undefined'
    ? null
    : localStorage.getItem('cocoper_org_id')
  if (activeOrganizationId && activeOrganizationId !== organizationId) {
    throw new Error('Finance organization context does not match the authenticated organization.')
  }
}

export async function getFinanceSettings(organizationId?: string): Promise<FinanceSettingsPayload> {
  assertActiveOrganization(organizationId)
  const years = await getApiFiscalYears(organizationId)
  return {
    fiscalYears: years.map((year) => ({
      id: year.fiscalYear,
      name: year.fiscalYear,
      startDate: year.startDate,
      endDate: year.endDate,
      is_closed: year.status === 'Closed',
      periods: year.periods.map((period) => ({
        id: period.id,
        name: period.periodName,
        startDate: period.startDate,
        endDate: period.endDate,
        locked: period.status === 'Closed',
      })),
    })),
  }
}

export async function saveFinanceSettings(
  payload: FinanceSettingsPayload,
  organizationId?: string,
): Promise<FinanceSettingsPayload> {
  const years = payload.fiscalYears
  if (!Array.isArray(years)) throw new Error('Finance settings must contain fiscal years.')

  assertActiveOrganization(organizationId)
  const currentYears = await getApiFiscalYears(organizationId)
  const currentByName = new Map(currentYears.map((year) => [year.fiscalYear, year]))
  const nextNames = new Set(years.map((year) => year.id ?? year.name))

  if (currentYears.some((year) => !nextNames.has(year.fiscalYear))) {
    throw new Error('COCOPER does not support deleting fiscal years through Finance settings.')
  }

  for (const year of years) {
    const currentName = year.id ?? year.name
    const existing = currentByName.get(currentName)
    if (!existing) {
      assertActiveOrganization(organizationId)
      const response = await apiFetch(
        '/finance/fiscal-years',
        {
          method: 'POST',
          body: JSON.stringify({
            fiscalYear: year.name,
            startDate: year.startDate,
            endDate: year.endDate,
          }),
          ...(organizationId ? { headers: { 'x-organization-id': organizationId } } : {}),
        },
      )
      if (!response || typeof response !== 'object' || !('success' in response) || response.success !== true) {
        throw new Error(`Failed to create fiscal year "${year.name}".`)
      }
      continue
    }

    const nameChanged = year.name !== existing.fiscalYear
    const datesChanged =
      year.startDate.slice(0, 10) !== existing.startDate.slice(0, 10) ||
      year.endDate.slice(0, 10) !== existing.endDate.slice(0, 10)
    if (!nameChanged && !datesChanged) continue

    assertActiveOrganization(organizationId)
    const response = await apiFetch(
      `/finance/fiscal-years/${encodeURIComponent(currentName)}`,
      {
        method: 'PUT',
        body: JSON.stringify({
          fiscalYear: year.name,
          startDate: year.startDate,
          endDate: year.endDate,
        }),
        ...(organizationId ? { headers: { 'x-organization-id': organizationId } } : {}),
      },
    )
    if (!response || typeof response !== 'object' || !('success' in response) || response.success !== true) {
      throw new Error(`Failed to update fiscal year "${currentName}".`)
    }
  }

  return getFinanceSettings(organizationId)
}

export async function checkDateOverlap(
  organizationId: string | null,
  startDate: string,
  endDate: string,
): Promise<{ overlaps: boolean; message: string }> {
  assertActiveOrganization(organizationId ?? undefined)
  if (startDate > endDate) throw new Error('Financial year start must not be after end.')
  const years = await getApiFiscalYears(organizationId ?? undefined)
  const overlap = years.some((year) =>
    startDate <= year.endDate.slice(0, 10) && endDate >= year.startDate.slice(0, 10),
  )
  return {
    overlaps: overlap,
    message: overlap ? 'Financial year dates overlap another configured year.' : '',
  }
}
