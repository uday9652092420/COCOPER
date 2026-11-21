import { NextFunction, Request, Response } from "express";
import {
  createWarehouse as createWarehouseService,
  listWarehouses as listWarehousesService,
  getWarehouseById as getWarehouseByIdService,
  getNextWarehouseCode,
  updateWarehouse as updateWarehouseService,
  deleteWarehouse as deleteWarehouseService
  
} from "./warehouse.service.js";

import { validateWarehousePayload } from "./warehouse.validation.js";
import { AppError } from "../../utils/AppError.js";

interface WarehouseParams {
  id: string;
}

function resolveOrganizationId(req: Pick<Request, "query" | "header">): string {
  const organizationId =
    (req.query.organizationId as string | undefined) ||
    req.header("x-organization-id");
  if (!organizationId) throw new AppError("Organization is required", 400);
  return organizationId;
}

export async function createWarehouseHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const payload = req.body;
  const errors = validateWarehousePayload(payload);

  if (errors) {
    return next(new AppError("Validation failed", 400, { errors }));
  }

  try {
    const organizationId = resolveOrganizationId(req);

    const created = await createWarehouseService({
      ...payload,
      organization_id: organizationId,
    });

    return res.status(201).json(created);
  } catch (error) {
    return next(
      new AppError("Failed to create warehouse", 500, {
        cause: error,
      })
    );
  }
}

export async function listWarehousesHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const rows = await listWarehousesService(resolveOrganizationId(req));
    return res.json(rows);
  } catch (error) {
    return next(
      new AppError("Failed to list warehouses", 500, {
        cause: error,
      })
    );
  }
}

export async function getNextWarehouseCodeHandler(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const code = await getNextWarehouseCode(resolveOrganizationId(req));

    return res.status(200).json({
      code,
    });
  } catch (error) {
    return next(
      new AppError("Failed to generate warehouse code", 500, {
        cause: error,
      })
    );
  }
}

export async function getWarehouseHandler(
  req: Request<WarehouseParams>,
  res: Response,
  next: NextFunction
) {
  try {
    const row = await getWarehouseByIdService(req.params.id, resolveOrganizationId(req));

    if (!row) {
      return next(new AppError("Warehouse not found", 404));
    }

    return res.status(200).json(row);
  } catch (error) {
    return next(
      new AppError("Failed to retrieve warehouse", 500, {
        cause: error,
      })
    );
  }
}

export async function updateWarehouseHandler(
  req: Request<WarehouseParams>,
  res: Response,
  next: NextFunction
) {
  const payload = req.body;

  const errors = validateWarehousePayload(payload);

  if (errors) {
    return next(
      new AppError("Validation failed", 400, {
        errors,
      })
    );
  }

  try {
    const updated = await updateWarehouseService(
      req.params.id,
      payload,
      resolveOrganizationId(req),
    );

    if (!updated) {
      return next(
        new AppError("Warehouse not found", 404)
      );
    }

    return res.status(200).json(updated);
  } catch (error) {
    return next(
      new AppError("Failed to update warehouse", 500, {
        cause: error,
      })
    );
  }
}
export async function deleteWarehouseHandler(
  req: Request<WarehouseParams>,
  res: Response,
  next: NextFunction
) {
  try {
    const result = await deleteWarehouseService(req.params.id, resolveOrganizationId(req));

    return res.status(200).json(result);
  } catch (error: any) {
    return next(
      new AppError(error.message, 400)
    );
  }
}