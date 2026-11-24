import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { pool } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import { resolveRequestOrganizationScope } from '../../utils/requestScope.js';
import {
  decimalToUnits,
  unitsToDecimal,
  validateJournalLines,
  type JournalLineInput,
} from '../finance/finance.validation.js';

interface CustomerInvoiceBalance {
  id: string;
  invoiceNo: string;
  date: string;
  total: number;
  paid: number;
  outstanding: number;
}

async function organizationId(req: Request, bodyOrganizationId?: unknown): Promise<string> {
  const { organizationId } = await resolveRequestOrganizationScope(req, bodyOrganizationId);
  return organizationId;
}

type SupplierPaymentInvoiceMode = 'Invoice by Invoice' | 'Cumulative' | 'Advance';
type SupplierPaymentPartyType = 'Supplier' | 'Customer';
type SupplierPaymentMode = 'Cash' | 'Bank' | 'UPI';

function normalizePartyType(value: unknown): SupplierPaymentPartyType {
  const partyType = value ?? 'Supplier';
  if (partyType !== 'Supplier' && partyType !== 'Customer') {
    throw new AppError('Payment party must be Supplier or Customer.', 400);
  }
  return partyType;
}

async function getPaymentParty(
  partyType: SupplierPaymentPartyType,
  partyId: string,
  orgId: string,
): Promise<{ id: string; name: string }> {
  const table = partyType === 'Customer' ? 'customers' : 'suppliers';
  const { rows } = await pool.query(
    `SELECT id, name FROM ${table} WHERE id = $1 AND organization_id = $2`,
    [partyId, orgId],
  );
  if (!rows[0]) {
    throw new AppError(`${partyType} was not found in this organization.`, 404);
  }
  return { id: String(rows[0].id), name: String(rows[0].name) };
}

function normalizeInvoiceMode(value: unknown): SupplierPaymentInvoiceMode {
  const mode = value ?? 'Invoice by Invoice';
  if (mode !== 'Invoice by Invoice' && mode !== 'Cumulative' && mode !== 'Advance') {
    throw new AppError('Invoice mode must be Invoice by Invoice, Cumulative, or Advance.', 400);
  }
  return mode;
}

function normalizePaymentMode(value: unknown): SupplierPaymentMode {
  const mode = value ?? 'Cash';
  if (mode !== 'Cash' && mode !== 'Bank' && mode !== 'UPI') {
    throw new AppError('Payment mode must be Cash, Bank, or UPI.', 400);
  }
  return mode;
}

function normalizePaymentDate(value: unknown): string {
  const date = String(value ?? '').trim() || new Date().toISOString().slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new AppError('Payment date must be in YYYY-MM-DD format.', 400);
  const [, year, month, day] = match;
  const parsed = new Date(`${year}-${month}-${day}T00:00:00Z`);
  if (
    Number.isNaN(parsed.getTime())
    || parsed.getUTCFullYear() !== Number(year)
    || parsed.getUTCMonth() + 1 !== Number(month)
    || parsed.getUTCDate() !== Number(day)
  ) {
    throw new AppError('Payment date is invalid.', 400);
  }
  return date;
}

async function resolveSupplierPaymentBankAccount(
  bankAccountId: string | null,
  paymentMode: SupplierPaymentMode,
  orgId: string,
): Promise<string> {
  const expectedType = paymentMode === 'Cash' ? 'Cash' : 'Bank';
  const { rows } = bankAccountId
    ? await pool.query(
      `SELECT bank_account.account_type AS "accountType",
              ledger.id AS "ledgerAccountId"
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
      [bankAccountId, orgId],
    )
    : await pool.query(
      `SELECT bank_account.id, bank_account.account_type AS "accountType",
              ledger.id AS "ledgerAccountId"
       FROM finance_bank_accounts bank_account
       JOIN finance_currencies currency
         ON currency.id = bank_account.currency_id
        AND currency.organization_id = bank_account.organization_id
        AND currency.code = 'INR' AND currency.is_active = TRUE
       JOIN finance_accounts ledger
         ON ledger.id = bank_account.ledger_account_id
        AND ledger.organization_id = bank_account.organization_id
        AND ledger.is_active = TRUE AND ledger.account_type = 'Assets'
       WHERE bank_account.organization_id = $1 AND bank_account.is_active = TRUE
         AND bank_account.account_type = $2
       ORDER BY bank_account.name, bank_account.id`,
      [orgId, expectedType],
    );
  if (!bankAccountId) {
    if (rows.length === 0) {
      throw new AppError(`No active ${expectedType} account with a valid ledger is configured in Bank & Cash Accounts.`, 409);
    }
    if (rows.length > 1) {
      throw new AppError(`More than one active ${expectedType} account is configured. Keep one active account to use automatic selection.`, 409);
    }
    return String(rows[0].id);
  }
  if (!rows[0] || rows[0].accountType !== expectedType) {
    throw new AppError(`Select an active ${expectedType} account from Bank & Cash Accounts.`, 400);
  }
  if (!rows[0].ledgerAccountId) {
    throw new AppError('Assign an active ledger account to the selected Bank & Cash account.', 409);
  }
  return bankAccountId;
}

async function getCustomerInvoiceBalances(
  client: import('pg').PoolClient,
  orgId: string,
  customerId: string,
  excludePaymentId?: string | null,
  lockInvoices = false,
  includePendingTransactions = false,
): Promise<CustomerInvoiceBalance[]> {
  const { rows: sales } = await client.query(
    `SELECT sale.id, sale.invoice_no AS "invoiceNo", TO_CHAR(sale.sale_date, 'YYYY-MM-DD') AS date,
            sale.total_amount::text AS total
     FROM direct_sales sale
     WHERE sale.customer_id = $1 AND sale.organization_id = $2 AND sale.approved = TRUE
       AND EXISTS (
         SELECT 1
         FROM finance_journals journal
         WHERE journal.organization_id = sale.organization_id
           AND journal.source_type = 'direct-sale'
           AND journal.source_id = sale.id
           AND journal.status = 'Posted'
       )
     ORDER BY sale.sale_date ASC, sale.created_at ASC, sale.id ASC${lockInvoices ? ' FOR UPDATE OF sale' : ''}`,
    [customerId, orgId],
  );
  if (!sales.length) return [];

  const saleIds = sales.map((sale) => String(sale.id));
  const [{ rows: receipts }, { rows: payments }, { rows: allocations }] = await Promise.all([
    client.query(
      `SELECT invoice_no AS "invoiceNo", amount::text AS amount, invoice_mode AS "invoiceMode"
       FROM customer_receipts
       WHERE customer_id = $1 AND organization_id = $2
         AND ($3::boolean = TRUE OR approved = TRUE)`,
      [customerId, orgId, includePendingTransactions],
    ),
    client.query(
      `SELECT customer_invoice_id AS "customerInvoiceId", amount::text AS amount,
              invoice_mode AS "invoiceMode"
       FROM supplier_payments
       WHERE customer_id = $1 AND organization_id = $2 AND party_type = 'Customer'
         AND ($3::text IS NULL OR id <> $3)
         AND ($4::boolean = TRUE OR approved = TRUE)`,
      [customerId, orgId, excludePaymentId ?? null, includePendingTransactions],
    ),
    client.query(
      `SELECT invoice_id AS "invoiceId", amount::text AS amount
       FROM finance_invoice_allocations
       WHERE organization_id = $1 AND account_type = 'AR' AND invoice_id = ANY($2::text[])`,
      [orgId, saleIds],
    ),
  ]);

  let cumulativeRemainder = 0n;
  const paidByInvoice = new Map<string, bigint>();
  for (const receipt of receipts) {
    const amount = decimalToUnits(receipt.amount ?? '0');
    if (receipt.invoiceNo) {
      const sale = sales.find((item) => (
        String(item.invoiceNo) === String(receipt.invoiceNo)
        || String(item.id) === String(receipt.invoiceNo)
      ));
      if (sale) {
        const saleId = String(sale.id);
        paidByInvoice.set(saleId, (paidByInvoice.get(saleId) ?? 0n) + amount);
      }
    } else if (receipt.invoiceMode === 'Cumulative') {
      cumulativeRemainder += amount;
    }
  }
  for (const payment of payments) {
    const amount = decimalToUnits(payment.amount ?? '0');
    if (payment.customerInvoiceId) {
      const invoiceId = String(payment.customerInvoiceId);
      paidByInvoice.set(invoiceId, (paidByInvoice.get(invoiceId) ?? 0n) + amount);
    } else if (payment.invoiceMode === 'Cumulative') {
      cumulativeRemainder += amount;
    }
  }
  for (const allocation of allocations) {
    const invoiceId = String(allocation.invoiceId);
    paidByInvoice.set(invoiceId, (paidByInvoice.get(invoiceId) ?? 0n) + decimalToUnits(allocation.amount ?? '0'));
  }

  return sales.map((sale) => {
    const id = String(sale.id);
    const total = decimalToUnits(sale.total ?? '0');
    const directPaid = paidByInvoice.get(id) ?? 0n;
    const unpaid = total > directPaid ? total - directPaid : 0n;
    const cumulativeApplied = cumulativeRemainder < unpaid ? cumulativeRemainder : unpaid;
    const outstanding = unpaid - cumulativeApplied;
    cumulativeRemainder -= cumulativeApplied;
    return {
      id,
      invoiceNo: String(sale.invoiceNo ?? id),
      date: String(sale.date ?? ''),
      total: Number(unitsToDecimal(total)),
      paid: Number(unitsToDecimal(total - outstanding)),
      outstanding: Number(unitsToDecimal(outstanding)),
    };
  });
}

async function validateCustomerInvoicePayment(
  orgId: string,
  customerId: string,
  invoiceMode: SupplierPaymentInvoiceMode,
  customerInvoiceId: string | null,
  amount: number,
  excludePaymentId?: string,
): Promise<void> {
  if (invoiceMode === 'Advance') {
    if (customerInvoiceId) throw new AppError('Advance payments cannot be linked to an invoice.', 400);
    return;
  }

  if (invoiceMode === 'Invoice by Invoice' && !customerInvoiceId) {
    throw new AppError('Select a customer invoice for Invoice by Invoice mode.', 400);
  }

  const client = await pool.connect();
  try {
    const invoices = await getCustomerInvoiceBalances(
      client,
      orgId,
      customerId,
      excludePaymentId,
      false,
      true,
    );
    const outstanding = invoiceMode === 'Invoice by Invoice'
      ? Number(invoices.find((invoice) => invoice.id === customerInvoiceId)?.outstanding ?? 0)
      : invoices.reduce((sum, invoice) => sum + Number(invoice.outstanding), 0);
    if (invoiceMode === 'Invoice by Invoice' && !invoices.some((invoice) => invoice.id === customerInvoiceId)) {
      throw new AppError('The selected customer invoice was not found or is not posted.', 404);
    }
    if (outstanding <= 0) {
      throw new AppError('The customer has no outstanding invoice balance for this payment mode.', 409);
    }
    if (amount > outstanding) {
      throw new AppError('Payment amount cannot exceed the outstanding customer invoice balance.', 400);
    }
  } finally {
    client.release();
  }
}

async function resolvePaymentApprovalContext(req: Request): Promise<{
  organizationId: string;
  userId: string;
  branchId: string | null;
}> {
  const { organizationId: orgId, claims } = await resolveRequestOrganizationScope(req);
  const elevated = claims.isSuperAdmin || claims.role.trim().toUpperCase() === 'OWNER';
  const requestedBranchId = String(req.header('x-branch-id') ?? '').trim();

  if (requestedBranchId) {
    const { rows } = await pool.query(
      `SELECT branch.id
       FROM branches branch
       WHERE branch.id = $1 AND branch.organization_id = $2
         AND UPPER(branch.status) = 'ACTIVE'
         AND (
           $3::boolean = TRUE
           OR EXISTS (
             SELECT 1
             FROM user_branches assignment
             JOIN organization_users org_user
               ON org_user.id = assignment.user_id
              AND org_user.organization_id = assignment.organization_id
             WHERE assignment.branch_id = branch.id
               AND assignment.organization_id = branch.organization_id
               AND assignment.user_id = $4
               AND LOWER(org_user.status) = 'active'
           )
         )
       LIMIT 1`,
      [requestedBranchId, orgId, elevated, claims.sub],
    );
    if (!rows.length) throw new AppError('Branch access is not allowed.', 403);
    return { organizationId: orgId, userId: claims.sub, branchId: requestedBranchId };
  }

  if (elevated) return { organizationId: orgId, userId: claims.sub, branchId: null };

  const { rows } = await pool.query(
    `SELECT branch.id
     FROM branches branch
     JOIN user_branches assignment
       ON assignment.branch_id = branch.id
      AND assignment.organization_id = branch.organization_id
     JOIN organization_users org_user
       ON org_user.id = assignment.user_id
      AND org_user.organization_id = assignment.organization_id
     WHERE branch.organization_id = $1 AND assignment.user_id = $2
       AND UPPER(branch.status) = 'ACTIVE' AND LOWER(org_user.status) = 'active'
     ORDER BY branch.id`,
    [orgId, claims.sub],
  );
  if (rows.length !== 1) {
    throw new AppError('Select a Branch before approving this supplier payment.', 400);
  }
  return { organizationId: orgId, userId: claims.sub, branchId: String(rows[0].id) };
}

async function getNextPaymentVoucherNumber(
  client: import('pg').PoolClient,
  orgId: string,
): Promise<string> {
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`coa:${orgId}`]);
  const { rows: settings } = await client.query(
    'SELECT voucher_prefix FROM finance_settings WHERE organization_id = $1',
    [orgId],
  );
  const prefix = String(settings[0]?.voucher_prefix || 'JV');
  const { rows } = await client.query(
    `SELECT COALESCE(MAX(NULLIF(substring(voucher_number FROM length($2) + 1), '')::bigint), 0) + 1 AS next
     FROM finance_journals WHERE organization_id = $1 AND voucher_number LIKE $2 || '%'`,
    [orgId, `${prefix}-`],
  );
  return `${prefix}-${String(rows[0].next).padStart(6, '0')}`;
}

async function approvePaymentAndPostJournal(input: {
  id: string;
  organizationId: string;
  userId: string;
  branchId: string | null;
}): Promise<Record<string, unknown> | null> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: paymentRows } = await client.query(
      `SELECT payment.id, payment.payment_number AS "paymentNumber",
              COALESCE(payment.party_type, 'Supplier') AS "partyType",
              payment.supplier_id AS "supplierId", payment.customer_id AS "customerId",
              COALESCE(customer.name, supplier.name, payment.supplier_name) AS "partyName",
              TO_CHAR(payment.payment_date, 'YYYY-MM-DD') AS date,
              payment.payment_mode AS "paymentMode", payment.amount::text AS amount,
              payment.bank_account_id AS "bankAccountId", payment.approved,
              payment.invoice_mode AS "invoiceMode", payment.purchase_invoice_id AS "purchaseInvoiceId",
              payment.customer_invoice_id AS "customerInvoiceId",
              payment.remarks, payment.attachment_names AS "attachmentNames",
              payment.attachment_files AS "attachmentFiles",
              payment.organization_id AS "organizationId",
              (
                SELECT journal.id
                FROM finance_journals journal
                WHERE journal.organization_id = payment.organization_id
                  AND journal.source_type = 'supplier-payment'
                  AND journal.source_id = payment.id
                LIMIT 1
              ) AS "journalId"
       FROM supplier_payments payment
       LEFT JOIN suppliers supplier
         ON supplier.id = payment.supplier_id AND supplier.organization_id = payment.organization_id
       LEFT JOIN customers customer
         ON customer.id = payment.customer_id AND customer.organization_id = payment.organization_id
       WHERE payment.id = $1 AND payment.organization_id = $2
       FOR UPDATE OF payment`,
      [input.id, input.organizationId],
    );
    const payment = paymentRows[0];
    if (!payment) {
      await client.query('COMMIT');
      return null;
    }

    const { rows: existingJournals } = await client.query(
      `SELECT id, status
       FROM finance_journals
       WHERE organization_id = $1 AND source_type = 'supplier-payment' AND source_id = $2
       LIMIT 1`,
      [input.organizationId, input.id],
    );
    if (payment.approved) {
      if (existingJournals[0]?.status === 'Posted') {
        await client.query('COMMIT');
        return { ...payment, journalId: existingJournals[0].id };
      }
      throw new AppError(
        'This supplier payment was already approved without a posted finance voucher. It must be reviewed before re-approval.',
        409,
      );
    }
    if (existingJournals.length) {
      throw new AppError('A finance voucher already exists for this supplier payment.', 409);
    }

    const partyType = normalizePartyType(payment.partyType);
    const paymentMode = normalizePaymentMode(payment.paymentMode);
    const partyId = partyType === 'Customer' ? payment.customerId : payment.supplierId;
    if (!partyId) throw new AppError(`${partyType} is required before approval.`, 409);
    if (partyType === 'Customer') {
      const customerInvoices = await getCustomerInvoiceBalances(
        client,
        input.organizationId,
        partyId,
        input.id,
        true,
        true,
      );
      if (payment.invoiceMode === 'Invoice by Invoice') {
        const invoice = customerInvoices.find((item) => item.id === payment.customerInvoiceId);
        if (!invoice) throw new AppError('The selected customer invoice was not found or is not posted.', 409);
        if (decimalToUnits(payment.amount ?? '0') > decimalToUnits(invoice.outstanding)) {
          throw new AppError('Payment amount exceeds the outstanding customer invoice balance.', 409);
        }
      } else if (payment.invoiceMode === 'Cumulative') {
        const outstanding = customerInvoices.reduce((sum, item) => sum + decimalToUnits(item.outstanding), 0n);
        if (decimalToUnits(payment.amount ?? '0') > outstanding) {
          throw new AppError('Payment amount exceeds the outstanding customer invoice balance.', 409);
        }
      }
    }
    if (!payment.bankAccountId) {
      throw new AppError('Select a Cash or Bank account before approving this supplier payment.', 400);
    }

    const expectedBankAccountType = paymentMode === 'Cash' ? 'Cash' : 'Bank';
    const { rows: bankAccounts } = await client.query(
      `SELECT bank_account.id, bank_account.name, bank_account.account_type AS "accountType",
              ledger.id AS "ledgerAccountId"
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
      [payment.bankAccountId, input.organizationId],
    );
    const bankAccount = bankAccounts[0];
    if (!bankAccount || bankAccount.accountType !== expectedBankAccountType) {
      throw new AppError(`Select an active ${expectedBankAccountType} account from Bank & Cash Accounts.`, 400);
    }
    if (!bankAccount.ledgerAccountId) {
      throw new AppError('Assign an active ledger account to the selected Bank & Cash account before approval.', 409);
    }

    const partyAccountSql = partyType === 'Customer'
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
      partyAccountSql,
      [partyId, input.organizationId],
    );
    const partyAccount = partyAccounts[0];
    if (!partyAccount) {
      throw new AppError(
        `Configure an active ${partyType === 'Customer' ? 'Accounts Receivable' : 'Accounts Payable'} account for this ${partyType.toLowerCase()} before approval.`,
        409,
      );
    }

    const { rows: closedPeriods } = await client.query(
      `SELECT 1 FROM finance_periods
       WHERE organization_id = $1 AND $2::date BETWEEN start_date AND end_date
         AND status = 'Closed'
       LIMIT 1`,
      [input.organizationId, payment.date],
    );
    if (closedPeriods.length) {
      throw new AppError('This financial period is closed.', 409, undefined, 'FINANCE_PERIOD_CLOSED');
    }

    const amount = unitsToDecimal(decimalToUnits(payment.amount ?? '0'));
    if (decimalToUnits(amount) <= 0n) throw new AppError('Payment amount must be greater than zero.', 400);
    const isCustomerPayment = partyType === 'Customer';
    const narration = isCustomerPayment
      ? `Customer Receipt ${payment.paymentNumber}`
      : `Supplier Payment ${payment.paymentNumber}`;
    const lines: JournalLineInput[] = validateJournalLines([
      {
        accountId: partyAccount.accountId,
        branchId: input.branchId,
        narration: `${narration} - ${partyAccount.partyName ?? payment.partyName ?? ''}`,
        debit: isCustomerPayment ? '0' : amount,
        credit: isCustomerPayment ? amount : '0',
      },
      {
        accountId: bankAccount.ledgerAccountId,
        branchId: input.branchId,
        narration,
        debit: isCustomerPayment ? amount : '0',
        credit: isCustomerPayment ? '0' : amount,
      },
    ]);

    const journalId = randomUUID();
    const voucherNumber = await getNextPaymentVoucherNumber(client, input.organizationId);
    await client.query(
      `INSERT INTO finance_journals
         (id, organization_id, branch_id, voucher_number, entry_date, reference, description,
          status, source_type, source_id, created_by, posted_by, posted_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'Posted', 'supplier-payment', $8, $9, $9, NOW())`,
      [journalId, input.organizationId, input.branchId, voucherNumber, payment.date,
        payment.paymentNumber, narration, input.id, input.userId],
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
      `UPDATE supplier_payments
       SET approved = TRUE
       WHERE id = $1 AND organization_id = $2
       RETURNING id, payment_number AS "paymentNumber", party_type AS "partyType",
         supplier_id AS "supplierId", customer_id AS "customerId",
         supplier_name AS "partyName", TO_CHAR(payment_date, 'YYYY-MM-DD') AS date,
         invoice_mode AS "invoiceMode", payment_mode AS "paymentMode", amount,
         bank_account_id AS "bankAccountId", purchase_invoice_id AS "purchaseInvoiceId",
         customer_invoice_id AS "customerInvoiceId",
         remarks, attachment_names AS "attachmentNames", attachment_files AS "attachmentFiles",
         approved, organization_id AS "organizationId"`,
      [input.id, input.organizationId],
    );
    await client.query('COMMIT');
    return { ...approvedRows[0], journalId };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

function handleError(error: unknown, message: string, next: NextFunction): void {
  if (error instanceof AppError) {
    next(error);
    return;
  }
  if (
    typeof error === 'object'
    && error !== null
    && 'code' in error
    && error.code === '23505'
    && 'constraint' in error
    && error.constraint === 'idx_supplier_payments_org_number'
  ) {
    next(new AppError('A supplier payment with this number already exists in this organization.', 409, undefined, 'SUPPLIER_PAYMENT_NUMBER_EXISTS'));
    return;
  }
  next(new AppError(message, 500, { cause: error }));
}

async function ensurePaymentNumberAvailable(
  paymentNumber: string,
  orgId: string,
  excludeId?: string,
): Promise<void> {
  const { rows } = await pool.query(
    `SELECT id
     FROM supplier_payments
     WHERE organization_id = $1
       AND payment_number = $2
       AND ($3::text IS NULL OR id <> $3)
     LIMIT 1`,
    [orgId, paymentNumber, excludeId ?? null],
  );
  if (rows.length) {
    throw new AppError('A supplier payment with this number already exists in this organization.', 409, undefined, 'SUPPLIER_PAYMENT_NUMBER_EXISTS');
  }
}

async function syncSupplierInvoiceOutstandingAmounts(supplierId: string, orgId: string): Promise<void> {
  const invoicesResult = await pool.query(
    `SELECT id, grand_total
     FROM purchase_invoices
     WHERE supplier_id = $1 AND organization_id = $2
     ORDER BY CASE
       WHEN invoice_date ~ '^\\d{2}/\\d{2}/\\d{4}$' THEN to_date(invoice_date, 'DD/MM/YYYY')
       ELSE NULL
     END NULLS LAST, created_at ASC, id ASC`,
    [supplierId, orgId]
  );
  if (!invoicesResult.rows.length) return;

  const paymentsResult = await pool.query(
    `SELECT purchase_invoice_id AS "purchaseInvoiceId", amount, invoice_mode AS "invoiceMode"
     FROM supplier_payments
     WHERE supplier_id = $1 AND organization_id = $2`,
    [supplierId, orgId]
  );
  const allocationsResult = await pool.query(
    `SELECT invoice_id AS "invoiceId", amount
     FROM finance_invoice_allocations
     WHERE organization_id = $1 AND account_type = 'AP' AND invoice_id = ANY($2::text[])`,
    [orgId, invoicesResult.rows.map((invoice) => String(invoice.id))],
  );

  const paidByInvoice = new Map<string, bigint>();
  let remainingCumulative = 0n;
  for (const payment of paymentsResult.rows) {
    const amount = decimalToUnits(payment.amount ?? '0');
    if (payment.purchaseInvoiceId) {
      paidByInvoice.set(payment.purchaseInvoiceId, (paidByInvoice.get(payment.purchaseInvoiceId) ?? 0n) + amount);
    } else if (payment.invoiceMode === 'Cumulative') {
      remainingCumulative += amount;
    }
  }
  for (const allocation of allocationsResult.rows) {
    const invoiceId = String(allocation.invoiceId);
    paidByInvoice.set(invoiceId, (paidByInvoice.get(invoiceId) ?? 0n) + decimalToUnits(allocation.amount ?? '0'));
  }

  for (const invoice of invoicesResult.rows) {
    const total = decimalToUnits(invoice.grand_total ?? '0');
    const directPaid = paidByInvoice.get(String(invoice.id)) ?? 0n;
    const directOutstanding = total > directPaid ? total - directPaid : 0n;
    const cumulativeApplied = remainingCumulative < directOutstanding ? remainingCumulative : directOutstanding;
    const outstanding = directOutstanding - cumulativeApplied;
    remainingCumulative -= cumulativeApplied;

    await pool.query(
      `UPDATE purchase_invoices
       SET outstanding_amount = $1,
           supplier_payment_receipt_status = $2
       WHERE id = $3 AND organization_id = $4`,
      [unitsToDecimal(outstanding), outstanding === 0n, invoice.id, orgId]
    );
  }
}

export async function listSupplierPaymentsHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const orgId = await organizationId(req);
    const { rows } = await pool.query(
      `SELECT id, payment_number AS "paymentNumber", party_type AS "partyType",
              supplier_id AS "supplierId", customer_id AS "customerId",
              supplier_name AS "supplierName", supplier_name AS "partyName",
              TO_CHAR(payment_date, 'YYYY-MM-DD') AS date,
              invoice_mode AS "invoiceMode", payment_mode AS "paymentMode",
              amount, bank_account_id AS "bankAccountId",
              customer_invoice_id AS "customerInvoiceId",
              purchase_invoice_id AS "purchaseInvoiceId", remarks,
              attachment_names AS "attachmentNames", attachment_files AS "attachmentFiles", approved,
              organization_id AS "organizationId", created_at AS "createdAt",
              (
                SELECT journal.id
                FROM finance_journals journal
                WHERE journal.organization_id = supplier_payments.organization_id
                  AND journal.source_type = 'supplier-payment'
                  AND journal.source_id = supplier_payments.id
                LIMIT 1
              ) AS "journalId"
       FROM supplier_payments
       WHERE organization_id = $1
       ORDER BY created_at DESC, payment_date DESC`,
      [orgId]
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    handleError(error, 'Unable to load supplier payments.', next);
  }
}

export async function listSupplierPaymentBankAccountsHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const orgId = await organizationId(req);
    const { rows } = await pool.query(
      `SELECT bank_account.id, bank_account.name, bank_account.account_type AS type,
              bank_account.bank_name AS "bankName",
              ledger.id AS "ledgerAccountId", bank_account.is_active AS "isActive"
       FROM finance_bank_accounts bank_account
       JOIN finance_currencies currency
         ON currency.id = bank_account.currency_id
        AND currency.organization_id = bank_account.organization_id
        AND currency.code = 'INR' AND currency.is_active = TRUE
       LEFT JOIN finance_accounts ledger
         ON ledger.id = bank_account.ledger_account_id
        AND ledger.organization_id = bank_account.organization_id
        AND ledger.is_active = TRUE AND ledger.account_type = 'Assets'
       WHERE bank_account.organization_id = $1 AND bank_account.is_active = TRUE
       ORDER BY bank_account.name`,
      [orgId],
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    handleError(error, 'Unable to load Bank & Cash Accounts.', next);
  }
}

export async function listSupplierPaymentCustomerInvoicesHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const orgId = await organizationId(req);
    const customerId = String(req.params.customerId ?? '').trim();
    if (!customerId) throw new AppError('Customer is required.', 400);
    await getPaymentParty('Customer', customerId, orgId);
    const client = await pool.connect();
    try {
      const excludePaymentId = String(req.query.excludePaymentId ?? '').trim() || null;
      const invoices = await getCustomerInvoiceBalances(client, orgId, customerId, excludePaymentId);
      res.json({ success: true, data: invoices });
    } finally {
      client.release();
    }
  } catch (error) {
    handleError(error, 'Unable to load customer invoices.', next);
  }
}

export async function getCumulativeSupplierPaymentSummaryHandler(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const orgId = await organizationId(req);
    const supplierId = String(req.params.supplierId ?? '').trim();
    if (!supplierId) throw new AppError('Supplier is required.', 400);
    const excludePaymentId = String(req.query.excludePaymentId ?? '').trim() || null;

    const [invoiceResult, paymentResult] = await Promise.all([
      pool.query(
        `SELECT id, grand_total AS "grandTotal"
         FROM purchase_invoices
         WHERE supplier_id = $1 AND organization_id = $2 AND status = 'Posted'
         ORDER BY invoice_date ASC, created_at ASC, id ASC`,
        [supplierId, orgId]
      ),
      pool.query(
        `SELECT id, purchase_invoice_id AS "purchaseInvoiceId", amount,
                invoice_mode AS "invoiceMode"
         FROM supplier_payments
         WHERE supplier_id = $1 AND organization_id = $2
           AND ($3::text IS NULL OR id <> $3)`,
        [supplierId, orgId, excludePaymentId]
      ),
    ]);

    const invoices = invoiceResult.rows;
    const invoiceIds = new Set(invoices.map((invoice) => String(invoice.id)));
    const paidByInvoice = new Map<string, number>();
    let remainingCumulative = 0;

    for (const payment of paymentResult.rows) {
      const amount = Math.max(0, Number(payment.amount ?? 0));
      const invoiceId = payment.purchaseInvoiceId ? String(payment.purchaseInvoiceId) : null;
      if (invoiceId && invoiceIds.has(invoiceId)) {
        paidByInvoice.set(invoiceId, (paidByInvoice.get(invoiceId) ?? 0) + amount);
      } else if (payment.invoiceMode === 'Cumulative') {
        remainingCumulative += amount;
      }
    }

    let totalInvoices = 0;
    let paid = 0;
    for (const invoice of invoices) {
      const total = Math.max(0, Number(invoice.grandTotal ?? 0));
      const directPaid = Math.max(0, paidByInvoice.get(String(invoice.id)) ?? 0);
      const cumulativeApplied = Math.min(remainingCumulative, Math.max(0, total - directPaid));
      totalInvoices += total;
      paid += Math.min(total, directPaid + cumulativeApplied);
      remainingCumulative = Math.max(0, remainingCumulative - cumulativeApplied);
    }

    res.json({
      success: true,
      data: {
        supplierId,
        totalInvoices,
        paid,
        outstanding: Math.max(0, totalInvoices - paid),
      },
    });
  } catch (error) {
    handleError(error, 'Unable to load cumulative supplier payment summary.', next);
  }
}

export async function getNextSupplierPaymentNoHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const orgId = await organizationId(req);
    const { rows } = await pool.query(
      `SELECT COALESCE(MAX(CASE WHEN payment_number ~ '^SP-[0-9]+$'
        THEN CAST(SUBSTRING(payment_number FROM 4) AS INTEGER) ELSE 0 END), 0) + 1 AS next
       FROM supplier_payments WHERE organization_id = $1`,
      [orgId]
    );
    res.json({ success: true, data: `SP-${String(rows[0].next).padStart(2, '0')}` });
  } catch (error) {
    handleError(error, 'Unable to generate payment number.', next);
  }
}

export async function createSupplierPaymentHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const data = req.body ?? {};
    const orgId = await organizationId(req, data.organizationId);
    const partyType = normalizePartyType(data.partyType);
    const partyId = String((partyType === 'Customer' ? data.customerId : data.supplierId) ?? '').trim();
    const amount = Number(data.amount);
    if (!partyId || !Number.isFinite(amount) || amount <= 0) {
      throw new AppError('Supplier or customer and amount greater than zero are required.', 400);
    }
    if (typeof data.paymentNumber !== 'string' || !data.paymentNumber.trim()) {
      throw new AppError('Payment number is required.', 400);
    }
    const party = await getPaymentParty(partyType, partyId, orgId);
    const invoiceMode = normalizeInvoiceMode(data.invoiceMode);
    const paymentMode = normalizePaymentMode(data.paymentMode);
    const bankAccountId = await resolveSupplierPaymentBankAccount(
      String(data.bankAccountId ?? '').trim() || null,
      paymentMode,
      orgId,
    );
    const purchaseInvoiceId = partyType === 'Supplier' && invoiceMode === 'Invoice by Invoice'
      ? data.purchaseInvoiceId ?? null
      : null;
    const customerInvoiceId = partyType === 'Customer' && invoiceMode === 'Invoice by Invoice'
      ? String(data.customerInvoiceId ?? '').trim() || null
      : null;
    if (partyType === 'Customer') {
      await validateCustomerInvoicePayment(orgId, party.id, invoiceMode, customerInvoiceId, amount);
    }
    await ensurePaymentNumberAvailable(data.paymentNumber, orgId);

    const id = data.id ?? `SP-${Date.now()}`;
    const { rows } = await pool.query(
      `INSERT INTO supplier_payments
        (id, payment_number, supplier_id, supplier_name, payment_date, invoice_mode, payment_mode,
         amount, purchase_invoice_id, remarks, attachment_names, attachment_files, approved, organization_id,
         party_type, customer_id, bank_account_id, customer_invoice_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,FALSE,$13,$14,$15,$16,$17)
       RETURNING id, payment_number AS "paymentNumber", party_type AS "partyType",
         supplier_id AS "supplierId", customer_id AS "customerId",
         supplier_name AS "supplierName", supplier_name AS "partyName",
         TO_CHAR(payment_date, 'YYYY-MM-DD') AS date, invoice_mode AS "invoiceMode", payment_mode AS "paymentMode", amount,
         bank_account_id AS "bankAccountId",
         purchase_invoice_id AS "purchaseInvoiceId", customer_invoice_id AS "customerInvoiceId",
         remarks, attachment_names AS "attachmentNames", attachment_files AS "attachmentFiles", approved, organization_id AS "organizationId", created_at AS "createdAt"`,
      [
        id,
        data.paymentNumber,
        partyType === 'Supplier' ? party.id : null,
        party.name,
        normalizePaymentDate(data.date),
        invoiceMode,
        data.paymentMode ?? 'Cash',
        Number(data.amount),
        purchaseInvoiceId,
        data.remarks ?? null,
        data.attachmentNames ?? null,
        data.attachmentFiles ?? null,
        orgId,
        partyType,
        partyType === 'Customer' ? party.id : null,
        bankAccountId,
        customerInvoiceId,
      ],
    );
    if (partyType === 'Supplier') {
      await syncSupplierInvoiceOutstandingAmounts(party.id, orgId);
    }
    res.status(201).json({ success: true, data: rows[0] });
  } catch (error) {
    handleError(error, 'Unable to save supplier payment.', next);
  }
}

export async function updateSupplierPaymentHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const data = req.body ?? {};
    const orgId = await organizationId(req, data.organizationId);
    const paymentId = String(req.params.id);
    const amount = Number(data.amount);
    if (!Number.isFinite(amount) || amount <= 0) throw new AppError('Amount must be greater than zero.', 400);
    const partyType = normalizePartyType(data.partyType);
    const partyId = String((partyType === 'Customer' ? data.customerId : data.supplierId) ?? '').trim();
    if (!partyId) throw new AppError('Supplier or customer is required.', 400);
    const party = await getPaymentParty(partyType, partyId, orgId);
    const invoiceMode = normalizeInvoiceMode(data.invoiceMode);
    const paymentMode = normalizePaymentMode(data.paymentMode);
    const existing = await pool.query(
      `SELECT supplier_id AS "supplierId", party_type AS "partyType", approved,
              payment_mode AS "paymentMode", bank_account_id AS "bankAccountId"
       FROM supplier_payments
       WHERE id = $1 AND organization_id = $2`,
      [paymentId, orgId]
    );
    if (!existing.rows[0]) throw new AppError('Supplier payment not found.', 404);
    if (existing.rows[0].approved) throw new AppError('Approved supplier payments cannot be edited.', 409);
    const requestedBankAccountId = String(data.bankAccountId ?? '').trim()
      || (existing.rows[0].paymentMode === paymentMode ? existing.rows[0].bankAccountId : null)
      || null;
    const bankAccountId = await resolveSupplierPaymentBankAccount(
      requestedBankAccountId,
      paymentMode,
      orgId,
    );
    const purchaseInvoiceId = partyType === 'Supplier' && invoiceMode === 'Invoice by Invoice'
      ? data.purchaseInvoiceId ?? null
      : null;
    const customerInvoiceId = partyType === 'Customer' && invoiceMode === 'Invoice by Invoice'
      ? String(data.customerInvoiceId ?? '').trim() || null
      : null;
    if (typeof data.paymentNumber !== 'string' || !data.paymentNumber.trim()) {
      throw new AppError('Payment number is required.', 400);
    }
    await ensurePaymentNumberAvailable(data.paymentNumber, orgId, paymentId);
    if (partyType === 'Customer') {
      await validateCustomerInvoicePayment(
        orgId,
        party.id,
        invoiceMode,
        customerInvoiceId,
        amount,
        paymentId,
      );
    }

    const { rows } = await pool.query(
      `UPDATE supplier_payments SET payment_number=$2, supplier_id=$3, supplier_name=$4,
        payment_date=$5, invoice_mode=$6, payment_mode=$7, amount=$8, purchase_invoice_id=$9,
        remarks=$10, attachment_names=$11, attachment_files=$12, party_type=$14, customer_id=$15,
        bank_account_id=$16, customer_invoice_id=$17
       WHERE id=$1 AND organization_id=$13
       RETURNING id, payment_number AS "paymentNumber", party_type AS "partyType",
         supplier_id AS "supplierId", customer_id AS "customerId",
         supplier_name AS "supplierName", supplier_name AS "partyName",
         TO_CHAR(payment_date, 'YYYY-MM-DD') AS date, invoice_mode AS "invoiceMode", payment_mode AS "paymentMode", amount,
         bank_account_id AS "bankAccountId",
         purchase_invoice_id AS "purchaseInvoiceId", customer_invoice_id AS "customerInvoiceId",
         remarks, attachment_names AS "attachmentNames", attachment_files AS "attachmentFiles", approved, organization_id AS "organizationId", created_at AS "createdAt"`,
      [
        paymentId,
        data.paymentNumber,
        partyType === 'Supplier' ? party.id : null,
        party.name,
        normalizePaymentDate(data.date),
        invoiceMode,
        data.paymentMode,
        Number(data.amount),
        purchaseInvoiceId,
        data.remarks ?? null,
        data.attachmentNames ?? null,
        data.attachmentFiles ?? null,
        orgId,
        partyType,
        partyType === 'Customer' ? party.id : null,
        bankAccountId,
        customerInvoiceId,
      ],
    );
    if (!rows[0]) throw new AppError('Supplier payment not found.', 404);
    if (existing.rows[0].supplierId && existing.rows[0].partyType !== 'Customer') {
      await syncSupplierInvoiceOutstandingAmounts(existing.rows[0].supplierId, orgId);
    }
    if (partyType === 'Supplier') {
      await syncSupplierInvoiceOutstandingAmounts(party.id, orgId);
    }
    res.json({ success: true, data: rows[0] });
  } catch (error) {
    handleError(error, 'Unable to update supplier payment.', next);
  }
}

export async function approveSupplierPaymentHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const context = await resolvePaymentApprovalContext(req);
    const result = await approvePaymentAndPostJournal({
      id: String(req.params.id),
      ...context,
    });
    if (!result) throw new AppError('Supplier payment not found.', 404);
    res.json({ success: true, data: result });
  } catch (error) {
    handleError(error, 'Unable to approve supplier payment.', next);
  }
}

export async function deleteSupplierPaymentHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const orgId = await organizationId(req);
    const paymentId = String(req.params.id);
    const existing = await pool.query(
      `SELECT supplier_id AS "supplierId", party_type AS "partyType", approved
       FROM supplier_payments
       WHERE id=$1 AND organization_id=$2`,
      [paymentId, orgId]
    );
    if (existing.rows[0]?.approved) {
      throw new AppError('Approved supplier payments cannot be deleted.', 409);
    }
    const result = await pool.query(
      'DELETE FROM supplier_payments WHERE id=$1 AND organization_id=$2',
      [paymentId, orgId]
    );
    if (!result.rowCount) throw new AppError('Supplier payment not found.', 404);
    if (existing.rows[0]?.supplierId && existing.rows[0]?.partyType !== 'Customer') {
      await syncSupplierInvoiceOutstandingAmounts(existing.rows[0].supplierId, orgId);
    }
    res.json({ success: true });
  } catch (error) {
    handleError(error, 'Unable to delete supplier payment.', next);
  }
}
