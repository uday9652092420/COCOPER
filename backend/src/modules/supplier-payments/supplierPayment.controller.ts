import type { NextFunction, Request, Response } from 'express';
import { pool } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import { resolveRequestOrganizationScope } from '../../utils/requestScope.js';
import { decimalToUnits, unitsToDecimal } from '../finance/finance.validation.js';

async function organizationId(req: Request, bodyOrganizationId?: unknown): Promise<string> {
  const { organizationId } = await resolveRequestOrganizationScope(req, bodyOrganizationId);
  return organizationId;
}

type SupplierPaymentInvoiceMode = 'Invoice by Invoice' | 'Cumulative' | 'Advance';

function normalizeInvoiceMode(value: unknown): SupplierPaymentInvoiceMode {
  const mode = value ?? 'Invoice by Invoice';
  if (mode !== 'Invoice by Invoice' && mode !== 'Cumulative' && mode !== 'Advance') {
    throw new AppError('Invoice mode must be Invoice by Invoice, Cumulative, or Advance.', 400);
  }
  return mode;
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
      `SELECT id, payment_number AS "paymentNumber", supplier_id AS "supplierId",
              supplier_name AS "supplierName", payment_date AS date,
              invoice_mode AS "invoiceMode", payment_mode AS "paymentMode",
              amount, purchase_invoice_id AS "purchaseInvoiceId", remarks,
              attachment_names AS "attachmentNames", attachment_files AS "attachmentFiles", approved,
              organization_id AS "organizationId", created_at AS "createdAt"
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
         WHERE supplier_id = $1 AND organization_id = $2 AND status = 'Approved'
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
    if (!data.supplierId || Number(data.amount) <= 0) {
      throw new AppError('Supplier and amount greater than zero are required.', 400);
    }
    if (typeof data.paymentNumber !== 'string' || !data.paymentNumber.trim()) {
      throw new AppError('Payment number is required.', 400);
    }
    const invoiceMode = normalizeInvoiceMode(data.invoiceMode);
    const purchaseInvoiceId = invoiceMode === 'Invoice by Invoice' ? data.purchaseInvoiceId ?? null : null;
    await ensurePaymentNumberAvailable(data.paymentNumber, orgId);

    const id = data.id ?? `SP-${Date.now()}`;
    const { rows } = await pool.query(
      `INSERT INTO supplier_payments
        (id, payment_number, supplier_id, supplier_name, payment_date, invoice_mode, payment_mode,
         amount, purchase_invoice_id, remarks, attachment_names, attachment_files, approved, organization_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,FALSE,$13)
       RETURNING id, payment_number AS "paymentNumber", supplier_id AS "supplierId", supplier_name AS "supplierName",
         payment_date AS date, invoice_mode AS "invoiceMode", payment_mode AS "paymentMode", amount,
         purchase_invoice_id AS "purchaseInvoiceId", remarks, attachment_names AS "attachmentNames", attachment_files AS "attachmentFiles", approved, organization_id AS "organizationId", created_at AS "createdAt"`,
      [id, data.paymentNumber, data.supplierId, data.supplierName ?? null, data.date ?? new Date(), invoiceMode, data.paymentMode ?? 'Cash', Number(data.amount), purchaseInvoiceId, data.remarks ?? null, data.attachmentNames ?? null, data.attachmentFiles ?? null, orgId]
    );
    await syncSupplierInvoiceOutstandingAmounts(data.supplierId, orgId);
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
    if (Number(data.amount) <= 0) throw new AppError('Amount must be greater than zero.', 400);
    const invoiceMode = normalizeInvoiceMode(data.invoiceMode);
    const purchaseInvoiceId = invoiceMode === 'Invoice by Invoice' ? data.purchaseInvoiceId ?? null : null;

    const existing = await pool.query(
      `SELECT supplier_id AS "supplierId"
       FROM supplier_payments
       WHERE id = $1 AND organization_id = $2`,
      [paymentId, orgId]
    );
    if (!existing.rows[0]) throw new AppError('Supplier payment not found.', 404);
    if (typeof data.paymentNumber !== 'string' || !data.paymentNumber.trim()) {
      throw new AppError('Payment number is required.', 400);
    }
    await ensurePaymentNumberAvailable(data.paymentNumber, orgId, paymentId);

    const { rows } = await pool.query(
      `UPDATE supplier_payments SET payment_number=$2, supplier_id=$3, supplier_name=$4,
        payment_date=$5, invoice_mode=$6, payment_mode=$7, amount=$8, purchase_invoice_id=$9,
        remarks=$10, attachment_names=$11, attachment_files=$12
       WHERE id=$1 AND organization_id=$13
       RETURNING id, payment_number AS "paymentNumber", supplier_id AS "supplierId", supplier_name AS "supplierName",
         payment_date AS date, invoice_mode AS "invoiceMode", payment_mode AS "paymentMode", amount,
         purchase_invoice_id AS "purchaseInvoiceId", remarks, attachment_names AS "attachmentNames", attachment_files AS "attachmentFiles", approved, organization_id AS "organizationId", created_at AS "createdAt"`,
      [paymentId, data.paymentNumber, data.supplierId, data.supplierName ?? null, data.date, invoiceMode, data.paymentMode, Number(data.amount), purchaseInvoiceId, data.remarks ?? null, data.attachmentNames ?? null, data.attachmentFiles ?? null, orgId]
    );
    if (!rows[0]) throw new AppError('Supplier payment not found.', 404);
    if (existing.rows[0].supplierId) {
      await syncSupplierInvoiceOutstandingAmounts(existing.rows[0].supplierId, orgId);
    }
    await syncSupplierInvoiceOutstandingAmounts(data.supplierId, orgId);
    res.json({ success: true, data: rows[0] });
  } catch (error) {
    handleError(error, 'Unable to update supplier payment.', next);
  }
}

export async function approveSupplierPaymentHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const orgId = await organizationId(req);
    const paymentId = String(req.params.id);
    const { rows } = await pool.query(
      `UPDATE supplier_payments SET approved=TRUE WHERE id=$1 AND organization_id=$2
       RETURNING id, payment_number AS "paymentNumber", approved`,
      [paymentId, orgId]
    );
    if (!rows[0]) throw new AppError('Supplier payment not found.', 404);
    res.json({ success: true, data: rows[0] });
  } catch (error) {
    handleError(error, 'Unable to approve supplier payment.', next);
  }
}

export async function deleteSupplierPaymentHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const orgId = await organizationId(req);
    const paymentId = String(req.params.id);
    const existing = await pool.query(
      `SELECT supplier_id AS "supplierId"
       FROM supplier_payments
       WHERE id=$1 AND organization_id=$2`,
      [paymentId, orgId]
    );
    const result = await pool.query(
      'DELETE FROM supplier_payments WHERE id=$1 AND organization_id=$2',
      [paymentId, orgId]
    );
    if (!result.rowCount) throw new AppError('Supplier payment not found.', 404);
    if (existing.rows[0]?.supplierId) {
      await syncSupplierInvoiceOutstandingAmounts(existing.rows[0].supplierId, orgId);
    }
    res.json({ success: true });
  } catch (error) {
    handleError(error, 'Unable to delete supplier payment.', next);
  }
}
