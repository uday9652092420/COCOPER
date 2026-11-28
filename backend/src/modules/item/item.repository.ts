import { pool } from "../../config/db.js";
import { Item, ItemBranchStock, ItemBranchStockInput, ItemCreateDTO } from "./item.types.js";
import { getNextScopedCode } from "../../utils/codeGenerator.js";

/**
 * Generate Next Item Code (organization-scoped).
 * Example: items for "Maiprosoft" org -> MI-01, MI-02, ...
 */
export async function getNextItemCodeRepo(organizationId: string): Promise<string> {
  return getNextScopedCode({
    table: "items",
    scopeColumn: "organization_id",
    scopeId: organizationId,
    scopeLabelTable: "organizations",
    scopeLabelColumn: "organization_name",
    moduleLetter: "I",
    fallbackPrefix: "IT",
    padLength: 2,
  });
}

/**
 * Create Item
 */
export async function createItemRepo(
  payload: ItemCreateDTO
): Promise<Item> {
  if (!payload.organization_id) {
    throw new Error("Organization is required to create an item");
  }

  const createdAt = new Date();
  const id = payload.id || `IT-${createdAt.getTime()}`;

  const itemCode =
    payload.code && payload.code.trim() !== ""
      ? payload.code
      : await getNextItemCodeRepo(payload.organization_id);

  let createdAtDate = payload.created_at;
  if (!createdAtDate) {
    const { rows: organizationRows } = await pool.query(
      `SELECT COALESCE(NULLIF(timezone, ''), 'Asia/Kolkata') AS timezone
       FROM organization_details
       WHERE organization_id = $1`,
      [payload.organization_id],
    );
    const timeZone = organizationRows[0]?.timezone ?? "Asia/Kolkata";
    const dateParts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(createdAt);
    createdAtDate = [
      dateParts.find((part) => part.type === "year")?.value,
      dateParts.find((part) => part.type === "month")?.value,
      dateParts.find((part) => part.type === "day")?.value,
    ].join("-");
  }

  const values = [
    id,
    itemCode,
    payload.name,
    payload.category ?? null,
    payload.uom ?? null,
    payload.purchase_uom ?? null,
    payload.status ?? "Active",
    payload.organization_id ?? null,
    payload.branch_wise_stock ?? 0,
    createdAtDate,
  ];

  const { rows } = await pool.query(
    `
    INSERT INTO items
    (
      id,
      code,
      name,
      category,
      uom,
      purchase_uom,
      status,
      organization_id,
      branch_wise_stock,
      created_at
    )
    VALUES
    (
      $1,
      $2,
      $3,
      $4,
      $5,
      $6,
      $7,
      $8,
      $9,
      $10::date
    )
    RETURNING
      id,
      code,
      name,
      category,
      uom,
      purchase_uom,
      status,
      organization_id,
      branch_id,
      branch_wise_stock,
      created_at::text AS created_at
    `,
    values
  );

  return rows[0];
}

/**
 * List Items (organization-scoped)
 */
export async function listItemsRepo(organizationId: string): Promise<Item[]> {
  const { rows } = await pool.query(
    `
    SELECT
      id,
      code,
      name,
      category,
      uom,
      purchase_uom,
      status,
      organization_id,
      branch_id,
      branch_wise_stock,
      created_at::text AS created_at
    FROM items
    WHERE organization_id = $1
    ORDER BY created_at DESC
    `,
    [organizationId]
  );

  return rows;
}

/**
 * Get Item By Id
 */
export async function getItemByIdRepo(
  id: string,
  organizationId: string,
): Promise<Item | null> {
  const { rows } = await pool.query(
    `
    SELECT
      id,
      code,
      name,
      category,
      uom,
      purchase_uom,
      status,
      organization_id,
      branch_id,
      branch_wise_stock,
      created_at::text AS created_at
    FROM items
    WHERE id=$1 AND organization_id=$2
    `,
    [id, organizationId]
  );

  return rows[0] ?? null;
}

/**
 * Update Item
 */
export async function updateItemRepo(
  id: string,
  payload: ItemCreateDTO,
  organizationId: string,
): Promise<Item | null> {
  const { rows } = await pool.query(
    `
    UPDATE items
    SET
      code=$2,
      name=$3,
      category=$4,
      uom=$5,
      purchase_uom=CASE WHEN $6 THEN $7 ELSE purchase_uom END,
      status=$8,
      branch_wise_stock=$9
    WHERE id=$1 AND organization_id=$10
    RETURNING
      id,
      code,
      name,
      category,
      uom,
      purchase_uom,
      status,
      organization_id,
      branch_id,
      branch_wise_stock,
      created_at::text AS created_at
    `,
    [
      id,
      payload.code,
      payload.name,
      payload.category ?? null,
      payload.uom ?? null,
      Object.prototype.hasOwnProperty.call(payload, "purchase_uom"),
      payload.purchase_uom ?? null,
      payload.status ?? "Active",
      payload.branch_wise_stock ?? 0,
      organizationId,
    ]
  );

  return rows[0] ?? null;
}

/**
 * Check whether Item is used in other modules
 * (Add reference tables later)
 */
export async function checkItemUsageRepo(
  id: string,
  _organizationId: string,
): Promise<string[]> {
  const usedIn: string[] = [];

  /*
  Example:

  const purchaseItems = await pool.query(
    `
    SELECT 1
    FROM purchase_order_items
    WHERE item_id=$1
    LIMIT 1
    `,
    [id]
  );

  if (purchaseItems.rowCount) {
    usedIn.push("Purchase Orders");
  }

  const salesItems = await pool.query(
    `
    SELECT 1
    FROM sales_items
    WHERE item_id=$1
    LIMIT 1
    `,
    [id]
  );

  if (salesItems.rowCount) {
    usedIn.push("Sales");
  }

  */

  return usedIn;
}

/**
 * Delete Item
 */
export async function deleteItemRepo(
  id: string,
  organizationId: string,
): Promise<{ message: string }> {
  const result = await pool.query(
    `
    DELETE FROM items
    WHERE id=$1 AND organization_id=$2
    RETURNING *
    `,
    [id, organizationId]
  );

  if (result.rowCount === 0) {
    throw new Error("Item not found");
  }

  return {
    message: "Item deleted successfully",
  };
}

export async function listItemBranchStockRepo(
  itemId: string,
  organizationId: string
): Promise<ItemBranchStock[]> {
  const { rows } = await pool.query(
    `SELECT id, organization_id, item_id, item_code, branch_id, branch_name, stock, pieces, base_cost
     FROM item_branch_stock
     WHERE item_id = $1 AND organization_id = $2
     ORDER BY branch_name`,
    [itemId, organizationId]
  );
  return rows;
}

export async function replaceItemBranchStockRepo(
  itemId: string,
  organizationId: string,
  itemCode: string,
  rows: ItemBranchStockInput[]
): Promise<ItemBranchStock[]> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const branchIds = rows.map((row) => row.branch_id)
    const protectedRows = await client.query(
      `SELECT branch_id FROM item_branch_stock
       WHERE item_id = $1 AND organization_id = $2 AND pieces > 0
         AND NOT (branch_id = ANY($3::uuid[]))`,
      [itemId, organizationId, branchIds]
    )
    if (protectedRows.rowCount) {
      throw new Error("Cannot remove a branch that still has pieces in stock")
    }
    for (const row of rows) {
      await client.query(
        `INSERT INTO item_branch_stock
          (id, organization_id, item_id, item_code, branch_id, branch_name, stock, pieces, base_cost)
         VALUES ($1,$2,$3,$4,$5,$6,$7,COALESCE($8,0),COALESCE($9,0))
         ON CONFLICT (organization_id, item_id, branch_id)
         DO UPDATE SET
           item_code = EXCLUDED.item_code,
           branch_name = EXCLUDED.branch_name,
           stock = EXCLUDED.stock,
           pieces = COALESCE($8, item_branch_stock.pieces),
           base_cost = COALESCE($9, item_branch_stock.base_cost),
           updated_at = NOW()`,
        [
          `IBS-${Date.now()}-${row.branch_id}`,
          organizationId,
          itemId,
          itemCode,
          row.branch_id,
          row.branch_name,
          row.stock,
          row.pieces ?? null,
          row.base_cost ?? null,
        ]
      );
    }
    await client.query(
      `DELETE FROM item_branch_stock
       WHERE item_id = $1 AND organization_id = $2
         AND NOT (branch_id = ANY($3::uuid[])) AND pieces = 0`,
      [itemId, organizationId, branchIds]
    )
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  return listItemBranchStockRepo(itemId, organizationId);
}