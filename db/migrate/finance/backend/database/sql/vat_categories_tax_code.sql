/**
 * VAT Categories: add tax_code to stored procedures.
 * Run after: ALTER TABLE public.vat_categories ADD COLUMN tax_code VARCHAR(4);
 */

-- fn_create_vat_category: accept tax_code; copy from prior version when reusing vat_code
DROP FUNCTION IF EXISTS public.fn_create_vat_category(
  character varying, date, date, text, numeric, uuid, uuid, character varying, uuid,
  character varying, character varying, uuid
) CASCADE;

DROP FUNCTION IF EXISTS public.fn_create_vat_category(
  character varying, date, date, text, numeric, uuid, uuid, character varying, uuid,
  character varying, character varying, uuid, character varying
) CASCADE;

CREATE OR REPLACE FUNCTION public.fn_create_vat_category(
  p_vat_name character varying,
  p_start_date date,
  p_end_date date,
  p_description text,
  p_tax_percentage numeric,
  p_account_receivable_id uuid,
  p_account_payable_id uuid,
  p_status character varying,
  p_created_by uuid,
  p_vat_name_ar character varying DEFAULT NULL::character varying,
  p_vat_code character varying DEFAULT NULL::character varying,
  p_business_unit_id uuid DEFAULT NULL::uuid,
  p_tax_code character varying DEFAULT NULL::character varying
)
RETURNS TABLE(
  id uuid,
  vat_code character varying,
  vat_name character varying,
  vat_name_ar character varying,
  start_date date,
  end_date date,
  description text,
  tax_percentage numeric,
  tax_code character varying,
  account_receivable_id uuid,
  account_payable_id uuid,
  business_unit_id uuid,
  status character varying,
  created_at timestamp with time zone
)
LANGUAGE plpgsql
AS $BODY$
DECLARE
  v_vat_code VARCHAR(50);
  v_tax_code VARCHAR(4);
  v_id UUID;
BEGIN
  v_vat_code := COALESCE(p_vat_code, fn_get_next_vat_code());

  v_tax_code := NULLIF(TRIM(p_tax_code), '');

  -- Versioning: reuse tax_code from an existing row with the same vat_code + BU
  IF v_tax_code IS NULL AND p_vat_code IS NOT NULL AND p_business_unit_id IS NOT NULL THEN
    SELECT vc.tax_code INTO v_tax_code
    FROM public.vat_categories vc
    WHERE vc.business_unit_id = p_business_unit_id
      AND vc.vat_code = p_vat_code
      AND vc.tax_code IS NOT NULL
    ORDER BY vc.created_at DESC
    LIMIT 1;
  END IF;

  INSERT INTO public.vat_categories (
    vat_code,
    vat_name,
    vat_name_ar,
    start_date,
    end_date,
    description,
    tax_percentage,
    tax_code,
    account_receivable_id,
    account_payable_id,
    business_unit_id,
    status,
    created_by,
    modified_by,
    created_at,
    modified_at
  ) VALUES (
    v_vat_code,
    p_vat_name,
    p_vat_name_ar,
    p_start_date,
    p_end_date,
    p_description,
    p_tax_percentage,
    v_tax_code,
    p_account_receivable_id,
    p_account_payable_id,
    p_business_unit_id,
    COALESCE(p_status, 'Active'),
    p_created_by,
    p_created_by,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
  )
  RETURNING public.vat_categories.id INTO v_id;

  RETURN QUERY
  SELECT
    vc.id,
    vc.vat_code,
    vc.vat_name,
    vc.vat_name_ar,
    vc.start_date,
    vc.end_date,
    vc.description,
    vc.tax_percentage,
    vc.tax_code,
    vc.account_receivable_id,
    vc.account_payable_id,
    vc.business_unit_id,
    vc.status,
    vc.created_at
  FROM public.vat_categories vc
  WHERE vc.id = v_id;
END;
$BODY$;

-- fn_update_vat_category: return tax_code (column is not updated)
DROP FUNCTION IF EXISTS public.fn_update_vat_category(
  uuid, character varying, date, date, text, numeric, uuid, uuid, character varying, uuid, uuid, character varying
) CASCADE;

CREATE OR REPLACE FUNCTION public.fn_update_vat_category(
  p_id uuid,
  p_vat_name character varying,
  p_start_date date,
  p_end_date date,
  p_description text,
  p_tax_percentage numeric,
  p_account_receivable_id uuid,
  p_account_payable_id uuid,
  p_status character varying,
  p_modified_by uuid,
  p_business_unit_id uuid DEFAULT NULL::uuid,
  p_vat_name_ar character varying DEFAULT NULL::character varying
)
RETURNS TABLE(
  id uuid,
  vat_code character varying,
  vat_name character varying,
  vat_name_ar character varying,
  start_date date,
  end_date date,
  description text,
  tax_percentage numeric,
  tax_code character varying,
  account_receivable_id uuid,
  account_payable_id uuid,
  business_unit_id uuid,
  status character varying,
  modified_at timestamp with time zone
)
LANGUAGE plpgsql
AS $BODY$
BEGIN
  UPDATE public.vat_categories vc
  SET
    vat_name = p_vat_name,
    vat_name_ar = COALESCE(p_vat_name_ar, vc.vat_name_ar),
    start_date = p_start_date,
    end_date = p_end_date,
    description = p_description,
    tax_percentage = p_tax_percentage,
    account_receivable_id = p_account_receivable_id,
    account_payable_id = p_account_payable_id,
    business_unit_id = COALESCE(p_business_unit_id, vc.business_unit_id),
    status = p_status,
    modified_by = p_modified_by,
    modified_at = CURRENT_TIMESTAMP
  WHERE vc.id = p_id;

  RETURN QUERY
  SELECT
    vc.id,
    vc.vat_code,
    vc.vat_name,
    vc.vat_name_ar,
    vc.start_date,
    vc.end_date,
    vc.description,
    vc.tax_percentage,
    vc.tax_code,
    vc.account_receivable_id,
    vc.account_payable_id,
    vc.business_unit_id,
    vc.status,
    vc.modified_at
  FROM public.vat_categories vc
  WHERE vc.id = p_id;
END;
$BODY$;

-- fn_get_vat_categories
DROP FUNCTION IF EXISTS public.fn_get_vat_categories(uuid) CASCADE;

CREATE OR REPLACE FUNCTION public.fn_get_vat_categories(
  p_business_unit_id uuid DEFAULT NULL::uuid
)
RETURNS TABLE(
  id uuid,
  vat_code character varying,
  vat_name character varying,
  vat_name_ar character varying,
  start_date date,
  end_date date,
  description text,
  tax_percentage numeric,
  tax_code character varying,
  account_receivable_id uuid,
  account_receivable_name character varying,
  account_payable_id uuid,
  account_payable_name character varying,
  business_unit_id uuid,
  business_unit_name character varying,
  status character varying,
  created_at timestamp with time zone,
  modified_at timestamp with time zone
)
LANGUAGE plpgsql
AS $BODY$
BEGIN
  RETURN QUERY
  SELECT
    vc.id,
    vc.vat_code,
    vc.vat_name,
    vc.vat_name_ar,
    vc.start_date,
    vc.end_date,
    vc.description,
    vc.tax_percentage,
    vc.tax_code,
    vc.account_receivable_id,
    coa_ar.name_en,
    vc.account_payable_id,
    coa_ap.name_en,
    vc.business_unit_id,
    bu.name,
    vc.status,
    vc.created_at,
    vc.modified_at
  FROM public.vat_categories vc
  LEFT JOIN public.chart_of_accounts coa_ar ON vc.account_receivable_id = coa_ar.id
  LEFT JOIN public.chart_of_accounts coa_ap ON vc.account_payable_id = coa_ap.id
  LEFT JOIN public.business_units bu ON vc.business_unit_id = bu.id
  WHERE (p_business_unit_id IS NULL OR vc.business_unit_id = p_business_unit_id)
  ORDER BY vc.created_at DESC;
END;
$BODY$;

-- fn_get_vat_category_by_id
DROP FUNCTION IF EXISTS public.fn_get_vat_category_by_id(uuid) CASCADE;

CREATE OR REPLACE FUNCTION public.fn_get_vat_category_by_id(p_id uuid)
RETURNS TABLE(
  id uuid,
  vat_code character varying,
  vat_name character varying,
  vat_name_ar character varying,
  start_date date,
  end_date date,
  description text,
  tax_percentage numeric,
  tax_code character varying,
  account_receivable_id uuid,
  account_receivable_name character varying,
  account_payable_id uuid,
  account_payable_name character varying,
  business_unit_id uuid,
  business_unit_name character varying,
  status character varying,
  created_at timestamp with time zone,
  modified_at timestamp with time zone
)
LANGUAGE plpgsql
AS $BODY$
BEGIN
  RETURN QUERY
  SELECT
    vc.id,
    vc.vat_code,
    vc.vat_name,
    vc.vat_name_ar,
    vc.start_date,
    vc.end_date,
    vc.description,
    vc.tax_percentage,
    vc.tax_code,
    vc.account_receivable_id,
    coa_ar.name_en,
    vc.account_payable_id,
    coa_ap.name_en,
    vc.business_unit_id,
    bu.name,
    vc.status,
    vc.created_at,
    vc.modified_at
  FROM public.vat_categories vc
  LEFT JOIN public.chart_of_accounts coa_ar ON vc.account_receivable_id = coa_ar.id
  LEFT JOIN public.chart_of_accounts coa_ap ON vc.account_payable_id = coa_ap.id
  LEFT JOIN public.business_units bu ON vc.business_unit_id = bu.id
  WHERE vc.id = p_id;
END;
$BODY$;
