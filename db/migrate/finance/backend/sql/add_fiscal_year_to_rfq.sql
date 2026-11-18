-- =============================================================================
-- Add fiscal_year_id to rfq + list/create stored procedures
-- =============================================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'rfq' AND column_name = 'fiscal_year_id'
    ) THEN
        ALTER TABLE public.rfq
            ADD COLUMN fiscal_year_id UUID NULL REFERENCES fiscal_years(id) ON DELETE SET NULL;
    END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_rfq_fiscal_year_id ON public.rfq(fiscal_year_id);

-- ── sp_list_rfqs (add p_fiscal_year_id) ───────────────────────────────────────
DROP FUNCTION IF EXISTS public.sp_list_rfqs(uuid, uuid, text, integer, integer);
DROP FUNCTION IF EXISTS public.sp_list_rfqs(uuid, uuid, text, integer, integer, uuid);

CREATE OR REPLACE FUNCTION public.sp_list_rfqs(
  p_org_id uuid,
  p_business_unit_id uuid,
  p_status text DEFAULT NULL::text,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0,
  p_fiscal_year_id uuid DEFAULT NULL::uuid)
RETURNS TABLE(
  rfq_id integer,
  rfq_number text,
  pr_id integer,
  date date,
  expiry_date date,
  description text,
  status text,
  awarded_supplier_id integer,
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
    r.id,
    r.rfq_number,
    r.pr_id,
    r.date,
    r.expiry_date,
    r.description,
    r.status,
    r.awarded_supplier_id,
    r.created_at,
    r.org_id,
    r.business_unit_id,
    r.fiscal_year_id
  FROM rfq r
  WHERE r.org_id = p_org_id
    AND r.business_unit_id = p_business_unit_id
    AND (p_status IS NULL OR r.status = p_status)
    AND (p_fiscal_year_id IS NULL OR r.fiscal_year_id = p_fiscal_year_id)
  ORDER BY r.created_at DESC
  LIMIT p_limit
  OFFSET p_offset;
END;
$BODY$;

-- ── sp_create_rfq (add p_fiscal_year_id) ─────────────────────────────────────
DROP FUNCTION IF EXISTS public.sp_create_rfq(uuid, uuid, text, text, date, date);
DROP FUNCTION IF EXISTS public.sp_create_rfq(uuid, uuid, text, text, date, date, integer);
DROP FUNCTION IF EXISTS public.sp_create_rfq(uuid, uuid, text, text, date, date, integer, uuid);

CREATE OR REPLACE FUNCTION public.sp_create_rfq(
  p_org_id uuid,
  p_business_unit_id uuid,
  p_rfq_number text,
  p_description text DEFAULT NULL::text,
  p_date date DEFAULT NULL::date,
  p_expiry_date date DEFAULT NULL::date,
  p_pr_id integer DEFAULT NULL::integer,
  p_fiscal_year_id uuid DEFAULT NULL::uuid)
RETURNS TABLE(
  rfq_id integer,
  rfq_number text,
  pr_id integer,
  date date,
  expiry_date date,
  description text,
  status text,
  created_at timestamp with time zone,
  org_id uuid,
  business_unit_id uuid,
  fiscal_year_id uuid
)
LANGUAGE plpgsql
AS $BODY$
DECLARE
  v_rfq_id integer;
BEGIN
  INSERT INTO rfq (
    org_id,
    business_unit_id,
    rfq_number,
    pr_id,
    description,
    date,
    expiry_date,
    status,
    fiscal_year_id,
    created_at
  ) VALUES (
    p_org_id,
    p_business_unit_id,
    p_rfq_number,
    p_pr_id,
    p_description,
    COALESCE(p_date, CURRENT_DATE),
    p_expiry_date,
    'Draft',
    p_fiscal_year_id,
    NOW()
  )
  RETURNING rfq.id INTO v_rfq_id;

  RETURN QUERY
  SELECT
    r.id,
    r.rfq_number,
    r.pr_id,
    r.date,
    r.expiry_date,
    r.description,
    r.status,
    r.created_at,
    r.org_id,
    r.business_unit_id,
    r.fiscal_year_id
  FROM rfq r
  WHERE r.id = v_rfq_id;
END;
$BODY$;
