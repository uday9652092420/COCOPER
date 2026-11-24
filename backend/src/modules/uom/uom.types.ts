export interface UomRow {
  id: string;
  organization_id: string;
  category_id: string | null;
  name: string;
  symbol: string;
  uom_type: string;
  conversion_ratio: number | string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Uom {
  id: string;
  categoryId: string | null;
  name: string;
  symbol: string;
  uomType: string;
  conversionRatio: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateUomInput {
  name: string;
  symbol: string;
  isActive?: boolean;
}

export interface UpdateUomInput {
  name?: string;
  symbol?: string;
  isActive?: boolean;
}

export interface UomListFilter {
  search?: string;
  isActive?: boolean;
}

export interface UomConversionRow {
  id: string;
  organization_id: string;
  from_uom_id: string;
  to_uom_id: string;
  factor: number | string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface UomConversion {
  id: string;
  fromUomId: string;
  toUomId: string;
  factor: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateUomConversionInput {
  fromUomId: string;
  toUomId: string;
  factor: string;
  isActive?: boolean;
}

export interface UpdateUomConversionInput {
  fromUomId?: string;
  toUomId?: string;
  factor?: string;
  isActive?: boolean;
}

export interface UomConversionListFilter {
  fromUomId?: string;
  toUomId?: string;
  isActive?: boolean;
}
