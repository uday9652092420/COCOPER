-- Add fiscal_year_id filter to sp_list_purchase_requisitions (7 parameters)
-- Requires: purchase_requisition.fiscal_year_id column (see add_fiscal_year_to_numberings_and_pr.sql)

DROP FUNCTION IF EXISTS public.sp_list_purchase_requisitions(uuid, uuid, text, text, integer, integer);
DROP FUNCTION IF EXISTS public.sp_list_purchase_requisitions(uuid, uuid, text, text, integer, integer, uuid);

CREATE OR REPLACE FUNCTION public.sp_list_purchase_requisitions(
  p_org_id uuid,
  p_business_unit_id uuid,
  p_status text DEFAULT NULL::text,
  p_priority text DEFAULT NULL::text,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0,
  p_fiscal_year_id uuid DEFAULT NULL::uuid)
RETURNS TABLE(
  pr_id integer,
  pr_number text,
  requested_by text,
  department text,
  cost_center text,
  date date,
  priority text,
  status text,
  total_amount numeric,
  created_at timestamp with time zone,
  org_id uuid,
  business_unit_id uuid,
  fiscal_year_id uuid
)
LANGUAGE plpgsql
AS $BODY$
BEGIN
  IF p_org_id IS NULL THEN
    RAISE EXCEPTION 'org_id is required';
  END IF;

  IF p_business_unit_id IS NULL THEN
    RAISE EXCEPTION 'business_unit_id is required';
  END IF;

  RETURN QUERY
  SELECT
    pr.id::INT,
    pr.pr_number,
    pr.requested_by,
    pr.department,
    pr.cost_center,
    pr.date,
    pr.priority,
    pr.status,
    pr.total_amount,
    pr.created_at,
    pr.org_id,
    pr.business_unit_id,
    pr.fiscal_year_id
  FROM purchase_requisition pr
  WHERE pr.org_id = p_org_id
    AND pr.business_unit_id = p_business_unit_id
    AND (p_status IS NULL OR pr.status = p_status)
    AND (p_priority IS NULL OR pr.priority = p_priority)
    AND (p_fiscal_year_id IS NULL OR pr.fiscal_year_id = p_fiscal_year_id)
  ORDER BY pr.created_at DESC
  LIMIT p_limit
  OFFSET p_offset;
END;
$BODY$;

ALTER FUNCTION public.sp_list_purchase_requisitions(uuid, uuid, text, text, integer, integer, uuid)
    OWNER TO myuser;
