-- Stored Procedure: Get Unpaid Invoices from Supplier Ledger
-- Purpose: Fetch unpaid invoices for allocation in Payment modal
-- Parameters: 
--   p_supplier_id (INT, optional) - Filter by supplier
--   p_business_unit_id (UUID, optional) - Filter by business unit
--   p_branch_id (UUID, optional) - Filter by branch
--   p_payment_date (DATE, optional) - Payment date for due date validation

DROP FUNCTION IF EXISTS public.get_supplier_ledger_invoices(integer, uuid, uuid, date) CASCADE;

CREATE OR REPLACE FUNCTION public.get_supplier_ledger_invoices(
	p_supplier_id integer DEFAULT NULL::integer,
	p_business_unit_id uuid DEFAULT NULL::uuid,
	p_branch_id uuid DEFAULT NULL::uuid,
	p_payment_date date DEFAULT NULL::date)
    RETURNS TABLE(id integer, supplier_id integer, supplier_name character varying, document_id integer, invoice_no character varying, invoice_date date, due_date date, invoice_amount numeric, balance_amount numeric, currency character varying, invoice_status character varying, business_unit_id uuid, branch_id uuid, posting_date date) 
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
    ROWS 1000
AS $BODY$
BEGIN
  RETURN QUERY
  SELECT 
    sl.id::INT,
    sl.supplier_id,
    COALESCE(s.name, 'Unknown')::VARCHAR,
    sl.document_id,
    COALESCE(pi.invoice_number, sl.document_type)::VARCHAR,
    pi.invoice_date::DATE,
    pi.due_date::DATE,
    sl.amount::NUMERIC,
    sl.balance_amount::NUMERIC,
    sl.currency::VARCHAR,
    pi.status::VARCHAR,
    pi.business_unit_id,
    pi.branch_id,
    sl.posting_date::DATE
  FROM supplier_ledger sl
  LEFT JOIN supplier s ON sl.supplier_id = s.id
  INNER JOIN purchase_invoice pi ON sl.document_id = pi.id AND LOWER(TRIM(sl.document_type)) IN ('purchase invoice', 'purchase')
  WHERE sl.balance_amount > 0
    AND (p_supplier_id IS NULL OR sl.supplier_id = p_supplier_id)
    AND (p_business_unit_id IS NULL OR pi.business_unit_id = p_business_unit_id)
    AND (p_branch_id IS NULL OR pi.branch_id = p_branch_id)
    AND pi.status = 'Posted'
    AND (p_payment_date IS NULL OR pi.due_date <= p_payment_date)
  ORDER BY sl.posting_date ASC;
END;
$BODY$;

ALTER FUNCTION public.get_supplier_ledger_invoices(integer, uuid, uuid, date)
    OWNER TO myuser;

-- Test the function
-- SELECT * FROM get_supplier_ledger_invoices(NULL, NULL);         -- All invoices
-- SELECT * FROM get_supplier_ledger_invoices(5, NULL);            -- Only supplier 5
-- SELECT * FROM get_supplier_ledger_invoices(NULL, 'uuid-here');  -- Only BU invoices
-- SELECT * FROM get_supplier_ledger_invoices(5, 'uuid-here');     -- Supplier 5 in specific BU
