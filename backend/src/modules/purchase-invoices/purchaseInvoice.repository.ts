/**
 * @file purchaseInvoice.repository.ts
 * @description Database operations for Purchase Invoice module (organization-scoped).
 */

import { pool } from "../../config/db.js";
import {
  PurchaseInvoiceCreateDTO,
  PurchaseInvoiceRow,
  PurchaseInvoiceUpdateDTO,
} from "./purchaseInvoice.types.js";
import { AppError } from "../../utils/AppError.js";

const calculateBaseCost = (amount: number, pieces: number): number =>
  pieces > 0 ? Math.round((amount / pieces) * 100) / 100 : 0

let purchaseInvoiceSchemaReady: Promise<void> | null = null;

export async function ensurePurchaseInvoiceSchema(): Promise<void> {
  if (!purchaseInvoiceSchemaReady) {
    purchaseInvoiceSchemaReady = pool
      .query(
        `ALTER TABLE purchase_orders
         ADD COLUMN IF NOT EXISTS inventory_stock_source TEXT NOT NULL DEFAULT 'purchase_order';
       ALTER TABLE purchase_invoices
         ADD COLUMN IF NOT EXISTS apply_loading_cost_inventory BOOLEAN NOT NULL DEFAULT FALSE,
         ADD COLUMN IF NOT EXISTS apply_market_cess_inventory BOOLEAN NOT NULL DEFAULT FALSE,
         ADD COLUMN IF NOT EXISTS apply_bags_and_sticks_inventory BOOLEAN NOT NULL DEFAULT FALSE,
         ADD COLUMN IF NOT EXISTS apply_freight_inventory BOOLEAN NOT NULL DEFAULT FALSE,
         ADD COLUMN IF NOT EXISTS inventory_stock_applied BOOLEAN;
       UPDATE purchase_invoices
       SET inventory_stock_applied = TRUE
       WHERE inventory_stock_applied IS NULL;
       ALTER TABLE purchase_invoices
         ALTER COLUMN inventory_stock_applied SET DEFAULT FALSE,
         ALTER COLUMN inventory_stock_applied SET NOT NULL;
       ALTER TABLE purchase_invoice_items
         ADD COLUMN IF NOT EXISTS pieces_percentage NUMERIC DEFAULT 0,
         ADD COLUMN IF NOT EXISTS pieces NUMERIC DEFAULT 0,
         ADD COLUMN IF NOT EXISTS base_cost NUMERIC DEFAULT 0`
      )
      .then(() => undefined)
      .catch((error) => {
        purchaseInvoiceSchemaReady = null;
        throw error;
      });
  }
  await purchaseInvoiceSchemaReady;
}

const PI_SELECT = `
  SELECT
    pi.id,
    TO_CHAR(pi.created_at, 'YYYY-MM-DD HH24:MI:SS') AS "createdAt",
    pi.invoice_no AS "invoiceNo",
    pi.organization_id AS "organizationId",
    pi.supplier_id AS "supplierId",
    pi.branch_id AS "branchId",
    pi.purchase_order_id AS "purchaseOrderId",
    pi.invoice_date AS "invoiceDate",
    pi.mode,
    pi.loading_cost AS "loadingCost",
    COALESCE(pi.apply_loading_cost_inventory, false) AS "applyLoadingCostInventory",
    pi.market_cess AS "marketCess",
    COALESCE(pi.apply_market_cess_inventory, false) AS "applyMarketCessInventory",
    pi.bags_and_sticks AS "bagsAndSticks",
    COALESCE(pi.apply_bags_and_sticks_inventory, false) AS "applyBagsAndSticksInventory",
    pi.freight,
    COALESCE(pi.apply_freight_inventory, false) AS "applyFreightInventory",
    pi.grand_total AS "grandTotal",
    GREATEST(
      0,
      COALESCE(
        pi.outstanding_amount,
        CASE WHEN COALESCE(pi.supplier_payment_receipt_status, false) THEN 0 ELSE pi.grand_total END,
        0
      )
    ) AS "outstandingAmount",
    pi.status,
    (
      COALESCE(pi.grand_total, 0) > 0
      AND COALESCE(pi.supplier_payment_receipt_status, false)
      AND (pi.outstanding_amount IS NULL OR pi.outstanding_amount <= 0)
    ) AS "supplierPaymentReceiptStatus",
    COALESCE(
      json_agg(
        json_build_object(
          'id', pii.id,
          'itemId', pii.item_id,
          'quantityTons', pii.quantity_tons,
          'discount', pii.discount,
          'piecesPercentage', pii.pieces_percentage,
          'pieces', pii.pieces,
          'baseCost', pii.base_cost,
          'actualQuantity', pii.actual_quantity,
          'purchaseCost', pii.purchase_cost,
          'purchaseAmount', pii.purchase_amount
        ) ORDER BY pii.created_at
      ) FILTER (WHERE pii.id IS NOT NULL),
      '[]'
    ) AS lines
  FROM purchase_invoices pi
  LEFT JOIN purchase_invoice_items pii ON pii.purchase_invoice_id = pi.id
`;

type InvoiceStockLine = {
  itemId: string
  pieces: number
  purchaseAmount: number
}

type InvoiceQuantityLine = {
  itemId: string
  quantity: number
}

type StockLedgerLine = {
  itemId: string
  quantity: number
}

function toLedgerDate(value: string): string {
  const dmy = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value ?? "")
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`
  if (/^\d{4}-\d{2}-\d{2}$/.test(value ?? "")) return value
  throw new Error("Invoice date must be a valid date")
}

async function replacePurchaseInvoiceLedger(
  client: import("pg").PoolClient,
  invoiceId: string,
  invoiceNo: string,
  organizationId: string,
  branchId: string,
  invoiceDate: string,
  lines: StockLedgerLine[]
): Promise<void> {
  await client.query(
    "DELETE FROM item_stock_ledger WHERE source_id = $1 AND stock_type = 'Purchase'",
    [invoiceId]
  )
  const quantities = groupInvoiceQuantityLines(lines)
  if (!quantities.size) return

  const itemIds = [...quantities.keys()]
  const rateResult = await client.query(
    `SELECT item_id AS "itemId", base_cost AS "baseCost"
     FROM item_branch_stock
     WHERE organization_id = $1 AND branch_id = $2::uuid AND item_id = ANY($3::text[])`,
    [organizationId, branchId, itemIds]
  )
  const rates = new Map<string, number>(
    rateResult.rows.map((row: { itemId: string; baseCost: number | string }) => [row.itemId, Number(row.baseCost) || 0])
  )

  for (const [itemId, quantity] of quantities) {
    await client.query(
      `INSERT INTO item_stock_ledger
        (id, organization_id, branch_id, item_id, transaction_date,
         in_quantity_stock, out_quantity_stock, rate, stock_type, source_id, source_number)
       VALUES ($1,$2,$3::uuid,$4,$5,$6,NULL,$7,'Purchase',$8,$9)`,
      [
        `ISL-P-${invoiceId}-${itemId}`,
        organizationId,
        branchId,
        itemId,
        toLedgerDate(invoiceDate),
        quantity,
        rates.get(itemId) ?? 0,
        invoiceId,
        invoiceNo,
      ]
    )
  }
}

type InvoiceStockTotals = {
  pieces: number
  purchaseAmount: number
}

function groupInvoiceStockLines(lines: InvoiceStockLine[]): Map<string, InvoiceStockTotals> {
  const totals = new Map<string, InvoiceStockTotals>()
  for (const line of lines) {
    const pieces = Number(line.pieces) || 0
    if (pieces < 0) throw new Error("Pieces cannot be negative")
    if (!line.itemId || pieces <= 0) continue
    const current = totals.get(line.itemId) ?? { pieces: 0, purchaseAmount: 0 }
    current.pieces += pieces
    current.purchaseAmount += Number(line.purchaseAmount) || 0
    totals.set(line.itemId, current)
  }
  return totals
}

async function addInvoicePieceStock(
  client: import("pg").PoolClient,
  organizationId: string,
  branchId: string,
  itemId: string,
  pieces: number,
  baseCost: number
): Promise<void> {
  const itemResult = await client.query(
    `SELECT code FROM items
     WHERE id = $1 AND organization_id = $2`,
    [itemId, organizationId]
  )
  if (!itemResult.rows[0]) throw new Error(`Item not found: ${itemId}`)

  const branchResult = await client.query(
    "SELECT branch_name AS \"branchName\" FROM branches WHERE id = $1 AND organization_id = $2",
    [branchId, organizationId]
  )
  if (!branchResult.rows[0]) throw new Error(`Branch not found: ${branchId}`)

  await client.query(
    `INSERT INTO item_branch_stock
      (id, organization_id, item_id, item_code, branch_id, branch_name, stock, pieces, base_cost)
     VALUES ($1,$2,$3,$4,$5,$6,0,$7,$8)
     ON CONFLICT (organization_id, item_id, branch_id)
     DO UPDATE SET
       pieces = item_branch_stock.pieces + EXCLUDED.pieces,
       base_cost = CASE
         WHEN item_branch_stock.pieces + EXCLUDED.pieces > 0 THEN ROUND(
           (item_branch_stock.pieces * item_branch_stock.base_cost
             + EXCLUDED.pieces * EXCLUDED.base_cost)
           / (item_branch_stock.pieces + EXCLUDED.pieces),
           2
         )
         ELSE EXCLUDED.base_cost
       END,
       item_code = EXCLUDED.item_code,
       branch_name = EXCLUDED.branch_name,
       updated_at = NOW()`,
    [
      `IBS-${Date.now()}-${itemId}-${branchId}`,
      organizationId,
      itemId,
      itemResult.rows[0].code ?? itemId,
      branchId,
      branchResult.rows[0].branchName,
      pieces,
      baseCost,
    ]
  )
}

async function removeInvoicePieceStock(
  client: import("pg").PoolClient,
  organizationId: string,
  branchId: string,
  itemId: string,
  pieces: number
): Promise<void> {
  const result = await client.query(
    `UPDATE item_branch_stock
     SET pieces = pieces - $1, updated_at = NOW()
     WHERE organization_id = $2 AND item_id = $3 AND branch_id = $4 AND pieces >= $1`,
    [pieces, organizationId, itemId, branchId]
  )
  if (result.rowCount !== 1) {
    throw new Error(`Cannot remove ${pieces} pieces of item ${itemId}; piece stock is insufficient`)
  }
}

async function reconcileInvoicePieceStock(
  client: import("pg").PoolClient,
  organizationId: string | null,
  previousBranchId: string | null,
  previousLines: InvoiceStockLine[],
  nextBranchId: string | null,
  nextLines: InvoiceStockLine[]
): Promise<void> {
  if (!organizationId) return
  const previous = groupInvoiceStockLines(previousLines)
  const next = groupInvoiceStockLines(nextLines)

  if (previousBranchId && previousBranchId === nextBranchId) {
    for (const itemId of new Set([...previous.keys(), ...next.keys()])) {
      const before = previous.get(itemId) ?? { pieces: 0, purchaseAmount: 0 }
      const after = next.get(itemId) ?? { pieces: 0, purchaseAmount: 0 }
      const delta = after.pieces - before.pieces
      if (delta > 0 && nextBranchId) {
        const addedAmount = after.purchaseAmount - before.purchaseAmount
        await addInvoicePieceStock(
          client,
          organizationId,
          nextBranchId,
          itemId,
          delta,
          calculateBaseCost(addedAmount, delta)
        )
      } else if (delta < 0) {
        await removeInvoicePieceStock(client, organizationId, previousBranchId, itemId, Math.abs(delta))
      }
    }
    return
  }

  if (previousBranchId) {
    for (const [itemId, totals] of previous) {
      await removeInvoicePieceStock(client, organizationId, previousBranchId, itemId, totals.pieces)
    }
  }
  if (nextBranchId) {
    for (const [itemId, totals] of next) {
      await addInvoicePieceStock(
        client,
        organizationId,
        nextBranchId,
        itemId,
        totals.pieces,
        calculateBaseCost(totals.purchaseAmount, totals.pieces)
      )
    }
  }
}

function groupInvoiceQuantityLines(lines: InvoiceQuantityLine[]): Map<string, number> {
  const totals = new Map<string, number>()
  for (const line of lines) {
    const quantity = Number(line.quantity) || 0
    if (quantity < 0) throw new Error("Invoice quantity cannot be negative")
    if (!line.itemId || quantity === 0) continue
    totals.set(line.itemId, (totals.get(line.itemId) ?? 0) + quantity)
  }
  return totals
}

async function addInvoiceQuantityStock(
  client: import("pg").PoolClient,
  organizationId: string,
  branchId: string,
  itemId: string,
  quantity: number
): Promise<void> {
  const itemResult = await client.query(
    `SELECT code FROM items
     WHERE id = $1 AND organization_id = $2`,
    [itemId, organizationId]
  )
  if (!itemResult.rows[0]) throw new Error(`Item not found: ${itemId}`)

  const branchResult = await client.query(
    `SELECT branch_name AS "branchName" FROM branches WHERE id::text = $1 AND organization_id = $2`,
    [branchId, organizationId]
  )
  if (!branchResult.rows[0]) throw new Error(`Branch not found: ${branchId}`)

  await client.query(
    `INSERT INTO item_branch_stock
      (id, organization_id, item_id, item_code, branch_id, branch_name, stock)
     VALUES ($1,$2,$3,$4,$5::uuid,$6,$7)
     ON CONFLICT (organization_id, item_id, branch_id)
     DO UPDATE SET
       stock = item_branch_stock.stock + EXCLUDED.stock,
       item_code = EXCLUDED.item_code,
       branch_name = EXCLUDED.branch_name,
       updated_at = NOW()`,
    [
      `IBS-${Date.now()}-${itemId}-${branchId}`,
      organizationId,
      itemId,
      itemResult.rows[0].code ?? itemId,
      branchId,
      branchResult.rows[0].branchName,
      quantity,
    ]
  )
  await client.query(
    `UPDATE items SET branch_wise_stock = COALESCE(branch_wise_stock, 0) + $1
     WHERE id = $2 AND organization_id = $3`,
    [quantity, itemId, organizationId]
  )
}

async function removeInvoiceQuantityStock(
  client: import("pg").PoolClient,
  organizationId: string,
  branchId: string,
  itemId: string,
  quantity: number
): Promise<void> {
  const stockResult = await client.query(
    `UPDATE item_branch_stock
     SET stock = stock - $1, updated_at = NOW()
     WHERE organization_id = $2 AND item_id = $3 AND branch_id = $4::uuid AND stock >= $1`,
    [quantity, organizationId, itemId, branchId]
  )
  if (stockResult.rowCount !== 1) {
    throw new Error(`Cannot remove ${quantity} stock of item ${itemId}; branch stock is insufficient`)
  }

  const itemResult = await client.query(
    `UPDATE items
     SET branch_wise_stock = COALESCE(branch_wise_stock, 0) - $1
     WHERE id = $2 AND organization_id = $3
       AND COALESCE(branch_wise_stock, 0) >= $1`,
    [quantity, itemId, organizationId]
  )
  if (itemResult.rowCount !== 1) {
    throw new Error(`Cannot remove ${quantity} stock of item ${itemId}; total item stock is insufficient`)
  }
}

type PurchaseOrderInventoryStockSource = "none" | "purchase_order" | "purchase_invoice"

async function getPurchaseOrderInventoryStockSource(
  client: import("pg").PoolClient,
  organizationId: string,
  purchaseOrderId: string
): Promise<PurchaseOrderInventoryStockSource> {
  const result = await client.query(
    `SELECT inventory_stock_source AS "inventoryStockSource"
     FROM purchase_orders
     WHERE id = $1 AND organization_id = $2
     FOR UPDATE`,
    [purchaseOrderId, organizationId]
  )
  const source = result.rows[0]?.inventoryStockSource
  if (source !== "none" && source !== "purchase_order" && source !== "purchase_invoice") {
    throw new Error(`Purchase order not found or has an invalid stock source: ${purchaseOrderId}`)
  }
  return source
}

async function setPurchaseOrderInventoryStockSource(
  client: import("pg").PoolClient,
  organizationId: string,
  purchaseOrderId: string,
  source: PurchaseOrderInventoryStockSource
): Promise<void> {
  await client.query(
    `UPDATE purchase_orders
     SET inventory_stock_source = $1
     WHERE id = $2 AND organization_id = $3`,
    [source, purchaseOrderId, organizationId]
  )
}

async function reconcileInvoiceQuantityStock(
  client: import("pg").PoolClient,
  organizationId: string | null,
  previousBranchId: string | null,
  previousLines: InvoiceQuantityLine[],
  previousPurchaseOrderId: string | null,
  nextBranchId: string | null,
  nextLines: InvoiceQuantityLine[],
  nextPurchaseOrderId: string | null
): Promise<void> {
  if (!organizationId) return
  const previousSource = previousPurchaseOrderId
    ? await getPurchaseOrderInventoryStockSource(client, organizationId, previousPurchaseOrderId)
    : null
  const nextSource = nextPurchaseOrderId
    ? nextPurchaseOrderId === previousPurchaseOrderId
      ? previousSource
      : await getPurchaseOrderInventoryStockSource(client, organizationId, nextPurchaseOrderId)
    : null
  const previous = !previousPurchaseOrderId || previousSource === "purchase_invoice"
    ? groupInvoiceQuantityLines(previousLines)
    : new Map<string, number>()
  const next = !nextPurchaseOrderId || nextSource !== "purchase_order"
    ? groupInvoiceQuantityLines(nextLines)
    : new Map<string, number>()

  if (previousBranchId && previousBranchId === nextBranchId) {
    for (const itemId of new Set([...previous.keys(), ...next.keys()])) {
      const delta = (next.get(itemId) ?? 0) - (previous.get(itemId) ?? 0)
      if (delta > 0) await addInvoiceQuantityStock(client, organizationId, nextBranchId, itemId, delta)
      if (delta < 0) await removeInvoiceQuantityStock(client, organizationId, previousBranchId, itemId, Math.abs(delta))
    }
  } else {
    if (previousBranchId) {
      for (const [itemId, quantity] of previous) {
        await removeInvoiceQuantityStock(client, organizationId, previousBranchId, itemId, quantity)
      }
    }
    if (nextBranchId) {
      for (const [itemId, quantity] of next) {
        await addInvoiceQuantityStock(client, organizationId, nextBranchId, itemId, quantity)
      }
    }
  }

  if (
    previousPurchaseOrderId
    && previousPurchaseOrderId !== nextPurchaseOrderId
    && previousSource === "purchase_invoice"
  ) {
    await setPurchaseOrderInventoryStockSource(
      client,
      organizationId,
      previousPurchaseOrderId,
      "none"
    )
  }
  if (nextPurchaseOrderId && nextSource === "none") {
    await setPurchaseOrderInventoryStockSource(
      client,
      organizationId,
      nextPurchaseOrderId,
      "purchase_invoice"
    )
  }
}

export async function postPurchaseInvoiceStockRepo(
  client: import("pg").PoolClient,
  invoice: {
    id: string
    invoiceNo: string
    organizationId: string
    branchId: string
    invoiceDate: string
    purchaseOrderId: string | null
  }
): Promise<void> {
  const invoiceResult = await client.query(
    `SELECT inventory_stock_applied AS "inventoryStockApplied"
     FROM purchase_invoices
     WHERE id = $1 AND organization_id = $2
     FOR UPDATE`,
    [invoice.id, invoice.organizationId]
  )
  if (!invoiceResult.rows[0]) throw new Error("Purchase invoice not found")
  if (invoiceResult.rows[0].inventoryStockApplied) return

  const linesResult = await client.query(
    `SELECT item_id AS "itemId", quantity_tons AS quantity, pieces,
            purchase_amount AS "purchaseAmount"
     FROM purchase_invoice_items
     WHERE purchase_invoice_id = $1
     FOR UPDATE`,
    [invoice.id]
  )
  const stockLines = linesResult.rows as InvoiceStockLine[]
  const quantityLines = linesResult.rows as InvoiceQuantityLine[]
  await reconcileInvoicePieceStock(
    client,
    invoice.organizationId,
    null,
    [],
    invoice.branchId,
    stockLines
  )
  await reconcileInvoiceQuantityStock(
    client,
    invoice.organizationId,
    null,
    [],
    null,
    invoice.branchId,
    quantityLines,
    invoice.purchaseOrderId
  )
  await replacePurchaseInvoiceLedger(
    client,
    invoice.id,
    invoice.invoiceNo,
    invoice.organizationId,
    invoice.branchId,
    toLedgerDate(invoice.invoiceDate),
    quantityLines
  )
  const updateResult = await client.query(
    `UPDATE purchase_invoices
     SET inventory_stock_applied = TRUE
     WHERE id = $1 AND organization_id = $2 AND inventory_stock_applied = FALSE`,
    [invoice.id, invoice.organizationId]
  )
  if (updateResult.rowCount !== 1) {
    throw new Error("Purchase invoice stock was not marked as applied")
  }
}

export async function listPurchaseInvoicesRepo(
  organizationId?: string | null
): Promise<PurchaseInvoiceRow[]> {
  await ensurePurchaseInvoiceSchema();
  const { rows } = await pool.query(
    `${PI_SELECT} WHERE pi.organization_id = $1 GROUP BY pi.id ORDER BY pi.created_at DESC`,
    [organizationId ?? null]
  );
  return rows;
}

export async function getPurchaseInvoiceByIdRepo(
  id: string,
  organizationId?: string | null
): Promise<PurchaseInvoiceRow | null> {
  await ensurePurchaseInvoiceSchema();
  const { rows } = await pool.query(
    `${PI_SELECT} WHERE pi.id = $1 AND pi.organization_id = $2 GROUP BY pi.id`,
    [id, organizationId ?? null]
  );
  return rows[0] ?? null;
}

export async function createPurchaseInvoiceRepo(
  payload: PurchaseInvoiceCreateDTO
): Promise<PurchaseInvoiceRow> {
  await ensurePurchaseInvoiceSchema();
  if (!payload.organizationId) throw new Error("An organization is required to create a purchase invoice")
  if (!payload.branchId) throw new Error("A branch is required to create a purchase invoice")
  const id = payload.id || `PINV-${Date.now()}`;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO purchase_invoices
        (id, invoice_no, organization_id, supplier_id, branch_id, invoice_date, mode,
        loading_cost, apply_loading_cost_inventory, market_cess, apply_market_cess_inventory,
        bags_and_sticks, apply_bags_and_sticks_inventory, freight, apply_freight_inventory,
        grand_total, outstanding_amount,
        supplier_payment_receipt_status, status, purchase_order_id, inventory_stock_applied)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,FALSE)`,
      [
        id,
        payload.invoiceNo,
        payload.organizationId ?? null,
        payload.supplierId,
        payload.branchId ?? "",
        payload.invoiceDate ?? "",
        payload.mode ?? "tonage",
        payload.loadingCost ?? 0,
        payload.applyLoadingCostInventory ?? false,
        payload.marketCess ?? 0,
        payload.applyMarketCessInventory ?? false,
        payload.bagsAndSticks ?? 0,
        payload.applyBagsAndSticksInventory ?? false,
        payload.freight ?? 0,
        payload.applyFreightInventory ?? false,
        payload.grandTotal ?? 0,
        payload.outstandingAmount ?? payload.grandTotal ?? 0,
        payload.supplierPaymentReceiptStatus ?? false,
        payload.status ?? "Draft",
        payload.purchaseOrderId ?? null,
      ]
    );
    for (const [i, l] of (payload.lines || []).entries()) {
      await client.query(
        `INSERT INTO purchase_invoice_items
          (id, purchase_invoice_id, item_id, quantity_tons, discount, pieces_percentage, pieces, base_cost, actual_quantity, purchase_cost, purchase_amount)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [
          `PIL-${Date.now()}-${i}`,
          id,
          l.itemId,
          l.quantityTons ?? 0,
          l.discount ?? 0,
          l.piecesPercentage ?? 0,
          l.pieces ?? 0,
          calculateBaseCost(Number(l.purchaseAmount ?? 0), Number(l.pieces ?? 0)),
          l.actualQuantity ?? 0,
          l.purchaseCost ?? 0,
          l.purchaseAmount ?? 0,
        ]
      );
    }
    if (payload.purchaseOrderId) {
      await client.query(
        `UPDATE purchase_orders SET purchase_order_invoice_status = TRUE, status = 'Invoiced'
         WHERE id = $1 AND organization_id = $2`,
        [payload.purchaseOrderId, payload.organizationId ?? null]
      );
    }
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
  const created = await getPurchaseInvoiceByIdRepo(id, payload.organizationId);
  return created!;
}

export async function updatePurchaseInvoiceRepo(
  id: string,
  payload: PurchaseInvoiceUpdateDTO,
  organizationId?: string | null
): Promise<PurchaseInvoiceRow> {
  await ensurePurchaseInvoiceSchema();
  const currentInvoice = await getPurchaseInvoiceByIdRepo(id, organizationId ?? null);
  if (!currentInvoice) {
    throw new Error("Purchase invoice not found");
  }

  const resolvedOrganizationId = currentInvoice.organizationId;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const invoiceHeaderResult = await client.query(
            `SELECT organization_id AS "organizationId", branch_id AS "branchId",
              purchase_order_id AS "purchaseOrderId", invoice_no AS "invoiceNo",
              invoice_date AS "invoiceDate", status,
              inventory_stock_applied AS "inventoryStockApplied"
       FROM purchase_invoices
       WHERE id = $1 AND organization_id = $2
       FOR UPDATE`,
      [id, resolvedOrganizationId ?? null]
    )
    const invoiceHeader = invoiceHeaderResult.rows[0]
    if (!invoiceHeader) throw new Error("Purchase invoice not found")
    if (invoiceHeader.status === "Posted") {
      throw new AppError("Posted purchase invoices cannot be edited.", 409)
    }
    const previousLinesResult = await client.query(
            `SELECT item_id AS "itemId", quantity_tons AS quantity, pieces,
              purchase_amount AS "purchaseAmount"
       FROM purchase_invoice_items
       WHERE purchase_invoice_id = $1
       FOR UPDATE`,
      [id]
    )
    const previousBranchId = invoiceHeader.branchId || null
    const nextBranchId = payload.branchId ?? previousBranchId
    const previousPurchaseOrderId = invoiceHeader.purchaseOrderId || null
    const nextPurchaseOrderId = payload.purchaseOrderId || previousPurchaseOrderId
    const nextInvoiceNo = payload.invoiceNo ?? invoiceHeader.invoiceNo
    const nextInvoiceDate = payload.invoiceDate ?? invoiceHeader.invoiceDate
    const previousStockLines = previousLinesResult.rows as InvoiceStockLine[]
    const previousQuantityLines = previousLinesResult.rows as InvoiceQuantityLine[]
    const nextStockLines = payload.lines?.map((line) => ({
      itemId: line.itemId,
      pieces: Number(line.pieces) || 0,
      purchaseAmount: Number(line.purchaseAmount) || 0,
    })) ?? previousStockLines
    const nextQuantityLines = payload.lines?.map((line) => ({
      itemId: line.itemId,
      quantity: Number(line.quantityTons) || 0,
    })) ?? previousQuantityLines
    await client.query(
      `UPDATE purchase_invoices SET
        invoice_no = COALESCE($2, invoice_no),
        supplier_id = COALESCE($3, supplier_id),
        branch_id = COALESCE($4, branch_id),
        invoice_date = COALESCE($5, invoice_date),
        mode = COALESCE($6, mode),
        loading_cost = COALESCE($7, loading_cost),
        apply_loading_cost_inventory = COALESCE($8, apply_loading_cost_inventory),
        market_cess = COALESCE($9, market_cess),
        apply_market_cess_inventory = COALESCE($10, apply_market_cess_inventory),
        bags_and_sticks = COALESCE($11, bags_and_sticks),
        apply_bags_and_sticks_inventory = COALESCE($12, apply_bags_and_sticks_inventory),
        freight = COALESCE($13, freight),
        apply_freight_inventory = COALESCE($14, apply_freight_inventory),
        grand_total = COALESCE($15, grand_total),
        outstanding_amount = COALESCE($16, outstanding_amount),
        status = COALESCE($17, status),
        purchase_order_id = COALESCE($18, purchase_order_id),
        supplier_payment_receipt_status = COALESCE($19, supplier_payment_receipt_status)
             WHERE id = $1 AND organization_id = $20`,
      [
        id,
        payload.invoiceNo,
        payload.supplierId,
        payload.branchId,
        payload.invoiceDate,
        payload.mode,
        payload.loadingCost,
        payload.applyLoadingCostInventory,
        payload.marketCess,
        payload.applyMarketCessInventory,
        payload.bagsAndSticks,
        payload.applyBagsAndSticksInventory,
        payload.freight,
        payload.applyFreightInventory,
        payload.grandTotal,
        payload.outstandingAmount,
        payload.status,
        payload.purchaseOrderId,
        payload.supplierPaymentReceiptStatus,
        resolvedOrganizationId ?? null,
      ]
    );

    const updateResult = await client.query(
      "SELECT id FROM purchase_invoices WHERE id = $1 AND organization_id = $2",
      [id, resolvedOrganizationId ?? null]
    );
    if (updateResult.rowCount === 0) {
      throw new Error("Purchase invoice not found");
    }

    if (invoiceHeader.inventoryStockApplied && (payload.lines !== undefined || nextBranchId !== previousBranchId)) {
      await reconcileInvoicePieceStock(
        client,
        resolvedOrganizationId ?? null,
        previousBranchId,
        previousStockLines,
        nextBranchId || null,
        nextStockLines
      )
    }

    if (invoiceHeader.inventoryStockApplied && (
      payload.lines !== undefined ||
      nextBranchId !== previousBranchId ||
      nextPurchaseOrderId !== previousPurchaseOrderId
    )) {
      await reconcileInvoiceQuantityStock(
        client,
        resolvedOrganizationId ?? null,
        previousBranchId,
        previousQuantityLines,
        previousPurchaseOrderId,
        nextBranchId || null,
        nextQuantityLines,
        nextPurchaseOrderId
      )
    }

    if (invoiceHeader.inventoryStockApplied && (
      payload.lines !== undefined ||
      nextBranchId !== previousBranchId ||
      nextInvoiceNo !== invoiceHeader.invoiceNo ||
      nextInvoiceDate !== invoiceHeader.invoiceDate
    )) {
      await replacePurchaseInvoiceLedger(
        client,
        id,
        nextInvoiceNo,
        resolvedOrganizationId!,
        nextBranchId!,
        toLedgerDate(nextInvoiceDate),
        nextQuantityLines
      )
    }

    if (payload.lines !== undefined) {
      await client.query(
        "DELETE FROM purchase_invoice_items WHERE purchase_invoice_id = $1",
        [id]
      );
      for (const [i, l] of payload.lines.entries()) {
        await client.query(
          `INSERT INTO purchase_invoice_items
            (id, purchase_invoice_id, item_id, quantity_tons, discount, pieces_percentage, pieces, base_cost, actual_quantity, purchase_cost, purchase_amount)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
          [
            `PIL-${Date.now()}-${i}`,
            id,
            l.itemId,
            l.quantityTons ?? 0,
            l.discount ?? 0,
            l.piecesPercentage ?? 0,
            l.pieces ?? 0,
            calculateBaseCost(Number(l.purchaseAmount ?? 0), Number(l.pieces ?? 0)),
            l.actualQuantity ?? 0,
            l.purchaseCost ?? 0,
            l.purchaseAmount ?? 0,
          ]
        );
      }
    }
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }

  const updated = await getPurchaseInvoiceByIdRepo(id, resolvedOrganizationId ?? null);
  return updated!;
}

export async function deletePurchaseInvoiceRepo(
  id: string,
  organizationId?: string | null
): Promise<boolean> {
  await ensurePurchaseInvoiceSchema();
  const client = await pool.connect()
  try {
    await client.query("BEGIN")
    const invoiceResult = await client.query(
            `SELECT organization_id AS "organizationId", branch_id AS "branchId",
              purchase_order_id AS "purchaseOrderId", status,
              inventory_stock_applied AS "inventoryStockApplied"
       FROM purchase_invoices
       WHERE id = $1 AND organization_id = $2::uuid
       FOR UPDATE`,
      [id, organizationId ?? null]
    )
    const invoice = invoiceResult.rows[0]
    if (!invoice) {
      await client.query("COMMIT")
      return false
    }
    if (invoice.status === "Posted") {
      throw new AppError("Posted purchase invoices cannot be deleted.", 409)
    }
    const linesResult = await client.query(
            `SELECT item_id AS "itemId", quantity_tons AS quantity, pieces,
              purchase_amount AS "purchaseAmount"
       FROM purchase_invoice_items
       WHERE purchase_invoice_id = $1
       FOR UPDATE`,
      [id]
    )
    if (invoice.inventoryStockApplied) {
      await client.query(
        "DELETE FROM item_stock_ledger WHERE source_id = $1 AND stock_type = 'Purchase'",
        [id]
      )
      await reconcileInvoicePieceStock(
        client,
        invoice.organizationId ?? null,
        invoice.branchId || null,
        linesResult.rows as InvoiceStockLine[],
        null,
        []
      )
      await reconcileInvoiceQuantityStock(
        client,
        invoice.organizationId ?? null,
        invoice.branchId || null,
        linesResult.rows as InvoiceQuantityLine[],
        invoice.purchaseOrderId || null,
        null,
        [],
        null
      )
    }
    const result = await client.query(
      "DELETE FROM purchase_invoices WHERE id = $1 AND organization_id = $2",
      [id, organizationId ?? null],
    )
    await client.query("COMMIT")
    return (result.rowCount ?? 0) > 0
  } catch (error) {
    await client.query("ROLLBACK")
    throw error
  } finally {
    client.release()
  }
}
