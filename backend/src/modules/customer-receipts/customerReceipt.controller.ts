import type { Request, Response } from 'express';
import {
  approveCustomerReceiptService,
  approveSupplierReceiptService,
  createCustomerReceiptService,
  createSupplierReceiptService,
  deleteCustomerReceiptService,
  deleteSupplierReceiptService,
  getCumulativeCustomerReceiptSummaryService,
  getCustomerReceiptsByCustomerService,
  getCustomerReceiptsService,
  getNextCustomerReceiptNoService,
  getNextSupplierReceiptNoService,
  listSupplierReceiptsService,
  updateCustomerReceiptService,
  updateSupplierReceiptService,
} from './customerReceipt.service.js';
import { AppError } from '../../utils/AppError.js';

function handleReceiptError(
  res: Response,
  error: unknown,
  fallbackMessage: string,
): void {
  const message = error instanceof Error ? error.message : fallbackMessage;
  const status = error instanceof AppError ? error.statusCode : 400;
  res.status(status).json({
    success: false,
    message: message || fallbackMessage,
    ...(error instanceof AppError && error.code ? { code: error.code } : {}),
  });
}

export async function listCustomerReceiptsHandler(req: Request, res: Response): Promise<void> {
  try {
    const data = await getCustomerReceiptsService(req);
    res.json({ success: true, data });
  } catch (error: unknown) {
    handleReceiptError(res, error, 'Unable to load customer receipts.');
  }
}

export async function getNextCustomerReceiptNoHandler(req: Request, res: Response): Promise<void> {
  try {
    const data = await getNextCustomerReceiptNoService(req);
    res.json({ success: true, data });
  } catch (error: unknown) {
    handleReceiptError(res, error, 'Unable to generate next receipt number.');
  }
}

export async function createCustomerReceiptHandler(req: Request, res: Response): Promise<void> {
  try {
    const data = await createCustomerReceiptService(req);
    res.status(201).json({ success: true, data });
  } catch (error: unknown) {
    handleReceiptError(res, error, 'Unable to save customer receipt.');
  }
}

export async function updateCustomerReceiptHandler(req: Request, res: Response): Promise<void> {
  try {
    const data = await updateCustomerReceiptService(req);
    res.json({ success: true, data });
  } catch (error: unknown) {
    handleReceiptError(res, error, 'Unable to update customer receipt.');
  }
}

export async function deleteCustomerReceiptHandler(req: Request, res: Response): Promise<void> {
  try {
    await deleteCustomerReceiptService(req);
    res.json({ success: true, message: 'Customer receipt deleted successfully.' });
  } catch (error: unknown) {
    handleReceiptError(res, error, 'Unable to delete customer receipt.');
  }
}

export async function approveCustomerReceiptHandler(req: Request, res: Response): Promise<void> {
  try {
    const data = await approveCustomerReceiptService(req);
    res.json({ success: true, data });
  } catch (error: unknown) {
    handleReceiptError(res, error, 'Unable to approve customer receipt.');
  }
}

export async function getCustomerReceiptsByCustomerHandler(req: Request, res: Response): Promise<void> {
  try {
    const customerId = String(req.params.customerId ?? '');
    const data = await getCustomerReceiptsByCustomerService(customerId, req);
    res.json({ success: true, data });
  } catch (error: unknown) {
    handleReceiptError(res, error, 'Unable to load customer receipts.');
  }
}

export async function getCumulativeCustomerReceiptSummaryHandler(req: Request, res: Response): Promise<void> {
  try {
    const customerId = String(req.params.customerId ?? '');
    const excludeReceiptId = String(req.query.excludeReceiptId ?? '').trim() || null;
    const data = await getCumulativeCustomerReceiptSummaryService(customerId, req, excludeReceiptId);
    res.json({ success: true, data });
  } catch (error: unknown) {
    handleReceiptError(res, error, 'Unable to load cumulative customer receipt summary.');
  }
}

export async function listSupplierReceiptsHandler(req: Request, res: Response): Promise<void> {
  try {
    const data = await listSupplierReceiptsService(req);
    res.json({ success: true, data });
  } catch (error: unknown) {
    handleReceiptError(res, error, 'Unable to load supplier receipts.');
  }
}

export async function getNextSupplierReceiptNoHandler(req: Request, res: Response): Promise<void> {
  try {
    const data = await getNextSupplierReceiptNoService(req);
    res.json({ success: true, data });
  } catch (error: unknown) {
    handleReceiptError(res, error, 'Unable to generate next supplier receipt number.');
  }
}

export async function createSupplierReceiptHandler(req: Request, res: Response): Promise<void> {
  try {
    const data = await createSupplierReceiptService(req);
    res.status(201).json({ success: true, data });
  } catch (error: unknown) {
    handleReceiptError(res, error, 'Unable to save supplier receipt.');
  }
}

export async function updateSupplierReceiptHandler(req: Request, res: Response): Promise<void> {
  try {
    const data = await updateSupplierReceiptService(req);
    res.json({ success: true, data });
  } catch (error: unknown) {
    handleReceiptError(res, error, 'Unable to update supplier receipt.');
  }
}

export async function approveSupplierReceiptHandler(req: Request, res: Response): Promise<void> {
  try {
    const data = await approveSupplierReceiptService(req);
    res.json({ success: true, data });
  } catch (error: unknown) {
    handleReceiptError(res, error, 'Unable to approve supplier receipt.');
  }
}

export async function deleteSupplierReceiptHandler(req: Request, res: Response): Promise<void> {
  try {
    await deleteSupplierReceiptService(req);
    res.json({ success: true, message: 'Supplier receipt deleted successfully.' });
  } catch (error: unknown) {
    handleReceiptError(res, error, 'Unable to delete supplier receipt.');
  }
}
