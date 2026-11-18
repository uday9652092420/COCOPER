-- =============================================================================
-- Add fiscal_year_id to goods_receipt + list/create stored procedures
-- Pattern: Same as add_fiscal_year_to_purchase_order.sql / purchase_requisition
-- =============================================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'goods_receipt' AND column_name = 'fiscal_year_id'
    ) THEN
        ALTER TABLE public.goods_receipt
            ADD COLUMN fiscal_year_id UUID NULL REFERENCES fiscal_years(id) ON DELETE SET NULL;
    END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_goods_receipt_fiscal_year_id ON public.goods_receipt(fiscal_year_id);

-- ── sp_list_grn (add p_fiscal_year_id) ───────────────────────────────────────
DROP FUNCTION IF EXISTS public.sp_list_grn(integer, uuid);
DROP FUNCTION IF EXISTS public.sp_list_grn(int, uuid);

CREATE OR REPLACE FUNCTION public.sp_list_grn(
  p_limit integer DEFAULT 50,
  p_business_unit_id uuid DEFAULT NULL,
  p_fiscal_year_id uuid DEFAULT NULL)
RETURNS TABLE(
  id integer,
  grn_number text,
  business_unit_id uuid,
  po_id integer,
  po_number text,
  supplier_id integer,
  supplier_name text,
  received_date date,
  warehouse_id uuid,
  warehouse_name text,
  received_by text,
  status text,
  created_at timestamp with time zone,
  total_items integer,
  total_quantity numeric
)
LANGUAGE plpgsql
AS $BODY$
BEGIN
  RETURN QUERY
  SELECT
    gr.id,
    gr.grn_number,
    gr.business_unit_id,
    gr.po_id,
    po.po_number,
    gr.supplier_id,
    s.name AS supplier_name,
    gr.received_date,
    gr.warehouse_id,
    w.name::TEXT AS warehouse_name,
    gr.received_by,
    gr.status,
    gr.created_at,
    COUNT(gri.id)::INT AS total_items,
    COALESCE(SUM(gri.quantity), 0) AS total_quantity
  FROM goods_receipt gr
  LEFT JOIN purchase_order po ON gr.po_id = po.id
  LEFT JOIN supplier s ON gr.supplier_id = s.id
  LEFT JOIN warehouses w ON gr.warehouse_id = w.id
  LEFT JOIN goods_receipt_item gri ON gr.id = gri.grn_id
  WHERE (p_business_unit_id IS NULL OR gr.business_unit_id = p_business_unit_id)
    AND (p_fiscal_year_id IS NULL OR gr.fiscal_year_id = p_fiscal_year_id)
  GROUP BY gr.id, gr.grn_number, gr.business_unit_id, gr.po_id, po.po_number, gr.supplier_id, s.name,
           gr.received_date, gr.warehouse_id, w.name, gr.received_by,
           gr.status, gr.created_at
  ORDER BY gr.created_at DESC
  LIMIT p_limit;
END;
$BODY$;

-- Note: sp_create_grn with p_fiscal_year_id is defined in backend/database/grn-procedures.sql
-- Run that file if create still needs the fiscal_year_id parameter on sp_create_grn.
