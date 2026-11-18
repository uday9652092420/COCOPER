-- Migration: Add fiscal_year_id to sales_invoices and update related functions

-- 1) Add column to sales_invoices
ALTER TABLE IF EXISTS sales_invoices
ADD COLUMN IF NOT EXISTS fiscal_year_id UUID NULL;

-- Add FK to fiscal_years for referential integrity (match purchase_order pattern)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.constraint_column_usage ccu
    WHERE ccu.table_name = 'sales_invoices' AND ccu.column_name = 'fiscal_year_id'
  ) THEN
    BEGIN
      ALTER TABLE sales_invoices
      ADD CONSTRAINT fk_sales_invoices_fiscal_year FOREIGN KEY (fiscal_year_id) REFERENCES fiscal_years(id) ON DELETE SET NULL;
    EXCEPTION WHEN duplicate_object THEN NULL; END;
  END IF;
END;
$$;

COMMENT ON COLUMN sales_invoices.fiscal_year_id IS 'Fiscal year reference for scope/filters';

CREATE INDEX IF NOT EXISTS idx_sales_invoices_fiscal_year_id ON sales_invoices (fiscal_year_id);

-- 2) Update fn_create_sales_invoice to accept fiscal year and store it
-- DROP existing variant if any
DROP FUNCTION IF EXISTS public.fn_create_sales_invoice(uuid, character varying, uuid, uuid, uuid, character varying, character varying, character varying, character varying, uuid, character varying, numeric, numeric, text, uuid, date, date, character varying, boolean, character varying, character varying, character varying, character varying, character varying, character varying) CASCADE;

CREATE OR REPLACE FUNCTION public.fn_create_sales_invoice(
    p_customer_id uuid,
    p_customer_name character varying,
    p_business_unit_id uuid,
    p_branch_id uuid,
    p_delivery_note_id uuid,
    p_invoice_no character varying DEFAULT NULL::character varying,
    p_customer_vat_no character varying DEFAULT NULL::character varying,
    p_business_unit_name character varying DEFAULT NULL::character varying,
    p_branch_name character varying DEFAULT NULL::character varying,
    p_organization_id uuid DEFAULT NULL::uuid,
    p_currency character varying DEFAULT 'AED'::character varying,
    p_discount_percentage numeric DEFAULT 0,
    p_discount_amount numeric DEFAULT 0,
    p_notes text DEFAULT NULL::text,
    p_created_by uuid DEFAULT NULL::uuid,
    p_date date DEFAULT NULL::date,
    p_due_date date DEFAULT NULL::date,
    p_status character varying DEFAULT 'Draft'::character varying,
    p_is_direct_sales boolean DEFAULT NULL::boolean,
    p_invoice_type character varying DEFAULT 'BToB'::character varying,
    p_bank_name character varying DEFAULT NULL::character varying,
    p_swift_code character varying DEFAULT NULL::character varying,
    p_account_number character varying DEFAULT NULL::character varying,
    p_iban_number character varying DEFAULT NULL::character varying,
    p_bank_attention character varying DEFAULT NULL::character varying,
    p_fiscal_year_id uuid DEFAULT NULL::uuid
)
    RETURNS TABLE(invoice_id uuid, invoice_no character varying, delivery_note_id uuid, delivery_note_no character varying, date date, due_date date, customer_id uuid, customer_name character varying, customer_vat_no character varying, business_unit_id uuid, business_unit_name character varying, branch_id uuid, branch_name character varying, organization_id uuid, currency character varying, status character varying, invoice_type character varying, subtotal numeric, discount_percentage numeric, discount_amount numeric, tax_total numeric, total_amount numeric, created_at timestamp with time zone, fiscal_year_id uuid) 
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
    ROWS 1000

AS $BODY$
DECLARE
  v_id UUID;
  v_invoice_no VARCHAR(64);
  v_delivery_note_no VARCHAR(64);
BEGIN
  -- Generate invoice number if not provided
  v_invoice_no := COALESCE(p_invoice_no, fn_generate_invoice_no());
  
  -- Get delivery note number from delivery_note_id
  SELECT gdn_no INTO v_delivery_note_no
  FROM delivery_notes
  WHERE id = p_delivery_note_id;
  
  -- Insert invoice header
  INSERT INTO sales_invoices (
    invoice_no, delivery_note_id, delivery_note_no, date, due_date,
    customer_id, customer_name, customer_vat_no,
    business_unit_id, business_unit_name, branch_id, branch_name,
    organization_id, currency, status, discount_percentage, discount_amount,
    notes, created_by, created_at, is_direct_sales, invoice_type, approved_at, approved_by,
    bank_name, swift_code, account_number, iban_number, bank_attention, fiscal_year_id
  ) VALUES (
    v_invoice_no, p_delivery_note_id, v_delivery_note_no, COALESCE(p_date, CURRENT_DATE), p_due_date,
    p_customer_id, p_customer_name, p_customer_vat_no,
    p_business_unit_id, p_business_unit_name, p_branch_id, p_branch_name,
    p_organization_id, p_currency, p_status, p_discount_percentage, p_discount_amount,
    p_notes, p_created_by, CURRENT_TIMESTAMP, p_is_direct_sales, COALESCE(p_invoice_type, 'BToB'),
    CASE WHEN COALESCE(p_status, 'Draft') = 'Approved' THEN CURRENT_TIMESTAMP ELSE NULL END,
    CASE WHEN COALESCE(p_status, 'Draft') = 'Approved' THEN p_created_by ELSE NULL END,
    p_bank_name, p_swift_code, p_account_number, p_iban_number, p_bank_attention, p_fiscal_year_id
  )
  RETURNING sales_invoices.id INTO v_id;
  
  -- Return the created invoice
  RETURN QUERY
  SELECT
    sales_invoices.id AS invoice_id,
    sales_invoices.invoice_no,
    sales_invoices.delivery_note_id,
    sales_invoices.delivery_note_no,
    sales_invoices.date,
    sales_invoices.due_date,
    sales_invoices.customer_id,
    sales_invoices.customer_name,
    sales_invoices.customer_vat_no,
    sales_invoices.business_unit_id,
    sales_invoices.business_unit_name,
    sales_invoices.branch_id,
    sales_invoices.branch_name,
    sales_invoices.organization_id,
    sales_invoices.currency,
    sales_invoices.status,
	sales_invoices.invoice_type,
    sales_invoices.subtotal,
    sales_invoices.discount_percentage,
    sales_invoices.discount_amount,
    sales_invoices.tax_total,
    sales_invoices.total_amount,
    sales_invoices.created_at,
    sales_invoices.fiscal_year_id
  FROM sales_invoices
  WHERE sales_invoices.id = v_id;
END;
$BODY$;

ALTER FUNCTION public.fn_create_sales_invoice(uuid, character varying, uuid, uuid, uuid, character varying, character varying, character varying, character varying, uuid, character varying, numeric, numeric, text, uuid, date, date, character varying, boolean, character varying, character varying, character varying, character varying, character varying, character varying, uuid)
    OWNER TO myuser;

-- 3) Update fn_update_invoice_header to set fiscal_year_id when provided
DROP FUNCTION IF EXISTS fn_update_invoice_header(
  UUID, DATE, UUID, UUID, VARCHAR, VARCHAR, UUID, UUID, VARCHAR, NUMERIC, NUMERIC, TEXT, VARCHAR, BOOLEAN, UUID, DATE, VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, UUID
) CASCADE;

CREATE OR REPLACE FUNCTION fn_update_invoice_header(
  p_invoice_id UUID,
  p_date DATE,
  p_delivery_note_id UUID,
  p_customer_id UUID,
  p_customer_name VARCHAR,
  p_customer_vat_no VARCHAR,
  p_business_unit_id UUID,
  p_branch_id UUID,
  p_currency VARCHAR,
  p_discount_percentage NUMERIC,
  p_discount_amount NUMERIC,
  p_notes TEXT,
  p_status VARCHAR,
  p_is_direct_sales BOOLEAN,
  p_created_by UUID,
  p_due_date DATE,
  p_invoice_type VARCHAR,
  p_bank_name VARCHAR,
  p_swift_code VARCHAR,
  p_account_number VARCHAR,
  p_iban_number VARCHAR,
  p_bank_attention VARCHAR,
  p_fiscal_year_id UUID DEFAULT NULL
)
RETURNS TABLE (invoice_id UUID) AS $$
BEGIN
  UPDATE sales_invoices
  SET
    date = COALESCE(p_date, date),
    delivery_note_id = COALESCE(p_delivery_note_id, delivery_note_id),
    customer_id = COALESCE(p_customer_id, customer_id),
    customer_name = COALESCE(p_customer_name, customer_name),
    customer_vat_no = COALESCE(p_customer_vat_no, customer_vat_no),
    business_unit_id = COALESCE(p_business_unit_id, business_unit_id),
    branch_id = COALESCE(p_branch_id, branch_id),
    currency = COALESCE(p_currency, currency),
    discount_percentage = COALESCE(p_discount_percentage, discount_percentage),
    discount_amount = COALESCE(p_discount_amount, discount_amount),
    notes = COALESCE(p_notes, notes),
    status = COALESCE(p_status, status),
    is_direct_sales = COALESCE(p_is_direct_sales, is_direct_sales),
    updated_by = COALESCE(p_created_by, updated_by),
    due_date = COALESCE(p_due_date, due_date),
    invoice_type = COALESCE(p_invoice_type, invoice_type),
    bank_name = COALESCE(p_bank_name, bank_name),
    swift_code = COALESCE(p_swift_code, swift_code),
    account_number = COALESCE(p_account_number, account_number),
    iban_number = COALESCE(p_iban_number, iban_number),
    bank_attention = COALESCE(p_bank_attention, bank_attention),
    fiscal_year_id = COALESCE(p_fiscal_year_id, fiscal_year_id),
    updated_at = CURRENT_TIMESTAMP
  WHERE id = p_invoice_id;

  RETURN QUERY SELECT id FROM sales_invoices WHERE id = p_invoice_id;
END;
$$ LANGUAGE plpgsql;

DROP FUNCTION IF EXISTS fn_get_invoice_with_details(UUID, UUID) CASCADE;

CREATE OR REPLACE FUNCTION fn_get_invoice_with_details(p_invoice_id UUID, p_fiscal_year_id UUID DEFAULT NULL)
    RETURNS TABLE(invoice_id uuid, invoice_no character varying, delivery_note_id uuid, delivery_note_no character varying, date date, due_date date, customer_id uuid, customer_name character varying, customer_vat_no character varying, business_unit_id uuid, business_unit_name character varying, branch_id uuid, branch_name character varying, organization_id uuid, currency character varying, status character varying, invoice_type character varying, zatca_status character varying, notes text, subtotal numeric, discount_percentage numeric, discount_amount numeric, tax_total numeric, total_amount numeric, detail_id uuid, item_code character varying, item_name character varying, description text, uom character varying, warehouse_id uuid, warehouse_name character varying, qty numeric, unit_price numeric, line_discount numeric, line_subtotal numeric, line_gross numeric, tax_percent numeric, tax_amount numeric, line_total numeric, remarks text, product_id uuid, tracking_type smallint) 
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
    ROWS 1000

AS $BODY$
        BEGIN
          RETURN QUERY
          SELECT
            sales_invoices.id,
            sales_invoices.invoice_no,
            sales_invoices.delivery_note_id,
            sales_invoices.delivery_note_no,
            sales_invoices.date,
	    sales_invoices.due_date,
            sales_invoices.customer_id,
            sales_invoices.customer_name,
            sales_invoices.customer_vat_no,
            sales_invoices.business_unit_id,
            sales_invoices.business_unit_name,
            sales_invoices.branch_id,
            sales_invoices.branch_name,
            sales_invoices.organization_id,
            sales_invoices.currency,
            sales_invoices.status,
		sales_invoices.invoice_type,
            sales_invoices.zatca_status,
            sales_invoices.notes,
            sales_invoices.subtotal,
            sales_invoices.discount_percentage,
            sales_invoices.discount_amount,
            sales_invoices.tax_total,
            sales_invoices.total_amount,
            sales_invoice_details.id,
            sales_invoice_details.item_code,
            sales_invoice_details.item_name,
            sales_invoice_details.description,
            sales_invoice_details.uom,
            sales_invoice_details.warehouse_id,
            COALESCE(w.name, '') AS warehouse_name,
            sales_invoice_details.qty,
            sales_invoice_details.unit_price,
            sales_invoice_details.line_discount,
            sales_invoice_details.line_subtotal,
            sales_invoice_details.line_gross,
            sales_invoice_details.tax_percent,
            sales_invoice_details.tax_amount,
            sales_invoice_details.line_total,
            sales_invoice_details.remarks,
            sales_invoice_details.product_id,
            COALESCE(p.tracking_type, 1)::SMALLINT as tracking_type
          FROM sales_invoices
          LEFT JOIN sales_invoice_details ON sales_invoices.id = sales_invoice_details.invoice_id
          LEFT JOIN warehouses w ON sales_invoice_details.warehouse_id = w.id
          LEFT JOIN products p ON sales_invoice_details.product_id = p.id
          WHERE sales_invoices.id = p_invoice_id
            AND (p_fiscal_year_id IS NULL OR sales_invoices.fiscal_year_id = p_fiscal_year_id)
          ORDER BY sales_invoice_details.created_at;
        END;
        
$BODY$;

ALTER FUNCTION public.fn_get_invoice_with_details(uuid, uuid)
    OWNER TO myuser;

-- Done

