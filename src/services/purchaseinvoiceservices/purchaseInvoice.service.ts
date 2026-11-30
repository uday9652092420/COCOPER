/**
 * @file purchaseInvoice.service.ts
 * @description API service for Purchase Invoices (organization-scoped).
 */

import { API } from "../../config/api";
import { getOrgHeader } from "../../utils/apiHeaders";
import { notifyFinanceTransactionsChanged } from "../../utils/scopeEvents";

export interface PurchaseInvoiceLineDTO {
  id?: string;
  itemId: string;
  quantityTons: number;
  discount: number;
  piecesPercentage?: number;
  pieces?: number;
  baseCost?: number;
  actualQuantity: number;
  purchaseCost: number;
  purchaseAmount: number;
}

export interface PurchaseInvoiceDTO {
  id: string;
  createdAt?: string;
  invoiceNo: string;
  organizationId?: string | null;
  supplierId: string;
  branchId: string;
  purchaseOrderId?: string | null;
  invoiceDate: string;
  mode: string;
  loadingCost: number;
  applyLoadingCostInventory?: boolean;
  marketCess: number;
  applyMarketCessInventory?: boolean;
  bagsAndSticks: number;
  applyBagsAndSticksInventory?: boolean;
  freight: number;
  applyFreightInventory?: boolean;
  grandTotal: number;
  outstandingAmount: number;
  status?: "Draft" | "Approved" | "Posted";
  supplierPaymentReceiptStatus?: boolean;
  lines: PurchaseInvoiceLineDTO[];
}

export interface PurchaseInvoicePayload {
  id?: string;
  invoiceNo: string;
  organizationId?: string | null;
  supplierId: string;
  branchId?: string;
  purchaseOrderId?: string | null;
  invoiceDate?: string;
  mode?: string;
  loadingCost?: number;
  applyLoadingCostInventory?: boolean;
  marketCess?: number;
  applyMarketCessInventory?: boolean;
  bagsAndSticks?: number;
  applyBagsAndSticksInventory?: boolean;
  freight?: number;
  applyFreightInventory?: boolean;
  grandTotal?: number;
  outstandingAmount?: number;
    status?: "Draft" | "Approved";
    supplierPaymentReceiptStatus?: boolean;
  lines: PurchaseInvoiceLineDTO[];
}

export interface PurchaseInvoiceVoucherLine {
  accountId: string;
  accountCode: string;
  accountName: string;
  branchId: string | null;
  costCenter?: string | null;
  narration: string;
  debit: string;
  credit: string;
}

export interface PurchaseInvoiceVoucher {
  id: string | null;
  invoiceId: string;
  invoiceNo: string;
  supplierName: string;
  branchId: string;
  branchName: string;
  voucherNumber: string;
  date: string;
  reference: string;
  description: string;
  status: string;
  canPost: boolean;
  lines: PurchaseInvoiceVoucherLine[];
  debitTotal: string;
  creditTotal: string;
}

async function requestVoucher<T>(url: string, init: RequestInit, fallbackMessage: string): Promise<T> {
  const response = await fetch(url, init);
  const data = await response.json() as T & { message?: unknown };
  if (!response.ok) {
    throw new Error(typeof data.message === "string" ? data.message : fallbackMessage);
  }
  return data;
}

export async function getPurchaseInvoices(): Promise<PurchaseInvoiceDTO[]> {
  const response = await fetch(`${API}/purchase-invoices`, { headers: getOrgHeader() });
  if (!response.ok) throw new Error("Failed to load purchase invoices");
  return response.json();
}

export async function getPurchaseInvoice(id: string): Promise<PurchaseInvoiceDTO> {
  const response = await fetch(`${API}/purchase-invoices/${id}`, { headers: getOrgHeader() });
  if (!response.ok) throw new Error("Failed to load purchase invoice");
  return response.json();
}

export async function createPurchaseInvoice(
  payload: PurchaseInvoicePayload
): Promise<PurchaseInvoiceDTO> {
  const response = await fetch(`${API}/purchase-invoices`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getOrgHeader() },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error("Failed to create purchase invoice");
  const invoice = await response.json();
  notifyFinanceTransactionsChanged();
  return invoice;
}

export async function updatePurchaseInvoice(
  id: string,
  payload: Partial<PurchaseInvoicePayload>
): Promise<PurchaseInvoiceDTO> {
  const response = await fetch(`${API}/purchase-invoices/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...getOrgHeader() },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error("Failed to update purchase invoice");
  const invoice = await response.json();
  notifyFinanceTransactionsChanged();
  return invoice;
}

export async function getPurchaseInvoiceVoucher(id: string): Promise<PurchaseInvoiceVoucher> {
  return requestVoucher(
    `${API}/purchase-invoices/${encodeURIComponent(id)}/voucher`,
    { headers: getOrgHeader() },
    "Failed to load purchase invoice voucher",
  );
}

export async function postPurchaseInvoice(id: string): Promise<PurchaseInvoiceVoucher> {
  const voucher = await requestVoucher(
    `${API}/purchase-invoices/${encodeURIComponent(id)}/post`,
    { method: "POST", headers: getOrgHeader() },
    "Failed to post purchase invoice",
  );
  notifyFinanceTransactionsChanged();
  return voucher;
}

export async function deletePurchaseInvoice(id: string): Promise<void> {
  const response = await fetch(`${API}/purchase-invoices/${id}`, {
    method: "DELETE",
    headers: getOrgHeader(),
  });
  if (!response.ok) throw new Error("Failed to delete purchase invoice");
  notifyFinanceTransactionsChanged();
}
