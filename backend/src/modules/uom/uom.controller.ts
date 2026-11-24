import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../utils/AppError.js";
import {
  createConversion,
  createUom,
  deleteConversion,
  deleteUom,
  getConversion,
  getUom,
  listActiveUoms,
  listConversions,
  listUoms,
  updateConversion,
  updateUom,
} from "./uom.service.js";
import {
  parseConversionId,
  parseCreateUomConversionInput,
  parseCreateUomInput,
  parseUomId,
  parseUpdateUomConversionInput,
  parseUpdateUomInput,
} from "./uom.validation.js";
import type { UomConversionListFilter, UomListFilter } from "./uom.types.js";

function organizationIdFromRequest(req: Request): string {
  const organizationId = req.header("x-organization-id");
  if (!organizationId) throw new AppError("Organization is required.", 400);
  return organizationId;
}

function parseRouteId(value: unknown, parser: (id: string) => string): string {
  if (typeof value !== "string") throw new AppError("A valid record ID is required.", 400);
  return parser(value);
}

function parseBooleanQuery(value: unknown, field: string): boolean | undefined {
  if (value === undefined) return undefined;
  if (value === "true") return true;
  if (value === "false") return false;
  throw new AppError(`${field} must be true or false.`, 400);
}

function parseOptionalUuidQuery(value: unknown, field: string): string | undefined {
  if (value === undefined || value === "") return undefined;
  if (
    typeof value !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  ) {
    throw new AppError(`${field} must be a UUID.`, 400);
  }
  return value;
}

function run(
  handler: (req: Request, res: Response) => Promise<void>,
) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await handler(req, res);
    } catch (error) {
      next(error);
    }
  };
}

export const listUomsHandler = run(async (req, res) => {
  const filter: UomListFilter = {
    isActive: parseBooleanQuery(req.query.isActive, "isActive"),
    search: typeof req.query.search === "string" ? req.query.search.trim() : undefined,
  };
  if (req.query.search !== undefined && typeof req.query.search !== "string") {
    throw new AppError("search must be a string.", 400);
  }
  res.status(200).json(await listUoms(organizationIdFromRequest(req), filter));
});

export const listActiveUomsHandler = run(async (req, res) => {
  res.status(200).json(await listActiveUoms(organizationIdFromRequest(req)));
});

export const getUomHandler = run(async (req, res) => {
  res.status(200).json(
    await getUom(parseRouteId(req.params.id, parseUomId), organizationIdFromRequest(req)),
  );
});

export const createUomHandler = run(async (req, res) => {
  const input = parseCreateUomInput(req.body);
  res.status(201).json(await createUom(input, organizationIdFromRequest(req)));
});

export const updateUomHandler = run(async (req, res) => {
  const input = parseUpdateUomInput(req.body);
  res.status(200).json(
    await updateUom(
      parseRouteId(req.params.id, parseUomId),
      input,
      organizationIdFromRequest(req),
    ),
  );
});

export const deleteUomHandler = run(async (req, res) => {
  await deleteUom(
    parseRouteId(req.params.id, parseUomId),
    organizationIdFromRequest(req),
  );
  res.status(200).json({ message: "Unit deleted successfully." });
});

export const listConversionsHandler = run(async (req, res) => {
  const filter: UomConversionListFilter = {
    fromUomId: parseOptionalUuidQuery(req.query.fromUomId, "fromUomId"),
    toUomId: parseOptionalUuidQuery(req.query.toUomId, "toUomId"),
    isActive: parseBooleanQuery(req.query.isActive, "isActive"),
  };
  res.status(200).json(
    await listConversions(organizationIdFromRequest(req), filter),
  );
});

export const getConversionHandler = run(async (req, res) => {
  res.status(200).json(
    await getConversion(
      parseRouteId(req.params.id, parseConversionId),
      organizationIdFromRequest(req),
    ),
  );
});

export const createConversionHandler = run(async (req, res) => {
  const input = parseCreateUomConversionInput(req.body);
  res.status(201).json(
    await createConversion(input, organizationIdFromRequest(req)),
  );
});

export const updateConversionHandler = run(async (req, res) => {
  const input = parseUpdateUomConversionInput(req.body);
  res.status(200).json(
    await updateConversion(
      parseRouteId(req.params.id, parseConversionId),
      input,
      organizationIdFromRequest(req),
    ),
  );
});

export const deleteConversionHandler = run(async (req, res) => {
  await deleteConversion(
    parseRouteId(req.params.id, parseConversionId),
    organizationIdFromRequest(req),
  );
  res.status(200).json({ message: "Conversion rule deleted successfully." });
});
