-------------------------------------------------------------------------------
-- Function: Get Stock Ledger Report (FIXED - Simple RETURN QUERY)
-- Purpose: Returns transaction-level stock movements with running opening/closing balances
-- Parameters:
--   p_business_unit_id  - Optional filter by business unit (NULL = all)
--   p_warehouse_id      - Optional filter by warehouse (NULL = all)
-- Returns: TABLE of stock ledger rows
-------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION sp_get_stock_ledger_report(
  p_business_unit_id UUID DEFAULT NULL,
  p_warehouse_id     UUID DEFAULT NULL
)
RETURNS TABLE (
  id                  TEXT,
  date                TEXT,
  invoice_no          TEXT,
  transaction_type    TEXT,
  item_code           TEXT,
  item_name           TEXT,
  item_description    TEXT,
  opening_qty         NUMERIC,
  in_qty              NUMERIC,
  out_qty             NUMERIC,
  closing_qty         NUMERIC,
  actual_unit_cost    NUMERIC,
  actual_total_value  NUMERIC,
  average_unit_cost   NUMERIC,
  average_total_value NUMERIC,
  batch_serial_number TEXT,
  expiry_date         TEXT,
  warehouse_name      TEXT,
  remarks             TEXT
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  WITH movement_aggregated AS (
    -- Aggregate movements: one row per movement (eliminates batch/serial duplication)
    SELECT
      sm.movement_id,
      sm.product_id,
      sm.warehouse_id,
      sm.quantity                         AS movement_qty,
      sm.created_date,
      sm.inventory_type_id,
      sm.reference_id,
      sm.document_id,
      -- Signed quantity: positive for IN, negative for OUT
      CASE
        WHEN sm.inventory_type_id IN (8, 29, 103, 11)  THEN  sm.quantity
        WHEN sm.inventory_type_id = 106                THEN -sm.quantity
        WHEN sm.inventory_type_id IN (30, 31, 6, 10)   THEN -sm.quantity
        WHEN sm.inventory_type_id = 9 THEN
          CASE
            WHEN COALESCE(ia.type, 'Addition') = 'Addition' THEN  sm.quantity
            ELSE                                                   -sm.quantity
          END
        ELSE 0
      END                                 AS signed_qty,
      COALESCE(ia.type, 'Addition')       AS adjustment_type
    FROM stock_movement sm
    LEFT JOIN stock_movement_summary_map smsm ON sm.movement_id = smsm.movement_id
    LEFT JOIN stock_summary              ss   ON smsm.summary_id = ss.summary_id
    LEFT JOIN inventory_adjustments      ia   ON sm.document_id = ia.id::text
                                              AND sm.inventory_type_id = 9
    WHERE
      (p_warehouse_id     IS NULL OR sm.warehouse_id = p_warehouse_id)
      AND (p_business_unit_id IS NULL OR EXISTS (
            SELECT 1 FROM warehouses w2
            WHERE w2.id = sm.warehouse_id
              AND w2.business_unit_id = p_business_unit_id
          ))
    GROUP BY
      sm.movement_id, sm.product_id, sm.warehouse_id, sm.quantity,
      sm.created_date, sm.inventory_type_id, sm.reference_id, sm.document_id,
      ia.type
  ),
  with_running_balance AS (
    SELECT
      ma.*,
      -- Opening balance = sum of all signed movements before this one
      COALESCE(SUM(ma.signed_qty) OVER (
        PARTITION BY ma.product_id, ma.warehouse_id
        ORDER BY ma.created_date, ma.movement_id
        ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
      ), 0)::NUMERIC AS opening_qty,
      -- IN qty
      CASE
        WHEN ma.inventory_type_id IN (8, 29, 103, 11) THEN ma.movement_qty
        ELSE 0
      END::NUMERIC AS in_qty,
      -- OUT qty
      CASE
        WHEN ma.inventory_type_id IN (30, 31, 6, 10, 106) THEN ma.movement_qty
        ELSE 0
      END::NUMERIC AS out_qty
    FROM movement_aggregated ma
  ),
  ledger_with_batch_serial AS (
    -- Get batch/serial info aggregated per movement
    SELECT
      sm.movement_id,
      STRING_AGG(DISTINCT COALESCE(ib.batch_number, isl.serial_number), ', '
                 ORDER BY COALESCE(ib.batch_number, isl.serial_number)) AS batch_serial_number,
      MIN(ib.expiry_date) AS expiry_date
    FROM stock_movement sm
    LEFT JOIN stock_movement_summary_map smsm ON sm.movement_id = smsm.movement_id
    LEFT JOIN stock_summary ss ON smsm.summary_id = ss.summary_id
    LEFT JOIN item_batches ib ON ss.item_batch_id = ib.item_batch_id
    LEFT JOIN item_serials isl ON ss.item_serial_id = isl.item_serial_id
    WHERE
      (p_warehouse_id     IS NULL OR sm.warehouse_id = p_warehouse_id)
      AND (p_business_unit_id IS NULL OR EXISTS (
            SELECT 1 FROM warehouses w2
            WHERE w2.id = sm.warehouse_id
              AND w2.business_unit_id = p_business_unit_id
          ))
    GROUP BY sm.movement_id
  )
  SELECT
    wrb.movement_id::TEXT,
    TO_CHAR(wrb.created_date, 'YYYY-MM-DD'),
    COALESCE(ia.adjustment_no, so.transaction_code, dn.gdn_no, gr.grn_number,
             st.transfer_no, pra.acknowledgement_number,
             wrb.reference_id, wrb.document_id, ''),
    COALESCE(it.inventory_type, 'Stock Movement'),
    COALESCE(p.sku,         'N/A'),
    COALESCE(p.name_en,     'N/A'),
    COALESCE(p.description, ''),
    wrb.opening_qty,
    CASE
      WHEN wrb.inventory_type_id = 9  AND COALESCE(ia.type, 'Addition') = 'Addition' THEN wrb.movement_qty
      WHEN wrb.inventory_type_id = 9  AND ia.type = 'Subtraction'                    THEN 0
      WHEN wrb.inventory_type_id = 10                                                 THEN 0
      WHEN wrb.inventory_type_id = 11                                                 THEN wrb.movement_qty
      WHEN wrb.inventory_type_id = 106                                                THEN 0
      ELSE wrb.in_qty
    END::NUMERIC,
    CASE
      WHEN wrb.inventory_type_id = 9  AND ia.type = 'Subtraction' THEN wrb.movement_qty
      WHEN wrb.inventory_type_id = 9                               THEN 0
      WHEN wrb.inventory_type_id = 10                              THEN wrb.movement_qty
      WHEN wrb.inventory_type_id = 11                              THEN 0
      WHEN wrb.inventory_type_id = 106                             THEN wrb.movement_qty
      ELSE wrb.out_qty
    END::NUMERIC,
    (wrb.opening_qty +
      CASE
        WHEN wrb.inventory_type_id = 9  AND COALESCE(ia.type, 'Addition') = 'Addition' THEN wrb.movement_qty
        WHEN wrb.inventory_type_id = 9  AND ia.type = 'Subtraction'                    THEN 0
        WHEN wrb.inventory_type_id = 10                                                 THEN 0
        WHEN wrb.inventory_type_id = 11                                                 THEN wrb.movement_qty
        WHEN wrb.inventory_type_id = 106                                                THEN 0
        ELSE wrb.in_qty
      END -
      CASE
        WHEN wrb.inventory_type_id = 9  AND ia.type = 'Subtraction' THEN wrb.movement_qty
        WHEN wrb.inventory_type_id = 9                               THEN 0
        WHEN wrb.inventory_type_id = 10                              THEN wrb.movement_qty
        WHEN wrb.inventory_type_id = 11                              THEN 0
        WHEN wrb.inventory_type_id = 106                             THEN wrb.movement_qty
        ELSE wrb.out_qty
      END
    )::NUMERIC,
    CASE
      WHEN wrb.inventory_type_id = 8  THEN COALESCE(soi.cost_per_unit, p.cost_price, 0)
      WHEN wrb.inventory_type_id = 9  THEN COALESCE(iai.unit_cost,     p.cost_price, 0)
      WHEN wrb.inventory_type_id = 29 THEN COALESCE(poi.unit_price,    p.cost_price, 0)
      ELSE                                 COALESCE(p.cost_price, 0)
    END::NUMERIC,
    ((CASE
        WHEN wrb.inventory_type_id IN (9, 10, 11, 106) THEN wrb.movement_qty
        WHEN wrb.in_qty > 0                             THEN wrb.in_qty
        ELSE wrb.out_qty
      END) *
      CASE
        WHEN wrb.inventory_type_id = 8  THEN COALESCE(soi.cost_per_unit, p.cost_price, 0)
        WHEN wrb.inventory_type_id = 9  THEN COALESCE(iai.unit_cost,     p.cost_price, 0)
        WHEN wrb.inventory_type_id = 29 THEN COALESCE(poi.unit_price,    p.cost_price, 0)
        ELSE                                 COALESCE(p.cost_price, 0)
      END
    )::NUMERIC,
    COALESCE(p.cost_price, 0)::NUMERIC,
    ((wrb.opening_qty + wrb.in_qty - wrb.out_qty) * COALESCE(p.cost_price, 0))::NUMERIC,
    COALESCE(lbs.batch_serial_number, ''),
    COALESCE(lbs.expiry_date::TEXT, ''),
    COALESCE(w.name, 'N/A'),
    COALESCE(je.reference_no, '')

  FROM with_running_balance wrb
  LEFT JOIN ledger_with_batch_serial lbs ON wrb.movement_id = lbs.movement_id
  LEFT JOIN inventory_types         it   ON wrb.inventory_type_id = it.inventory_type_id
  LEFT JOIN products                p    ON wrb.product_id         = p.id
  LEFT JOIN warehouses              w    ON wrb.warehouse_id        = w.id
  -- Stock adjustments
  LEFT JOIN inventory_adjustments   ia   ON wrb.document_id = ia.id::text AND wrb.inventory_type_id = 9
  LEFT JOIN inventory_adjustment_items iai ON ia.id = iai.adjustment_id AND p.id = iai.product_id
  -- Stock openings
  LEFT JOIN stock_openings          so   ON wrb.document_id = so.id::text AND wrb.inventory_type_id = 8
  LEFT JOIN stock_opening_items     soi  ON so.id = soi.stock_opening_id  AND p.id = soi.product_id
  -- Delivery notes
  LEFT JOIN delivery_notes          dn   ON wrb.document_id = dn.id::text AND wrb.inventory_type_id = 30
  -- GRN
  LEFT JOIN goods_receipt           gr   ON wrb.document_id = gr.id::text AND wrb.inventory_type_id = 29
  LEFT JOIN goods_receipt_item      gri  ON gr.grn_id = gri.grn_id        AND p.id = gri.product_id
  LEFT JOIN purchase_order_item     poi  ON gri.po_item_id = poi.id
  -- Stock transfers
  LEFT JOIN stock_transfers         st   ON wrb.document_id = st.id::text AND wrb.inventory_type_id IN (10, 11)
  -- Purchase return acknowledgements
  LEFT JOIN purchase_return_acknowledgements pra ON wrb.document_id = pra.id::text AND wrb.inventory_type_id = 106
  -- Journal entry remarks
  LEFT JOIN journal_entries         je   ON LOWER(wrb.document_id) = LOWER(je.voucher_no)

  ORDER BY wrb.created_date DESC, wrb.movement_id DESC;
END;
$$;
