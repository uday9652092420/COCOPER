CREATE OR REPLACE FUNCTION public.fn_create_business_unit_for_organization()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO public.business_units (
    id,
    code,
    org_id,
    name,
    is_active,
    updated_at
  )
  VALUES (
    NEW.id,
    NEW.organization_code,
    NEW.id,
    NEW.organization_name,
    UPPER(NEW.status) = 'ACTIVE',
    NOW()
  )
  ON CONFLICT (org_id) DO UPDATE
  SET code = EXCLUDED.code,
      name = EXCLUDED.name,
      is_active = EXCLUDED.is_active,
      updated_at = NOW();

  RETURN NEW;
END;
$$;
