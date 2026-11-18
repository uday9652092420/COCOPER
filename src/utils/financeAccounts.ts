export function isSystemFinanceAccount(code: string | null | undefined): boolean {
  return /^SYS-/i.test(code ?? '')
}
