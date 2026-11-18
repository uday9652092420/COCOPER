import { randomUUID } from 'node:crypto';
import type { Request } from 'express';
import type { PoolClient } from 'pg';
import { pool } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import { resolveRequestOrganizationScope } from '../../utils/requestScope.js';
import { decimalToUnits, requiredText, unitsToDecimal, validDate } from '../finance/finance.validation.js';

type PaymentAllocationInput = { invoiceId: string; amount: string };
type NewPaymentInput = {
  paymentNumber: string;
  supplierId: string;
  branchId: string | null;
  date: string;
  supplierContactNo: string;
  paymentMode: string;
  currencyId: string;
  amount: string;
  isAdvance: boolean;
  bankAccountId: string | null;
  referenceNumber: string;
  notes: string;
  allocations: PaymentAllocationInput[];
};

async function getScope(req: Request, bodyOrganizationId?: unknown) {
  return resolveRequestOrganizationScope(req, bodyOrganizationId);
}

async function withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

function parsePaymentInput(body: unknown): NewPaymentInput {
  if (!body || typeof body !== 'object') throw new AppError('Payment details are required.', 400);
  const data = body as Record<string, unknown>;
  const amount = requiredText(data.amount, 'Amount', 24);
  if (decimalToUnits(amount) <= 0n) throw new AppError('Amount must be greater than zero.', 400);

  const paymentMode = requiredText(data.paymentMode, 'Payment mode', 30);
  if (!['Cash', 'Bank Transfer', 'Cheque', 'Credit Card', 'Other'].includes(paymentMode)) {
    throw new AppError('Select a valid payment mode.', 400);
  }

  if (!Array.isArray(data.allocations)) throw new AppError('Invoice allocations must be a list.', 400);
  const seenInvoices = new Set<string>();
  const allocations = data.allocations.map((value): PaymentAllocationInput => {
    if (!value || typeof value !== 'object') throw new AppError('Invalid invoice allocation.', 400);
    const allocation = value as Record<string, unknown>;
    const invoiceId = requiredText(allocation.invoiceId, 'Invoice', 80);
    if (seenInvoices.has(invoiceId)) throw new AppError('An invoice may only be allocated once per payment.', 400);
    seenInvoices.add(invoiceId);
    const allocationAmount = requiredText(allocation.amount, 'Allocation amount', 24);
    if (decimalToUnits(allocationAmount) <= 0n) throw new AppError('Allocation amounts must be greater than zero.', 400);
    return { invoiceId, amount: allocationAmount };
  });

  const isAdvance = data.isAdvance === true;
  if (isAdvance && allocations.length) {
    throw new AppError('An advance payment cannot also be allocated to invoices.', 400);
  }
  if (!isAdvance && allocations.length === 0) {
    throw new AppError('Allocate the payment to an invoice or mark it as an advance payment.', 400);
  }

  return {
    paymentNumber: requiredText(data.paymentNumber, 'Payment number', 80),
    supplierId: requiredText(data.supplierId, 'Supplier', 80),
    branchId: data.branchId ? requiredText(data.branchId, 'Branch', 80) : null,
    date: validDate(data.date, 'Payment date'),
    supplierContactNo: String(data.supplierContactNo ?? '').trim().slice(0, 40),
    paymentMode,
    currencyId: requiredText(data.currencyId, 'Currency', 80),
    amount,
    isAdvance,
    bankAccountId: data.bankAccountId ? requiredText(data.bankAccountId, 'Bank account', 80) : null,
    referenceNumber: String(data.referenceNumber ?? '').trim().slice(0, 120),
    notes: String(data.notes ?? '').trim(),
    allocations,
  };
}

async function assertOpenPeriod(client: PoolClient, organizationId: string, date: string): Promise<void> {
  const { rows } = await client.query(
    `SELECT status FROM finance_periods
     WHERE organization_id = $1 AND $2::date BETWEEN start_date AND end_date
     ORDER BY start_date DESC LIMIT 1`,
    [organizationId, date],
  );
  if (rows[0]?.status === 'Closed') {
    throw new AppError('This financial period is closed.', 409, undefined, 'FINANCE_PERIOD_CLOSED');
  }
}

async function recalculateSupplierInvoices(
  client: PoolClient,
  organizationId: string,
  supplierId: string,
): Promise<void> {
  const { rows: invoices } = await client.query(
    `SELECT id, grand_total
     FROM purchase_invoices
     WHERE organization_id = $1 AND supplier_id = $2 AND status = 'Approved'
     ORDER BY invoice_date ASC, created_at ASC, id ASC
     FOR UPDATE`,
    [organizationId, supplierId],
  );
  if (!invoices.length) return;

  const invoiceIds = invoices.map((invoice) => String(invoice.id));
  const [{ rows: oldPayments }, { rows: allocations }] = await Promise.all([
    client.query(
      `SELECT purchase_invoice_id AS "invoiceId", amount, invoice_mode AS "invoiceMode"
       FROM supplier_payments
       WHERE organization_id = $1 AND supplier_id = $2`,
      [organizationId, supplierId],
    ),
    client.query(
      `SELECT invoice_id AS "invoiceId", amount
       FROM finance_invoice_allocations
       WHERE organization_id = $1 AND account_type = 'AP' AND invoice_id = ANY($2::text[])`,
      [organizationId, invoiceIds],
    ),
  ]);

  const paidByInvoice = new Map<string, bigint>();
  let cumulativeRemainder = 0n;
  for (const payment of oldPayments) {
    const amount = decimalToUnits(payment.amount ?? '0');
    if (payment.invoiceId) {
      paidByInvoice.set(String(payment.invoiceId), (paidByInvoice.get(String(payment.invoiceId)) ?? 0n) + amount);
    } else if (payment.invoiceMode === 'Cumulative') {
      cumulativeRemainder += amount;
    }
  }
  for (const allocation of allocations) {
    const invoiceId = String(allocation.invoiceId);
    paidByInvoice.set(invoiceId, (paidByInvoice.get(invoiceId) ?? 0n) + decimalToUnits(allocation.amount ?? '0'));
  }

  for (const invoice of invoices) {
    const total = decimalToUnits(invoice.grand_total ?? '0');
    const directPaid = paidByInvoice.get(String(invoice.id)) ?? 0n;
    const unpaid = total > directPaid ? total - directPaid : 0n;
    const cumulativeApplied = cumulativeRemainder < unpaid ? cumulativeRemainder : unpaid;
    const outstanding = unpaid - cumulativeApplied;
    cumulativeRemainder -= cumulativeApplied;
    await client.query(
      `UPDATE purchase_invoices
       SET outstanding_amount = $1::numeric, supplier_payment_receipt_status = $2
       WHERE id = $3 AND organization_id = $4`,
      [unitsToDecimal(outstanding), outstanding === 0n, invoice.id, organizationId],
    );
  }
}

export async function listLookups(req: Request) {
  const { organizationId, claims } = await getScope(req);
  const isElevated = claims.isSuperAdmin || claims.role.trim().toUpperCase() === 'OWNER';
  const [suppliers, branches, currencies, bankAccounts, settings] = await Promise.all([
    pool.query(
      `SELECT id, code, name, mobile AS "contactNo"
       FROM suppliers WHERE organization_id = $1 AND status::text = 'Active'
       ORDER BY name`,
      [organizationId],
    ),
    isElevated
      ? pool.query(
        `SELECT id, branch_code AS code, branch_name AS name
         FROM branches WHERE organization_id = $1 AND UPPER(status) = 'ACTIVE'
         ORDER BY branch_name`,
        [organizationId],
      )
      : pool.query(
        `SELECT b.id, b.branch_code AS code, b.branch_name AS name
         FROM user_branches ub
         JOIN organization_users ou ON ou.id = ub.user_id AND ou.organization_id = ub.organization_id
         JOIN branches b ON b.id = ub.branch_id AND b.organization_id = ub.organization_id
         WHERE ub.user_id = $2 AND ub.organization_id = $1
           AND LOWER(ou.status) = 'active' AND UPPER(b.status) = 'ACTIVE'
         ORDER BY b.branch_name`,
        [organizationId, claims.sub],
      ),
    pool.query(
      `SELECT id, code, name, symbol, decimal_places AS "decimalPlaces"
       FROM finance_currencies WHERE organization_id = $1 AND code = 'INR' AND is_active = TRUE`,
      [organizationId],
    ),
    pool.query(
      `SELECT ba.id, ba.name, ba.account_type AS "accountType", ba.currency_id AS "currencyId",
              c.code AS "currencyCode"
       FROM finance_bank_accounts ba
       JOIN finance_currencies c ON c.id = ba.currency_id AND c.organization_id = ba.organization_id
       WHERE ba.organization_id = $1 AND ba.is_active = TRUE AND c.code = 'INR' ORDER BY ba.name`,
      [organizationId],
    ),
    pool.query(
      'SELECT base_currency_id AS "baseCurrencyId" FROM finance_settings WHERE organization_id = $1',
      [organizationId],
    ),
  ]);
  return {
    suppliers: suppliers.rows,
    branches: branches.rows,
    currencies: currencies.rows,
    bankAccounts: bankAccounts.rows,
    baseCurrencyId: settings.rows[0]?.baseCurrencyId ?? null,
  };
}

export async function listPayments(req: Request) {
  const { organizationId } = await getScope(req);
  const { rows } = await pool.query(
    `SELECT p.id, p.payment_number AS "paymentNumber", p.supplier_id AS "supplierId",
            p.supplier_name AS "supplierName", p.branch_id AS "branchId",
            b.branch_name AS "branchName", p.payment_date AS date,
            p.supplier_contact_no AS "supplierContactNo", p.payment_mode AS "paymentMode",
            p.currency_id AS "currencyId", c.code AS "currencyCode", c.symbol AS "currencySymbol",
            p.amount::text AS amount, p.advance_amount::text AS "advanceAmount",
            p.is_advance AS "isAdvance", p.bank_account_id AS "bankAccountId",
            ba.name AS "bankAccountName", p.reference_number AS "referenceNumber",
            p.notes, p.status,
            COALESCE((
              SELECT SUM(a.amount) FROM finance_invoice_allocations a
              WHERE a.organization_id = p.organization_id AND a.account_type = 'AP'
                AND a.payment_id = p.id::text
            ), 0)::text AS "allocatedAmount",
            COALESCE((
              SELECT json_agg(json_build_object(
                'invoiceId', i.id, 'invoiceNumber', i.invoice_no, 'amount', a.amount::text
              ) ORDER BY i.invoice_date, i.invoice_no)
              FROM finance_invoice_allocations a
              JOIN purchase_invoices i ON i.id = a.invoice_id AND i.organization_id = a.organization_id
              WHERE a.organization_id = p.organization_id AND a.account_type = 'AP'
                AND a.payment_id = p.id::text
            ), '[]'::json) AS allocations
     FROM finance_ap_payments p
     JOIN finance_currencies c ON c.id = p.currency_id AND c.organization_id = p.organization_id
     LEFT JOIN branches b ON b.id = p.branch_id AND b.organization_id = p.organization_id
     LEFT JOIN finance_bank_accounts ba ON ba.id = p.bank_account_id AND ba.organization_id = p.organization_id
     WHERE p.organization_id = $1
     ORDER BY p.payment_date DESC, p.created_at DESC`,
    [organizationId],
  );
  return rows;
}

export async function listSupplierInvoices(req: Request) {
  const { organizationId } = await getScope(req);
  const supplierId = requiredText(req.query.supplierId, 'Supplier', 80);
  const supplier = await pool.query(
    'SELECT 1 FROM suppliers WHERE id = $1 AND organization_id = $2 AND status::text = $3',
    [supplierId, organizationId, 'Active'],
  );
  if (!supplier.rowCount) throw new AppError('Active supplier not found.', 404);
  const { rows } = await pool.query(
    `SELECT id, invoice_no AS "invoiceNumber", invoice_date AS date,
            grand_total::text AS "invoiceAmount",
            CASE WHEN COALESCE(outstanding_amount, 0) > 0 THEN outstanding_amount
                 WHEN COALESCE(supplier_payment_receipt_status, FALSE) THEN 0
                 ELSE COALESCE(grand_total, 0) END::text AS outstanding
     FROM purchase_invoices
     WHERE organization_id = $1 AND supplier_id = $2 AND status = 'Approved'
       AND CASE WHEN COALESCE(outstanding_amount, 0) > 0 THEN outstanding_amount
                WHEN COALESCE(supplier_payment_receipt_status, FALSE) THEN 0
                ELSE COALESCE(grand_total, 0) END > 0
     ORDER BY invoice_date ASC, created_at ASC, id ASC`,
    [organizationId, supplierId],
  );
  return rows;
}

export async function getNextPaymentNumber(req: Request) {
  const { organizationId } = await getScope(req);
  const { rows } = await pool.query(
    `SELECT COALESCE(MAX(SUBSTRING(payment_number FROM '^AP-([0-9]+)$')::bigint), 0) + 1 AS next
     FROM finance_ap_payments WHERE organization_id = $1`,
    [organizationId],
  );
  return `AP-${String(rows[0].next).padStart(6, '0')}`;
}

export async function createPayment(req: Request) {
  const { organizationId, claims } = await getScope(req, (req.body as Record<string, unknown> | null)?.organizationId);
  const input = parsePaymentInput(req.body);
  const paymentUnits = decimalToUnits(input.amount);
  const requestedAllocationUnits = input.allocations.reduce((total, allocation) => total + decimalToUnits(allocation.amount), 0n);
  if (requestedAllocationUnits > paymentUnits) {
    throw new AppError('Invoice allocations cannot exceed the payment amount.', 409, undefined, 'PAYMENT_ALLOCATION_LIMIT');
  }
  if (input.paymentMode !== 'Cash' && input.paymentMode !== 'Other' && !input.bankAccountId) {
    throw new AppError('Select a bank account for this payment mode.', 400);
  }

  const paymentId = randomUUID();
  try {
    return await withTransaction(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`ap-payment:${organizationId}`]);
      await assertOpenPeriod(client, organizationId, input.date);

      const { rows: supplierRows } = await client.query(
        `SELECT name, COALESCE(mobile, '') AS "contactNo"
         FROM suppliers WHERE id = $1 AND organization_id = $2 AND status::text = 'Active'
         FOR SHARE`,
        [input.supplierId, organizationId],
      );
      if (!supplierRows.length) throw new AppError('Active supplier not found.', 404);

      const currency = await client.query(
        `SELECT 1 FROM finance_currencies
         WHERE id = $1 AND organization_id = $2 AND code = 'INR' AND is_active = TRUE`,
        [input.currencyId, organizationId],
      );
      if (!currency.rowCount) throw new AppError('Active currency not found.', 404);

      if (input.allocations.length) {
        const { rows: settings } = await client.query(
          'SELECT base_currency_id AS "baseCurrencyId" FROM finance_settings WHERE organization_id = $1 FOR SHARE',
          [organizationId],
        );
        if (!settings[0]?.baseCurrencyId) {
          throw new AppError('Set the finance base currency before allocating payments to purchase invoices.', 409);
        }
        if (settings[0].baseCurrencyId !== input.currencyId) {
          throw new AppError('Invoice allocations must use the finance base currency.', 409);
        }
      }

      if (input.branchId) {
        const isElevated = claims.isSuperAdmin || claims.role.trim().toUpperCase() === 'OWNER';
        const branch = await client.query(
          `SELECT EXISTS (
             SELECT 1 FROM branches
             WHERE id = $1 AND organization_id = $2 AND UPPER(status) = 'ACTIVE'
           ) AS branch_exists,
           CASE WHEN $4::boolean THEN TRUE ELSE EXISTS (
             SELECT 1 FROM user_branches ub
             JOIN organization_users ou ON ou.id = ub.user_id AND ou.organization_id = ub.organization_id
             WHERE ub.branch_id = $1 AND ub.organization_id = $2
               AND ub.user_id = $3 AND LOWER(ou.status) = 'active'
           ) END AS branch_assigned`,
          [input.branchId, organizationId, claims.sub, isElevated],
        );
        if (!branch.rows[0]?.branch_exists) throw new AppError('Active branch not found.', 404);
        if (!branch.rows[0]?.branch_assigned) throw new AppError('Branch is not assigned to this user.', 403);
      }

      if (input.bankAccountId) {
        const bankAccount = await client.query<{ accountType: string }>(
          `SELECT account_type AS "accountType" FROM finance_bank_accounts
           WHERE id = $1 AND organization_id = $2 AND currency_id = $3 AND is_active = TRUE`,
          [input.bankAccountId, organizationId, input.currencyId],
        );
        if (!bankAccount.rowCount) {
          throw new AppError('Choose an active bank or cash account in the selected currency.', 400);
        }
        if (
          (input.paymentMode === 'Cash' && bankAccount.rows[0].accountType !== 'Cash')
          || (input.paymentMode !== 'Cash' && input.paymentMode !== 'Other' && bankAccount.rows[0].accountType !== 'Bank')
        ) {
          throw new AppError('The selected account does not match the payment mode.', 400);
        }
      }

      let allocationUnits = 0n;
      for (const allocation of input.allocations) {
        const { rows: invoiceRows } = await client.query(
          `SELECT CASE WHEN COALESCE(outstanding_amount, 0) > 0 THEN outstanding_amount
                       WHEN COALESCE(supplier_payment_receipt_status, FALSE) THEN 0
                       ELSE COALESCE(grand_total, 0) END::text AS outstanding
           FROM purchase_invoices
           WHERE id = $1 AND organization_id = $2 AND supplier_id = $3 AND status = 'Approved'
           FOR UPDATE`,
          [allocation.invoiceId, organizationId, input.supplierId],
        );
        if (!invoiceRows.length) throw new AppError('An allocated invoice is not an open invoice for this supplier.', 404);
        const outstandingUnits = decimalToUnits(invoiceRows[0].outstanding);
        const amountUnits = decimalToUnits(allocation.amount);
        if (amountUnits > outstandingUnits) {
          throw new AppError('An invoice allocation exceeds the outstanding balance.', 409, undefined, 'INVOICE_ALLOCATION_LIMIT');
        }
        allocationUnits += amountUnits;
      }

      const advanceUnits = paymentUnits - allocationUnits;
      const { rows: paymentRows } = await client.query(
        `INSERT INTO finance_ap_payments
           (id, organization_id, payment_number, supplier_id, supplier_name, branch_id, payment_date,
            supplier_contact_no, payment_mode, currency_id, amount, advance_amount, is_advance,
            bank_account_id, reference_number, notes, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::numeric, $12::numeric, $13, $14, $15, $16, $17)
         RETURNING id, payment_number AS "paymentNumber", supplier_id AS "supplierId",
                   supplier_name AS "supplierName", payment_date AS date, payment_mode AS "paymentMode",
                   amount::text AS amount, advance_amount::text AS "advanceAmount",
                   is_advance AS "isAdvance", status`,
        [
          paymentId, organizationId, input.paymentNumber, input.supplierId, supplierRows[0].name,
          input.branchId, input.date, input.supplierContactNo || supplierRows[0].contactNo,
          input.paymentMode, input.currencyId, input.amount, unitsToDecimal(advanceUnits),
          input.isAdvance, input.bankAccountId, input.referenceNumber, input.notes, claims.sub,
        ],
      );

      for (const allocation of input.allocations) {
        await client.query(
          `INSERT INTO finance_invoice_allocations
             (organization_id, account_type, invoice_id, payment_id, amount, created_by)
           VALUES ($1, 'AP', $2, $3, $4::numeric, $5)`,
          [organizationId, allocation.invoiceId, paymentId, allocation.amount, claims.sub],
        );
      }

      if (input.allocations.length) {
        await recalculateSupplierInvoices(client, organizationId, input.supplierId);
      }
      return paymentRows[0];
    });
  } catch (error) {
    if (
      typeof error === 'object'
      && error !== null
      && 'code' in error
      && error.code === '23505'
      && 'constraint' in error
      && error.constraint === 'finance_ap_payments_organization_id_payment_number_key'
    ) {
      throw new AppError('A payment with this number already exists in this organization.', 409, undefined, 'AP_PAYMENT_NUMBER_EXISTS');
    }
    throw error;
  }
}
