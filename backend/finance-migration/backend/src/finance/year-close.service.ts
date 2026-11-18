/**
 * Year close — post opening balances (A/L) to journal, lock closing FY, keep next FY open.
 */

import { DatabaseService } from '../database/database.service.js'
import { TrialBalanceRepository } from './trial-balance.repository.js'
import { JournalEntriesRepository } from './journal-entries.repository.js'
import { FiscalYearsService } from './fiscal-years.service.js'
import { BudgetsRepository } from './budgets.repository.js'

function formatDateYmd(date: unknown): string {
  if (!date) return ''
  if (typeof date === 'string') {
    const m = date.match(/^(\d{4}-\d{2}-\d{2})/)
    return m ? m[1] : date.split('T')[0]
  }
  if (date instanceof Date) {
    const y = date.getFullYear()
    const mo = String(date.getMonth() + 1).padStart(2, '0')
    const d = String(date.getDate()).padStart(2, '0')
    return `${y}-${mo}-${d}`
  }
  return ''
}

function periodEndDate(fyEnd: string): string {
  const today = new Date().toISOString().slice(0, 10)
  return today < fyEnd ? today : fyEnd
}

function dayAfter(iso: string): string {
  const d = new Date(`${iso}T12:00:00`)
  d.setDate(d.getDate() + 1)
  return d.toISOString().slice(0, 10)
}

function isAssetOrLiability(accountType: string): boolean {
  const t = String(accountType || '').trim().toLowerCase()
  return t.includes('asset') || t.includes('liabilit')
}

function isEquityAccountType(accountType: string): boolean {
  return String(accountType || '').trim().toLowerCase().includes('equity')
}

function isRetainedEarningsAccount(row: {
  account_name?: string
  account_code?: string
}): boolean {
  return (
    String(row.account_name || '').toLowerCase().includes('retained') ||
    String(row.account_code || '').toLowerCase().includes('retained')
  )
}

function closingNetFromTrialRow(row: {
  opening_debit?: number | null
  opening_credit?: number | null
  debit?: number | null
  credit?: number | null
}): number {
  return (
    (Number(row.opening_debit) || 0) -
    (Number(row.opening_credit) || 0) +
    (Number(row.debit) || 0) -
    (Number(row.credit) || 0)
  )
}

function accountTypeSortOrder(accountType: string): number {
  const t = String(accountType || '').trim().toLowerCase()
  if (t === 'assets' || t === 'asset' || t.includes('asset')) return 1
  if (t === 'liabilities' || t === 'liability' || t.includes('liabilit')) return 2
  if (t === 'equity' || t.includes('equity')) return 3
  if (t === 'income' || t === 'revenue' || t.includes('income') || t.includes('revenue')) return 4
  if (t === 'expenses' || t === 'expense' || t.includes('expense')) return 5
  return 6
}

function isIncomeAccountType(accountType: string): boolean {
  return accountTypeSortOrder(accountType) === 4
}

function isExpenseAccountType(accountType: string): boolean {
  return accountTypeSortOrder(accountType) === 5
}

function periodBalanceFromTrialRow(row: {
  balance?: number | null
  debit?: number | null
  credit?: number | null
}): number {
  if (row.balance != null && !Number.isNaN(Number(row.balance))) {
    return Number(row.balance)
  }
  return Number(row.debit ?? 0) - Number(row.credit ?? 0)
}

/** Retained earnings = total income − total expenses (positive → debit, negative → credit). */
function retainedEarningsFromTrialBalance(
  entries: Array<{ account_type: string; balance?: number | null; debit?: number | null; credit?: number | null }>,
): number {
  let totalIncome = 0
  let totalExpenses = 0
  for (const row of entries) {
    const periodBal = periodBalanceFromTrialRow(row)
    if (isIncomeAccountType(row.account_type)) {
      totalIncome += -periodBal
    } else if (isExpenseAccountType(row.account_type)) {
      totalExpenses += periodBal
    }
  }
  return Math.round((totalIncome - totalExpenses) * 10000) / 10000
}

export interface YearClosePayload {
  org_id: string
  closing_fiscal_year_id: string
  opening_fiscal_year_id: string
  remarks?: string
  created_by?: string
}

export class YearCloseService {
  private tbRepo: TrialBalanceRepository
  private jeRepo: JournalEntriesRepository
  private fyService: FiscalYearsService
  private budgetsRepo: BudgetsRepository

  constructor(private readonly db: DatabaseService) {
    this.tbRepo = new TrialBalanceRepository(db)
    this.jeRepo = new JournalEntriesRepository(db)
    this.fyService = new FiscalYearsService(db)
    this.budgetsRepo = new BudgetsRepository(db)
  }

  async closeAccountingYear(payload: YearClosePayload) {
    const {
      org_id: orgId,
      closing_fiscal_year_id: closingFyId,
      opening_fiscal_year_id: openingFyId,
      remarks,
      created_by: createdBy,
    } = payload

    const closingFy = await this.fyService.getFiscalYear(closingFyId)
    const openingFy = await this.fyService.getFiscalYear(openingFyId)

    if (!closingFy) throw new Error('Closing fiscal year not found')
    if (!openingFy) throw new Error('Opening fiscal year not found')
    if (Boolean(closingFy.is_closed)) throw new Error('Fiscal year is already closed')

    const closingEndDate = formatDateYmd(closingFy.end_date)
    const openingStart = formatDateYmd(openingFy.start_date)
    const expectedOpeningStart = dayAfter(closingEndDate)
    if (openingStart !== expectedOpeningStart) {
      throw new Error(
        `Opening fiscal year must start on ${expectedOpeningStart} (next day after closing year end ${closingEndDate}).`,
      )
    }

    const closingStart = formatDateYmd(closingFy.start_date)
    const closingEnd = periodEndDate(closingEndDate)
    const buId = closingFy.business_unit_id || openingFy.business_unit_id || null

    const { entries } = await this.tbRepo.getTrialBalance(orgId, {
      businessUnitId: buId || undefined,
      dateFrom: closingStart,
      dateTo: closingEnd,
      level: 'account',
    })

    const retainedSource = entries.find(isRetainedEarningsAccount)
    const retainedAccountId =
      retainedSource?.account_id ?? (await this.findRetainedEarningsAccountId(orgId, buId))
    const openingLines: Array<{ account_id: string; debit: number; credit: number; memo: string }> = []

    for (const row of entries) {
      const isPermanentBalanceAccount =
        isAssetOrLiability(row.account_type) || isEquityAccountType(row.account_type)
      if (!isPermanentBalanceAccount || row.account_id === retainedAccountId) continue

      const closingNet = closingNetFromTrialRow(row)

      if (Math.abs(closingNet) < 0.0001) continue

      if (closingNet > 0) {
        openingLines.push({
          account_id: row.account_id,
          debit: Math.round(closingNet * 10000) / 10000,
          credit: 0,
          memo: `Opening balance — ${row.account_name} (${row.account_code})`,
        })
      } else {
        openingLines.push({
          account_id: row.account_id,
          debit: 0,
          credit: Math.round(Math.abs(closingNet) * 10000) / 10000,
          memo: `Opening balance — ${row.account_name} (${row.account_code})`,
        })
      }
    }

    const retainedAdjustmentNet = -retainedEarningsFromTrialBalance(entries)
    if (Math.abs(retainedAdjustmentNet) >= 0.0001 && !retainedAccountId) {
      throw new Error('Configure a Retained Earnings account to post year-end profit/loss.')
    }

    if (retainedAccountId) {
      const retainedClosingNet =
        closingNetFromTrialRow(retainedSource || {}) + retainedAdjustmentNet
      if (Math.abs(retainedClosingNet) >= 0.0001) {
        openingLines.push({
          account_id: retainedAccountId,
          debit: retainedClosingNet > 0 ? Math.round(retainedClosingNet * 10000) / 10000 : 0,
          credit:
            retainedClosingNet < 0
              ? Math.round(Math.abs(retainedClosingNet) * 10000) / 10000
              : 0,
          memo: 'Year close — Retained Earnings opening balance and current-year result',
        })
      }
    }

    if (openingLines.length === 0) {
      throw new Error('No opening balances to post')
    }

    const totalDebit = openingLines.reduce((s, l) => s + l.debit, 0)
    const totalCredit = openingLines.reduce((s, l) => s + l.credit, 0)
    const diff = Math.round((totalDebit - totalCredit) * 10000) / 10000
    if (Math.abs(diff) >= 0.01) {
      throw new Error(
        `Opening journal is out of balance by ${Math.abs(diff).toFixed(4)} after retained earnings. Review account balances.`,
      )
    }

    const voucherNo = await this.generateVoucherNo(orgId, openingStart)
    const description =
      remarks?.trim() ||
      `Year close opening balances — ${closingFy.year_label || 'closed year'} → ${openingFy.year_label || 'new year'}`

    const journal = await this.jeRepo.createJournalEntry({
      voucher_no: voucherNo,
      reference_no: voucherNo,
      fiscal_year_id: openingFyId,
      transaction_date: openingStart,
      description,
      org_id: orgId,
      business_unit_id: buId || undefined,
      entry_type: 'Year Close Opening',
      status: 'Posted',
      created_by: createdBy,
      voucher_type_id: 1,
      lines: openingLines,
    })

    await this.jeRepo.postJournalEntry(journal.id)

    await this.fyService.updateFiscalYear(
      closingFyId,
      closingFy.year_label,
      closingStart,
      formatDateYmd(closingFy.end_date),
      closingFy.business_unit_id ?? null,
      closingFy.business_unit_name ?? null,
      true,
      createdBy ?? null,
    )

    await this.fyService.updateFiscalYear(
      openingFyId,
      openingFy.year_label,
      openingStart,
      formatDateYmd(openingFy.end_date),
      openingFy.business_unit_id ?? null,
      openingFy.business_unit_name ?? null,
      false,
      createdBy ?? null,
    )

    let budgetSeed: { budgetId: string; created: boolean; lineCount: number } | null = null
    if (buId) {
      try {
        budgetSeed = await this.budgetsRepo.createBudgetFromYearCloseIfAbsent({
          orgId,
          businessUnitId: buId,
          financialYearId: openingFyId,
          budgetName: `Year Close Budget — ${openingFy.year_label || openingStart}`,
          createdBy: createdBy ?? null,
          lines: openingLines.map((line) => ({
            accountId: line.account_id,
            previousBudget: line.debit > 0 ? line.debit : line.credit,
          })),
        })
      } catch (budgetErr) {
        console.warn('[YearCloseService] Budget seed skipped after year close:', budgetErr)
      }
    }

    return {
      journal_id: journal.id,
      voucher_no: journal.voucher_no,
      line_count: openingLines.length,
      closing_fiscal_year_id: closingFyId,
      opening_fiscal_year_id: openingFyId,
      budget_seed: budgetSeed,
    }
  }

  private async findRetainedEarningsAccountId(orgId: string, businessUnitId: string | null): Promise<string | null> {
    const result = await this.db.query(
      `SELECT id FROM chart_of_accounts
       WHERE org_id = $1::uuid
         AND is_group = FALSE
         AND ($2::uuid IS NULL OR business_unit_id = $2::uuid)
         AND (
           LOWER(name_en) LIKE '%retained%'
           OR LOWER(code) LIKE '%retained%'
         )
       ORDER BY code ASC
       LIMIT 1`,
      [orgId, businessUnitId],
    )
    return result.rows[0]?.id ?? null
  }

  private async generateVoucherNo(orgId: string, openingStart: string): Promise<string> {
    const prefix = `YC-${openingStart.slice(0, 4)}`
    const result = await this.db.query(
      `SELECT voucher_no FROM journal_entries
       WHERE org_id = $1::uuid AND voucher_no LIKE $2
       ORDER BY voucher_no DESC LIMIT 1`,
      [orgId, `${prefix}%`],
    )
    const last = result.rows[0]?.voucher_no as string | undefined
    if (!last) return `${prefix}-001`
    const m = last.match(/-(\d+)$/)
    const next = m ? parseInt(m[1], 10) + 1 : 1
    return `${prefix}-${String(next).padStart(3, '0')}`
  }
}
