import { pool } from "../../config/db.js";
import type {
  CreateUomConversionInput,
  CreateUomInput,
  Uom,
  UomConversion,
  UomConversionListFilter,
  UomConversionRow,
  UomListFilter,
  UomRow,
  UpdateUomConversionInput,
  UpdateUomInput,
} from "./uom.types.js";

function mapUom(row: UomRow): Uom {
  return {
    id: row.id,
    categoryId: row.category_id,
    name: row.name,
    symbol: row.symbol,
    uomType: row.uom_type,
    conversionRatio: String(row.conversion_ratio),
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapConversion(row: UomConversionRow): UomConversion {
  return {
    id: row.id,
    fromUomId: row.from_uom_id,
    toUomId: row.to_uom_id,
    factor: String(row.factor),
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const UOM_COLUMNS = `
  id, organization_id, category_id, name, symbol, uom_type,
  conversion_ratio, is_active, created_at, updated_at
`;
const CONVERSION_COLUMNS = `
  id, organization_id, from_uom_id, to_uom_id, factor, is_active,
  created_at, updated_at
`;

export async function listUomsRepo(
  organizationId: string,
  filter: UomListFilter = {},
): Promise<Uom[]> {
  const values: unknown[] = [organizationId];
  const where = ["organization_id = $1"];

  if (filter.isActive !== undefined) {
    values.push(filter.isActive);
    where.push(`is_active = $${values.length}`);
  }
  if (filter.search) {
    values.push(`%${filter.search}%`);
    where.push(`(name ILIKE $${values.length} OR symbol ILIKE $${values.length})`);
  }

  const { rows } = await pool.query<UomRow>(
    `SELECT ${UOM_COLUMNS}
     FROM uoms
     WHERE ${where.join(" AND ")}
     ORDER BY name, symbol`,
    values,
  );
  return rows.map(mapUom);
}

export async function getActiveUomsRepo(organizationId: string): Promise<Uom[]> {
  const { rows } = await pool.query<UomRow>(
    `SELECT ${UOM_COLUMNS}
     FROM uoms
     WHERE organization_id = $1 AND is_active = TRUE
     ORDER BY name, symbol`,
    [organizationId],
  );
  return rows.map(mapUom);
}

export async function getUomByIdRepo(
  id: string,
  organizationId: string,
): Promise<Uom | null> {
  const { rows } = await pool.query<UomRow>(
    `SELECT ${UOM_COLUMNS}
     FROM uoms
     WHERE id = $1 AND organization_id = $2`,
    [id, organizationId],
  );
  return rows[0] ? mapUom(rows[0]) : null;
}

export async function createUomRepo(
  input: CreateUomInput,
  organizationId: string,
): Promise<Uom> {
  const { rows } = await pool.query<UomRow>(
    `INSERT INTO uoms (organization_id, name, symbol, is_active)
     VALUES ($1, $2, $3, COALESCE($4, TRUE))
     RETURNING ${UOM_COLUMNS}`,
    [organizationId, input.name, input.symbol, input.isActive ?? null],
  );
  return mapUom(rows[0]);
}

export async function updateUomRepo(
  id: string,
  input: UpdateUomInput,
  organizationId: string,
): Promise<Uom | null> {
  const sets: string[] = [];
  const values: unknown[] = [id, organizationId];

  if (input.name !== undefined) {
    values.push(input.name);
    sets.push(`name = $${values.length}`);
  }
  if (input.symbol !== undefined) {
    values.push(input.symbol);
    sets.push(`symbol = $${values.length}`);
  }
  if (input.isActive !== undefined) {
    values.push(input.isActive);
    sets.push(`is_active = $${values.length}`);
  }

  const { rows } = await pool.query<UomRow>(
    `UPDATE uoms
     SET ${sets.join(", ")}, updated_at = NOW()
     WHERE id = $1 AND organization_id = $2
     RETURNING ${UOM_COLUMNS}`,
    values,
  );
  return rows[0] ? mapUom(rows[0]) : null;
}

export async function hasConversionReferencesRepo(
  id: string,
  organizationId: string,
): Promise<boolean> {
  const { rowCount } = await pool.query(
    `SELECT 1
     FROM uom_conversions
     WHERE organization_id = $1
       AND (from_uom_id = $2 OR to_uom_id = $2)
     LIMIT 1`,
    [organizationId, id],
  );
  return (rowCount ?? 0) > 0;
}

export async function deleteUomRepo(
  id: string,
  organizationId: string,
): Promise<boolean> {
  const { rowCount } = await pool.query(
    `DELETE FROM uoms
     WHERE id = $1 AND organization_id = $2`,
    [id, organizationId],
  );
  return (rowCount ?? 0) > 0;
}

export async function listConversionsRepo(
  organizationId: string,
  filter: UomConversionListFilter = {},
): Promise<UomConversion[]> {
  const values: unknown[] = [organizationId];
  const where = ["organization_id = $1"];

  if (filter.fromUomId) {
    values.push(filter.fromUomId);
    where.push(`from_uom_id = $${values.length}`);
  }
  if (filter.toUomId) {
    values.push(filter.toUomId);
    where.push(`to_uom_id = $${values.length}`);
  }
  if (filter.isActive !== undefined) {
    values.push(filter.isActive);
    where.push(`is_active = $${values.length}`);
  }

  const { rows } = await pool.query<UomConversionRow>(
    `SELECT ${CONVERSION_COLUMNS}
     FROM uom_conversions
     WHERE ${where.join(" AND ")}
     ORDER BY created_at DESC, id`,
    values,
  );
  return rows.map(mapConversion);
}

export async function getConversionByIdRepo(
  id: string,
  organizationId: string,
): Promise<UomConversion | null> {
  const { rows } = await pool.query<UomConversionRow>(
    `SELECT ${CONVERSION_COLUMNS}
     FROM uom_conversions
     WHERE id = $1 AND organization_id = $2`,
    [id, organizationId],
  );
  return rows[0] ? mapConversion(rows[0]) : null;
}

export async function createConversionRepo(
  input: CreateUomConversionInput,
  organizationId: string,
): Promise<UomConversion> {
  const { rows } = await pool.query<UomConversionRow>(
    `INSERT INTO uom_conversions
       (organization_id, from_uom_id, to_uom_id, factor, is_active)
     VALUES ($1, $2, $3, $4, COALESCE($5, TRUE))
     RETURNING ${CONVERSION_COLUMNS}`,
    [
      organizationId,
      input.fromUomId,
      input.toUomId,
      input.factor,
      input.isActive ?? null,
    ],
  );
  return mapConversion(rows[0]);
}

export async function updateConversionRepo(
  id: string,
  input: UpdateUomConversionInput,
  organizationId: string,
): Promise<UomConversion | null> {
  const sets: string[] = [];
  const values: unknown[] = [id, organizationId];

  if (input.fromUomId !== undefined) {
    values.push(input.fromUomId);
    sets.push(`from_uom_id = $${values.length}`);
  }
  if (input.toUomId !== undefined) {
    values.push(input.toUomId);
    sets.push(`to_uom_id = $${values.length}`);
  }
  if (input.factor !== undefined) {
    values.push(input.factor);
    sets.push(`factor = $${values.length}`);
  }
  if (input.isActive !== undefined) {
    values.push(input.isActive);
    sets.push(`is_active = $${values.length}`);
  }

  const { rows } = await pool.query<UomConversionRow>(
    `UPDATE uom_conversions
     SET ${sets.join(", ")}, updated_at = NOW()
     WHERE id = $1 AND organization_id = $2
     RETURNING ${CONVERSION_COLUMNS}`,
    values,
  );
  return rows[0] ? mapConversion(rows[0]) : null;
}

export async function deleteConversionRepo(
  id: string,
  organizationId: string,
): Promise<boolean> {
  const { rowCount } = await pool.query(
    `DELETE FROM uom_conversions
     WHERE id = $1 AND organization_id = $2`,
    [id, organizationId],
  );
  return (rowCount ?? 0) > 0;
}
