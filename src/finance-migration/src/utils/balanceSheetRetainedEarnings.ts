export function isRetainedEarningsAccount(accountName: string, subType?: string): boolean {
  return (!subType || subType === 'Account') &&
    /^retained earnings?$/i.test(accountName.trim())
}

export function getBalanceSheetAccountAmount(
  accountName: string,
  subType: string | undefined,
  ledgerBalance: number | string,
  netProfit: number | null,
): number {
  return netProfit !== null && isRetainedEarningsAccount(accountName, subType)
    ? netProfit
    : Number(ledgerBalance)
}
