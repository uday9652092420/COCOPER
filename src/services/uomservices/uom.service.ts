import { INVENTORY_ENDPOINTS } from '../../constants/apiEndpoints'
import { apiFetch } from '../api'

export interface Uom {
  id: string
  categoryId: string | null
  name: string
  symbol: string
  uomType: string
  conversionRatio: string
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface UomInput {
  name: string
  symbol: string
  isActive: boolean
}

export interface UomConversion {
  id: string
  fromUomId: string
  toUomId: string
  factor: string
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface UomConversionInput {
  fromUomId: string
  toUomId: string
  factor: string
  isActive: boolean
}

export function getUoms(): Promise<Uom[]> {
  return apiFetch<Uom[]>(INVENTORY_ENDPOINTS.UOMS.LIST)
}

export function getActiveUoms(): Promise<Uom[]> {
  return apiFetch<Uom[]>(INVENTORY_ENDPOINTS.UOMS.ACTIVE)
}

export function getUom(id: string): Promise<Uom> {
  return apiFetch<Uom>(INVENTORY_ENDPOINTS.UOMS.GET(id))
}

export function createUom(input: UomInput): Promise<Uom> {
  return apiFetch<Uom>(INVENTORY_ENDPOINTS.UOMS.CREATE, {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function updateUom(id: string, input: UomInput): Promise<Uom> {
  return apiFetch<Uom>(INVENTORY_ENDPOINTS.UOMS.UPDATE(id), {
    method: 'PUT',
    body: JSON.stringify(input),
  })
}

export function deleteUom(id: string): Promise<{ message: string }> {
  return apiFetch<{ message: string }>(INVENTORY_ENDPOINTS.UOMS.DELETE(id), {
    method: 'DELETE',
  })
}

export function getUomConversions(): Promise<UomConversion[]> {
  return apiFetch<UomConversion[]>(INVENTORY_ENDPOINTS.UOMS.CONVERSIONS.LIST)
}

export function getUomConversion(id: string): Promise<UomConversion> {
  return apiFetch<UomConversion>(INVENTORY_ENDPOINTS.UOMS.CONVERSIONS.GET(id))
}

export function createUomConversion(input: UomConversionInput): Promise<UomConversion> {
  return apiFetch<UomConversion>(INVENTORY_ENDPOINTS.UOMS.CONVERSIONS.CREATE, {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function updateUomConversion(
  id: string,
  input: UomConversionInput,
): Promise<UomConversion> {
  return apiFetch<UomConversion>(INVENTORY_ENDPOINTS.UOMS.CONVERSIONS.UPDATE(id), {
    method: 'PUT',
    body: JSON.stringify(input),
  })
}

export function deleteUomConversion(id: string): Promise<{ message: string }> {
  return apiFetch<{ message: string }>(INVENTORY_ENDPOINTS.UOMS.CONVERSIONS.DELETE(id), {
    method: 'DELETE',
  })
}
