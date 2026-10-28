/**
 * @file salesOrder.service.ts
 * @description Business logic layer for Sales Order module.
 */

import {
  createSalesOrderRepo,
  updateSalesOrderRepo,
  deleteSalesOrderRepo,
  listSalesOrdersRepo,
  getSalesOrderByIdRepo,
} from "./salesOrder.repository.js";
import {
  SalesOrderCreateDTO,
  SalesOrderUpdateDTO,
} from "./salesOrder.types.js";
import { AppError } from "../../utils/AppError.js";

export async function listSalesOrders(organizationId: string) {
  return listSalesOrdersRepo(organizationId);
}

export async function getSalesOrderById(id: string, organizationId: string) {
  return getSalesOrderByIdRepo(id, organizationId);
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
  return createSalesOrderRepo(payload, context);
}

export async function updateSalesOrder(
  id: string,
  organizationId: string,
  payload: SalesOrderUpdateDTO
) {
  const status = String(payload.status ?? "").trim().toUpperCase();
  if (payload.status !== undefined && status !== "DRAFT" && status !== "APPROVED") {
    throw new AppError("Invalid Sales Order status.", 400);
  }
  if (status === "APPROVED") {
    if (Object.keys(payload).some((key) => key !== "status")) {
      throw new AppError("Approval requests may only change the Sales Order status.", 400);
    }
    return updateSalesOrderRepo(id, organizationId, { status: "Approved" });
  }
  return updateSalesOrderRepo(id, organizationId, payload);
}

export async function deleteSalesOrder(id: string, organizationId: string) {
  return deleteSalesOrderRepo(id, organizationId);
}
