export type FinanceAccountSubType = 'Group' | 'Sub Group' | 'Account'

export interface FinanceAccountScope {
  organizationId: string
  accountType: string
}

export interface FinanceAccountHierarchyRecord {
  id: string
  organizationId: string
  accountType: string
  subType: string
  parentId: string | null
  isActive: boolean
}

export function buildParentAccountOptionsQuery(subType: FinanceAccountSubType): string | null {
  if (subType === 'Group') return null

  const allowedParentTypes = subType === 'Sub Group'
    ? `('Group', 'Sub Group')`
    : `('Sub Group')`

  return `
    WITH RECURSIVE parent_paths AS (
      SELECT
        candidate.id AS option_id,
        candidate.sub_type AS option_sub_type,
        candidate.id AS node_id,
        candidate.sub_type AS node_sub_type,
        candidate.parent_id,
        ARRAY[candidate.id]::uuid[] AS visited_ids
      FROM finance_accounts candidate
      JOIN public.chart_of_accounts candidate_legacy
        ON candidate_legacy.org_id = candidate.organization_id
       AND candidate_legacy.business_unit_id = $3
       AND candidate_legacy.code = candidate.code
       AND candidate_legacy.is_active = TRUE
      WHERE candidate.organization_id = $1
        AND candidate.account_type = $2
        AND candidate.is_active = TRUE
        AND candidate.sub_type IN ${allowedParentTypes}

      UNION ALL

      SELECT
        path.option_id,
        path.option_sub_type,
        parent.id AS node_id,
        parent.sub_type AS node_sub_type,
        parent.parent_id,
        path.visited_ids || parent.id
      FROM parent_paths path
      JOIN finance_accounts parent
        ON parent.id = path.parent_id
       AND parent.organization_id = $1
       AND parent.account_type = $2
       AND parent.is_active = TRUE
       AND parent.sub_type IN ('Group', 'Sub Group')
      JOIN public.chart_of_accounts parent_legacy
        ON parent_legacy.org_id = parent.organization_id
       AND parent_legacy.business_unit_id = $3
       AND parent_legacy.code = parent.code
       AND parent_legacy.is_active = TRUE
      WHERE path.node_sub_type = 'Sub Group'
        AND NOT parent.id = ANY(path.visited_ids)
    )
    SELECT
      candidate.id,
      candidate.code,
      candidate.name AS name_en,
      candidate.account_type,
      candidate.sub_type AS sub_account_type,
      TRUE AS is_group,
      candidate.parent_id
    FROM finance_accounts candidate
    JOIN public.chart_of_accounts candidate_legacy
      ON candidate_legacy.org_id = candidate.organization_id
     AND candidate_legacy.business_unit_id = $3
     AND candidate_legacy.code = candidate.code
     AND candidate_legacy.is_active = TRUE
    WHERE candidate.organization_id = $1
      AND candidate.account_type = $2
      AND candidate.is_active = TRUE
      AND candidate.sub_type IN ${allowedParentTypes}
      AND (
        (candidate.sub_type = 'Group' AND candidate.parent_id IS NULL)
        OR (
          candidate.sub_type = 'Sub Group'
          AND EXISTS (
            SELECT 1
            FROM parent_paths path
            WHERE path.option_id = candidate.id
              AND path.node_sub_type = 'Group'
              AND path.parent_id IS NULL
          )
        )
      )
    ORDER BY candidate.code ASC
  `
}

function validateParentScope(
  account: FinanceAccountHierarchyRecord,
  scope: FinanceAccountScope,
): string | null {
  if (account.organizationId !== scope.organizationId) {
    return 'Parent account must belong to the same organization'
  }
  if (account.accountType !== scope.accountType) {
    return `Parent account type (${account.accountType}) does not match selected type (${scope.accountType})`
  }
  if (!account.isActive) return 'Parent account is inactive'
  return null
}

export function validateParentAccountSelection(
  subType: FinanceAccountSubType,
  scope: FinanceAccountScope,
  parentChain: FinanceAccountHierarchyRecord[],
  selectedParentId?: string | null,
): string | null {
  if (subType === 'Group') {
    return selectedParentId ? 'Group accounts cannot have a parent account' : null
  }
  const parent = parentChain[0] ?? null
  if (!parent) {
    if (selectedParentId) return 'Selected parent account does not exist or is no longer available'
    return subType === 'Sub Group'
      ? 'Sub Group accounts must have a Group or Sub Group parent'
      : 'Account must have a Sub Group parent'
  }

  if (
    (subType === 'Sub Group' && parent.subType !== 'Group' && parent.subType !== 'Sub Group') ||
    (subType === 'Account' && parent.subType !== 'Sub Group')
  ) {
    return subType === 'Sub Group'
      ? 'Parent account must be a Group or Sub Group'
      : 'Parent account must be a Sub Group'
  }

  if (subType === 'Account' && !parent.parentId) {
    return 'Parent account must be a Sub Group'
  }

  for (let index = 0; index < parentChain.length; index += 1) {
    const ancestor = parentChain[index]
    const scopeError = validateParentScope(ancestor, scope)
    if (scopeError) return scopeError
    if (index > 0 && parentChain[index - 1].parentId !== ancestor.id) {
      return 'Parent account hierarchy is invalid'
    }

    if (ancestor.subType === 'Group') {
      return ancestor.parentId === null && index === parentChain.length - 1
        ? null
        : 'Parent account hierarchy must end at a top-level Group'
    }
    if (ancestor.subType !== 'Sub Group' || !ancestor.parentId) {
      return 'Parent account hierarchy must lead to a top-level Group'
    }
  }

  return 'Parent account hierarchy must lead to a top-level Group'
}
