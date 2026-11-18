
-- This migration only adds the fiscal_year_id column and updates the
-- delivery note "save" (create) and "get" procedures to accept/return it.

BEGIN;

-- Add nullable fiscal_year_id column to delivery_notes
ALTER TABLE IF EXISTS delivery_notes
  ADD COLUMN IF NOT EXISTS fiscal_year_id UUID NULL;

CREATE INDEX IF NOT EXISTS idx_delivery_notes_fiscal_year_id
  ON delivery_notes(fiscal_year_id);

-- ---------------------------------------------------------------------------
-- Update: sp_create_delivery_note (save) - use provided implementation
-- ---------------------------------------------------------------------------
-- FUNCTION: public.sp_create_delivery_note(character varying, uuid, uuid, character varying, character varying, character varying, text, character varying, character varying, text, date, character varying)

DROP FUNCTION IF EXISTS public.sp_create_delivery_note(character varying, uuid, uuid, character varying, character varying, character varying, text, character varying, character varying, text, date, character varying, uuid) CASCADE;

CREATE OR REPLACE FUNCTION public.sp_create_delivery_note(
  p_sales_order_no character varying,
  p_sales_order_id uuid,
  p_customer_id uuid,
  p_customer_name character varying,
  p_vat character varying,
  p_currency character varying,
  p_delivery_address text,
  p_status character varying,
  p_created_by character varying,
  p_notes text DEFAULT NULL::text,
  p_delivery_date date DEFAULT NULL::date,
  p_gdn_no character varying DEFAULT NULL::character varying,
  p_fiscal_year_id uuid DEFAULT NULL::uuid)
  RETURNS TABLE(id uuid, gdn_no character varying, date date, delivery_date date, sales_order_no character varying, sales_order_id uuid, customer_id uuid, customer_name character varying, vat character varying, currency character varying, delivery_address text, delivered_by character varying, received_by character varying, status character varying, created_by character varying, fiscal_year_id uuid, subtotal numeric, tax_total numeric, total_amount numeric, notes text, created_at timestamp with time zone, updated_at timestamp with time zone) 
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
    ROWS 1000

AS $BODY$
DECLARE
  v_gdn_no VARCHAR;
BEGIN
  v_gdn_no := NULLIF(TRIM(p_gdn_no), '');

  IF v_gdn_no IS NULL THEN
    RAISE EXCEPTION 'gdn_no is required (use document sequencing, e.g. DN-01)';
  END IF;

  RETURN QUERY
  INSERT INTO delivery_notes (
    gdn_no,
    sales_order_no,
    sales_order_id,
    customer_id,
    customer_name,
    vat,
    currency,
    delivery_address,
    status,
    created_by,
    notes,
    date,
    delivery_date,
    fiscal_year_id
  )
  VALUES (
    v_gdn_no,
    p_sales_order_no,
    p_sales_order_id,
    p_customer_id,
    p_customer_name,
    p_vat,
    COALESCE(p_currency, 'AED'),
    p_delivery_address,
    COALESCE(p_status, 'Draft'),
    p_created_by,
    p_notes,
    COALESCE(p_delivery_date, CURRENT_DATE),
    COALESCE(p_delivery_date, CURRENT_DATE),
    p_fiscal_year_id
  )
  RETURNING
    delivery_notes.id,
    delivery_notes.gdn_no,
    delivery_notes.date,
    delivery_notes.delivery_date,
    delivery_notes.sales_order_no,
    delivery_notes.sales_order_id,
    delivery_notes.customer_id,
    delivery_notes.customer_name,
    delivery_notes.vat,
    delivery_notes.currency,
    delivery_notes.delivery_address,
    delivery_notes.delivered_by,
    delivery_notes.received_by,
    delivery_notes.status,
    delivery_notes.created_by,
    delivery_notes.fiscal_year_id,
    delivery_notes.subtotal,
    delivery_notes.tax_total,
    delivery_notes.total_amount,
    delivery_notes.notes,
    delivery_notes.created_at,
    delivery_notes.updated_at;
END;
$BODY$;

ALTER FUNCTION public.sp_create_delivery_note(character varying, uuid, uuid, character varying, character varying, character varying, text, character varying, character varying, text, date, character varying, uuid)
  OWNER TO myuser;

DROP FUNCTION IF EXISTS public.sp_get_delivery_note(uuid) CASCADE;

CREATE OR REPLACE FUNCTION public.sp_get_delivery_note(
  p_gdn_id UUID
)
RETURNS TABLE (
  id UUID,
  gdn_no VARCHAR,
  date DATE,
  delivery_date DATE,
  sales_order_no VARCHAR,
  sales_order_id UUID,
  customer_id UUID,
  customer_name VARCHAR,
  vat VARCHAR,
  currency VARCHAR,
  delivery_address TEXT,
  delivered_by VARCHAR,
  received_by VARCHAR,
  status VARCHAR,
  created_by VARCHAR,
  fiscal_year_id UUID,
  subtotal NUMERIC,
  tax_total NUMERIC,
  total_amount NUMERIC,
  notes TEXT,
  is_update_stock BOOLEAN,
  created_at TIMESTAMP WITH TIME ZONE,
  updated_at TIMESTAMP WITH TIME ZONE
)
AS $$
BEGIN
  RETURN QUERY
  SELECT DISTINCT
    dn.id,
    dn.gdn_no,
    dn.date,
    dn.delivery_date,
    dn.sales_order_no,
    dn.sales_order_id,
    dn.customer_id,
    dn.customer_name,
    dn.vat,
    dn.currency,
    dn.delivery_address,
    dn.delivered_by,
    dn.received_by,
    dn.status,
    dn.created_by,
    dn.fiscal_year_id,
    dn.subtotal,
    dn.tax_total,
    dn.total_amount,
    dn.notes,
    dn.is_update_stock,
    dn.created_at,
    dn.updated_at
  FROM delivery_notes dn
  WHERE dn.id = p_gdn_id;
END;
$$ LANGUAGE plpgsql;

ALTER FUNCTION public.sp_get_delivery_note(uuid)
    OWNER TO myuser;

COMMIT;
