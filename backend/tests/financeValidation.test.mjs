import assert from 'node:assert/strict';
import test from 'node:test';

const { decimalToUnits, validDate, validateAllocationAmount, validateJournalLines } = await import('../src/modules/finance/finance.validation.ts');

test('finance decimal parsing keeps four fractional places exactly', () => {
  assert.equal(decimalToUnits('12.3401'), 123401n);
  assert.equal(decimalToUnits('0.0001'), 1n);
  assert.throws(() => decimalToUnits('1e3'), /Amounts must be non-negative decimals/);
  assert.throws(() => decimalToUnits('-0.01'), /Amounts must be non-negative decimals/);
});

test('journal validation accepts equal debits and credits', () => {
  assert.equal(validateJournalLines([
    { accountId: 'cash', debit: '100.0001', credit: '0' },
    { accountId: 'income', debit: '0', credit: '100.0001' },
  ]).length, 2);
});

test('journal validation rejects unbalanced lines and invalid single-line sides', () => {
  assert.throws(() => validateJournalLines([
    { accountId: 'cash', debit: '100', credit: '0' },
    { accountId: 'income', debit: '0', credit: '99.99' },
  ]), (error) => error.code === 'JOURNAL_NOT_BALANCED');
  assert.throws(() => validateJournalLines([
    { accountId: 'cash', debit: '100', credit: '100' },
    { accountId: 'income', debit: '0', credit: '0' },
  ]), /exactly one non-zero debit or credit/);
});

test('unbalanced draft rows may be saved but cannot pass posting validation', () => {
  const lines = [
    { accountId: 'cash', debit: '100', credit: '0' },
    { accountId: 'income', debit: '0', credit: '80' },
  ];
  assert.equal(validateJournalLines(lines, false).length, 2);
  assert.throws(() => validateJournalLines(lines), (error) => error.code === 'JOURNAL_NOT_BALANCED');
});

test('date validation rejects calendar rollover dates', () => {
  assert.equal(validDate('2026-02-28'), '2026-02-28');
  assert.throws(() => validDate('2026-02-31'), /valid YYYY-MM-DD date/);
});

test('allocation amount cannot exceed available payment credit or invoice balance', () => {
  assert.equal(validateAllocationAmount('12.3400', '12.3400', '20.0000'), '12.3400');
  assert.throws(
    () => validateAllocationAmount('12.3401', '12.3400', '20.0000'),
    (error) => error.code === 'PAYMENT_ALLOCATION_LIMIT',
  );
  assert.throws(
    () => validateAllocationAmount('12.3401', '20.0000', '12.3400'),
    (error) => error.code === 'INVOICE_ALLOCATION_LIMIT',
  );
});
