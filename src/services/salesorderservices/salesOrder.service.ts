/**
 * @file salesOrder.service.ts
 * @description API service for Sales Orders (organization-scoped).
 */

import { API } from "../../config/api";
import { getOrgHeader } from "../../utils/apiHeaders";

export interface SalesOrderLineDTO {
  id?: string;
  itemId: string;
  itemName?: string | null;
  quantity: number;
  discount: number;
  piecesPercentage?: number;
  pieces?: number;
  baseCost?: number;
  actualQuantity: number;
  saleCost: number;
  saleAmount: number;
  amount: number;
}

export interface SalesOrderDTO {
  id: string;
  soNumber: string;
  organizationId?: string | null;
  branchId?: string | null;
  customerId: string;
  customerName?: string | null;
  date: string;
  remarks: string;
  sourcePOId: string;
  poNumber: string;
  mode: string;
  status?: 'Draft' | 'Approved';
  salesInvoiceStatus?: boolean;
  totalAmount: number;
  approvedBy?: string | null;
  approvedAt?: string | null;
  updatedBy?: string | null;
  updatedAt?: string | null;
  purchaseTotalAmount?: number | null;
  profitLossAmount?: number | null;
  lines: SalesOrderLineDTO[];
}

export interface SalesOrderPayload {
  id?: string;
  soNumber: string;
  organizationId?: string | null;
  customerId?: string;
  date?: string;
  remarks?: string;
  sourcePOId?: string;
  poNumber?: string;
  mode?: string;
  status?: 'Draft' | 'Approved';
  totalAmount?: number;
  lines: SalesOrderLineDTO[];
}

export class SalesOrderApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
    public readonly details?: unknown,
    public readonly salesOrder?: SalesOrderDTO,
  ) {
    super(message);
    this.name = "SalesOrderApiError";
  }
}

export async function getSalesOrders(): Promise<SalesOrderDTO[]> {
  const response = await fetch(`${API}/sales-orders`, { headers: getOrgHeader() });
  if (!response.ok) throw new Error("Failed to load sales orders");
  return response.json();
}

export async function getSalesOrder(id: string): Promise<SalesOrderDTO> {
  const response = await fetch(`${API}/sales-orders/${id}`, { headers: getOrgHeader() });
  if (!response.ok) throw new Error("Failed to load sales order");
  return response.json();
}

export async function createSalesOrder(
  payload: SalesOrderPayload
): Promise<SalesOrderDTO> {
  const response = await fetch(`${API}/sales-orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...getOrgHeader() },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw await getSalesOrderError(response, "Failed to create sales order");
  return response.json();
}

export async function updateSalesOrder(
  id: string,
  payload: SalesOrderPayload
): Promise<SalesOrderDTO> {
  const response = await fetch(`${API}/sales-orders/${id}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...getSalesOrderScopeHeaders(payload.organizationId),
    },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw await getSalesOrderError(response, "Failed to update sales order");
  return response.json();
}

export async function approveSalesOrder(
  id: string,
  organizationId?: string | null,
): Promise<SalesOrderDTO> {
  const response = await fetch(`${API}/sales-orders/${id}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...getSalesOrderScopeHeaders(organizationId),
    },
    body: JSON.stringify({ status: "Approved" }),
  });
  if (!response.ok) throw await getSalesOrderError(response, "Failed to approve sales order");
  return response.json();
}

export async function deleteSalesOrder(id: string): Promise<void> {
  const response = await fetch(`${API}/sales-orders/${id}`, {
    method: "DELETE",
    headers: getOrgHeader(),
  });
  if (!response.ok) throw await getSalesOrderError(response, "Failed to delete sales order");
}

function getSalesOrderScopeHeaders(organizationId?: string | null): Record<string, string> {
  return {
    ...getOrgHeader(),
    ...(organizationId ? { "x-organization-id": organizationId } : {}),
  };
}

async function getSalesOrderError(response: Response, fallback: string): Promise<SalesOrderApiError> {
  const body = await response.text();
  if (!body) return new SalesOrderApiError(fallback, response.status);
  try {
    const parsed: { message?: unknown; code?: unknown; details?: unknown } = JSON.parse(body);
    const details = parsed.details;
    const salesOrder = isRecord(details) ? normalizeSalesOrderDTO(details.salesOrder) : undefined;
    return new SalesOrderApiError(
      typeof parsed.message === "string" ? parsed.message : fallback,
      response.status,
      typeof parsed.code === "string" ? parsed.code : undefined,
      details,
      salesOrder,
    );
  } catch {
    return new SalesOrderApiError(fallback, response.status);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown): number | undefined {
  if (typeof value !== "number" && typeof value !== "string") return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function nullableString(value: unknown): string | null | undefined {
  if (typeof value === "string") return value;
  return value === null ? null : undefined;
}

function normalizeSalesOrderDTO(value: unknown): SalesOrderDTO | undefined {
  if (!isRecord(value)) return undefined;
  const customerId = nullableString(value.customerId);
  const date = nullableString(value.date);
  const remarks = nullableString(value.remarks);
  const totalAmount = finiteNumber(value.totalAmount);
  const status = typeof value.status === "string"
    ? value.status.toUpperCase() === "APPROVED"
      ? "Approved"
      : value.status.toUpperCase() === "DRAFT"
        ? "Draft"
        : undefined
    : undefined;
  if (
    typeof value.id !== "string" ||
    typeof value.soNumber !== "string" ||
    customerId === undefined ||
    date === undefined ||
    remarks === undefined ||
    typeof value.sourcePOId !== "string" ||
    typeof value.poNumber !== "string" ||
    typeof value.mode !== "string" ||
    totalAmount === undefined ||
    (value.status !== undefined && status === undefined) ||
    !Array.isArray(value.lines)
  ) return undefined;

  const lines: SalesOrderLineDTO[] = [];
  for (const rawLine of value.lines) {
    if (!isRecord(rawLine) || typeof rawLine.itemId !== "string") return undefined;
    const quantity = finiteNumber(rawLine.quantity);
    const discount = finiteNumber(rawLine.discount);
    const actualQuantity = finiteNumber(rawLine.actualQuantity);
    const saleCost = finiteNumber(rawLine.saleCost);
    const saleAmount = finiteNumber(rawLine.saleAmount);
    const amount = finiteNumber(rawLine.amount);
    const piecesPercentage = finiteNumber(rawLine.piecesPercentage);
    const pieces = finiteNumber(rawLine.pieces);
    const baseCost = finiteNumber(rawLine.baseCost);
    const itemName = nullableString(rawLine.itemName);
    if (
      quantity === undefined ||
      discount === undefined ||
      actualQuantity === undefined ||
      saleCost === undefined ||
      saleAmount === undefined ||
      amount === undefined
    ) return undefined;
    lines.push({
      ...(typeof rawLine.id === "string" ? { id: rawLine.id } : {}),
      itemId: rawLine.itemId,
      ...(itemName !== undefined ? { itemName } : {}),
      quantity,
      discount,
      ...(piecesPercentage !== undefined ? { piecesPercentage } : {}),
      ...(pieces !== undefined ? { pieces } : {}),
      ...(baseCost !== undefined ? { baseCost } : {}),
      actualQuantity,
      saleCost,
      saleAmount,
      amount,
    });
  }

  const purchaseTotalAmount = finiteNumber(value.purchaseTotalAmount);
  const profitLossAmount = finiteNumber(value.profitLossAmount);
  const organizationId = nullableString(value.organizationId);
  const branchId = nullableString(value.branchId);
  const customerName = nullableString(value.customerName);
  const approvedBy = nullableString(value.approvedBy);
  const approvedAt = nullableString(value.approvedAt);
  const updatedBy = nullableString(value.updatedBy);
  const updatedAt = nullableString(value.updatedAt);
  return {
    id: value.id,
    soNumber: value.soNumber,
    ...(organizationId !== undefined ? { organizationId } : {}),
    ...(branchId !== undefined ? { branchId } : {}),
    customerId: customerId ?? "",
    ...(customerName !== undefined ? { customerName } : {}),
    date: date ?? "",
    remarks: remarks ?? "",
    sourcePOId: value.sourcePOId,
    poNumber: value.poNumber,
    mode: value.mode,
    ...(status ? { status } : {}),
    ...(typeof value.salesInvoiceStatus === "boolean"
      ? { salesInvoiceStatus: value.salesInvoiceStatus }
      : {}),
    totalAmount,
    ...(approvedBy !== undefined ? { approvedBy } : {}),
    ...(approvedAt !== undefined ? { approvedAt } : {}),
    ...(updatedBy !== undefined ? { updatedBy } : {}),
    ...(updatedAt !== undefined ? { updatedAt } : {}),
    ...(purchaseTotalAmount !== undefined ? { purchaseTotalAmount } : {}),
    ...(profitLossAmount !== undefined ? { profitLossAmount } : {}),
    lines,
  };
}
