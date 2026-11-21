/**
 * @file salesOrder.repository.ts
 * @description Database operations for Sales Order module (organization-scoped).
 */

import { pool } from "../../config/db.js";
import type { PoolClient } from "pg";
import { randomUUID } from "node:crypto";
import {
  SalesOrderCreateDTO,
  SalesOrderItem,
  SalesOrderRow,
  SalesOrderUpdateDTO,
} from "./salesOrder.types.js";
import { AppError } from "../../utils/AppError.js";

const calculateBaseCost = (amount: number, pieces: number): number =>
  pieces > 0 ? Math.round((amount / pieces) * 100) / 100 : 0

function calculateSalesLine(line: SalesOrderItem, mode: string) {
  const toNonNegativeNumber = (value: number | undefined, field: string) => {
    const number = Number(value ?? 0)
    if (!Number.isFinite(number) || number < 0) {
      throw new AppError(`Sales Order ${field} must be a non-negative number.`, 400)
    }
    return number
  }
  const quantity = toNonNegativeNumber(line.quantity, "quantity")
  const discount = toNonNegativeNumber(line.discount, "discount")
  const piecesPercentage = toNonNegativeNumber(line.piecesPercentage, "pieces percentage")
  const pieces = toNonNegativeNumber(line.pieces, "pieces")
  const saleCost = toNonNegativeNumber(line.saleCost, "sale cost")
  if (piecesPercentage > 100) {
    throw new AppError("Sales Order pieces percentage cannot exceed 100.", 400)
  }

  const normalizedMode = mode.toLowerCase()
  if (!["tonage", "tonagepercentage", "lessing"].includes(normalizedMode)) {
    throw new AppError("Invalid Sales Order quantity mode.", 400)
  }
  let actualQuantity: number
  if (normalizedMode === "tonagepercentage") {
    const effectiveDiscount = discount || (quantity * piecesPercentage) / 100
    actualQuantity = quantity - effectiveDiscount
  } else if (normalizedMode === "tonage") {
    const denominator = 1000 + discount
    actualQuantity = (quantity * 1000) / (denominator === 0 ? 1 : denominator)
  } else {
    actualQuantity = quantity - discount
  }
  if (!Number.isFinite(actualQuantity) || actualQuantity < 0) {
    throw new AppError("Sales Order calculated quantity cannot be negative.", 400)
  }
  actualQuantity = Number(actualQuantity.toFixed(6))
  const saleAmount = Number((saleCost * actualQuantity).toFixed(2))
  return {
    quantity,
    discount,
    piecesPercentage,
    pieces,
    actualQuantity,
    saleCost,
    saleAmount,
    amount: saleAmount,
    baseCost: calculateBaseCost(saleAmount, pieces),
  }
}

let salesOrderSchemaReady: Promise<void> | null = null;

async function ensureSalesOrderSchema(): Promise<void> {
  if (!salesOrderSchemaReady) {
    salesOrderSchemaReady = pool
      .query(
        `ALTER TABLE sales_order_items
         ADD COLUMN IF NOT EXISTS pieces_percentage NUMERIC DEFAULT 0,
         ADD COLUMN IF NOT EXISTS pieces NUMERIC DEFAULT 0,
         ADD COLUMN IF NOT EXISTS base_cost NUMERIC DEFAULT 0`
      )
      .then(() => undefined)
      .catch((error) => {
        salesOrderSchemaReady = null;
        throw error;
      });
  }
  await salesOrderSchemaReady;
}

const SO_SELECT = `
  SELECT
    so.id,
    so.so_number AS "soNumber",
    so.organization_id AS "organizationId",
    (
      SELECT po.branch_id
      FROM purchase_orders po
      WHERE po.id = so.source_po_id
        AND po.organization_id = so.organization_id
    ) AS "branchId",
    so.customer_id AS "customerId",
    (
      SELECT customer.name
      FROM customers customer
      WHERE customer.id = so.customer_id
        AND customer.organization_id = so.organization_id
      LIMIT 1
    ) AS "customerName",
    so.so_date AS "date",
    so.remarks,
    so.source_po_id AS "sourcePOId",
    CASE
      WHEN NULLIF(so.source_po_id, '') IS NULL THEN COALESCE(so.po_number, '')
      ELSE COALESCE(
        (
        SELECT po.po_number
        FROM purchase_orders po
        WHERE po.id = so.source_po_id
          AND po.organization_id = so.organization_id
        LIMIT 1
        ),
        ''
      )
    END AS "poNumber",
    so.mode,
    so.status,
    so.approved_by AS "approvedBy",
    so.approved_at AS "approvedAt",
    so.updated_by AS "updatedBy",
    so.updated_at AS "updatedAt",
    CASE
      WHEN NULLIF(so.source_po_id, '') IS NULL THEN NULL
      ELSE COALESCE(
        (
          SELECT SUM(poi.purchase_amount)
          FROM purchase_orders po
          INNER JOIN purchase_order_items poi ON poi.purchase_order_id = po.id
          WHERE po.id = so.source_po_id
            AND po.organization_id = so.organization_id
        ),
        0
      )
    END AS "purchaseTotalAmount",
    CASE
      WHEN NULLIF(so.source_po_id, '') IS NULL THEN NULL
      ELSE COALESCE(SUM(soi.sale_amount), 0) - COALESCE(
        (
          SELECT SUM(poi.purchase_amount)
          FROM purchase_orders po
          INNER JOIN purchase_order_items poi ON poi.purchase_order_id = po.id
          WHERE po.id = so.source_po_id
            AND po.organization_id = so.organization_id
        ),
        0
      )
    END AS "profitLossAmount",
    (
      COALESCE(so.sales_invoice_status, FALSE)
      OR EXISTS (
        SELECT 1
        FROM direct_sales ds
        WHERE ds.sales_order_no = so.so_number
          AND ds.organization_id = so.organization_id
      )
    ) AS "salesInvoiceStatus",
    COALESCE(SUM(soi.sale_amount), 0) AS "totalAmount",
    COALESCE(
      json_agg(
        json_build_object(
          'id', soi.id,
          'itemId', soi.item_id,
          'itemName', (
            SELECT item.name
            FROM items item
            WHERE item.id = soi.item_id
              AND item.organization_id = so.organization_id
            LIMIT 1
          ),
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
      ) FILTER (WHERE soi.id IS NOT NULL),
      '[]'
    ) AS lines
  FROM sales_orders so
  LEFT JOIN sales_order_items soi ON soi.sales_order_id = so.id
`;

const RECALCULATE_TOTAL_SQL = `UPDATE sales_orders
  SET total_amount = (
    SELECT COALESCE(SUM(sale_amount), 0)
    FROM sales_order_items
    WHERE sales_order_id = $1
  )
  WHERE id = $1 AND organization_id = $2`;

const branchAccessPredicate = (superAdminParameter: number, userParameter: number) => `(
  $${superAdminParameter}::boolean
  OR NOT EXISTS (
    SELECT 1
    FROM purchase_orders scoped_po
    WHERE scoped_po.id = so.source_po_id
      AND scoped_po.organization_id = so.organization_id
      AND NULLIF(scoped_po.branch_id, '') IS NOT NULL
  )
  OR EXISTS (
    SELECT 1
    FROM purchase_orders scoped_po
    INNER JOIN user_branches ub
      ON ub.branch_id::text = NULLIF(scoped_po.branch_id, '')
      AND ub.organization_id = so.organization_id
      AND ub.user_id::text = $${userParameter}::text
    INNER JOIN organization_users ou
      ON ou.id = ub.user_id
      AND ou.organization_id = ub.organization_id
      AND LOWER(ou.status) = 'active'
    WHERE scoped_po.id = so.source_po_id
      AND scoped_po.organization_id = so.organization_id
  )
)`;

export async function listSalesOrdersRepo(
  organizationId: string,
  scope: { userId: string; isSuperAdmin: boolean } = { userId: "", isSuperAdmin: true },
): Promise<SalesOrderRow[]> {
  await ensureSalesOrderSchema();
  const { rows } = await pool.query(
    `${SO_SELECT}
     WHERE so.organization_id = $1 AND ${branchAccessPredicate(2, 3)}
     GROUP BY so.id ORDER BY so.created_at DESC`,
    [organizationId, scope.isSuperAdmin, scope.userId]
  );
  return rows;
}

export async function getSalesOrderByIdRepo(
  id: string,
  organizationId: string,
  scope: { userId: string; isSuperAdmin: boolean } = { userId: "", isSuperAdmin: true },
): Promise<SalesOrderRow | null> {
  await ensureSalesOrderSchema();
  const { rows } = await pool.query(
    `${SO_SELECT} WHERE so.organization_id = $1 AND so.id = $2 AND ${branchAccessPredicate(3, 4)} GROUP BY so.id`,
    [organizationId, id, scope.isSuperAdmin, scope.userId]
  );
  return rows[0] ?? null;
}

export async function createSalesOrderRepo(
  payload: SalesOrderCreateDTO,
  context: { userId: string; requireBranchAssignment: boolean } = {
    userId: "",
    requireBranchAssignment: false,
  },
): Promise<SalesOrderRow> {
  if (payload.status && payload.status.trim().toUpperCase() !== "DRAFT") {
    throw new AppError("Sales Orders must be approved through the approval operation.", 400);
  }
  await ensureSalesOrderSchema();
  const id = payload.id || `SO-${Date.now()}`;
  const client = await pool.connect();
  let sourcePoNumber = payload.poNumber ?? "";
  try {
    await client.query("BEGIN");
    if (payload.sourcePOId) {
      const purchaseOrder = await client.query(
        `SELECT id, po_number, status, purchase_order_invoice_status, branch_id
         FROM purchase_orders
         WHERE id = $1 AND organization_id = $2
         FOR UPDATE`,
        [payload.sourcePOId, payload.organizationId],
      );
      if (!purchaseOrder.rows[0]) {
        throw new AppError("Purchase order not found in this organization.", 404);
      }
      sourcePoNumber = purchaseOrder.rows[0].po_number;
      const sourceBranchId = purchaseOrder.rows[0].branch_id;
      if (sourceBranchId) {
        const branch = await client.query(
          `SELECT EXISTS (
             SELECT 1
             FROM branches b
             WHERE b.id::text = $1::text AND b.organization_id = $2
           ) AS branch_exists,
           CASE WHEN $4::boolean THEN EXISTS (
             SELECT 1
             FROM user_branches ub
             INNER JOIN organization_users ou
               ON ou.id = ub.user_id AND ou.organization_id = ub.organization_id
             WHERE ub.branch_id::text = $1::text
               AND ub.organization_id = $2
               AND ub.user_id::text = $3::text
               AND LOWER(ou.status) = 'active'
           ) ELSE TRUE END AS branch_assigned`,
          [
            sourceBranchId,
            payload.organizationId,
            context.userId,
            context.requireBranchAssignment,
          ],
        );
        if (!branch.rows[0]?.branch_exists) {
          throw new AppError(
            "The Purchase Order branch does not belong to this organization.",
            422,
            { sourcePOId: payload.sourcePOId, branchId: sourceBranchId },
            "PURCHASE_ORDER_BRANCH_ORGANIZATION_MISMATCH",
          );
        }
        if (!branch.rows[0]?.branch_assigned) {
          throw new AppError(
            "The Purchase Order branch is not assigned to this user.",
            403,
            { sourcePOId: payload.sourcePOId, branchId: sourceBranchId },
            "PURCHASE_ORDER_BRANCH_NOT_ASSIGNED",
          );
        }
      }
      const purchaseOrderStatus = String(purchaseOrder.rows[0].status ?? "").trim().toUpperCase();
      const purchaseOrderInvoiced =
        purchaseOrderStatus === "INVOICED" ||
        purchaseOrder.rows[0].purchase_order_invoice_status === true;
      if (purchaseOrderStatus !== "APPROVED" && !purchaseOrderInvoiced) {
        throw new AppError(
          "Only approved or invoiced purchase orders can be converted to a sales order.",
          409,
          { sourcePOId: payload.sourcePOId, status: purchaseOrder.rows[0].status },
          "PURCHASE_ORDER_NOT_APPROVED",
        );
      }

      const existingConversion = await client.query(
        `SELECT id, organization_id AS "organizationId"
         FROM sales_orders
         WHERE source_po_id = $1
         ORDER BY created_at DESC NULLS LAST, id DESC
         LIMIT 1`,
        [payload.sourcePOId],
      );
      if (existingConversion.rows[0]) {
        const existingOrder = existingConversion.rows[0].organizationId === payload.organizationId
          ? await client.query(
            `${SO_SELECT}
             WHERE so.id = $1 AND so.organization_id = $2
             GROUP BY so.id`,
            [existingConversion.rows[0].id, payload.organizationId],
          )
          : null;
        throw new AppError(
          "This purchase order has already been converted to a sales order.",
          409,
          {
            sourcePOId: payload.sourcePOId,
            ...(existingOrder?.rows[0]
              ? { salesOrder: existingOrder.rows[0] }
              : {}),
          },
          existingConversion.rows[0].organizationId === payload.organizationId
            ? "PURCHASE_ORDER_ALREADY_CONVERTED"
            : "PURCHASE_ORDER_CONVERSION_SCOPE_CONFLICT",
        );
      }
    }
    await client.query(
      `INSERT INTO sales_orders
        (id, so_number, organization_id, customer_id, so_date, remarks, source_po_id, po_number, mode, status, total_amount)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [
        id,
        payload.soNumber,
        payload.organizationId ?? null,
        payload.customerId ?? "",
        payload.date ?? "",
        payload.remarks ?? "",
        payload.sourcePOId ?? "",
        sourcePoNumber,
        payload.mode ?? "tonage",
        payload.status ?? "Draft",
        0,
      ]
    );
    for (const l of payload.lines || []) {
      const calculatedLine = calculateSalesLine(l, payload.mode ?? "tonage");
      await client.query(
        `INSERT INTO sales_order_items
          (id, sales_order_id, item_id, quantity, discount, pieces_percentage, pieces, base_cost, actual_quantity, sale_cost, sale_amount, amount)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [
          `SOL-${randomUUID()}`,
          id,
          l.itemId,
          calculatedLine.quantity,
          calculatedLine.discount,
          calculatedLine.piecesPercentage,
          calculatedLine.pieces,
          calculatedLine.baseCost,
          calculatedLine.actualQuantity,
          calculatedLine.saleCost,
          calculatedLine.saleAmount,
          calculatedLine.amount,
        ]
      );
    }
    await client.query(RECALCULATE_TOTAL_SQL, [id, payload.organizationId]);
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
  const created = await getSalesOrderByIdRepo(id, payload.organizationId!);
  if (!created) throw new AppError("Created sales order could not be retrieved.", 500);
  return created;
}

export async function updateSalesOrderRepo(
  id: string,
  organizationId: string,
  payload: SalesOrderUpdateDTO,
  context: { userId: string; requireBranchAssignment: boolean } = {
    userId: "",
    requireBranchAssignment: false,
  },
): Promise<SalesOrderRow | null> {
  await ensureSalesOrderSchema();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const existingOrder = await client.query(
      `SELECT so.source_po_id, so.status, so.so_number, so.mode, po.branch_id
       FROM sales_orders so
       LEFT JOIN purchase_orders po
         ON po.id = so.source_po_id AND po.organization_id = so.organization_id
       WHERE so.id = $1 AND so.organization_id = $2
       FOR UPDATE OF so`,
      [id, organizationId],
    );
    if (!existingOrder.rows[0]) {
      throw new AppError("Sales order not found", 404);
    }
    if (String(existingOrder.rows[0].status ?? "").trim().toUpperCase() !== "DRAFT") {
      throw new AppError("Only Draft Sales Orders can be edited.", 409);
    }
    if (payload.soNumber !== undefined && payload.soNumber !== existingOrder.rows[0].so_number) {
      throw new AppError("The Sales Order number cannot be changed.", 409);
    }
    if (context.requireBranchAssignment && existingOrder.rows[0].branch_id) {
      await assertSalesOrderBranchAccess(
        client,
        existingOrder.rows[0].branch_id,
        organizationId,
        context.userId,
      );
    }
    if (
      payload.sourcePOId !== undefined &&
      payload.sourcePOId !== (existingOrder.rows[0].source_po_id ?? "")
    ) {
      throw new AppError("The source Purchase Order reference cannot be changed.", 409);
    }
    const updatedOrder = await client.query(
      `UPDATE sales_orders SET
        customer_id = COALESCE($2, customer_id),
        so_date = COALESCE($3, so_date),
        remarks = COALESCE($4, remarks),
        mode = COALESCE($5, mode),
        updated_by = $6,
        updated_at = NOW()
       WHERE id = $1 AND organization_id = $7 AND UPPER(status) = 'DRAFT'`,
      [
        id,
        payload.customerId,
        payload.date,
        payload.remarks,
        payload.mode,
        context.userId,
        organizationId,
      ]
    );
    if (!updatedOrder.rowCount) {
      throw new AppError("Sales order not found", 404);
    }
    if (payload.lines !== undefined) {
      const currentLines = await client.query(
        "SELECT id FROM sales_order_items WHERE sales_order_id = $1 FOR UPDATE",
        [id],
      );
      const currentLineIds = new Set(currentLines.rows.map((line: { id: string }) => line.id));
      const retainedLineIds = new Set<string>();
      const requestedLineIds = new Set<string>();
      for (const l of payload.lines) {
        if (!l.itemId?.trim()) {
          throw new AppError("Every Sales Order line must have an item.", 400)
        }
        if (l.id && requestedLineIds.has(l.id)) {
          throw new AppError("A Sales Order line cannot be included more than once.", 400)
        }
        if (l.id) requestedLineIds.add(l.id)
        const lineId = l.id && currentLineIds.has(l.id) ? l.id : `SOL-${randomUUID()}`
        retainedLineIds.add(lineId)
        const calculatedLine = calculateSalesLine(
          l,
          payload.mode ?? existingOrder.rows[0].mode ?? "tonage",
        )
        const lineValues = [
          lineId,
          id,
          l.itemId,
          calculatedLine.quantity,
          calculatedLine.discount,
          calculatedLine.piecesPercentage,
          calculatedLine.pieces,
          calculatedLine.baseCost,
          calculatedLine.actualQuantity,
          calculatedLine.saleCost,
          calculatedLine.saleAmount,
          calculatedLine.amount,
        ]
        if (currentLineIds.has(lineId)) {
          await client.query(
            `UPDATE sales_order_items SET
              item_id = $3, quantity = $4, discount = $5, pieces_percentage = $6,
              pieces = $7, base_cost = $8, actual_quantity = $9, sale_cost = $10,
              sale_amount = $11, amount = $12
             WHERE id = $1 AND sales_order_id = $2`,
            lineValues,
          )
        } else {
          await client.query(
            `INSERT INTO sales_order_items
            (id, sales_order_id, item_id, quantity, discount, pieces_percentage, pieces, base_cost, actual_quantity, sale_cost, sale_amount, amount)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
            lineValues,
          )
        }
      }
      await client.query(
        "DELETE FROM sales_order_items WHERE sales_order_id = $1 AND NOT (id = ANY($2::text[]))",
        [id, [...retainedLineIds]],
      )
    }
    await client.query(RECALCULATE_TOTAL_SQL, [id, organizationId]);
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
  return getSalesOrderByIdRepo(id, organizationId);
}

export async function approveSalesOrderRepo(
  id: string,
  organizationId: string,
  context: { userId: string; requireBranchAssignment: boolean },
): Promise<SalesOrderRow | null> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const existing = await client.query(
      `SELECT so.status, po.branch_id
       FROM sales_orders so
       LEFT JOIN purchase_orders po
         ON po.id = so.source_po_id AND po.organization_id = so.organization_id
       WHERE so.id = $1 AND so.organization_id = $2
       FOR UPDATE OF so`,
      [id, organizationId],
    );
    if (!existing.rows[0]) throw new AppError("Sales order not found", 404);
    if (String(existing.rows[0].status ?? "").trim().toUpperCase() !== "DRAFT") {
      throw new AppError("Only Draft Sales Orders can be approved.", 409);
    }
    if (context.requireBranchAssignment && existing.rows[0].branch_id) {
      await assertSalesOrderBranchAccess(
        client,
        existing.rows[0].branch_id,
        organizationId,
        context.userId,
      );
    }
    const approved = await client.query(
      `UPDATE sales_orders
       SET status = 'Approved', approved_by = $3, approved_at = NOW(),
           updated_by = $3, updated_at = NOW()
       WHERE id = $1 AND organization_id = $2 AND UPPER(status) = 'DRAFT'`,
      [id, organizationId, context.userId],
    );
    if (!approved.rowCount) {
      throw new AppError("Only Draft Sales Orders can be approved.", 409);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  return getSalesOrderByIdRepo(id, organizationId);
}

async function assertSalesOrderBranchAccess(
  client: PoolClient,
  branchId: string,
  organizationId: string,
  userId: string,
): Promise<void> {
  const branch = await client.query(
    `SELECT EXISTS (
       SELECT 1 FROM branches b WHERE b.id::text = $1::text AND b.organization_id = $2
     ) AS branch_exists,
     EXISTS (
       SELECT 1
       FROM user_branches ub
       INNER JOIN organization_users ou
         ON ou.id = ub.user_id AND ou.organization_id = ub.organization_id
       WHERE ub.branch_id::text = $1::text AND ub.organization_id = $2
         AND ub.user_id::text = $3::text
         AND LOWER(ou.status) = 'active'
     ) AS branch_assigned`,
    [branchId, organizationId, userId],
  );
  if (!branch.rows[0]?.branch_exists) {
    throw new AppError("Sales Order branch does not belong to this organization.", 404);
  }
  if (!branch.rows[0]?.branch_assigned) {
    throw new AppError("Sales Order branch is not assigned to this user.", 403);
  }
}

export async function deleteSalesOrderRepo(
  id: string,
  organizationId: string,
  context: { userId: string; requireBranchAssignment: boolean } = {
    userId: "",
    requireBranchAssignment: false,
  },
): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const existing = await client.query(
      `SELECT so.source_po_id, so.status, po.branch_id
       FROM sales_orders so
       LEFT JOIN purchase_orders po
         ON po.id = so.source_po_id AND po.organization_id = so.organization_id
       WHERE so.id = $1 AND so.organization_id = $2
       FOR UPDATE OF so`,
      [id, organizationId],
    );
    if (!existing.rows[0]) {
      await client.query("ROLLBACK");
      return false;
    }
    if (String(existing.rows[0].status ?? "").trim().toUpperCase() !== "DRAFT") {
      throw new AppError("Approved Sales Orders cannot be deleted.", 409);
    }
    if (context.requireBranchAssignment && existing.rows[0].branch_id) {
      await assertSalesOrderBranchAccess(
        client,
        existing.rows[0].branch_id,
        organizationId,
        context.userId,
      );
    }
    await client.query(
      "DELETE FROM sales_orders WHERE id = $1 AND organization_id = $2",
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
