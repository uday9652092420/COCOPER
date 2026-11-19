DO $$
DECLARE
  business_unit RECORD;
BEGIN
  FOR business_unit IN
    SELECT org_id
    FROM public.business_units
    ORDER BY org_id
  LOOP
    PERFORM public.finance_provision_default_accounts(business_unit.org_id);
  END LOOP;
END;
$$;
