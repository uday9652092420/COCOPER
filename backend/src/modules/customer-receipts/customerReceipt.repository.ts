import { randomUUID } from 'node:crypto';
import { pool } from '../../config/db.js';
import type {
  CreateCustomerReceiptInput,
  CustomerReceipt,
  SupplierReceipt,
  SupplierReceiptInput,
  UpdateCustomerReceiptInput,
} from './customerReceipt.types.js';
import { AppError } from '../../utils/AppError.js';
import {
  decimalToUnits,
  unitsToDecimal,
  validateJournalLines,
  type JournalLineInput,
} from '../finance/finance.validation.js';

function isSupplierReceiptNumberConflict(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('code' in error)) return false;
  const databaseError = error as { code?: string; constraint?: string };
  return databaseError.code === '23505' && databaseError.constraint === 'idx_supplier_receipts_org_number';
}

async function syncDirectSaleOutstandingAmounts(customerId: string, organizationId?: string | null): Promise<void> {
  const salesResult = await pool.query(
    `
      SELECT id, invoice_no, customer_id, total_amount, sale_date
      FROM direct_sales
      WHERE customer_id = $1 AND organization_id = $2
      ORDER BY sale_date ASC, created_at ASC, id ASC
    `,
    [customerId, organizationId ?? null]
  );

  if (!salesResult.rows.length) return;

  const sales = salesResult.rows.map((row) => ({
    id: row.id,
    invoiceNo: row.invoice_no,
    totalAmount: decimalToUnits(row.total_amount ?? '0'),
  }));

  const receiptsResult = await pool.query(
    `
      SELECT invoice_no, amount, invoice_mode
      FROM customer_receipts
      WHERE customer_id = $1 AND organization_id = $2
    `,
    [customerId, organizationId ?? null]
  );
  const invoiceIds = sales.map((sale) => String(sale.id));
  const allocationsResult = await pool.query(
    `SELECT invoice_id AS "invoiceId", amount
     FROM finance_invoice_allocations
     WHERE organization_id = $1 AND account_type = 'AR' AND invoice_id = ANY($2::text[])`,
    [organizationId, invoiceIds],
  );

  const paidByInvoice = new Map<string, bigint>();
  let cumulativeReceipts = 0n;

  for (const row of receiptsResult.rows) {
    const amount = decimalToUnits(row.amount ?? '0')
    if (row.invoice_no) {
      const invoice = sales.find((sale) => sale.invoiceNo === row.invoice_no)
      if (invoice) paidByInvoice.set(String(invoice.id), (paidByInvoice.get(String(invoice.id)) ?? 0n) + amount)
    } else if (row.invoice_mode === 'Cumulative') {
      cumulativeReceipts += amount
    }
  }
  for (const allocation of allocationsResult.rows) {
    const invoiceId = String(allocation.invoiceId)
    paidByInvoice.set(invoiceId, (paidByInvoice.get(invoiceId) ?? 0n) + decimalToUnits(allocation.amount ?? '0'))
  }

  let remainingCumulative = cumulativeReceipts

  for (const sale of sales) {
    const invoicePaid = paidByInvoice.get(String(sale.id)) ?? 0n
    let outstandingAmount = sale.totalAmount > invoicePaid ? sale.totalAmount - invoicePaid : 0n

    if (remainingCumulative > 0n) {
      const applied = remainingCumulative < outstandingAmount ? remainingCumulative : outstandingAmount
      outstandingAmount -= applied
      remainingCumulative -= applied
    }

    const fullyPaid = outstandingAmount === 0n

    await pool.query(
      `UPDATE direct_sales
       SET outstanding_amount = $1,
           customer_receipt_status = $2
       WHERE id = $3 AND organization_id = $4`,
      [unitsToDecimal(outstandingAmount), fullyPaid, sale.id, organizationId ?? null]
    );
  }
}

export async function listCustomerReceiptsRepo(organizationId?: string | null): Promise<CustomerReceipt[]> {
  const { rows } = await pool.query(
    `
      SELECT
        cr.id,
        cr.receipt_no,
        cr.customer_id,
        c.name AS customer_name,
        TO_CHAR(cr.receipt_date, 'YYYY-MM-DD') AS receipt_date,
        cr.invoice_mode,
        cr.invoice_no,
        cr.amount,
        cr.payment_mode,
        cr.bank_account_id,
        (
          SELECT journal.id
          FROM finance_journals journal
          WHERE journal.organization_id = cr.organization_id
            AND journal.source_type = 'customer-receipt'
            AND journal.source_id = cr.id
          LIMIT 1
        ) AS journal_id,
        EXISTS (
          SELECT 1
          FROM finance_journals journal
          WHERE journal.organization_id = cr.organization_id
            AND journal.source_type = 'customer-receipt'
            AND journal.source_id = cr.id
            AND journal.status = 'Posted'
        ) AS voucher_posted,
        cr.remarks,
        cr.approved,
        cr.attachment_names,
        cr.attachment_files,
        cr.organization_id,
        TO_CHAR(cr.created_at, 'YYYY-MM-DD HH24:MI:SS') AS created_at
      FROM customer_receipts cr
      LEFT JOIN customers c ON c.id = cr.customer_id
      WHERE cr.organization_id = $1
      ORDER BY cr.receipt_date DESC, cr.created_at DESC, cr.receipt_no DESC
    `,
    [organizationId ?? null]
  );

  return rows as CustomerReceipt[];
}

export async function getCumulativeCustomerReceiptSummaryRepo(
  customerId: string,
  organizationId: string,
  excludeReceiptId?: string | null,
): Promise<{ customerId: string; totalInvoices: number; paid: number; outstanding: number }> {
  const [salesResult, receiptsResult] = await Promise.all([
    pool.query(
      `SELECT id, invoice_no, total_amount, sale_date, created_at
       FROM direct_sales
       WHERE customer_id = $1 AND organization_id = $2 AND approved = TRUE
         AND EXISTS (
           SELECT 1
           FROM finance_journals journal
           WHERE journal.organization_id = direct_sales.organization_id
             AND journal.source_type = 'direct-sale'
             AND journal.source_id = direct_sales.id
             AND journal.status = 'Posted'
         )
       ORDER BY sale_date ASC, created_at ASC, id ASC`,
      [customerId, organizationId]
    ),
    pool.query(
      `SELECT invoice_no, amount, invoice_mode
       FROM customer_receipts
       WHERE customer_id = $1 AND organization_id = $2
         AND ($3::text IS NULL OR id <> $3)`,
      [customerId, organizationId, excludeReceiptId ?? null]
    ),
  ]);

  const sales = salesResult.rows;
  const receipts = receiptsResult.rows;
  let remainingCumulative = receipts
    .filter((receipt) => receipt.invoice_mode === 'Cumulative')
    .reduce((sum, receipt) => sum + Math.max(0, Number(receipt.amount ?? 0)), 0);

  let totalInvoices = 0;
  let paid = 0;
  for (const sale of sales) {
    const total = Math.max(0, Number(sale.total_amount ?? 0));
    const directPaid = receipts
      .filter((receipt) => receipt.invoice_no && (receipt.invoice_no === sale.invoice_no || receipt.invoice_no === sale.id))
      .reduce((sum, receipt) => sum + Math.max(0, Number(receipt.amount ?? 0)), 0);
    const outstandingBeforeCumulative = Math.max(0, total - directPaid);
    const cumulativeApplied = Math.min(remainingCumulative, outstandingBeforeCumulative);
    totalInvoices += total;
    paid += Math.min(total, directPaid + cumulativeApplied);
    remainingCumulative = Math.max(0, remainingCumulative - cumulativeApplied);
  }

  return {
    customerId,
    totalInvoices,
    paid,
    outstanding: Math.max(0, totalInvoices - paid),
  };
}

function formatNextReceiptNo(nextNumber: unknown): string {
  const nextNo = Number(nextNumber ?? 1);
  return `RCP-${String(nextNo).padStart(2, '0')}`;
}

async function getNextReceiptNo(client: import('pg').PoolClient, organizationId: string): Promise<string> {
  const { rows } = await client.query(
    `SELECT COALESCE(MAX(CAST(SUBSTRING(receipt_no FROM '([0-9]+)$') AS INTEGER)), 0) + 1 AS next_no
     FROM customer_receipts
     WHERE organization_id = $1`,
    [organizationId]
  );

  return formatNextReceiptNo(rows[0]?.next_no);
}

export async function getNextReceiptNoRepo(organizationId: string): Promise<string> {
  const { rows } = await pool.query(
    `SELECT COALESCE(MAX(CAST(SUBSTRING(receipt_no FROM '([0-9]+)$') AS INTEGER)), 0) + 1 AS next_no
     FROM customer_receipts
     WHERE organization_id = $1`,
    [organizationId]
  );

  return formatNextReceiptNo(rows[0]?.next_no);
}

export async function getCustomerReceiptsByCustomerRepo(customerId: string, organizationId?: string | null): Promise<CustomerReceipt[]> {
  const { rows } = await pool.query(
    `
      SELECT
        cr.id,
        cr.receipt_no,
        cr.customer_id,
        c.name AS customer_name,
        TO_CHAR(cr.receipt_date, 'YYYY-MM-DD') AS receipt_date,
        cr.invoice_mode,
        cr.invoice_no,
        cr.amount,
        cr.payment_mode,
        cr.bank_account_id,
        (
          SELECT journal.id
          FROM finance_journals journal
          WHERE journal.organization_id = cr.organization_id
            AND journal.source_type = 'customer-receipt'
            AND journal.source_id = cr.id
          LIMIT 1
        ) AS journal_id,
        cr.remarks,
        cr.approved,
        cr.attachment_names,
        cr.attachment_files,
        cr.organization_id
      FROM customer_receipts cr
      LEFT JOIN customers c ON c.id = cr.customer_id
      WHERE cr.customer_id = $1 AND cr.organization_id = $2
      ORDER BY cr.receipt_date DESC, cr.receipt_no DESC
    `,
    [customerId, organizationId ?? null]
  );

  return rows as CustomerReceipt[];
}

export async function createCustomerReceiptRepo(payload: CreateCustomerReceiptInput): Promise<CustomerReceipt> {
  const organizationId = payload.organization_id;
  if (!organizationId) {
    throw new AppError('Organization is required to create a customer receipt.', 400);
  }

  const client = await pool.connect();
  let receipt: CustomerReceipt;
  try {
    await client.query('BEGIN');
    const organization = await client.query(
      'SELECT id FROM organizations WHERE id = $1 FOR UPDATE',
      [organizationId]
    );
    if (!organization.rows.length) {
      throw new AppError('Organization not found.', 404);
    }

    const receiptNo = payload.receipt_no?.trim() || await getNextReceiptNo(client, organizationId);
    const duplicate = await client.query(
      'SELECT 1 FROM customer_receipts WHERE organization_id = $1 AND receipt_no = $2 LIMIT 1',
      [organizationId, receiptNo]
    );
    if (duplicate.rows.length) {
      throw new AppError(
        'A customer receipt with this number already exists in this organization.',
        409,
        { receiptNo },
        'CUSTOMER_RECEIPT_NUMBER_CONFLICT'
      );
    }

    const { rows } = await client.query(
      `
      INSERT INTO customer_receipts (
        id,
        receipt_no,
        customer_id,
        customer_name,
        receipt_date,
        invoice_mode,
        invoice_no,
        amount,
        payment_mode,
        bank_account_id,
        remarks,
        approved,
        attachment_names,
        attachment_files,
        organization_id,
        created_at
      )
      VALUES (
        gen_random_uuid()::text,
        $1,
        $2,
        (SELECT name FROM customers WHERE id = $2),
        $3,
        $4,
        $5,
        $6,
        $7,
        $8,
        $9,
        FALSE,
        $10,
        $11,
        $12,
        CURRENT_TIMESTAMP
      )
      RETURNING
        id,
        receipt_no,
        customer_id,
        customer_name,
        TO_CHAR(receipt_date, 'YYYY-MM-DD') AS receipt_date,
        invoice_mode,
        invoice_no,
        amount,
        payment_mode,
        bank_account_id,
        remarks,
        approved,
        attachment_names,
        attachment_files,
        organization_id,
        TO_CHAR(created_at, 'YYYY-MM-DD HH24:MI:SS') AS created_at
      `,
      [
        receiptNo,
        payload.customer_id,
        payload.receipt_date,
        payload.invoice_mode ?? 'Invoice by Invoice',
        payload.invoice_no ?? null,
        Number(payload.amount ?? 0),
        payload.payment_mode ?? 'Cash',
        payload.bank_account_id ?? null,
        payload.remarks ?? null,
        payload.attachment_names ?? null,
        payload.attachment_files ?? null,
        organizationId,
      ]
    );

    receipt = rows[0] as CustomerReceipt;
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    const databaseError = error as { code?: unknown; constraint?: unknown };
    if (
      databaseError.code === '23505' &&
      (databaseError.constraint === 'idx_customer_receipts_org_receipt_no' ||
        databaseError.constraint === 'customer_receipts_receipt_no_key')
    ) {
      throw new AppError(
        'A customer receipt with this number conflicts with an existing receipt.',
        409,
        undefined,
        'CUSTOMER_RECEIPT_NUMBER_CONFLICT'
      );
    }
    throw error;
  } finally {
    client.release();
  }

  if (receipt?.customer_id) {
    await syncDirectSaleOutstandingAmounts(receipt.customer_id, receipt.organization_id ?? null);
  }

  return receipt;
}

export async function updateCustomerReceiptRepo(
  id: string,
  payload: UpdateCustomerReceiptInput,
  organizationId: string,
): Promise<CustomerReceipt | null> {
  const existing = await pool.query(
    'SELECT customer_id, organization_id FROM customer_receipts WHERE id = $1 AND organization_id = $2',
    [id, organizationId]
  );

  const previousCustomerId = existing.rows[0]?.customer_id ?? null;
  const previousOrganizationId = existing.rows[0]?.organization_id ?? null;

  const { rows } = await pool.query(
    `
      UPDATE customer_receipts
      SET
        receipt_no = $1,
        customer_id = $2,
        customer_name = COALESCE((SELECT name FROM customers WHERE id = $2 AND organization_id = $13), customer_name),
        receipt_date = $3,
        invoice_mode = $4,
        invoice_no = $5,
        amount = $6,
        payment_mode = $7,
        bank_account_id = $8,
        remarks = $9,
        attachment_names = $10,
        attachment_files = $11
      WHERE id = $12 AND organization_id = $13 AND approved = FALSE
      RETURNING
        id,
        receipt_no,
        customer_id,
        customer_name,
        TO_CHAR(receipt_date, 'YYYY-MM-DD') AS receipt_date,
        invoice_mode,
        invoice_no,
        amount,
        payment_mode,
        bank_account_id,
        remarks,
        attachment_names,
        attachment_files,
        organization_id,
        TO_CHAR(created_at, 'YYYY-MM-DD') AS created_at
    `,
    [
      payload.receipt_no,
      payload.customer_id,
      payload.receipt_date,
      payload.invoice_mode ?? 'Invoice by Invoice',
      payload.invoice_no ?? null,
      Number(payload.amount ?? 0),
      payload.payment_mode ?? 'Cash',
      payload.bank_account_id ?? null,
      payload.remarks ?? null,
      payload.attachment_names ?? null,
      payload.attachment_files ?? null,
      id,
      organizationId,
    ]
  );

  const updated = rows[0] ?? null;

  if (updated?.customer_id) {
    await syncDirectSaleOutstandingAmounts(updated.customer_id, updated.organization_id ?? null);
  }

  if (previousCustomerId && previousCustomerId !== updated?.customer_id) {
    await syncDirectSaleOutstandingAmounts(previousCustomerId, previousOrganizationId ?? null);
  }

  return updated;
}

export async function deleteCustomerReceiptRepo(id: string, organizationId: string): Promise<boolean> {
  const { rows } = await pool.query(
    `DELETE FROM customer_receipts
     WHERE id = $1 AND organization_id = $2 AND approved = FALSE
     RETURNING customer_id, organization_id`,
    [id, organizationId]
  );
  const deletedReceipt = rows[0];
  if (!deletedReceipt) return false;

  if (deletedReceipt.customer_id) {
    await syncDirectSaleOutstandingAmounts(
      deletedReceipt.customer_id,
      deletedReceipt.organization_id ?? null,
    );
  }
  return true;
}

type ReceiptKind = 'customer' | 'supplier';

type ReceiptApprovalInput = {
  id: string;
  organizationId: string;
  userId: string;
  branchId: string | null;
};

async function getNextReceiptVoucherNumber(
  client: import('pg').PoolClient,
  organizationId: string,
): Promise<string> {
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`coa:${organizationId}`]);
  const { rows: settings } = await client.query(
    'SELECT voucher_prefix FROM finance_settings WHERE organization_id = $1',
    [organizationId],
  );
  const prefix = String(settings[0]?.voucher_prefix || 'JV');
  const { rows } = await client.query(
    `SELECT COALESCE(MAX(NULLIF(substring(voucher_number FROM length($2) + 1), '')::bigint), 0) + 1 AS next
     FROM finance_journals WHERE organization_id = $1 AND voucher_number LIKE $2 || '%'`,
    [organizationId, `${prefix}-`],
  );
  return `${prefix}-${String(rows[0].next).padStart(6, '0')}`;
}

async function approveReceiptAndPostJournal(
  kind: ReceiptKind,
  input: ReceiptApprovalInput,
): Promise<CustomerReceipt | SupplierReceipt | null> {
  const isCustomerReceipt = kind === 'customer';
  const receiptTable = isCustomerReceipt ? 'customer_receipts' : 'supplier_receipts';
  const partyTable = isCustomerReceipt ? 'customers' : 'suppliers';
  const partyIdColumn = isCustomerReceipt ? 'customer_id' : 'supplier_id';
  const partyNameColumn = isCustomerReceipt ? 'customer_name' : 'supplier_name';
  const sourceType = isCustomerReceipt ? 'customer-receipt' : 'supplier-receipt';
  const partyLabel = isCustomerReceipt ? 'Customer' : 'Supplier';
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const { rows: receiptRows } = await client.query(
      `SELECT receipt.id, receipt.receipt_no, receipt.${partyIdColumn},
              party.name AS ${partyNameColumn},
              TO_CHAR(receipt.receipt_date, 'YYYY-MM-DD') AS receipt_date,
              receipt.amount::text AS amount, receipt.payment_mode, receipt.bank_account_id,
              (
                SELECT journal.id
                FROM finance_journals journal
                WHERE journal.organization_id = receipt.organization_id
                  AND journal.source_type = '${sourceType}'
                  AND journal.source_id = receipt.id
                LIMIT 1
              ) AS journal_id,
              receipt.approved, receipt.invoice_mode, receipt.invoice_no, receipt.remarks,
              receipt.attachment_names, receipt.attachment_files, receipt.organization_id,
              TO_CHAR(receipt.created_at, 'YYYY-MM-DD HH24:MI:SS') AS created_at
       FROM ${receiptTable} receipt
       LEFT JOIN ${partyTable} party
         ON party.id = receipt.${partyIdColumn} AND party.organization_id = receipt.organization_id
       WHERE receipt.id = $1 AND receipt.organization_id = $2
       FOR UPDATE OF receipt`,
      [input.id, input.organizationId],
    );
    const receipt = receiptRows[0];
    if (!receipt) {
      await client.query('COMMIT');
      return null;
    }

    const { rows: existingJournals } = await client.query(
      `SELECT id, status FROM finance_journals
       WHERE organization_id = $1 AND source_type = $2 AND source_id = $3
       FOR UPDATE`,
      [input.organizationId, sourceType, input.id],
    );
    if (receipt.approved) {
      if (existingJournals[0]?.status === 'Posted') {
        await client.query('COMMIT');
        return receipt as CustomerReceipt | SupplierReceipt;
      }
      throw new AppError(
        'This receipt was already approved without a posted finance voucher. It must be reviewed before re-approval.',
        409,
      );
    }
    if (existingJournals.length) {
      throw new AppError('A finance voucher already exists for this receipt.', 409);
    }

    if (!receipt.bank_account_id) {
      throw new AppError('Select a Cash or Bank account before approving this receipt.', 400);
    }
    const expectedBankAccountType = receipt.payment_mode === 'Cash' ? 'Cash' : 'Bank';
    const { rows: bankAccounts } = await client.query(
      `SELECT bank_account.id, bank_account.name, bank_account.account_type AS "accountType",
              bank_account.currency_id AS "currencyId",
              ledger.id AS "ledgerAccountId", ledger.code AS "ledgerAccountCode",
              ledger.name AS "ledgerAccountName"
       FROM finance_bank_accounts bank_account
       JOIN finance_currencies currency
         ON currency.id = bank_account.currency_id
        AND currency.organization_id = bank_account.organization_id
        AND currency.code = 'INR' AND currency.is_active = TRUE
       LEFT JOIN finance_accounts ledger
         ON ledger.id = bank_account.ledger_account_id
        AND ledger.organization_id = bank_account.organization_id
        AND ledger.is_active = TRUE AND ledger.account_type = 'Assets'
       WHERE bank_account.id = $1 AND bank_account.organization_id = $2
         AND bank_account.is_active = TRUE`,
      [receipt.bank_account_id, input.organizationId],
    );
    const bankAccount = bankAccounts[0];
    if (!bankAccount || bankAccount.accountType !== expectedBankAccountType) {
      throw new AppError(`Select an active ${expectedBankAccountType} account from Bank & Cash Accounts.`, 400);
    }
    if (!bankAccount.ledgerAccountId) {
      throw new AppError('Assign an active ledger account to the selected Bank & Cash account before approval.', 409);
    }

    const accountSql = isCustomerReceipt
      ? `SELECT party.name AS "partyName", account.id AS "accountId",
                account.code AS "accountCode", account.name AS "accountName"
         FROM customers party
         LEFT JOIN finance_account_mappings mapping
           ON mapping.organization_id = party.organization_id
          AND mapping.transaction_type = 'Sales'
         JOIN finance_accounts account
           ON account.id = COALESCE(party.account_receivable_id, mapping.debit_account_id)
          AND account.organization_id = party.organization_id
          AND account.account_type = 'Assets' AND account.is_active = TRUE
         WHERE party.id = $1 AND party.organization_id = $2`
      : `SELECT party.name AS "partyName", account.id AS "accountId",
                account.code AS "accountCode", account.name AS "accountName"
         FROM suppliers party
         LEFT JOIN finance_account_mappings mapping
           ON mapping.organization_id = party.organization_id
          AND mapping.transaction_type = 'Purchase'
         JOIN finance_accounts account
           ON account.id = COALESCE(party.account_id, mapping.credit_account_id)
          AND account.organization_id = party.organization_id
          AND account.account_type = 'Liabilities' AND account.is_active = TRUE
         WHERE party.id = $1 AND party.organization_id = $2`;
    const { rows: partyAccounts } = await client.query(
      accountSql,
      [receipt[partyIdColumn], input.organizationId],
    );
    const partyAccount = partyAccounts[0];
    if (!partyAccount) {
      throw new AppError(
        `Configure an active ${isCustomerReceipt ? 'Accounts Receivable' : 'Accounts Payable'} account for this ${partyLabel.toLowerCase()} before approval.`,
        409,
      );
    }

    const { rows: closedPeriods } = await client.query(
      `SELECT 1 FROM finance_periods
       WHERE organization_id = $1 AND $2::date BETWEEN start_date AND end_date
         AND status = 'Closed'
       LIMIT 1`,
      [input.organizationId, receipt.receipt_date],
    );
    if (closedPeriods.length) {
      throw new AppError('This financial period is closed.', 409, undefined, 'FINANCE_PERIOD_CLOSED');
    }

    const amount = String(receipt.amount);
    const narration = `${partyLabel} Receipt ${receipt.receipt_no}`;
    const bankLine: JournalLineInput = {
      accountId: bankAccount.ledgerAccountId,
      branchId: input.branchId,
      narration,
      debit: amount,
      credit: '0',
    };
    const partyLine: JournalLineInput = {
      accountId: partyAccount.accountId,
      branchId: input.branchId,
      narration: `${narration} - ${partyAccount.partyName ?? receipt[partyNameColumn] ?? ''}`,
      debit: '0',
      credit: amount,
    };
    const lines: JournalLineInput[] = validateJournalLines([bankLine, partyLine]);

    const journalId = randomUUID();
    const voucherNumber = await getNextReceiptVoucherNumber(client, input.organizationId);
    await client.query(
      `INSERT INTO finance_journals
         (id, organization_id, branch_id, voucher_number, entry_date, reference, description,
          status, source_type, source_id, created_by, posted_by, posted_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'Posted', $8, $9, $10, $10, NOW())`,
      [journalId, input.organizationId, input.branchId, voucherNumber, receipt.receipt_date,
        receipt.receipt_no, narration, sourceType, input.id, input.userId],
    );
    for (const [index, line] of lines.entries()) {
      await client.query(
        `INSERT INTO finance_journal_lines
           (organization_id, journal_id, line_number, account_id, branch_id, cost_center, narration,
            debit, credit, tax_category_id, taxable_amount, tax_amount)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::numeric, $9::numeric, $10, $11::numeric, $12::numeric)`,
        [input.organizationId, journalId, index + 1, line.accountId, input.branchId,
          line.costCenter ?? null, line.narration ?? '', line.debit, line.credit,
          line.taxCategoryId ?? null, line.taxableAmount ?? '0', line.taxAmount ?? '0'],
      );
    }

    const { rows: approvedRows } = await client.query(
      `UPDATE ${receiptTable}
       SET approved = TRUE
       WHERE id = $1 AND organization_id = $2
       RETURNING id, receipt_no, ${partyIdColumn},
         ${isCustomerReceipt ? 'customer_name' : 'supplier_name'},
         TO_CHAR(receipt_date, 'YYYY-MM-DD') AS receipt_date,
         invoice_mode, invoice_no, amount, payment_mode, bank_account_id,
         remarks, approved, attachment_names, attachment_files, organization_id,
         TO_CHAR(created_at, 'YYYY-MM-DD HH24:MI:SS') AS created_at`,
      [input.id, input.organizationId],
    );
    await client.query('COMMIT');
    return { ...approvedRows[0], journal_id: journalId } as CustomerReceipt | SupplierReceipt;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function approveCustomerReceiptRepo(
  input: ReceiptApprovalInput,
): Promise<CustomerReceipt | null> {
  return await approveReceiptAndPostJournal('customer', input) as CustomerReceipt | null;
}

export async function listSupplierReceiptsRepo(organizationId: string): Promise<SupplierReceipt[]> {
  const { rows } = await pool.query(
    `SELECT receipt.id, receipt.receipt_no, receipt.supplier_id, receipt.supplier_name,
            TO_CHAR(receipt.receipt_date, 'YYYY-MM-DD') AS receipt_date,
            receipt.invoice_mode, receipt.invoice_no, receipt.amount, receipt.payment_mode,
           receipt.bank_account_id,
           (
             SELECT journal.id
             FROM finance_journals journal
             WHERE journal.organization_id = receipt.organization_id
               AND journal.source_type = 'supplier-receipt'
               AND journal.source_id = receipt.id
             LIMIT 1
           ) AS journal_id,
           receipt.remarks, receipt.approved,
            receipt.attachment_names, receipt.attachment_files,
            receipt.organization_id, TO_CHAR(receipt.created_at, 'YYYY-MM-DD HH24:MI:SS') AS created_at
     FROM supplier_receipts receipt
     LEFT JOIN suppliers supplier
       ON supplier.id = receipt.supplier_id AND supplier.organization_id = receipt.organization_id
     WHERE receipt.organization_id = $1
     ORDER BY receipt.receipt_date DESC, receipt.created_at DESC, receipt.receipt_no DESC`,
    [organizationId],
  );
  return rows as SupplierReceipt[];
}

export async function getNextSupplierReceiptNoRepo(organizationId: string): Promise<string> {
  const { rows } = await pool.query(
    `SELECT COALESCE(MAX(CAST(SUBSTRING(receipt_no FROM '([0-9]+)$') AS INTEGER)), 0) + 1 AS next_no
     FROM supplier_receipts
     WHERE organization_id = $1`,
    [organizationId],
  );
  return `SRCP-${String(Number(rows[0]?.next_no ?? 1)).padStart(2, '0')}`;
}

export async function createSupplierReceiptRepo(
  payload: SupplierReceiptInput,
  organizationId: string,
): Promise<SupplierReceipt> {
  const supplierResult = await pool.query(
    `SELECT name FROM suppliers WHERE id = $1 AND organization_id = $2`,
    [payload.supplier_id, organizationId],
  );
  if (!supplierResult.rows[0]) {
    throw new AppError('Supplier not found for this organization.', 404);
  }

  if (payload.invoice_mode === 'Invoice by Invoice') {
    const invoiceResult = await pool.query(
      `SELECT 1 FROM purchase_invoices
       WHERE invoice_no = $1 AND supplier_id = $2 AND organization_id = $3
       LIMIT 1`,
      [payload.invoice_no, payload.supplier_id, organizationId],
    );
    if (!invoiceResult.rows.length) {
      throw new AppError('Purchase invoice not found for this supplier.', 404);
    }
  }

  try {
    const { rows } = await pool.query(
      `INSERT INTO supplier_receipts
       (id, receipt_no, supplier_id, supplier_name, receipt_date, invoice_mode, invoice_no,
        amount, payment_mode, bank_account_id, remarks, attachment_names, attachment_files, organization_id)
     VALUES (gen_random_uuid()::text,$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
     RETURNING id, receipt_no, supplier_id, supplier_name,
       TO_CHAR(receipt_date, 'YYYY-MM-DD') AS receipt_date, invoice_mode, invoice_no, amount,
       payment_mode, bank_account_id, remarks, approved, attachment_names, attachment_files, organization_id,
       TO_CHAR(created_at, 'YYYY-MM-DD HH24:MI:SS') AS created_at`,
      [
        payload.receipt_no,
        payload.supplier_id,
        supplierResult.rows[0].name,
        payload.receipt_date,
        payload.invoice_mode ?? 'Invoice by Invoice',
        payload.invoice_mode === 'Invoice by Invoice' ? payload.invoice_no : null,
        Number(payload.amount),
        payload.payment_mode ?? 'Cash',
        payload.bank_account_id ?? null,
        payload.remarks ?? null,
        payload.attachment_names ?? null,
        payload.attachment_files ?? null,
        organizationId,
      ],
    );
    return rows[0] as SupplierReceipt;
  } catch (error: unknown) {
    if (isSupplierReceiptNumberConflict(error)) {
      throw new AppError('A supplier receipt with this number already exists.', 409);
    }
    throw error;
  }
}

export async function updateSupplierReceiptRepo(
  id: string,
  payload: SupplierReceiptInput,
  organizationId: string,
): Promise<SupplierReceipt | null> {
  const existing = await pool.query(
    `SELECT id FROM supplier_receipts WHERE id = $1 AND organization_id = $2 AND approved = FALSE`,
    [id, organizationId],
  );
  if (!existing.rows.length) return null;

  const supplierResult = await pool.query(
    `SELECT name FROM suppliers WHERE id = $1 AND organization_id = $2`,
    [payload.supplier_id, organizationId],
  );
  if (!supplierResult.rows[0]) {
    throw new AppError('Supplier not found for this organization.', 404);
  }
  if (payload.invoice_mode === 'Invoice by Invoice') {
    const invoiceResult = await pool.query(
      `SELECT 1 FROM purchase_invoices
       WHERE invoice_no = $1 AND supplier_id = $2 AND organization_id = $3
       LIMIT 1`,
      [payload.invoice_no, payload.supplier_id, organizationId],
    );
    if (!invoiceResult.rows.length) {
      throw new AppError('Purchase invoice not found for this supplier.', 404);
    }
  }

  try {
    const { rows } = await pool.query(
      `UPDATE supplier_receipts
     SET receipt_no = $1, supplier_id = $2, supplier_name = $3, receipt_date = $4,
         invoice_mode = $5, invoice_no = $6, amount = $7, payment_mode = $8,
         bank_account_id = $9, remarks = $10, attachment_names = $11, attachment_files = $12
     WHERE id = $13 AND organization_id = $14 AND approved = FALSE
     RETURNING id, receipt_no, supplier_id, supplier_name,
       TO_CHAR(receipt_date, 'YYYY-MM-DD') AS receipt_date, invoice_mode, invoice_no, amount,
       payment_mode, bank_account_id, remarks, approved, attachment_names, attachment_files, organization_id,
       TO_CHAR(created_at, 'YYYY-MM-DD HH24:MI:SS') AS created_at`,
      [
        payload.receipt_no,
        payload.supplier_id,
        supplierResult.rows[0].name,
        payload.receipt_date,
        payload.invoice_mode ?? 'Invoice by Invoice',
        payload.invoice_mode === 'Invoice by Invoice' ? payload.invoice_no : null,
        Number(payload.amount),
        payload.payment_mode ?? 'Cash',
        payload.bank_account_id ?? null,
        payload.remarks ?? null,
        payload.attachment_names ?? null,
        payload.attachment_files ?? null,
        id,
        organizationId,
      ],
    );
    return (rows[0] as SupplierReceipt | undefined) ?? null;
  } catch (error: unknown) {
    if (isSupplierReceiptNumberConflict(error)) {
      throw new AppError('A supplier receipt with this number already exists.', 409);
    }
    throw error;
  }
}

export async function approveSupplierReceiptRepo(
  input: ReceiptApprovalInput,
): Promise<SupplierReceipt | null> {
  return await approveReceiptAndPostJournal('supplier', input) as SupplierReceipt | null;
}

export async function deleteSupplierReceiptRepo(id: string, organizationId: string): Promise<boolean> {
  const result = await pool.query(
    `DELETE FROM supplier_receipts WHERE id = $1 AND organization_id = $2 AND approved = FALSE`,
    [id, organizationId],
  );
  return (result.rowCount ?? 0) > 0;
}
