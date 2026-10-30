/**
 * @file salesOrder.service.ts
 * @description Business logic layer for Sales Order module.
 */

import {
  createSalesOrderRepo,
  updateSalesOrderRepo,
  approveSalesOrderRepo,
  deleteSalesOrderRepo,
  listSalesOrdersRepo,
  getSalesOrderByIdRepo,
} from "./salesOrder.repository.js";
import {
  SalesOrderCreateDTO,
  SalesOrderUpdateDTO,
} from "./salesOrder.types.js";
import { AppError } from "../../utils/AppError.js";

export async function listSalesOrders(
  organizationId: string,
  scope: { userId: string; isSuperAdmin: boolean },
) {
  return listSalesOrdersRepo(organizationId, scope);
}

export async function getSalesOrderById(
  id: string,
  organizationId: string,
  scope: { userId: string; isSuperAdmin: boolean },
) {
  return getSalesOrderByIdRepo(id, organizationId, scope);
}

export async function createSalesOrder(
  payload: SalesOrderCreateDTO,
  context: { userId: string; requireBranchAssignment: boolean },
) {
  if (!payload.soNumber) {
    throw new AppError("soNumber is required", 400);
  }
  if (!payload.organizationId) {
    throw new AppError("Organization scope is required.", 400);
  }
  if (payload.status && payload.status !== "Draft") {
    throw new AppError("Sales Orders must be approved through the approval operation.", 400);
  }
  const lines = payload.lines?.map((line, index) => {
    if (!line || typeof line !== "object" || typeof line.itemId !== "string" || !line.itemId.trim()) {
      throw new AppError(`Sales Order line ${index + 1} must have an item selected.`, 400);
    }
    const normalizeNumber = (value: unknown, field: string): number => {
      if (value === undefined || value === null || value === "") return 0;
      const number = Number(value);
      if (!Number.isFinite(number)) {
        throw new AppError(`Sales Order line ${index + 1} has an invalid ${field}.`, 400);
      }
      return number;
    };

    return {
      ...line,
      quantity: normalizeNumber(line.quantity, "quantity"),
      discount: normalizeNumber(line.discount, "discount"),
      piecesPercentage: normalizeNumber(line.piecesPercentage, "pieces percentage"),
      pieces: normalizeNumber(line.pieces, "pieces"),
      baseCost: normalizeNumber(line.baseCost, "base cost"),
      actualQuantity: normalizeNumber(line.actualQuantity, "actual quantity"),
      saleCost: normalizeNumber(line.saleCost, "sale cost"),
      saleAmount: normalizeNumber(line.saleAmount ?? line.amount, "sale amount"),
      amount: normalizeNumber(line.amount ?? line.saleAmount, "amount"),
    };
  });
  return createSalesOrderRepo({ ...payload, lines }, context);
}

export async function updateSalesOrder(
  id: string,
  organizationId: string,
  payload: SalesOrderUpdateDTO,
  context: { userId: string; requireBranchAssignment: boolean },
) {
  const status = String(payload.status ?? "").trim().toUpperCase();
  if (payload.status !== undefined && status !== "DRAFT" && status !== "APPROVED") {
    throw new AppError("Invalid Sales Order status.", 400);
  }
  if (status === "APPROVED") {
    if (Object.keys(payload).some((key) => key !== "status")) {
      throw new AppError("Approval requests may only change the Sales Order status.", 400);
    }
    return approveSalesOrderRepo(id, organizationId, context);
  }
  if (
    payload.customerId !== undefined &&
    (typeof payload.customerId !== "string" || !payload.customerId.trim())
  ) {
    throw new AppError("Customer is required.", 400);
  }
  if (
    payload.date !== undefined &&
    (typeof payload.date !== "string" || !payload.date.trim() || Number.isNaN(Date.parse(payload.date)))
  ) {
    throw new AppError("A valid Sales Order date is required.", 400);
  }
  if (
    payload.mode !== undefined &&
    (typeof payload.mode !== "string" || !["tonage", "tonagePercentage", "lessing"].includes(payload.mode))
  ) {
    throw new AppError("Invalid Sales Order quantity mode.", 400);
  }
  if (
    payload.lines !== undefined &&
    (!Array.isArray(payload.lines) || payload.lines.length === 0 || payload.lines.some((line) =>
      !line || typeof line !== "object" || typeof line.itemId !== "string" || !line.itemId.trim() ||
      (line.id !== undefined && typeof line.id !== "string")
    ))
  ) {
    throw new AppError("A Sales Order must contain at least one valid item.", 400);
  }
  return updateSalesOrderRepo(id, organizationId, payload, context);
}

export async function deleteSalesOrder(
  id: string,
  organizationId: string,
  context: { userId: string; requireBranchAssignment: boolean },
) {
  return deleteSalesOrderRepo(id, organizationId, context);
}
