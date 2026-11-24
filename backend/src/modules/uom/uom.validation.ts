import { AppError } from "../../utils/AppError.js";
import type {
  CreateUomConversionInput,
  CreateUomInput,
  UpdateUomConversionInput,
  UpdateUomInput,
} from "./uom.types.js";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const symbolPattern = /^[A-Z0-9_/-]{1,10}$/i;

function asObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new AppError("Request body must be an object.", 400);
  }
  return value as Record<string, unknown>;
}

function validationError(errors: Record<string, string>): never {
  throw new AppError("Validation failed.", 400, { errors });
}

function parseUuid(value: unknown, field: string, errors: Record<string, string>): string {
  if (typeof value !== "string" || !uuidPattern.test(value)) {
    errors[field] = `${field} must be a valid UUID.`;
    return "";
  }
  return value;
}

function expandExponent(value: string): string {
  const match = /^(\d+)(?:\.(\d*))?e([+-]?\d+)$/i.exec(value);
  if (!match) return value;
  const integer = match[1];
  const fraction = match[2] ?? "";
  const digits = integer + fraction;
  const decimalIndex = integer.length + Number(match[3]);
  if (decimalIndex <= 0) return `0.${"0".repeat(-decimalIndex)}${digits}`;
  if (decimalIndex >= digits.length) {
    return digits + "0".repeat(decimalIndex - digits.length);
  }
  return `${digits.slice(0, decimalIndex)}.${digits.slice(decimalIndex)}`;
}

function parseFactor(value: unknown, errors: Record<string, string>): string {
  if (
    (typeof value !== "number" && typeof value !== "string") ||
    (typeof value === "number" && (!Number.isFinite(value) || value <= 0))
  ) {
    errors.factor = "Conversion factor must be greater than zero.";
    return "";
  }

  const factor = typeof value === "number"
    ? expandExponent(String(value).toLowerCase())
    : value.trim();
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(factor)) {
    errors.factor = "Conversion factor must be greater than zero.";
    return "";
  }

  const [integerPart, fraction = ""] = factor.split(".");
  const integer = (integerPart || "0").replace(/^0+(?=\d)/, "");
  const digits = `${integer}${fraction}`;
  if (!/[1-9]/.test(digits)) {
    errors.factor = "Conversion factor must be greater than zero.";
    return "";
  }
  if (fraction.length > 8 || integer.length > 10) {
    errors.factor = "Conversion factor must fit NUMERIC(18,8).";
    return "";
  }
  return fraction ? `${integer}.${fraction}` : integer;
}

function parseActive(value: unknown, errors: Record<string, string>): boolean | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "boolean") {
    errors.isActive = "Active status must be true or false.";
    return undefined;
  }
  return value;
}

function parseName(value: unknown, errors: Record<string, string>): string {
  if (typeof value !== "string" || !value.trim()) {
    errors.name = "Unit name is required.";
    return "";
  }
  const name = value.trim();
  if (name.length > 50) errors.name = "Unit name cannot exceed 50 characters.";
  return name;
}

function parseSymbol(value: unknown, errors: Record<string, string>): string {
  if (typeof value !== "string" || !symbolPattern.test(value.trim())) {
    errors.symbol = "Symbol must be 1-10 letters, numbers, underscores, hyphens, or slashes.";
    return "";
  }
  return value.trim().toUpperCase();
}

export function parseCreateUomInput(value: unknown): CreateUomInput {
  const body = asObject(value);
  const errors: Record<string, string> = {};
  const name = parseName(body.name, errors);
  const symbol = parseSymbol(body.symbol, errors);
  const isActive = parseActive(body.isActive, errors);
  if (Object.keys(errors).length) validationError(errors);

  return { name, symbol, isActive };
}

export function parseUpdateUomInput(value: unknown): UpdateUomInput {
  const body = asObject(value);
  const errors: Record<string, string> = {};
  const update: UpdateUomInput = {};

  if (body.name !== undefined) update.name = parseName(body.name, errors);
  if (body.symbol !== undefined) update.symbol = parseSymbol(body.symbol, errors);
  if (body.isActive !== undefined) update.isActive = parseActive(body.isActive, errors);
  if (!Object.keys(update).length) errors.update = "At least one field is required.";
  if (Object.keys(errors).length) validationError(errors);
  return update;
}

export function parseCreateUomConversionInput(value: unknown): CreateUomConversionInput {
  const body = asObject(value);
  const errors: Record<string, string> = {};
  const fromUomId = parseUuid(body.fromUomId, "fromUomId", errors);
  const toUomId = parseUuid(body.toUomId, "toUomId", errors);
  const factor = parseFactor(body.factor, errors);
  const isActive = parseActive(body.isActive, errors);
  if (fromUomId && fromUomId === toUomId) {
    errors.toUomId = "Source and target units must be different.";
  }
  if (Object.keys(errors).length) validationError(errors);
  return { fromUomId, toUomId, factor, isActive };
}

export function parseUpdateUomConversionInput(value: unknown): UpdateUomConversionInput {
  const body = asObject(value);
  const errors: Record<string, string> = {};
  const update: UpdateUomConversionInput = {};

  if (body.fromUomId !== undefined) {
    update.fromUomId = parseUuid(body.fromUomId, "fromUomId", errors);
  }
  if (body.toUomId !== undefined) {
    update.toUomId = parseUuid(body.toUomId, "toUomId", errors);
  }
  if (body.factor !== undefined) update.factor = parseFactor(body.factor, errors);
  if (body.isActive !== undefined) update.isActive = parseActive(body.isActive, errors);

  if (!Object.keys(update).length) errors.update = "At least one field is required.";
  if (
    update.fromUomId &&
    update.toUomId &&
    update.fromUomId === update.toUomId
  ) {
    errors.toUomId = "Source and target units must be different.";
  }
  if (Object.keys(errors).length) validationError(errors);
  return update;
}

export function parseUomId(value: string): string {
  if (!uuidPattern.test(value)) throw new AppError("A valid UOM ID is required.", 400);
  return value;
}

export function parseConversionId(value: string): string {
  if (!uuidPattern.test(value)) throw new AppError("A valid conversion ID is required.", 400);
  return value;
}
