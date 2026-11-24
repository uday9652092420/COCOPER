export interface ReportAccountNode {
  accountId: string
  accountCode: string
  accountName: string
  subType?: string
  parentId?: string | null
}

export type ReportAccountKind = 'group' | 'subgroup' | 'account'

export interface ReportAccountHierarchyRow<T, TValue> {
  account: T
  depth: number
  kind: ReportAccountKind
  value: TValue
}

function getAccountKind(account: ReportAccountNode): ReportAccountKind {
  if (account.subType === 'Group') return 'group'
  if (account.subType === 'Sub Group') return 'subgroup'
  return 'account'
}

export function buildReportAccountHierarchy<T extends ReportAccountNode, TValue>(
  accounts: T[],
  getAccountValue: (account: T) => TValue,
  zero: TValue,
  addValues: (left: TValue, right: TValue) => TValue,
): ReportAccountHierarchyRow<T, TValue>[] {
  const accountsById = new Map(accounts.map((account) => [account.accountId, account]))
  const childrenByParentId = new Map<string, T[]>()
  const roots: T[] = []

  for (const account of accounts) {
    const parentId = account.parentId
    if (parentId && parentId !== account.accountId && accountsById.has(parentId)) {
      const children = childrenByParentId.get(parentId) ?? []
      children.push(account)
      childrenByParentId.set(parentId, children)
    } else {
      roots.push(account)
    }
  }

  const sortByCode = (left: T, right: T) =>
    left.accountCode.localeCompare(right.accountCode, undefined, { numeric: true })
  roots.sort(sortByCode)
  childrenByParentId.forEach((children) => children.sort(sortByCode))

  const visited = new Set<string>()
  const rows: ReportAccountHierarchyRow<T, TValue>[] = []
  const visit = (account: T, depth: number): TValue => {
    if (visited.has(account.accountId)) return zero
    visited.add(account.accountId)

    const kind = getAccountKind(account)
    if (kind === 'account') {
      const value = getAccountValue(account)
      rows.push({ account, depth, kind, value })
      return value
    }

    const rowIndex = rows.length
    rows.push({ account, depth, kind, value: zero })
    const childValues = (childrenByParentId.get(account.accountId) ?? []).map(
      (child) => visit(child, depth + 1),
    )
    const value = childValues.reduce(addValues, zero)
    rows[rowIndex] = { account, depth, kind, value }
    return value
  }

  roots.forEach((account) => visit(account, 0))
  accounts
    .filter((account) => !visited.has(account.accountId))
    .sort(sortByCode)
    .forEach((account) => visit(account, 0))

  return rows
}
