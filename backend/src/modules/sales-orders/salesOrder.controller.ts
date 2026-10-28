/**
 * @file salesOrder.controller.ts
 * @description Controller layer for Sales Order module.
 */

import { NextFunction, Request, Response } from "express";
import { AppError } from "../../utils/AppError.js";
import {
  createSalesOrder,
  updateSalesOrder,
  deleteSalesOrder,
  listSalesOrders,
  getSalesOrderById,
} from "./salesOrder.service.js";
import { resolveRequestOrganizationScope } from "../../utils/requestScope.js";

export async function listSalesOrdersHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const { claims, organizationId } = await resolveRequestOrganizationScope(req);
    const rows = await listSalesOrders(organizationId, {
      userId: claims.sub,
      isSuperAdmin: claims.isSuperAdmin,
    });
    return res.status(200).json(rows);
  } catch (error) {
    if (error instanceof AppError) return next(error);
    return next(new AppError("Failed to list sales orders", 500, { cause: error }));
  }
}

export async function getSalesOrderHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const { claims, organizationId } = await resolveRequestOrganizationScope(req);
    const row = await getSalesOrderById(String(req.params.id), organizationId, {
      userId: claims.sub,
      isSuperAdmin: claims.isSuperAdmin,
    });
    if (!row) {
      return next(new AppError("Sales order not found", 404));
    }
    return res.status(200).json(row);
  } catch (error) {
    if (error instanceof AppError) return next(error);
    return next(new AppError("Failed to get sales order", 500, { cause: error }));
  }
}

export async function createSalesOrderHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      throw new AppError("Sales order payload is required.", 400);
    }
    const payload = req.body;
    if (
      payload.sourcePOId !== undefined &&
      payload.sourcePoId !== undefined &&
      payload.sourcePOId !== payload.sourcePoId
    ) {
      throw new AppError("Conflicting Purchase Order references were supplied.", 400);
    }
    if (payload.sourcePOId === undefined && payload.sourcePoId !== undefined) {
      payload.sourcePOId = payload.sourcePoId;
    }
    const { claims, organizationId } = await resolveRequestOrganizationScope(
      req,
      payload.organizationId,
    );
    payload.organizationId = organizationId;
    const created = await createSalesOrder(payload, {
      userId: claims.sub,
      requireBranchAssignment: !claims.isSuperAdmin,
    });
    return res.status(201).json(created);
  } catch (error) {
    if (error instanceof AppError) return next(error);
    return next(new AppError("Failed to create sales order", 500, { cause: error }));
  }
}

export async function updateSalesOrderHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      throw new AppError("Sales order payload is required.", 400);
    }
    const payload = req.body;
    if (
      payload.sourcePOId !== undefined &&
      payload.sourcePoId !== undefined &&
      payload.sourcePOId !== payload.sourcePoId
    ) {
      throw new AppError("Conflicting Purchase Order references were supplied.", 400);
    }
    if (payload.sourcePOId === undefined && payload.sourcePoId !== undefined) {
      payload.sourcePOId = payload.sourcePoId;
    }
    const { claims, organizationId } = await resolveRequestOrganizationScope(req, payload.organizationId);
    const updated = await updateSalesOrder(String(req.params.id), organizationId, payload, {
      userId: claims.sub,
      requireBranchAssignment: !claims.isSuperAdmin,
    });
    if (!updated) return next(new AppError("Sales order not found", 404));
    return res.status(200).json(updated);
  } catch (error) {
    if (error instanceof AppError) return next(error);
    return next(new AppError("Failed to update sales order", 500, { cause: error }));
  }
}

export async function deleteSalesOrderHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const { claims, organizationId } = await resolveRequestOrganizationScope(req);
    const deleted = await deleteSalesOrder(String(req.params.id), organizationId, {
      userId: claims.sub,
      requireBranchAssignment: !claims.isSuperAdmin,
    });
    if (!deleted) return next(new AppError("Sales order not found", 404));
    return res.status(200).json({ success: true });
  } catch (error) {
    if (error instanceof AppError) return next(error);
    return next(new AppError("Failed to delete sales order", 500, { cause: error }));
  }
}
