import { pool } from "../../config/db.js";
import type { LoadingDispatchPayload } from "./loadingDispatch.types.js";

const select = `SELECT d.id, d.dispatch_number AS "dispatchNumber", d.customer_id AS "customerId", d.lorry_number AS "lorryNumber", d.driver_name AS "driverName", d.driver_mobile AS "driverMobile", TO_CHAR(d.dispatch_date, 'YYYY-MM-DD') AS "dispatchDate", d.dispatch_status AS "dispatchStatus", d.invoice_generated AS "invoiceGenerated", COALESCE(json_agg(json_build_object('id', l.id, 'branchId', l.branch_id, 'date', TO_CHAR(l.line_date, 'YYYY-MM-DD'), 'itemId', l.item_id, 'bharthi', l.bharthi, 'quantity', l.quantity, 'loadedQuantity', l.loaded_quantity, 'pendingQuantity', l.pending_quantity) ORDER BY l.created_at) FILTER (WHERE l.id IS NOT NULL), '[]') AS lines FROM loading_dispatch_entries d LEFT JOIN loading_dispatch_entry_lines l ON l.dispatch_id = d.id`;
export async function listLoadingDispatchesRepo(org: string) { const { rows } = await pool.query(`${select} WHERE d.organization_id = $1 GROUP BY d.id ORDER BY d.created_at DESC`, [org]); return rows; }
async function getNextDispatchNumber(queryable: Pick<typeof pool, 'query'>, org: string, year: number) {
  const pattern = `^LD-${year}-([0-9]+)$`
  const { rows } = await queryable.query(
    `SELECT COALESCE(MAX(SUBSTRING(dispatch_number FROM $2)::INTEGER), 0) + 1 AS next_number
     FROM loading_dispatch_entries
     WHERE organization_id = $1 AND dispatch_number ~ $2`,
    [org, pattern]
  )
  return `LD-${year}-${String(rows[0].next_number).padStart(4, '0')}`
}

export async function getNextLoadingDispatchNumberRepo(org: string) {
  return getNextDispatchNumber(pool, org, new Date().getFullYear())
}

export async function saveLoadingDispatchRepo(payload: LoadingDispatchPayload, org: string) {
  const id = payload.id || `LD-${Date.now()}`
  const client = await pool.connect()
  let dispatchNumber = payload.dispatchNumber
  try {
    await client.query('BEGIN')
    if (!dispatchNumber) {
      const year = new Date().getFullYear()
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`loading-dispatch:${org}:${year}`])
      dispatchNumber = await getNextDispatchNumber(client, org, year)
    }
    await client.query(`INSERT INTO loading_dispatch_entries (id, dispatch_number, organization_id, customer_id, lorry_number, driver_name, driver_mobile, dispatch_date, dispatch_status, invoice_generated) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (id) DO UPDATE SET dispatch_number=$2, customer_id=$4, lorry_number=$5, driver_name=$6, driver_mobile=$7, dispatch_date=$8, dispatch_status=$9, invoice_generated=$10`, [id,dispatchNumber,org,payload.customerId,payload.lorryNumber,payload.driverName,payload.driverMobile,payload.dispatchDate ?? payload.lines[0]?.date ?? null,payload.dispatchStatus,payload.invoiceGenerated ?? false])
    await client.query('DELETE FROM loading_dispatch_entry_lines WHERE dispatch_id=$1',[id])
    for (const [index,line] of payload.lines.entries()) await client.query(`INSERT INTO loading_dispatch_entry_lines (id, dispatch_id, branch_id, line_date, item_id, bharthi, quantity, loaded_quantity, pending_quantity) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [`LDL-${Date.now()}-${index}`,id,line.branchId,line.date,line.itemId,line.bharthi,line.quantity,line.loadedQuantity ?? 0,line.pendingQuantity ?? line.quantity-(line.loadedQuantity ?? 0)])
    await client.query('COMMIT')
  } catch(e) {
    await client.query('ROLLBACK')
    throw e
  } finally {
    client.release()
  }
  const { rows } = await pool.query(`${select} WHERE d.id=$1 GROUP BY d.id`,[id])
  return rows[0]
}
export async function deleteLoadingDispatchRepo(id: string, org: string) { const result = await pool.query('DELETE FROM loading_dispatch_entries WHERE id=$1 AND organization_id=$2',[id,org]); return (result.rowCount ?? 0)>0; }
export async function updateLoadingDispatchStatusRepo(id: string, org: string, status: string, dispatchDate?: string) { const { rows } = await pool.query(`${select} WHERE d.id=$1 AND d.organization_id=$2 GROUP BY d.id`, [id, org]); if (!rows[0]) return null; await pool.query('UPDATE loading_dispatch_entries SET dispatch_status=$1, dispatch_date=COALESCE($2, dispatch_date) WHERE id=$3 AND organization_id=$4', [status, dispatchDate ?? null, id, org]); const updated = await pool.query(`${select} WHERE d.id=$1 AND d.organization_id=$2 GROUP BY d.id`, [id, org]); return updated.rows[0] ?? null; }