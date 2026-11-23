import { pool } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import { resolveRequestOrganizationScope } from '../../utils/requestScope.js';
import {
  approveCustomerReceiptRepo,
  approveSupplierReceiptRepo,
  createCustomerReceiptRepo,
  createSupplierReceiptRepo,
  deleteCustomerReceiptRepo,
  deleteSupplierReceiptRepo,
  getCumulativeCustomerReceiptSummaryRepo,
  getCustomerReceiptsByCustomerRepo,
  getNextReceiptNoRepo,
  getNextSupplierReceiptNoRepo,
  listCustomerReceiptsRepo,
  listSupplierReceiptsRepo,
  updateCustomerReceiptRepo,
  updateSupplierReceiptRepo,
} from './customerReceipt.repository.js';
import type {
  CreateCustomerReceiptInput,
  CustomerReceipt,
  CustomerReceiptInvoiceMode,
  CustomerReceiptPaymentMode,
  SupplierReceiptInput,
  UpdateCustomerReceiptInput,
} from './customerReceipt.types.js';

function normalizeInvoiceMode(mode: CustomerReceiptInvoiceMode | undefined): CustomerReceiptInvoiceMode {
  const resolvedMode = mode ?? 'Invoice by Invoice';
  if (resolvedMode !== 'Invoice by Invoice' && resolvedMode !== 'Cumulative' && resolvedMode !== 'Advance') {
    throw new Error('Invoice mode must be Invoice by Invoice, Cumulative, or Advance.');
  }
  return resolvedMode;
}

function normalizePaymentMode(mode: CustomerReceiptPaymentMode | undefined): CustomerReceiptPaymentMode {
  const resolvedMode = mode ?? 'Cash';
  if (resolvedMode !== 'Cash' && resolvedMode !== 'UPI') {
    throw new AppError('Payment mode must be Cash or UPI.', 400);
  }
  return resolvedMode;
}

function requireOrganizationId(req: any): string {
  const organizationId = req?.header?.('x-organization-id');
  if (!organizationId) {
    throw new Error('Organization is required to access customer receipts.');
  }
  return organizationId;
}

async function validateReceiptBankAccount(
  bankAccountId: string | null | undefined,
  paymentMode: string,
  organizationId: string,
): Promise<string> {
  const expectedType = paymentMode === 'Cash' ? 'Cash' : 'Bank';
  const { rows } = bankAccountId?.trim()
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
      [bankAccountId, organizationId],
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
      [organizationId, expectedType],
    );
  if (!bankAccountId?.trim()) {
    if (!rows.length) {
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

async function resolveReceiptApprovalContext(req: any): Promise<{
  organizationId: string;
  userId: string;
  branchId: string | null;
}> {
  const { organizationId, claims } = await resolveRequestOrganizationScope(req);
  const elevated = claims.isSuperAdmin || claims.role.trim().toUpperCase() === 'OWNER';
  const requestedBranchId = String(req.header?.('x-branch-id') ?? '').trim();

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
      [requestedBranchId, organizationId, elevated, claims.sub],
    );
    if (!rows.length) throw new AppError('Branch access is not allowed.', 403);
    return { organizationId, userId: claims.sub, branchId: requestedBranchId };
  }

  if (elevated) return { organizationId, userId: claims.sub, branchId: null };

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
    [organizationId, claims.sub],
  );
  if (rows.length !== 1) {
    throw new AppError('Select a Branch before approving this receipt.', 400);
  }
  return { organizationId, userId: claims.sub, branchId: String(rows[0].id) };
}

async function requirePostedSalesInvoice(
  invoiceNo: string,
  customerId: string,
  organizationId: string,
): Promise<void> {
  const result = await pool.query(
    `SELECT sale.id
     FROM direct_sales sale
     WHERE sale.invoice_no = $1
       AND sale.customer_id = $2
       AND sale.organization_id = $3
       AND sale.approved = TRUE
       AND EXISTS (
         SELECT 1
         FROM finance_journals journal
         WHERE journal.organization_id = sale.organization_id
           AND journal.source_type = 'direct-sale'
           AND journal.source_id = sale.id
           AND journal.status = 'Posted'
       )`,
    [invoiceNo, customerId, organizationId],
  );

  if (!result.rows.length) {
    throw new Error('Only a posted sales invoice for the selected customer can be used.');
  }
}

export async function getCustomerReceiptsService(req: any): Promise<CustomerReceipt[]> {
  const organizationId = requireOrganizationId(req);
  return listCustomerReceiptsRepo(organizationId);
}

export async function getNextCustomerReceiptNoService(req: any): Promise<string> {
  const organizationId = requireOrganizationId(req);
  return getNextReceiptNoRepo(organizationId);
}

export async function createCustomerReceiptService(req: any): Promise<CustomerReceipt> {
  const payload = req.body as CreateCustomerReceiptInput;
  const organizationId = requireOrganizationId(req);

  if (!payload.customer_id) {
    throw new Error('Customer is required.');
  }

  if (!payload.amount || Number(payload.amount) <= 0) {
    throw new Error('Amount must be greater than zero.');
  }

  const invoiceMode = normalizeInvoiceMode(payload.invoice_mode);
  const finalPayload: CreateCustomerReceiptInput = {
    ...payload,
    organization_id: organizationId,
    invoice_mode: invoiceMode,
    payment_mode: normalizePaymentMode(payload.payment_mode),
    invoice_no: invoiceMode === 'Invoice by Invoice' ? (payload.invoice_no ?? null) : null,
  };
  finalPayload.bank_account_id = await validateReceiptBankAccount(
    finalPayload.bank_account_id,
    finalPayload.payment_mode ?? 'Cash',
    organizationId,
  );

  if (finalPayload.invoice_mode === 'Invoice by Invoice' && !finalPayload.invoice_no) {
    throw new Error('Invoice number is required when mode is Invoice by Invoice.');
  }

  if (finalPayload.invoice_mode === 'Invoice by Invoice') {
    await requirePostedSalesInvoice(finalPayload.invoice_no!, payload.customer_id, organizationId);
  }

  const customerExists = await pool.query('SELECT id FROM customers WHERE id = $1 AND organization_id = $2', [payload.customer_id, organizationId]);
  if (!customerExists.rows.length) {
    throw new Error('Selected customer not found for this organization.');
  }

  return createCustomerReceiptRepo(finalPayload);
}

export async function updateCustomerReceiptService(req: any): Promise<CustomerReceipt> {
  const id = req.params.id;
  const payload = req.body as UpdateCustomerReceiptInput;
  const organizationId = requireOrganizationId(req);

  const existing = await pool.query(
    'SELECT id, approved FROM customer_receipts WHERE id = $1 AND organization_id = $2',
    [id, organizationId],
  );
  if (!existing.rows.length) {
    throw new Error('Receipt not found.');
  }
  if (existing.rows[0].approved) {
    throw new AppError('Approved receipts cannot be changed.', 409);
  }

  const customerExists = await pool.query('SELECT id FROM customers WHERE id = $1 AND organization_id = $2', [payload.customer_id, organizationId]);
  if (!customerExists.rows.length) {
    throw new Error('Selected customer not found for this organization.');
  }

  const invoiceMode = normalizeInvoiceMode(payload.invoice_mode);
  const finalPayload: UpdateCustomerReceiptInput = {
    ...payload,
    organization_id: organizationId,
    invoice_mode: invoiceMode,
    payment_mode: normalizePaymentMode(payload.payment_mode),
    invoice_no: invoiceMode === 'Invoice by Invoice' ? (payload.invoice_no ?? null) : null,
  };
  finalPayload.bank_account_id = await validateReceiptBankAccount(
    finalPayload.bank_account_id,
    finalPayload.payment_mode ?? 'Cash',
    organizationId,
  );

  if (finalPayload.invoice_mode === 'Invoice by Invoice' && !finalPayload.invoice_no) {
    throw new Error('Invoice number is required when mode is Invoice by Invoice.');
  }

  if (finalPayload.invoice_mode === 'Invoice by Invoice') {
    await requirePostedSalesInvoice(finalPayload.invoice_no!, payload.customer_id, organizationId);
  }

  const updated = await updateCustomerReceiptRepo(id, finalPayload, organizationId);
  if (!updated) {
    throw new Error('Receipt could not be updated.');
  }

  return updated;
}

export async function deleteCustomerReceiptService(req: any): Promise<void> {
  const id = req.params.id;
  const deleted = await deleteCustomerReceiptRepo(id, requireOrganizationId(req));
  if (!deleted) throw new AppError('Receipt not found or already approved.', 404);
}

export async function approveCustomerReceiptService(req: any): Promise<CustomerReceipt> {
  const context = await resolveReceiptApprovalContext(req);
  const receipt = await approveCustomerReceiptRepo({ ...context, id: String(req.params.id) });
  if (!receipt) throw new Error('Customer receipt not found.');
  return receipt;
}

export async function getCustomerReceiptsByCustomerService(customerId: string, req: any): Promise<CustomerReceipt[]> {
  const organizationId = requireOrganizationId(req);
  return getCustomerReceiptsByCustomerRepo(customerId, organizationId);
}

export async function getCumulativeCustomerReceiptSummaryService(
  customerId: string,
  req: any,
  excludeReceiptId?: string | null,
): Promise<{ customerId: string; totalInvoices: number; paid: number; outstanding: number }> {
  const organizationId = requireOrganizationId(req);
  if (!customerId.trim()) throw new Error('Customer is required.');
  return getCumulativeCustomerReceiptSummaryRepo(customerId, organizationId, excludeReceiptId);
}

function normalizeSupplierReceiptPayload(payload: SupplierReceiptInput): SupplierReceiptInput {
  const allowedModes: CustomerReceiptInvoiceMode[] = ['Invoice by Invoice', 'Cumulative', 'Advance'];
  const invoiceMode = payload.invoice_mode ?? 'Invoice by Invoice';
  if (!allowedModes.includes(invoiceMode)) {
    throw new AppError('Invoice mode must be Invoice by Invoice, Cumulative, or Advance.', 400);
  }
  if (!payload.supplier_id?.trim()) throw new AppError('Supplier is required.', 400);
  if (!payload.receipt_no?.trim()) throw new AppError('Receipt number is required.', 400);
  const dateParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(payload.receipt_date ?? '');
  if (!dateParts) throw new AppError('Receipt date must be in YYYY-MM-DD format.', 400);
  const parsedDate = new Date(Date.UTC(
    Number(dateParts[1]),
    Number(dateParts[2]) - 1,
    Number(dateParts[3]),
  ));
  if (
    parsedDate.getUTCFullYear() !== Number(dateParts[1]) ||
    parsedDate.getUTCMonth() !== Number(dateParts[2]) - 1 ||
    parsedDate.getUTCDate() !== Number(dateParts[3])
  ) {
    throw new AppError('Receipt date is invalid.', 400);
  }
  if (!Number.isFinite(Number(payload.amount)) || Number(payload.amount) <= 0) {
    throw new AppError('Amount must be greater than zero.', 400);
  }
  const invoiceNo = payload.invoice_no?.trim();
  if (invoiceMode === 'Invoice by Invoice' && !invoiceNo) {
    throw new AppError('Purchase invoice number is required for Invoice by Invoice mode.', 400);
  }
  const paymentMode = payload.payment_mode ?? 'Cash';
  if (paymentMode !== 'Cash' && paymentMode !== 'UPI') {
    throw new AppError('Payment mode must be Cash or UPI.', 400);
  }
  return {
    ...payload,
    receipt_no: payload.receipt_no.trim(),
    supplier_id: payload.supplier_id.trim(),
    invoice_mode: invoiceMode,
    invoice_no: invoiceMode === 'Invoice by Invoice' ? invoiceNo : null,
    payment_mode: paymentMode,
    bank_account_id: payload.bank_account_id?.trim() ?? null,
  };
}

export async function listSupplierReceiptsService(req: any) {
  return listSupplierReceiptsRepo(requireOrganizationId(req));
}

export async function getNextSupplierReceiptNoService(req: any) {
  return getNextSupplierReceiptNoRepo(requireOrganizationId(req));
}

export async function createSupplierReceiptService(req: any) {
  const organizationId = requireOrganizationId(req);
  const payload = normalizeSupplierReceiptPayload(req.body as SupplierReceiptInput);
  payload.bank_account_id = await validateReceiptBankAccount(
    payload.bank_account_id,
    payload.payment_mode ?? 'Cash',
    organizationId,
  );
  return createSupplierReceiptRepo(payload, organizationId);
}

export async function updateSupplierReceiptService(req: any) {
  const organizationId = requireOrganizationId(req);
  const payload = normalizeSupplierReceiptPayload(req.body as SupplierReceiptInput);
  payload.bank_account_id = await validateReceiptBankAccount(
    payload.bank_account_id,
    payload.payment_mode ?? 'Cash',
    organizationId,
  );
  const result = await updateSupplierReceiptRepo(
    String(req.params.id),
    payload,
    organizationId,
  );
  if (!result) throw new AppError('Supplier receipt not found or already approved.', 404);
  return result;
}

export async function approveSupplierReceiptService(req: any) {
  const context = await resolveReceiptApprovalContext(req);
  const receipt = await approveSupplierReceiptRepo({ ...context, id: String(req.params.id) });
  if (!receipt) throw new AppError('Supplier receipt not found.', 404);
  return receipt;
}

export async function deleteSupplierReceiptService(req: any) {
  const deleted = await deleteSupplierReceiptRepo(
    String(req.params.id),
    requireOrganizationId(req),
  );
  if (!deleted) throw new AppError('Supplier receipt not found or already approved.', 404);
}
