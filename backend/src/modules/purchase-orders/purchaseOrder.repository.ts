/**
 * @file purchaseOrder.repository.ts
 * @description Database operations for Purchase Order module (organization-scoped).
 */

import { pool } from "../../config/db.js";
import {
  PurchaseOrderCreateDTO,
  PurchaseOrderItem,
  PurchaseOrderRow,
  PurchaseOrderUpdateDTO,
} from "./purchaseOrder.types.js";
import { AppError } from "../../utils/AppError.js";

const calculateBaseCost = (amount: number, pieces: number): number =>
  pieces > 0 ? Math.round((amount / pieces) * 100) / 100 : 0

let purchaseOrderSchemaReady: Promise<void> | null = null;

async function ensurePurchaseOrderSchema(): Promise<void> {
  if (!purchaseOrderSchemaReady) {
    purchaseOrderSchemaReady = pool
      .query(
        `ALTER TABLE purchase_orders
         ADD COLUMN IF NOT EXISTS inventory_stock_source TEXT NOT NULL DEFAULT 'purchase_order';
         ALTER TABLE purchase_order_items
         ADD COLUMN IF NOT EXISTS pieces_percentage NUMERIC DEFAULT 0,
         ADD COLUMN IF NOT EXISTS pieces NUMERIC DEFAULT 0,
         ADD COLUMN IF NOT EXISTS base_cost NUMERIC DEFAULT 0`
      )
      .then(() => undefined)
      .catch((error) => {
        purchaseOrderSchemaReady = null;
        throw error;
      });
  }
  await purchaseOrderSchemaReady;
}

const PO_SELECT = `
  SELECT
    po.id,
    po.po_number AS "poNumber",
    po.organization_id AS "organizationId",
    po.supplier_id AS "supplierId",
    po.branch_id AS "branchId",
    po.warehouse_id AS "warehouseId",
    po.po_date AS "date",
    po.remarks,
    po.status,
    po.purchase_order_invoice_status AS "purchaseOrderInvoiceStatus",
    EXISTS (
      SELECT 1
      FROM sales_orders so
      WHERE so.source_po_id = po.id
        AND so.organization_id = po.organization_id
    ) AS "convertedToSalesOrder",
    (
      SELECT json_build_object(
        'id', so.id,
        'soNumber', so.so_number,
        'organizationId', so.organization_id,
        'branchId', po.branch_id,
        'customerId', so.customer_id,
        'customerName', customer.name,
        'date', so.so_date,
        'remarks', so.remarks,
        'sourcePOId', so.source_po_id,
        'poNumber', so.po_number,
        'mode', so.mode,
        'status', CASE WHEN UPPER(so.status) = 'APPROVED' THEN 'Approved' ELSE 'Draft' END,
        'approvedBy', so.approved_by,
        'approvedAt', so.approved_at,
        'totalAmount', COALESCE(
          (
            SELECT SUM(sales_line.sale_amount)
            FROM sales_order_items sales_line
            WHERE sales_line.sales_order_id = so.id
          ),
          0
        ),
        'purchaseTotalAmount', COALESCE(
          (
            SELECT SUM(purchase_line.purchase_amount)
            FROM purchase_order_items purchase_line
            WHERE purchase_line.purchase_order_id = po.id
          ),
          0
        ),
        'profitLossAmount', COALESCE(
          (
            SELECT SUM(sales_line.sale_amount)
            FROM sales_order_items sales_line
            WHERE sales_line.sales_order_id = so.id
          ),
          0
        ) - COALESCE(
          (
            SELECT SUM(purchase_line.purchase_amount)
            FROM purchase_order_items purchase_line
            WHERE purchase_line.purchase_order_id = po.id
          ),
          0
        ),
        'lines', COALESCE(
          (
            SELECT json_agg(
              json_build_object(
                'id', soi.id,
                'itemId', soi.item_id,
                'itemName', item.name,
                'quantity', soi.quantity,
                'discount', soi.discount,
                'piecesPercentage', soi.pieces_percentage,
                'pieces', soi.pieces,
                'baseCost', soi.base_cost,
                'actualQuantity', soi.actual_quantity,
                'saleCost', soi.sale_cost,
                'saleAmount', soi.sale_amount,
                'amount', soi.amount
              ) ORDER BY soi.created_at
            )
            FROM sales_order_items soi
            LEFT JOIN items item
              ON item.id = soi.item_id
              AND item.organization_id = so.organization_id
            WHERE soi.sales_order_id = so.id
          ),
          '[]'::json
        )
      )
      FROM sales_orders so
      LEFT JOIN customers customer
        ON customer.id = so.customer_id
        AND customer.organization_id = so.organization_id
      WHERE so.source_po_id = po.id
        AND so.organization_id = po.organization_id
      ORDER BY so.created_at DESC NULLS LAST, so.id DESC
      LIMIT 1
    ) AS "salesOrder",
    po.mode,
    COALESCE(
      json_agg(
        json_build_object(
          'id', poi.id,
          'itemId', poi.item_id,
          'quantity', poi.quantity,
          'discount', poi.discount,
          'piecesPercentage', poi.pieces_percentage,
          'pieces', poi.pieces,
          'baseCost', poi.base_cost,
          'actualQuantity', poi.actual_quantity,
          'purchaseCost', poi.purchase_cost,
          'purchaseAmount', poi.purchase_amount,
          'amount', poi.amount,
          'rate', poi.rate
        ) ORDER BY poi.created_at
      ) FILTER (WHERE poi.id IS NOT NULL),
      '[]'
    ) AS lines
  FROM purchase_orders po
  LEFT JOIN purchase_order_items poi ON poi.purchase_order_id = po.id
`;

type PurchaseOrderStockLine = Pick<PurchaseOrderItem, "itemId" | "quantity">;

async function updateItemStockForPurchaseOrder(
  client: import("pg").PoolClient,
  purchaseOrderId: string,
  organizationId: string | null | undefined,
  branchId: string | null | undefined,
  previousLines: PurchaseOrderStockLine[],
  currentLines: PurchaseOrderStockLine[]
): Promise<void> {
  if (!organizationId || !branchId) return;

  const purchaseOrder = await client.query(
    `SELECT po.inventory_stock_source AS "inventoryStockSource",
            EXISTS (
              SELECT 1 FROM sales_orders so
              WHERE so.source_po_id = po.id AND so.organization_id = po.organization_id
            ) AS converted
     FROM purchase_orders po
     WHERE po.id = $1 AND po.organization_id = $2
     FOR UPDATE`,
    [purchaseOrderId, organizationId]
  );
  if (
    purchaseOrder.rows[0]?.inventoryStockSource !== "purchase_order"
    || purchaseOrder.rows[0]?.converted
  ) return;

  const deltas = new Map<string, number>();
  for (const line of previousLines) {
    deltas.set(line.itemId, (deltas.get(line.itemId) ?? 0) - (Number(line.quantity) || 0));
  }
  for (const line of currentLines) {
    deltas.set(line.itemId, (deltas.get(line.itemId) ?? 0) + (Number(line.quantity) || 0));
  }

  const branch = await client.query(
    "SELECT branch_name AS \"branchName\" FROM branches WHERE id = $1",
    [branchId]
  );
  const branchName = branch.rows[0]?.branchName ?? "";

  for (const [itemId, delta] of deltas) {
    if (!itemId || delta === 0) continue;
    const item = await client.query(
      `SELECT code
       FROM items
       WHERE id = $1 AND organization_id = $2`,
      [itemId, organizationId]
    );
    if (!item.rows[0]) continue;

    await client.query(
      `INSERT INTO item_branch_stock
        (id, organization_id, item_id, item_code, branch_id, branch_name, stock)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (organization_id, item_id, branch_id)
       DO UPDATE SET
         stock = item_branch_stock.stock + EXCLUDED.stock,
         item_code = EXCLUDED.item_code,
         branch_name = EXCLUDED.branch_name,
         updated_at = NOW()`,
      [`IBS-${Date.now()}-${itemId}-${branchId}`, organizationId, itemId, item.rows[0].code, branchId, branchName, delta]
    );
    await client.query(
      `UPDATE items
       SET branch_wise_stock = COALESCE(branch_wise_stock, 0) + $1
       WHERE id = $2 AND organization_id = $3`,
      [delta, itemId, organizationId]
    );
  }
}

export async function listPurchaseOrdersRepo(
  organizationId: string
): Promise<PurchaseOrderRow[]> {
  await ensurePurchaseOrderSchema();
  const { rows } = await pool.query(
    `${PO_SELECT} WHERE po.organization_id = $1 GROUP BY po.id ORDER BY po.created_at DESC`,
    [organizationId]
  );
  return rows;
}

export async function getPurchaseOrderByIdRepo(
  id: string,
  organizationId: string,
): Promise<PurchaseOrderRow | null> {
  await ensurePurchaseOrderSchema();
  const { rows } = await pool.query(
    `${PO_SELECT} WHERE po.id = $1 AND po.organization_id = $2 GROUP BY po.id`,
    [id, organizationId]
  );
  return rows[0] ?? null;
}

export async function validatePurchaseOrderBranchRepo(
  branchId: string | null | undefined,
  organizationId: string,
  userId: string,
  requireAssignment: boolean,
): Promise<void> {
  if (!branchId) return;

  const { rows } = await pool.query(
    `SELECT EXISTS (
       SELECT 1
       FROM branches b
       WHERE b.id = $1 AND b.organization_id = $2
     ) AS branch_exists,
     CASE WHEN $4::boolean THEN EXISTS (
       SELECT 1
       FROM user_branches ub
       INNER JOIN organization_users ou
         ON ou.id = ub.user_id AND ou.organization_id = ub.organization_id
       WHERE ub.branch_id = $1
         AND ub.organization_id = $2
         AND ub.user_id = $3
         AND LOWER(ou.status) = 'active'
     ) ELSE TRUE END AS branch_assigned`,
    [branchId, organizationId, userId, requireAssignment],
  );
  if (!rows[0]?.branch_exists) {
    throw new AppError("Branch does not belong to this organization.", 422);
  }
  if (!rows[0]?.branch_assigned) {
    throw new AppError("Branch is not assigned to this user.", 403);
  }
}

export async function createPurchaseOrderRepo(
  payload: PurchaseOrderCreateDTO
): Promise<PurchaseOrderRow> {
  await ensurePurchaseOrderSchema();
  const id = payload.id || `PO-${Date.now()}`;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO purchase_orders
        (id, po_number, organization_id, supplier_id, branch_id, warehouse_id, po_date, remarks, status, mode, inventory_stock_source)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'none')`,
      [
        id,
        payload.poNumber,
        payload.organizationId ?? null,
        payload.supplierId,
        payload.branchId ?? null,
        payload.warehouseId ?? "",
        payload.date ?? "",
        payload.remarks ?? "",
        payload.status ?? "Draft",
        payload.mode ?? "tonage",
      ]
    );
    for (const [i, l] of (payload.lines || []).entries()) {
      await client.query(
        `INSERT INTO purchase_order_items
          (id, purchase_order_id, item_id, quantity, discount, pieces_percentage, pieces, base_cost, actual_quantity, purchase_cost, purchase_amount, amount, rate)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [
          `POL-${Date.now()}-${i}`,
          id,
          l.itemId,
          l.quantity ?? 0,
          l.discount ?? 0,
          l.piecesPercentage ?? 0,
          l.pieces ?? 0,
          calculateBaseCost(Number(l.purchaseAmount ?? l.amount ?? 0), Number(l.pieces ?? 0)),
          l.actualQuantity ?? 0,
          l.purchaseCost ?? 0,
          l.purchaseAmount ?? 0,
          l.amount ?? 0,
          l.rate ?? null,
        ]
      );
    }
    await updateItemStockForPurchaseOrder(
      client,
      id,
      payload.organizationId,
      payload.branchId,
      [],
      payload.lines || []
    );
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
  const created = await getPurchaseOrderByIdRepo(id, payload.organizationId!);
  if (!created) throw new AppError("Created purchase order could not be retrieved.", 500);
  return created;
}

export async function updatePurchaseOrderRepo(
  id: string,
  organizationId: string,
  payload: PurchaseOrderUpdateDTO
): Promise<PurchaseOrderRow | null> {
  await ensurePurchaseOrderSchema();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const purchaseOrder = await client.query(
      `SELECT id FROM purchase_orders
       WHERE id = $1 AND organization_id = $2
       FOR UPDATE`,
      [id, organizationId],
    );
    if (!purchaseOrder.rows[0]) {
      throw new AppError("Purchase order not found", 404);
    }
    const convertedOrder = await client.query(
      `SELECT 1 FROM sales_orders
       WHERE source_po_id = $1
       LIMIT 1`,
      [id],
    );
    if (convertedOrder.rowCount) {
      throw new AppError("A Purchase Order converted to a Sales Order cannot be edited.", 409);
    }
    const previousLinesResult = await client.query(
      "SELECT poi.item_id AS \"itemId\", poi.quantity FROM purchase_order_items poi INNER JOIN purchase_orders po ON po.id = poi.purchase_order_id WHERE poi.purchase_order_id = $1 AND po.organization_id = $2",
      [id, organizationId]
    );
    const updatedOrder = await client.query(
      `UPDATE purchase_orders SET
        po_number = COALESCE($2, po_number),
        supplier_id = COALESCE($3, supplier_id),
        branch_id = COALESCE($4, branch_id),
        warehouse_id = COALESCE($5, warehouse_id),
        po_date = COALESCE($6, po_date),
        remarks = COALESCE($7, remarks),
        status = COALESCE($8, status),
        mode = COALESCE($9, mode),
        purchase_order_invoice_status = COALESCE($10, purchase_order_invoice_status)
       WHERE id = $1 AND organization_id = $11`,
      [
        id,
        payload.poNumber,
        payload.supplierId,
        payload.branchId,
        payload.warehouseId,
        payload.date,
        payload.remarks,
        payload.status,
        payload.mode,
        payload.purchaseOrderInvoiceStatus,
        organizationId,
      ]
    );
    if (!updatedOrder.rowCount) {
      throw new AppError("Purchase order not found", 404);
    }
    if (payload.lines !== undefined) {
      await client.query(
        "DELETE FROM purchase_order_items WHERE purchase_order_id = $1 AND EXISTS (SELECT 1 FROM purchase_orders WHERE id = $1 AND organization_id = $2)",
        [id, organizationId]
      );
      for (const [i, l] of payload.lines.entries()) {
        await client.query(
          `INSERT INTO purchase_order_items
            (id, purchase_order_id, item_id, quantity, discount, pieces_percentage, pieces, base_cost, actual_quantity, purchase_cost, purchase_amount, amount, rate)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
          [
            `POL-${Date.now()}-${i}`,
            id,
            l.itemId,
            l.quantity ?? 0,
            l.discount ?? 0,
            l.piecesPercentage ?? 0,
            l.pieces ?? 0,
            calculateBaseCost(Number(l.purchaseAmount ?? l.amount ?? 0), Number(l.pieces ?? 0)),
            l.actualQuantity ?? 0,
            l.purchaseCost ?? 0,
            l.purchaseAmount ?? 0,
            l.amount ?? 0,
            l.rate ?? null,
          ]
        );
      }
    }
    if (payload.lines !== undefined) {
      const currentOrder = await client.query(
        "SELECT organization_id AS \"organizationId\", branch_id AS \"branchId\" FROM purchase_orders WHERE id = $1 AND organization_id = $2",
        [id, organizationId]
      );
      await updateItemStockForPurchaseOrder(
        client,
        id,
        payload.organizationId ?? currentOrder.rows[0]?.organizationId,
        payload.branchId ?? currentOrder.rows[0]?.branchId,
        previousLinesResult.rows,
        payload.lines
      );
    }
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
  return getPurchaseOrderByIdRepo(id, organizationId);
}

export async function deletePurchaseOrderRepo(id: string, organizationId: string): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const purchaseOrder = await client.query(
      `SELECT id FROM purchase_orders
       WHERE id = $1 AND organization_id = $2
       FOR UPDATE`,
      [id, organizationId],
    );
    if (!purchaseOrder.rows[0]) {
      await client.query("ROLLBACK");
      return false;
    }
    const salesOrder = await client.query(
      `SELECT 1 FROM sales_orders
       WHERE source_po_id = $1
       LIMIT 1`,
      [id],
    );
    if (salesOrder.rowCount) {
      throw new AppError("A Purchase Order converted to a Sales Order cannot be deleted.", 409);
    }
    await client.query(
      "DELETE FROM purchase_orders WHERE id = $1 AND organization_id = $2",
      [id, organizationId],
    );
    await client.query("COMMIT");
    return true;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
