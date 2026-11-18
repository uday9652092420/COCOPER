/**
 * File: backend/database/functions/sp_get_stock_ledger_report.sql
 * Purpose: PostgreSQL function for Stock Ledger Report
 * 
 * Moves the entire inline SQL query from stock-ledger.repository.ts into a stored function
 * for better maintainability and performance.
 * 
 * Execution: psql -U postgres -d gulf_erp_pro -f sp_get_stock_ledger_report.sql
 * 
 * Usage: SELECT * FROM sp_get_stock_ledger_report(p_business_unit_id, p_warehouse_id);
 * Example: SELECT * FROM sp_get_stock_ledger_report('31a19959-29a1-4376-8c5c-75fc759d5977', NULL);
 */

-- ============================================================================
-- FUNCTION: sp_get_stock_ledger_report
-- Purpose: Returns stock ledger report data with transaction-level movements,
--          opening/closing calculations, and document references.
-- 
-- Parameters:
--   p_business_unit_id UUID DEFAULT NULL - Filter by business unit (NULL = all)
--   p_warehouse_id UUID DEFAULT NULL     - Filter by warehouse (NULL = all)
-- 
-- Returns: TABLE with all stock ledger report columns
-- ============================================================================

CREATE OR REPLACE FUNCTION sp_get_stock_ledger_report(
    p_business_unit_id UUID DEFAULT NULL,
    p_warehouse_id UUID DEFAULT NULL
)
RETURNS TABLE(
    id TEXT,
    date TEXT,
    invoice_no TEXT,
    transaction_type TEXT,
    item_code TEXT,
    item_name TEXT,
    item_description TEXT,
    opening_qty NUMERIC,
    in_qty NUMERIC,
    out_qty NUMERIC,
    closing_qty NUMERIC,
    actual_unit_cost NUMERIC,
    actual_total_value NUMERIC,
    average_unit_cost NUMERIC,
    average_total_value NUMERIC,
    batch_serial_number TEXT,
    expiry_date TEXT,
    warehouse_name TEXT,
    remarks TEXT
)
LANGUAGE plpgsql
AS $$
BEGIN
    RETURN QUERY
    WITH movement_aggregated AS (
        -- Aggregate movements: sum quantities per movement (one row per movement)
        -- This eliminates batch/serial duplication
        SELECT
            sm.movement_id,
            sm.product_id,
            sm.warehouse_id,
            sm.quantity as movement_qty,
            sm.created_date,
            sm.inventory_type_id,
            sm.reference_id,
            sm.document_id,
            -- Calculate signed quantity: positive for IN, negative for OUT
            -- This ensures opening_qty of current row = closing_qty of previous row
            CASE 
                WHEN sm.inventory_type_id IN (8, 29, 103, 11) THEN sm.quantity
                WHEN sm.inventory_type_id = 106 THEN -sm.quantity
                WHEN sm.inventory_type_id IN (30, 31, 6, 10) THEN -sm.quantity
                WHEN sm.inventory_type_id = 9 THEN
                    -- For stock adjustments, check type: Addition=+qty, Subtraction=-qty
                    CASE
                        WHEN COALESCE(ia.type, 'Addition') = 'Addition' THEN sm.quantity
                        ELSE -sm.quantity
                    END
                ELSE 0
            END as signed_qty,
            COALESCE(ia.type, 'Addition') as adjustment_type,
            MIN(COALESCE(ss.item_batch_id, ss.item_serial_id)) as tracking_id
        FROM stock_movement sm
        LEFT JOIN stock_movement_summary_map smsm ON sm.movement_id = smsm.movement_id
        LEFT JOIN stock_summary ss ON smsm.summary_id = ss.summary_id
        LEFT JOIN inventory_adjustments ia ON sm.document_id = ia.id::text AND sm.inventory_type_id = 9
        GROUP BY sm.movement_id, sm.product_id, sm.warehouse_id, sm.quantity, 
                 sm.created_date, sm.inventory_type_id, sm.reference_id, sm.document_id, ia.type
    ),
    with_running_balance AS (
        -- Calculate opening/closing balances using window functions with signed quantities
        SELECT
            ma.*,
            -- Calculate opening: SUM of all SIGNED movements (considers IN/OUT direction) BEFORE this movement
            -- Now opening_qty of current row = closing_qty of previous row (transactional consistency)
            COALESCE(SUM(ma.signed_qty) OVER (
                PARTITION BY ma.product_id, ma.warehouse_id 
                ORDER BY ma.created_date, ma.movement_id 
                ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
            ), 0)::numeric as opening_qty,
            -- Current movement split into in/out based on inventory_type_id
            -- IN types: 8=Opening, 29=GRN, 103=Sales Return Acknowledgement, 11=External Receivables, 9=Stock Adjustment (Addition)
            -- OUT types: 30=Delivery Note, 31=Purchase Return, 6=Stock Transfer Out, 10=External Transfer, 106=Return Stock Update, 9=Stock Adjustment (Subtraction)
            CASE 
                WHEN ma.inventory_type_id IN (8, 29, 103, 11) THEN ma.movement_qty 
                ELSE 0 
            END::numeric as in_qty,
            CASE 
                WHEN ma.inventory_type_id IN (30, 31, 6, 10, 106) THEN ma.movement_qty 
                ELSE 0 
            END::numeric as out_qty
        FROM movement_aggregated ma
    )
    SELECT
        wrb.movement_id::text AS id,
        TO_CHAR(wrb.created_date, 'YYYY-MM-DD') as date,
        -- Invoice number: Use transaction codes from related documents
        COALESCE(ia.adjustment_no, so.transaction_code, dn.gdn_no, gr.grn_number, st.transfer_no, ack.acknowledgement_number, pra.acknowledgement_number, wrb.reference_id, wrb.document_id, '')::text as invoice_no,
        COALESCE(it.inventory_type, 'Stock Movement')::text as transaction_type,
        COALESCE(p.sku, 'N/A')::text as item_code,
        COALESCE(p.name_en, 'N/A')::text as item_name,
        COALESCE(p.description, '')::text as item_description,
        wrb.opening_qty,
        -- For stock adjustments (inventory_type_id = 9), External transfers (10), and External Receivables (11), determine in_qty/out_qty based on type
        CASE
            WHEN wrb.inventory_type_id = 9 AND COALESCE(ia.type, 'Addition') = 'Addition' THEN wrb.movement_qty
            WHEN wrb.inventory_type_id = 9 AND ia.type = 'Subtraction' THEN 0
            WHEN wrb.inventory_type_id = 10 THEN 0
            WHEN wrb.inventory_type_id = 11 THEN wrb.movement_qty
            WHEN wrb.inventory_type_id = 106 THEN 0
            ELSE wrb.in_qty
        END::numeric as in_qty,
        CASE
            WHEN wrb.inventory_type_id = 9 AND ia.type = 'Subtraction' THEN wrb.movement_qty
            WHEN wrb.inventory_type_id = 9 THEN 0
            WHEN wrb.inventory_type_id = 10 THEN wrb.movement_qty
            WHEN wrb.inventory_type_id = 11 THEN 0
            WHEN wrb.inventory_type_id = 106 THEN wrb.movement_qty
            ELSE wrb.out_qty
        END::numeric as out_qty,
        (wrb.opening_qty + 
            CASE
                WHEN wrb.inventory_type_id = 9 AND COALESCE(ia.type, 'Addition') = 'Addition' THEN wrb.movement_qty
                WHEN wrb.inventory_type_id = 9 AND ia.type = 'Subtraction' THEN 0
                WHEN wrb.inventory_type_id = 10 THEN 0
                WHEN wrb.inventory_type_id = 11 THEN wrb.movement_qty
                WHEN wrb.inventory_type_id = 106 THEN 0
                ELSE wrb.in_qty
            END -
            CASE
                WHEN wrb.inventory_type_id = 9 AND ia.type = 'Subtraction' THEN wrb.movement_qty
                WHEN wrb.inventory_type_id = 9 THEN 0
                WHEN wrb.inventory_type_id = 10 THEN wrb.movement_qty
                WHEN wrb.inventory_type_id = 11 THEN 0
                WHEN wrb.inventory_type_id = 106 THEN wrb.movement_qty
                ELSE wrb.out_qty
            END
        )::numeric as closing_qty,
        -- Actual Unit Cost: Based on transaction type and source documents
        -- Stock Opening: stock_opening_items.cost_per_unit
        -- Delivery Receipt/GRN: goods_receipt_item.unit_cost (fallback: PO unit_price)
        -- Stock Adjustment: inventory_adjustment_items.unit_cost (prefer exact line via reference_id)
        -- Delivery Note & Acknowledgment: products.cost_price
        CASE
            WHEN wrb.inventory_type_id = 8 THEN COALESCE(soi.cost_per_unit, p.cost_price, 0)::numeric
            WHEN wrb.inventory_type_id = 9 THEN COALESCE(iai_ref.unit_cost, iai.unit_cost, p.cost_price, 0)::numeric
            WHEN wrb.inventory_type_id = 29 THEN COALESCE(gri.unit_cost, poi.unit_price, p.cost_price, 0)::numeric
            ELSE COALESCE(p.cost_price, 0)::numeric
        END::numeric as actual_unit_cost,
        -- Actual Total Value: transaction quantity (In or Out) * actual unit cost
        ((
            CASE
                WHEN wrb.inventory_type_id = 9 AND COALESCE(ia.type, 'Addition') = 'Addition' THEN wrb.movement_qty
                WHEN wrb.inventory_type_id = 9 AND ia.type = 'Subtraction' THEN wrb.movement_qty
                WHEN wrb.inventory_type_id = 10 THEN wrb.movement_qty
                WHEN wrb.inventory_type_id = 11 THEN wrb.movement_qty
                WHEN wrb.inventory_type_id = 106 THEN wrb.movement_qty
                WHEN wrb.in_qty > 0 THEN wrb.in_qty
                ELSE wrb.out_qty
            END
        ) *
            CASE
                WHEN wrb.inventory_type_id = 8 THEN COALESCE(soi.cost_per_unit, p.cost_price, 0)::numeric
                WHEN wrb.inventory_type_id = 9 THEN COALESCE(iai_ref.unit_cost, iai.unit_cost, p.cost_price, 0)::numeric
                WHEN wrb.inventory_type_id = 29 THEN COALESCE(gri.unit_cost, poi.unit_price, p.cost_price, 0)::numeric
                ELSE COALESCE(p.cost_price, 0)::numeric
            END
        )::numeric as actual_total_value,
        -- Average Unit Cost: Warehouse-specific average cost from warehouse_items, fallback to product cost
        COALESCE(wi.average_cost, p.cost_price, 0)::numeric as average_unit_cost,
        -- Average Total Value: Closing Qty * warehouse-specific average unit cost
        ((wrb.opening_qty + wrb.in_qty - wrb.out_qty) * COALESCE(wi.average_cost, p.cost_price, 0))::numeric as average_total_value,
        -- Collect ALL batch/serial numbers for this movement
        COALESCE(
            STRING_AGG(DISTINCT COALESCE(ib.batch_number, isl.serial_number), ', ' ORDER BY COALESCE(ib.batch_number, isl.serial_number)),
            ''
        )::text as batch_serial_number,
        -- For expiry dates: use MIN expiry from batches (earliest expiry relevant)
        COALESCE(
            MIN(ib.expiry_date)::text,
            ''
        )::text as expiry_date,
        COALESCE(w.name, 'N/A')::text as warehouse_name,
        COALESCE(je.reference_no, '')::text as remarks
    FROM with_running_balance wrb
    LEFT JOIN inventory_types it ON wrb.inventory_type_id = it.inventory_type_id
    LEFT JOIN products p ON wrb.product_id = p.id
    LEFT JOIN warehouses w ON wrb.warehouse_id = w.id
    -- Join to get ALL batch/serial numbers for this movement (not just one)
    LEFT JOIN stock_movement_summary_map smsm ON wrb.movement_id = smsm.movement_id
    LEFT JOIN stock_summary ss ON smsm.summary_id = ss.summary_id
    LEFT JOIN item_batches ib ON ss.item_batch_id = ib.item_batch_id
    LEFT JOIN item_serials isl ON ss.item_serial_id = isl.item_serial_id
    -- Join to inventory_adjustments for Stock Adjustment transactions (inventory_type_id = 9)
    LEFT JOIN inventory_adjustments ia ON wrb.document_id = ia.id::text AND wrb.inventory_type_id = 9
    -- Join exact adjustment line using reference_id from stock movement (most accurate for unit cost)
    LEFT JOIN inventory_adjustment_items iai_ref ON wrb.reference_id = iai_ref.id::text AND wrb.inventory_type_id = 9
    -- Fallback join by adjustment header + product for older/missing reference mappings
    LEFT JOIN inventory_adjustment_items iai ON ia.id = iai.adjustment_id AND p.id = iai.product_id
    -- Join to stock_openings for Opening transactions (inventory_type_id = 8)
    LEFT JOIN stock_openings so ON wrb.document_id = so.id::text AND wrb.inventory_type_id = 8
    -- Join to stock_opening_items to get cost from stock opening
    LEFT JOIN stock_opening_items soi ON so.id = soi.stock_opening_id AND p.id = soi.product_id
    -- Join to delivery_notes for Delivery Note transactions (inventory_type_id = 30)
    LEFT JOIN delivery_notes dn ON wrb.document_id = dn.id::text AND wrb.inventory_type_id = 30
    -- Join to goods_receipt for GRN transactions (inventory_type_id = 29)
    LEFT JOIN goods_receipt gr ON wrb.document_id = gr.id::text AND wrb.inventory_type_id = 29
    -- Join to goods_receipt_item by goods_receipt.id (gri.grn_id FK references goods_receipt.id)
    LEFT JOIN goods_receipt_item gri ON gr.id = gri.grn_id AND p.id = gri.product_id
    -- Join to purchase_order_item to get unit price from PO for GRN transactions
    LEFT JOIN purchase_order_item poi ON gri.po_item_id = poi.id
    -- Join to stock_transfers for External Transfer transactions (inventory_type_id = 10) and External Receivables (inventory_type_id = 11)
    LEFT JOIN stock_transfers st ON wrb.document_id = st.id::text AND wrb.inventory_type_id IN (10, 11)
    -- Join to purchase_return_acknowledgements for Return Stock Update transactions (inventory_type_id = 106)
    LEFT JOIN purchase_return_acknowledgements pra ON wrb.document_id = pra.id::text AND wrb.inventory_type_id = 106
    -- Join to acknowledgements for Sales Return Acknowledgement transactions (inventory_type_id = 103)
    LEFT JOIN acknowledgements ack ON wrb.document_id = ack.id::text AND wrb.inventory_type_id = 103
    LEFT JOIN journal_entries je ON LOWER(wrb.document_id) = LOWER(je.voucher_no)
    -- Join to warehouse_items to get warehouse-specific average cost
    LEFT JOIN warehouse_items wi ON p.id = wi.product_id AND wrb.warehouse_id = wi.warehouse_id
    WHERE (p_business_unit_id IS NULL OR w.business_unit_id = p_business_unit_id)
      AND (p_warehouse_id IS NULL OR wrb.warehouse_id = p_warehouse_id)
    -- GROUP BY all columns to handle one-to-many join (movement to multiple batches/serials)
    GROUP BY wrb.movement_id, wrb.created_date, wrb.inventory_type_id, wrb.reference_id, wrb.document_id,
             wrb.opening_qty, wrb.in_qty, wrb.out_qty, wrb.movement_qty, wrb.signed_qty, wrb.adjustment_type, 
             wrb.tracking_id, it.inventory_type_id, it.inventory_type,
             p.id, p.sku, p.name_en, p.description, p.cost_price,
             w.id, w.name, wi.average_cost,
             ia.id, ia.adjustment_no, ia.type, iai_ref.id, iai_ref.unit_cost, iai.id, iai.unit_cost,
             so.id, so.transaction_code,
             soi.id, soi.cost_per_unit,
             dn.id, dn.gdn_no, gr.id, gr.grn_number, gri.id, gri.unit_cost,
             poi.id, poi.unit_price,
             st.id, st.transfer_no,
             pra.id, pra.acknowledgement_number,
             ack.id, ack.acknowledgement_number,
             je.id, je.reference_no
    ORDER BY wrb.created_date DESC, wrb.movement_id DESC;
END;
$$;
