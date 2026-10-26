/**
 * @file purchaseOrder.service.ts
 * @description Business logic layer for Purchase Order module.
 */

import {
  createPurchaseOrderRepo,
  updatePurchaseOrderRepo,
  deletePurchaseOrderRepo,
  listPurchaseOrdersRepo,
  getPurchaseOrderByIdRepo,
  validatePurchaseOrderBranchRepo,
} from "./purchaseOrder.repository.js";
import {
  PurchaseOrderCreateDTO,
  PurchaseOrderUpdateDTO,
} from "./purchaseOrder.types.js";
import { AppError } from "../../utils/AppError.js";

export async function listPurchaseOrders(organizationId: string) {
  return listPurchaseOrdersRepo(organizationId);
}

export async function getPurchaseOrderById(id: string, organizationId: string) {
  return getPurchaseOrderByIdRepo(id, organizationId);
}

export async function createPurchaseOrder(payload: PurchaseOrderCreateDTO) {
  if (!payload.poNumber || !payload.supplierId) {
    throw new AppError("poNumber and supplierId are required", 400);
  }
  if (!payload.organizationId) {
    throw new AppError("Organization scope is required", 400);
  }
  return createPurchaseOrderRepo(payload);
}

export async function validatePurchaseOrderBranch(
  branchId: string | null | undefined,
  organizationId: string,
  userId: string,
  requireAssignment: boolean,
) {
  return validatePurchaseOrderBranchRepo(branchId, organizationId, userId, requireAssignment);
}

export async function updatePurchaseOrder(
  id: string,
  organizationId: string,
  payload: PurchaseOrderUpdateDTO
) {
  return updatePurchaseOrderRepo(id, organizationId, payload);
}

export async function deletePurchaseOrder(id: string, organizationId: string) {
  return deletePurchaseOrderRepo(id, organizationId);
}
