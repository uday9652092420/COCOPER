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

function salesOrderFailure(error: unknown, fallback: string): AppError {
  const code = typeof error === "object" && error !== null && "code" in error
    ? String(error.code)
    : "";
  const databaseMessage = typeof error === "object" && error !== null && "message" in error
    ? String(error.message)
    : "";
  if (code === "23505") {
    return new AppError("A Sales Order with this number already exists.", 409);
  }
  if (code === "23503") {
    return new AppError("Sales Order references data that is no longer available.", 409);
  }
  if (code === "23502") {
    return new AppError("Sales Order is missing required information.", 400);
  }
  if (code === "22P02" && /uuid/i.test(databaseMessage)) {
    return new AppError("The Sales Order organization or branch identifier is invalid. Refresh the selected organization and branch.", 400);
  }
  if (code === "22P02" && /numeric|integer|double precision/i.test(databaseMessage)) {
    return new AppError("Sales Order contains an invalid numeric value.", 400);
  }
  if (code === "22003") {
    return new AppError("A Sales Order numeric value is outside the supported range.", 400);
  }
  if (code === "22007" || code === "22008") {
    return new AppError("Sales Order contains an invalid date.", 400);
  }
  if (code === "22P02") {
    return new AppError("Sales Order contains an invalid value.", 400);
  }
  if (code === "42703" || code === "42P01") {
    return new AppError("Sales Order database schema is out of date. Contact support.", 503);
  }
  return new AppError(fallback, 500);
}

function logSalesOrderFailure(
  action: string,
  req: Request,
  error: unknown,
  organizationId?: string,
) {
  console.error(`Failed to ${action} Sales Order.`, {
    salesOrderId: req.params.id ?? null,
    organizationId: organizationId ?? req.header("x-organization-id") ?? null,
    error,
  });
}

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
    logSalesOrderFailure("list", req, error);
    return next(salesOrderFailure(error, "Failed to list Sales Orders."));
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
    logSalesOrderFailure("get", req, error);
    return next(salesOrderFailure(error, "Failed to load Sales Order."));
  }
}

export async function createSalesOrderHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  let organizationId: string | undefined;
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
    const scope = await resolveRequestOrganizationScope(
      req,
      payload.organizationId,
    );
    organizationId = scope.organizationId;
    payload.organizationId = organizationId;
    const created = await createSalesOrder(payload, {
      userId: scope.claims.sub,
      requireBranchAssignment: !scope.claims.isSuperAdmin,
    });
    return res.status(201).json(created);
  } catch (error) {
    if (error instanceof AppError) return next(error);
    logSalesOrderFailure("create", req, error, organizationId);
    return next(salesOrderFailure(error, "Failed to create Sales Order."));
  }
}

export async function updateSalesOrderHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  let organizationId: string | undefined;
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
    const scope = await resolveRequestOrganizationScope(req, payload.organizationId);
    organizationId = scope.organizationId;
    const updated = await updateSalesOrder(String(req.params.id), organizationId, payload, {
      userId: scope.claims.sub,
      requireBranchAssignment: !scope.claims.isSuperAdmin,
    });
    if (!updated) return next(new AppError("Sales order not found", 404));
    return res.status(200).json(updated);
  } catch (error) {
    if (error instanceof AppError) return next(error);
    logSalesOrderFailure("update", req, error, organizationId);
    return next(salesOrderFailure(error, "Failed to update Sales Order. Please try again or contact support."));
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
    logSalesOrderFailure("delete", req, error);
    return next(salesOrderFailure(error, "Failed to delete Sales Order."));
  }
}
