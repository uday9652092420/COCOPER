import { AppError } from "../../utils/AppError.js";
import {
  createConversionRepo,
  createUomRepo,
  deleteConversionRepo,
  deleteUomRepo,
  getActiveUomsRepo,
  getConversionByIdRepo,
  getUomByIdRepo,
  hasConversionReferencesRepo,
  listConversionsRepo,
  listUomsRepo,
  updateConversionRepo,
  updateUomRepo,
} from "./uom.repository.js";
import type {
  CreateUomConversionInput,
  CreateUomInput,
  Uom,
  UomConversion,
  UomConversionListFilter,
  UomListFilter,
  UpdateUomConversionInput,
  UpdateUomInput,
} from "./uom.types.js";

function isPostgresError(error: unknown, code: string): boolean {
  return Boolean(
    error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code?: unknown }).code === code,
  );
}

function handleWriteError(
  error: unknown,
  duplicateMessage: string,
  foreignKeyMessage: string,
): never {
  if (isPostgresError(error, "23505")) {
    throw new AppError(duplicateMessage, 409);
  }
  if (isPostgresError(error, "23503")) {
    throw new AppError(foreignKeyMessage, 409);
  }
  throw error;
}

export async function listUoms(
  organizationId: string,
  filter: UomListFilter,
): Promise<Uom[]> {
  return listUomsRepo(organizationId, filter);
}

export async function listActiveUoms(organizationId: string): Promise<Uom[]> {
  return getActiveUomsRepo(organizationId);
}

export async function getUom(id: string, organizationId: string): Promise<Uom> {
  const uom = await getUomByIdRepo(id, organizationId);
  if (!uom) throw new AppError("Unit not found.", 404);
  return uom;
}

export async function createUom(
  input: CreateUomInput,
  organizationId: string,
): Promise<Uom> {
  try {
    return await createUomRepo(input, organizationId);
  } catch (error) {
    handleWriteError(
      error,
      "A unit with this symbol already exists in this organization.",
      "The current organization is not available for this unit.",
    );
  }
}

export async function updateUom(
  id: string,
  input: UpdateUomInput,
  organizationId: string,
): Promise<Uom> {
  try {
    const updated = await updateUomRepo(id, input, organizationId);
    if (!updated) throw new AppError("Unit not found.", 404);
    return updated;
  } catch (error) {
    if (error instanceof AppError) throw error;
    handleWriteError(
      error,
      "A unit with this symbol already exists in this organization.",
      "The current organization is not available for this unit.",
    );
  }
}

export async function deleteUom(id: string, organizationId: string): Promise<void> {
  if (!(await getUomByIdRepo(id, organizationId))) {
    throw new AppError("Unit not found.", 404);
  }
  if (await hasConversionReferencesRepo(id, organizationId)) {
    throw new AppError(
      "This unit is referenced by conversion rules. Delete those rules first.",
      409,
    );
  }
  try {
    if (!(await deleteUomRepo(id, organizationId))) {
      throw new AppError("Unit not found.", 404);
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    handleWriteError(
      error,
      "This unit could not be deleted.",
      "This unit is referenced and cannot be deleted.",
    );
  }
}

export async function listConversions(
  organizationId: string,
  filter: UomConversionListFilter,
): Promise<UomConversion[]> {
  return listConversionsRepo(organizationId, filter);
}

export async function getConversion(
  id: string,
  organizationId: string,
): Promise<UomConversion> {
  const conversion = await getConversionByIdRepo(id, organizationId);
  if (!conversion) throw new AppError("Conversion rule not found.", 404);
  return conversion;
}

async function validateUnitPair(
  fromUomId: string,
  toUomId: string,
  organizationId: string,
): Promise<void> {
  if (fromUomId === toUomId) {
    throw new AppError("Source and target units must be different.", 400);
  }
  const [fromUom, toUom] = await Promise.all([
    getUomByIdRepo(fromUomId, organizationId),
    getUomByIdRepo(toUomId, organizationId),
  ]);
  if (!fromUom || !toUom) {
    throw new AppError("Both units must belong to the current organization.", 404);
  }
}

export async function createConversion(
  input: CreateUomConversionInput,
  organizationId: string,
): Promise<UomConversion> {
  await validateUnitPair(input.fromUomId, input.toUomId, organizationId);
  try {
    return await createConversionRepo(input, organizationId);
  } catch (error) {
    handleWriteError(
      error,
      "A conversion rule for this ordered pair already exists.",
      "Both units must belong to the current organization.",
    );
  }
}

export async function updateConversion(
  id: string,
  input: UpdateUomConversionInput,
  organizationId: string,
): Promise<UomConversion> {
  const current = await getConversionByIdRepo(id, organizationId);
  if (!current) throw new AppError("Conversion rule not found.", 404);

  const fromUomId = input.fromUomId ?? current.fromUomId;
  const toUomId = input.toUomId ?? current.toUomId;
  await validateUnitPair(fromUomId, toUomId, organizationId);

  try {
    const updated = await updateConversionRepo(
      id,
      { ...input, fromUomId, toUomId },
      organizationId,
    );
    if (!updated) throw new AppError("Conversion rule not found.", 404);
    return updated;
  } catch (error) {
    if (error instanceof AppError) throw error;
    handleWriteError(
      error,
      "A conversion rule for this ordered pair already exists.",
      "Both units must belong to the current organization.",
    );
  }
}

export async function deleteConversion(id: string, organizationId: string): Promise<void> {
  if (!(await getConversionByIdRepo(id, organizationId))) {
    throw new AppError("Conversion rule not found.", 404);
  }
  if (!(await deleteConversionRepo(id, organizationId))) {
    throw new AppError("Conversion rule not found.", 404);
  }
}
