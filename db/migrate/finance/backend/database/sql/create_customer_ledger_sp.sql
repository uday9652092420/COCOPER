DROP FUNCTION IF EXISTS public.get_customer_ledger_invoices(uuid, uuid, uuid, date) CASCADE;

CREATE OR REPLACE FUNCTION public.get_customer_ledger_invoices(
	p_customer_id uuid DEFAULT NULL::uuid,
	p_business_unit_id uuid DEFAULT NULL::uuid,
	p_branch_id uuid DEFAULT NULL::uuid,
	p_payment_date date DEFAULT NULL::date)
    RETURNS TABLE(id uuid, customer_id uuid, customer_name character varying, document_id uuid, invoice_no character varying, invoice_date character varying, due_date character varying, invoice_amount numeric, return_amount numeric, balance_amount numeric, currency character varying, invoice_status character varying, business_unit_id uuid, branch_id uuid, posting_date character varying) 
    LANGUAGE 'plpgsql'
    COST 100
    VOLATILE PARALLEL UNSAFE
    ROWS 1000
AS $BODY$
BEGIN
  RETURN QUERY
  SELECT 
    cl.id::UUID,
    cl.customer_id,
    COALESCE(c.name, 'Unknown')::VARCHAR,
    cl.document_id,
    COALESCE(si.invoice_no, cl.document_type)::VARCHAR,
    to_char(COALESCE(si.date, CURRENT_DATE), 'YYYY-MM-DD')::VARCHAR,
    to_char(COALESCE(si.due_date, CURRENT_DATE), 'YYYY-MM-DD')::VARCHAR,
    cl.amount::NUMERIC,
    COALESCE(
      SUM(
        CASE
          WHEN sr.balance_amount IS NULL THEN COALESCE(sr.total_amount, 0)::numeric
          ELSE COALESCE(sr.balance_amount, 0)::numeric
        END
      ),
      0
    )::NUMERIC AS return_amount,
    (
      cl.amount
      - COALESCE(
          SUM(
            CASE
              WHEN sr.balance_amount IS NULL THEN COALESCE(sr.total_amount, 0)::numeric
              ELSE COALESCE(sr.balance_amount, 0)::numeric
            END
          ),
          0
        )
      - COALESCE(cl.hold_amount, 0)
      - COALESCE(cl.paid_amount, 0)
    )::NUMERIC AS balance_amount,
    cl.currency::VARCHAR,
    si.status::VARCHAR,
    si.business_unit_id,
    si.branch_id,
    to_char(cl.posting_date, 'YYYY-MM-DD')::VARCHAR
  FROM customer_ledger cl
  LEFT JOIN customers c ON cl.customer_id = c.id
  INNER JOIN sales_invoices si ON cl.document_id = si.id AND LOWER(TRIM(cl.document_type)) IN ('sales invoice')
  LEFT JOIN sales_returns sr ON si.id = sr.sales_invoice_id AND sr.status IN ('Posted', 'Cleared')
  WHERE (p_customer_id IS NULL OR cl.customer_id = p_customer_id)
    AND (p_business_unit_id IS NULL OR si.business_unit_id = p_business_unit_id)
    AND (p_branch_id IS NULL OR si.branch_id = p_branch_id)
    AND si.status = 'Posted'
    AND (p_payment_date IS NULL OR si.due_date <= p_payment_date)
  GROUP BY cl.id, cl.customer_id, c.name, cl.document_id, si.invoice_no, cl.document_type,
           si.date, si.due_date, cl.amount, cl.balance_amount, cl.currency, si.status,
           si.business_unit_id, si.branch_id, cl.posting_date
  HAVING (
    cl.amount
    - COALESCE(
        SUM(
          CASE
            WHEN sr.balance_amount IS NULL THEN COALESCE(sr.total_amount, 0)::numeric
            ELSE COALESCE(sr.balance_amount, 0)::numeric
          END
        ),
        0
      )
    - COALESCE(cl.hold_amount, 0)
    - COALESCE(cl.paid_amount, 0)
  ) > 0
  ORDER BY si.date DESC;
END;
$BODY$;


ALTER FUNCTION public.get_customer_ledger_invoices(uuid, uuid, uuid, date)
    OWNER TO myuser;

-- Test the function
-- SELECT * FROM get_customer_ledger_invoices(NULL, NULL);                    -- All invoices
-- SELECT * FROM get_customer_ledger_invoices('customer-uuid-here', NULL);    -- Only customer invoices
-- SELECT * FROM get_customer_ledger_invoices(NULL, 'bu-uuid-here');          -- Only BU invoices
-- SELECT * FROM get_customer_ledger_invoices('customer-uuid', 'bu-uuid');    -- Specific customer in BU
