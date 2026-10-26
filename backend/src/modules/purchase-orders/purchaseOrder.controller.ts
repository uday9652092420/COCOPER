/**
 * @file purchaseOrder.controller.ts
 * @description Controller layer for Purchase Order module.
 */

import { NextFunction, Request, Response } from "express";
import { AppError } from "../../utils/AppError.js";
import {
  createPurchaseOrder,
  updatePurchaseOrder,
  deletePurchaseOrder,
  listPurchaseOrders,
  getPurchaseOrderById,
  validatePurchaseOrderBranch,
} from "./purchaseOrder.service.js";
import { resolveRequestOrganizationScope } from "../../utils/requestScope.js";

export async function listPurchaseOrdersHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const { organizationId } = await resolveRequestOrganizationScope(req);
    const rows = await listPurchaseOrders(organizationId);
    return res.status(200).json(rows);
  } catch (error) {
    if (error instanceof AppError) return next(error);
    return next(new AppError("Failed to list purchase orders", 500, { cause: error }));
  }
}

export async function getPurchaseOrderHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const { organizationId } = await resolveRequestOrganizationScope(req);
    const row = await getPurchaseOrderById(String(req.params.id), organizationId);
    if (!row) {
      return next(new AppError("Purchase order not found", 404));
    }
    return res.status(200).json(row);
  } catch (error) {
    if (error instanceof AppError) return next(error);
    return next(new AppError("Failed to get purchase order", 500, { cause: error }));
  }
}

export async function createPurchaseOrderHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const payload = req.body;
    if (!payload || typeof payload !== "object") {
      throw new AppError("Purchase order payload is required.", 400);
    }
    const { claims, organizationId } = await resolveRequestOrganizationScope(
      req,
      payload?.organizationId,
    );
    payload.organizationId = organizationId;
    await validatePurchaseOrderBranch(
      payload.branchId,
      organizationId,
      claims.sub,
      claims.client === "mobile",
    );
    const created = await createPurchaseOrder(payload);
    return res.status(201).json(created);
  } catch (error) {
    if (error instanceof AppError) return next(error);
    return next(new AppError("Failed to create purchase order", 500, { cause: error }));
  }
}

export async function updatePurchaseOrderHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const payload = req.body;
    if (!payload || typeof payload !== "object") {
      throw new AppError("Purchase order payload is required.", 400);
    }
    const { claims, organizationId } = await resolveRequestOrganizationScope(
      req,
      payload?.organizationId,
    );
    const id = String(req.params.id);
    const existingOrder = await getPurchaseOrderById(id, organizationId);
    if (!existingOrder) return next(new AppError("Purchase order not found", 404));
    const branchId = payload.branchId === undefined ? existingOrder.branchId : payload.branchId;
    await validatePurchaseOrderBranch(
      branchId,
      organizationId,
      claims.sub,
      claims.client === "mobile",
    );
    const updated = await updatePurchaseOrder(id, organizationId, payload);
    if (!updated) return next(new AppError("Purchase order not found", 404));
    return res.status(200).json(updated);
  } catch (error) {
    if (error instanceof AppError) return next(error);
    return next(new AppError("Failed to update purchase order", 500, { cause: error }));
  }
}

export async function deletePurchaseOrderHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const { organizationId } = await resolveRequestOrganizationScope(req);
    const deleted = await deletePurchaseOrder(String(req.params.id), organizationId);
    if (!deleted) return next(new AppError("Purchase order not found", 404));
    return res.status(200).json({ success: true });
  } catch (error) {
    if (error instanceof AppError) return next(error);
    return next(new AppError("Failed to delete purchase order", 500, { cause: error }));
  }
}
