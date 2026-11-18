-- Repair databases that still enforce item-code uniqueness globally.
BEGIN;

DO $$
DECLARE
  duplicate_keys TEXT;
BEGIN
  SELECT string_agg(
    format('organization_id=%s, code=%s, count=%s', organization_id, code, duplicate_count),
    E'\n'
  )
  INTO duplicate_keys
  FROM (
    SELECT organization_id, code, COUNT(*) AS duplicate_count
    FROM public.items
    GROUP BY organization_id, code
    HAVING COUNT(*) > 1
    ORDER BY organization_id, code
    LIMIT 25
  ) duplicates;

  IF duplicate_keys IS NOT NULL THEN
    RAISE EXCEPTION 'Duplicate item codes exist within an organization or among unscoped items.'
      USING DETAIL = duplicate_keys;
  END IF;
END;
$$;

ALTER TABLE public.items
  DROP CONSTRAINT IF EXISTS items_code_key;
DROP INDEX IF EXISTS public.items_code_key;

CREATE UNIQUE INDEX IF NOT EXISTS uq_items_organization_code
  ON public.items (organization_id, code)
  WHERE organization_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_items_global_code
  ON public.items (code)
  WHERE organization_id IS NULL;

COMMIT;
