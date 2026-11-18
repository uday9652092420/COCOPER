-- =============================================================================
-- Add fiscal_year_id to purchase_order + list/create stored procedures
-- Pattern: Same as add_fiscal_year_to_rfq.sql / add_fiscal_year_to_numberings_and_pr.sql
-- =============================================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'purchase_order' AND column_name = 'fiscal_year_id'
    ) THEN
        ALTER TABLE public.purchase_order
            ADD COLUMN fiscal_year_id UUID NULL REFERENCES fiscal_years(id) ON DELETE SET NULL;
    END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_purchase_order_fiscal_year_id ON public.purchase_order(fiscal_year_id);

-- ── sp_list_purchase_orders (add p_fiscal_year_id) ───────────────────────────
DROP FUNCTION IF EXISTS public.sp_list_purchase_orders(uuid, uuid, text, integer, integer);
DROP FUNCTION IF EXISTS public.sp_list_purchase_orders(uuid, uuid, text, int, int);

CREATE OR REPLACE FUNCTION public.sp_list_purchase_orders(
  p_org_id uuid,
  p_business_unit_id uuid,
  p_status text DEFAULT NULL::text,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0,
  p_fiscal_year_id uuid DEFAULT NULL::uuid)
RETURNS TABLE(
  id integer,
  po_number text,
  rfq_id integer,
  pr_id integer,
  supplier_id integer,
  supplier_name text,
  warehouse_id uuid,
  warehouse_name text,
  date date,
  delivery_date date,
  shipping_method text,
  status text,
  sub_total numeric,
  discount_amount numeric,
  after_discount_total numeric,
  tax_total numeric,
  grand_total numeric,
  terms_and_conditions text,
  notes text,
  created_at timestamp with time zone,
  org_id uuid,
  business_unit_id uuid,
  fiscal_year_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $BODY$
BEGIN
  RETURN QUERY
  SELECT
    po.id,
    po.po_number,
    po.rfq_id,
    po.pr_id,
    po.supplier_id,
    s.name::TEXT AS supplier_name,
    po.warehouse_id,
    w.name::TEXT AS warehouse_name,
    po.date,
    po.delivery_date,
    po.shipping_method,
    po.status,
    po.sub_total,
    po.discount_amount,
    po.after_discount_total,
    po.tax_total,
    po.grand_total,
    po.terms_and_conditions,
    po.notes,
    po.created_at,
    po.org_id,
    po.business_unit_id,
    po.fiscal_year_id
  FROM purchase_order po
  LEFT JOIN supplier s ON po.supplier_id = s.id
  LEFT JOIN warehouses w ON po.warehouse_id = w.id
  WHERE po.org_id = p_org_id
    AND po.business_unit_id = p_business_unit_id
    AND (p_status IS NULL OR po.status = p_status)
    AND (p_fiscal_year_id IS NULL OR po.fiscal_year_id = p_fiscal_year_id)
  ORDER BY po.created_at DESC
  LIMIT p_limit
  OFFSET p_offset;
END;
$BODY$;

-- ── sp_create_purchase_order (add p_fiscal_year_id) ───────────────────────────
DROP FUNCTION IF EXISTS public.sp_create_purchase_order(text, uuid, date, numeric, uuid, uuid, integer, integer, integer, date, text, text, numeric, numeric, numeric, numeric, text, text);
DROP FUNCTION IF EXISTS public.sp_create_purchase_order(text, uuid, date, numeric, uuid, uuid, int, int, int, date, text, text, numeric, numeric, numeric, numeric, text, text);

CREATE OR REPLACE FUNCTION public.sp_create_purchase_order(
  p_po_number text,
  p_warehouse_id uuid,
  p_date date,
  p_sub_total numeric,
  p_org_id uuid,
  p_business_unit_id uuid,
  p_rfq_id integer DEFAULT NULL,
  p_pr_id integer DEFAULT NULL,
  p_supplier_id integer DEFAULT NULL,
  p_delivery_date date DEFAULT NULL,
  p_shipping_method text DEFAULT 'Sea Freight',
  p_status text DEFAULT 'Open',
  p_discount_amount numeric DEFAULT 0,
  p_after_discount_total numeric DEFAULT 0,
  p_tax_total numeric DEFAULT 0,
  p_grand_total numeric DEFAULT 0,
  p_terms_and_conditions text DEFAULT NULL,
  p_notes text DEFAULT NULL,
  p_fiscal_year_id uuid DEFAULT NULL)
RETURNS TABLE(
  id integer,
  po_number text,
  org_id uuid,
  business_unit_id uuid,
  fiscal_year_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $BODY$
DECLARE
  v_po_id integer;
BEGIN
  INSERT INTO purchase_order(
    po_number, rfq_id, pr_id, supplier_id, warehouse_id,
    date, delivery_date, shipping_method, status,
    sub_total, discount_amount, after_discount_total, tax_total, grand_total,
    terms_and_conditions, notes,
    org_id, business_unit_id, fiscal_year_id,
    created_at
  ) VALUES (
    p_po_number, p_rfq_id, p_pr_id, p_supplier_id, p_warehouse_id,
    p_date, p_delivery_date, COALESCE(p_shipping_method, 'Sea Freight'), COALESCE(p_status, 'Open'),
    COALESCE(p_sub_total, 0), COALESCE(p_discount_amount, 0), COALESCE(p_after_discount_total, 0), COALESCE(p_tax_total, 0), COALESCE(p_grand_total, 0),
    p_terms_and_conditions, p_notes,
    p_org_id, p_business_unit_id, p_fiscal_year_id,
    CURRENT_TIMESTAMP
  )
  RETURNING purchase_order.id INTO v_po_id;

  RETURN QUERY
  SELECT
    purchase_order.id,
    purchase_order.po_number,
    purchase_order.org_id,
    purchase_order.business_unit_id,
    purchase_order.fiscal_year_id
  FROM purchase_order
  WHERE purchase_order.id = v_po_id;
END;
$BODY$;
