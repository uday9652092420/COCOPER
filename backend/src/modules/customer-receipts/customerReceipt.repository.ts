import { pool } from '../../config/db.js';
import type { CreateCustomerReceiptInput, CustomerReceipt, UpdateCustomerReceiptInput } from './customerReceipt.types.js';
import { AppError } from '../../utils/AppError.js';
import { decimalToUnits, unitsToDecimal } from '../finance/finance.validation.js';

async function syncDirectSaleOutstandingAmounts(customerId: string, organizationId?: string | null): Promise<void> {
  const salesResult = await pool.query(
    `
      SELECT id, invoice_no, customer_id, total_amount, sale_date
      FROM direct_sales
      WHERE customer_id = $1 AND ($2::uuid IS NULL OR organization_id = $2)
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
      WHERE customer_id = $1 AND ($2::uuid IS NULL OR organization_id = $2)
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
       WHERE id = $3 AND ($4::uuid IS NULL OR organization_id = $4)`,
      [unitsToDecimal(outstandingAmount), fullyPaid, sale.id, organizationId ?? null]
    );
  }
}

export async function listCustomerReceiptsRepo(organizationId?: string | null): Promise<CustomerReceipt[]> {
  const params: string[] = [];
  let where = '';

  if (organizationId) {
    params.push(organizationId);
    where = 'WHERE cr.organization_id = $1';
  }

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
        cr.remarks,
        cr.approved,
        cr.attachment_names,
        cr.attachment_files,
        cr.organization_id,
        TO_CHAR(cr.created_at, 'YYYY-MM-DD HH24:MI:SS') AS created_at
      FROM customer_receipts cr
      LEFT JOIN customers c ON c.id = cr.customer_id
      ${where}
      ORDER BY cr.receipt_date DESC, cr.created_at DESC, cr.receipt_no DESC
    `,
    params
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
  const params = organizationId ? [customerId, organizationId] : [customerId];
  const where = organizationId ? 'WHERE cr.customer_id = $1 AND cr.organization_id = $2' : 'WHERE cr.customer_id = $1';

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
        cr.remarks,
        cr.approved,
        cr.attachment_names,
        cr.attachment_files,
        cr.organization_id
      FROM customer_receipts cr
      LEFT JOIN customers c ON c.id = cr.customer_id
      ${where}
      ORDER BY cr.receipt_date DESC, cr.receipt_no DESC
    `,
    params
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
        FALSE,
        $9,
        $10,
        $11,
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

export async function updateCustomerReceiptRepo(id: string, payload: UpdateCustomerReceiptInput): Promise<CustomerReceipt | null> {
  const existing = await pool.query(
    'SELECT customer_id, organization_id FROM customer_receipts WHERE id = $1',
    [id]
  );

  const previousCustomerId = existing.rows[0]?.customer_id ?? null;
  const previousOrganizationId = existing.rows[0]?.organization_id ?? null;

  const { rows } = await pool.query(
    `
      UPDATE customer_receipts
      SET
        receipt_no = $1,
        customer_id = $2,
        customer_name = COALESCE((SELECT name FROM customers WHERE id = $2), customer_name),
        receipt_date = $3,
        invoice_mode = $4,
        invoice_no = $5,
        amount = $6,
        payment_mode = $7,
        remarks = $8,
        attachment_names = $9,
        attachment_files = $10
      WHERE id = $11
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
      payload.remarks ?? null,
      payload.attachment_names ?? null,
      payload.attachment_files ?? null,
      id,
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

export async function deleteCustomerReceiptRepo(id: string, organizationId: string): Promise<void> {
  const existing = await pool.query(
    'SELECT customer_id, organization_id FROM customer_receipts WHERE id = $1 AND organization_id = $2',
    [id, organizationId]
  );

  const previousCustomerId = existing.rows[0]?.customer_id ?? null;
  const previousOrganizationId = existing.rows[0]?.organization_id ?? null;

  await pool.query('DELETE FROM customer_receipts WHERE id = $1 AND organization_id = $2', [id, organizationId]);

  if (previousCustomerId) {
    await syncDirectSaleOutstandingAmounts(previousCustomerId, previousOrganizationId ?? null);
  }
}

export async function approveCustomerReceiptRepo(id: string, organizationId?: string | null): Promise<CustomerReceipt | null> {
  const { rows } = await pool.query(
    `
      UPDATE customer_receipts
      SET approved = TRUE
      WHERE id = $1 AND ($2::uuid IS NULL OR organization_id = $2)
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
        remarks,
        approved,
        attachment_names,
        attachment_files,
        organization_id,
        TO_CHAR(created_at, 'YYYY-MM-DD') AS created_at
    `,
    [id, organizationId ?? null]
  );

  return (rows[0] as CustomerReceipt | undefined) ?? null;
}
