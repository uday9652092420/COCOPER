export interface UserDto {
  id: string
  organization_id?: string | number | null
  business_unit_id?: string | number | null
  scope_type?: string | null
  scope_value?: string | number | null
  [key: string]: unknown
}
