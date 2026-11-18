export type ParentAccountSubType = 'Group' | 'Sub Group' | 'Account'

export interface ParentAccountScope {
  org_id: string
  business_unit_id: string
  account_type: string
}

export interface ParentAccountRecord {
  id: string
  org_id: string
  business_unit_id: string | null
  account_type: string
  name_en: string
  parent_id: string | null
  is_group: boolean
  is_active: boolean
}

export function buildParentAccountOptionsQuery(subAccountType: ParentAccountSubType): string | null {
  if (subAccountType === 'Group') return null

  const hierarchyFilter = subAccountType === 'Sub Group'
    ? 'AND candidate.parent_id IS NULL'
    : `AND candidate.parent_id IS NOT NULL
       AND EXISTS (
         SELECT 1
         FROM chart_of_accounts group_parent
         WHERE group_parent.id = candidate.parent_id
           AND group_parent.org_id = candidate.org_id
           AND group_parent.business_unit_id = candidate.business_unit_id
           AND group_parent.account_type = candidate.account_type
           AND group_parent.is_active = true
           AND group_parent.is_group = true
           AND group_parent.parent_id IS NULL
       )`

  return `
    SELECT
      candidate.id,
      candidate.code,
      candidate.name_en,
      candidate.account_type,
      candidate.is_group,
      candidate.parent_id
    FROM chart_of_accounts candidate
    WHERE candidate.org_id = $1
      AND candidate.business_unit_id = $2
      AND candidate.account_type = $3
      AND candidate.is_active = true
      AND candidate.is_group = true
      ${hierarchyFilter}
    ORDER BY candidate.code ASC
  `
}

function validateAccountScope(
  account: ParentAccountRecord,
  scope: ParentAccountScope,
): string | null {
  if (account.org_id !== scope.org_id) {
    return 'Parent account must belong to the same organization'
  }
  if (account.business_unit_id !== scope.business_unit_id) {
    return 'Parent account must belong to the same business unit'
  }
  if (account.account_type !== scope.account_type) {
    return `Parent account type (${account.account_type}) does not match selected type (${scope.account_type})`
  }
  if (!account.is_active) {
    return 'Parent account is inactive'
  }
  return null
}

export function validateParentAccountSelection(
  subAccountType: ParentAccountSubType,
  parent: ParentAccountRecord | null,
  scope: ParentAccountScope,
  parentGroup: ParentAccountRecord | null = null,
  selectedParentId?: string | null,
): string | null {
  if (subAccountType === 'Group') {
    return selectedParentId ? 'Group accounts cannot have a parent account' : null
  }

  if (!parent) {
    if (selectedParentId) return 'Selected parent account does not exist or is no longer available'
    return subAccountType === 'Sub Group'
      ? 'Sub Group account must have a parent Group account'
      : 'Account must have a parent Sub Group'
  }

  const parentScopeError = validateAccountScope(parent, scope)
  if (parentScopeError) return parentScopeError

  if (subAccountType === 'Sub Group') {
    if (!parent.is_group || parent.parent_id !== null) {
      return 'Parent account must be a Group account'
    }
    return null
  }

  if (!parent.is_group || !parent.parent_id) {
    return 'Parent account must be a Sub Group account'
  }

  if (!parentGroup || !parentGroup.is_group || parentGroup.parent_id !== null) {
    return 'Parent Sub Group must belong to a valid Group account'
  }

  return validateAccountScope(parentGroup, scope)
}
