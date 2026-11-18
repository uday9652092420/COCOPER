-- Plan + main ERP: accounts dropdown for Opening Balance / finance screens.
-- Requires chart_of_accounts + account_mappings (fn_create_default_account_mappings after COA clone).

CREATE OR REPLACE FUNCTION public.fn_get_accounts_dropdown(p_business_unit_id uuid)
RETURNS TABLE (
  id uuid,
  label text
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    coa.id,
    (TRIM(coa.code) || ' - ' || TRIM(COALESCE(coa.name_en, coa.name_ar, coa.code)))::text AS label
  FROM public.chart_of_accounts coa
  WHERE coa.business_unit_id = p_business_unit_id
    AND COALESCE(coa.is_group, FALSE) = FALSE
    AND COALESCE(coa.is_active, TRUE) = TRUE
  ORDER BY coa.code ASC;
$$;
