import { AppError } from '../../utils/AppError.js';

export type JournalLineInput = {
  accountId: string;
  branchId?: string | null;
  costCenter?: string | null;
  narration?: string;
  taxCategoryId?: string | null;
  taxableAmount?: string;
  taxAmount?: string;
  debit: string;
  credit: string;
};

const DECIMAL_PATTERN = /^\d{1,16}(?:\.\d{1,4})?$/;

export function decimalToUnits(value: unknown): bigint {
  const text = String(value ?? '');
  if (!DECIMAL_PATTERN.test(text)) {
    throw new AppError('Amounts must be non-negative decimals with at most four fractional digits.', 400);
  }
  const [whole, fraction = ''] = text.split('.');
  return BigInt(whole) * 10_000n + BigInt(fraction.padEnd(4, '0'));
}

export function unitsToDecimal(value: bigint): string {
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const whole = absolute / 10_000n;
  const fractional = String(absolute % 10_000n).padStart(4, '0');
  return `${negative ? '-' : ''}${whole}.${fractional}`;
}

export function validateAllocationAmount(
  amount: unknown,
  paymentRemaining: unknown,
  invoiceRemaining: unknown,
): string {
  const amountUnits = decimalToUnits(amount);
  if (amountUnits <= 0n) throw new AppError('Allocation amount must be greater than zero.', 400);
  if (amountUnits > decimalToUnits(paymentRemaining)) {
    throw new AppError('Allocation exceeds the payment amount that remains available.', 409, undefined, 'PAYMENT_ALLOCATION_LIMIT');
  }
  if (amountUnits > decimalToUnits(invoiceRemaining)) {
    throw new AppError('Allocation exceeds the invoice balance that remains outstanding.', 409, undefined, 'INVOICE_ALLOCATION_LIMIT');
  }
  return String(amount);
}

export function validateJournalLines(lines: unknown, requireBalanced = true): JournalLineInput[] {
  if (!Array.isArray(lines) || lines.length < 2) {
    throw new AppError('A journal must contain at least two lines.', 400);
  }

  const normalized = lines.map((value): JournalLineInput => {
    if (!value || typeof value !== 'object') throw new AppError('Invalid journal line.', 400);
    const line = value as Record<string, unknown>;
    const accountId = String(line.accountId ?? '').trim();
    const debit = String(line.debit ?? '0');
    const credit = String(line.credit ?? '0');
    const debitUnits = decimalToUnits(debit);
    const creditUnits = decimalToUnits(credit);
    const taxableAmount = String(line.taxableAmount ?? '0');
    const taxAmount = String(line.taxAmount ?? '0');
    decimalToUnits(taxableAmount);
    decimalToUnits(taxAmount);
    if (!accountId || (debitUnits === 0n && creditUnits === 0n) || (debitUnits > 0n && creditUnits > 0n)) {
      throw new AppError('Each journal line requires an account and exactly one non-zero debit or credit.', 400);
    }
    return {
      accountId,
      branchId: line.branchId ? String(line.branchId) : null,
      costCenter: line.costCenter ? String(line.costCenter).trim() : null,
      narration: String(line.narration ?? ''),
      taxCategoryId: line.taxCategoryId ? String(line.taxCategoryId) : null,
      taxableAmount,
      taxAmount,
      debit,
      credit,
    };
  });

  const totals = normalized.reduce(
    (result, line) => ({
      debit: result.debit + decimalToUnits(line.debit),
      credit: result.credit + decimalToUnits(line.credit),
    }),
    { debit: 0n, credit: 0n },
  );
  if (requireBalanced && (totals.debit <= 0n || totals.debit !== totals.credit)) {
    throw new AppError('Journal debit and credit totals must be equal and greater than zero.', 400, {
      debitUnits: totals.debit.toString(),
      creditUnits: totals.credit.toString(),
    }, 'JOURNAL_NOT_BALANCED');
  }
  return normalized;
}

export function requiredText(value: unknown, label: string, maxLength: number): string {
  const text = String(value ?? '').trim();
  if (!text || text.length > maxLength) {
    throw new AppError(`${label} is required and must be at most ${maxLength} characters.`, 400);
  }
  return text;
}

export function validDate(value: unknown, label = 'Date'): string {
  const date = String(value ?? '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) {
    throw new AppError(`${label} must be a valid YYYY-MM-DD date.`, 400);
  }
  if (new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date) {
    throw new AppError(`${label} must be a valid YYYY-MM-DD date.`, 400);
  }
  return date;
}
