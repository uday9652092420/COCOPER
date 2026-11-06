import { API } from '../../config/api'
import { getOrgHeader } from '../../utils/apiHeaders'

export interface ResourceLanguage {
  code: string
  name: string
}

export interface ResourceScreen {
  code: string
  name: string
}

export interface ResourceLabel {
  id?: string
  screenCode: string
  languageCode: string
  resourceKey: string
  displayName: string
  resourceValue: string
  updatedAt?: string
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API}/resources${path}`, {
    ...init,
    headers: {
      ...getOrgHeader(),
      ...(init?.headers ?? {}),
    },
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(data?.message ?? 'Resource request failed.')
  }
  return data as T
}

export function getResourceLanguages(): Promise<ResourceLanguage[]> {
  return request('/languages')
}

export function getResourceScreens(): Promise<ResourceScreen[]> {
  return request('/screens')
}

export function getResourceLabels(screenCode: string, languageCode: string): Promise<ResourceLabel[]> {
  const query = new URLSearchParams({ screenCode, languageCode })
  return request(`/labels?${query.toString()}`)
}

export function getResourceTranslations(languageCode: string): Promise<Record<string, string>> {
  const query = new URLSearchParams({ languageCode })
  return request(`/translations?${query.toString()}`)
}

export function saveResourceLabels(labels: ResourceLabel[]): Promise<{ saved: number }> {
  return request('/labels', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ labels }),
  })
}

export function importResourceLabels(labels: ResourceLabel[]): Promise<{ saved: number }> {
  return request('/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ labels }),
  })
}