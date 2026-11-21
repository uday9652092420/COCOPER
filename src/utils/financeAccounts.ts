export function isSystemFinanceAccount(code: string | null | undefined): boolean {
  return /^SYS-/i.test(code ?? '')
}

const SYSTEM_MAPPING_ACCOUNT_DESCRIPTIONS: Record<string, string> = {
  AS1000: 'Default inventory mapping account.',
  EX7000: 'Default cost of goods sold account.',
  EX7010: 'Default inventory adjustment mapping account.',
  IN6000: 'Default sales mapping account.',
}

export function isDefaultFinanceChartAccount(
  code: string | null | undefined,
  description: string | null | undefined,
): boolean {
  if (isSystemFinanceAccount(code)) return true
  return SYSTEM_MAPPING_ACCOUNT_DESCRIPTIONS[code ?? ''] === description?.trim()
}
