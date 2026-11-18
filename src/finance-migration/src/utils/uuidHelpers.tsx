/**
 * File: src/utils/uuidHelpers.ts
 * Purpose: Utility functions for safe UUID handling
 * 
 * Key Rule: UUID columns in PostgreSQL accept:
 * ✅ Valid UUID
 * ✅ null
 * ❌ Empty string "" → 500 error
 */

/**
 * normalizeUUID - Convert empty string to null for safe UUID handling
 * @param value - UUID string or undefined
 * @returns UUID string or null (never empty string)
 */
export const normalizeUUID = (value?: string | null): string | null => {
  if (!value || value.trim() === '') {
    return null
  }
  return value.trim()
}

/**
 * normalizePayload - Normalize all UUID fields in a payload
 * @param payload - Object with potential UUID fields
 * @param uuidFields - Array of field names that are UUIDs
 * @returns Payload with safe UUID values
 */
export const normalizePayload = (
  payload: Record<string, any>,
  uuidFields: string[]
): Record<string, any> => {
  const normalized = { ...payload }
  
  uuidFields.forEach(field => {
    if (field in normalized) {
      normalized[field] = normalizeUUID(normalized[field])
    }
  })
  
  return normalized
}

export default { normalizeUUID, normalizePayload }
