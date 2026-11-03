-- Supplier codes are generated per organization, so the legacy global
-- uniqueness constraint must not block another organization from reusing a code.
-- Keep organization-scoped uniqueness and stop if existing scoped duplicates
-- need review before the index is created.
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
    FROM suppliers
    WHERE organization_id IS NOT NULL
    GROUP BY organization_id, code
    HAVING COUNT(*) > 1
    ORDER BY organization_id, code
    LIMIT 25
  ) duplicates;

  IF duplicate_keys IS NOT NULL THEN
    RAISE EXCEPTION 'Duplicate supplier codes exist within an organization.'
      USING DETAIL = duplicate_keys;
  END IF;
END
$$;

ALTER TABLE suppliers
  DROP CONSTRAINT IF EXISTS suppliers_code_key;

CREATE UNIQUE INDEX IF NOT EXISTS uq_suppliers_organization_code
  ON suppliers (organization_id, code)
  WHERE organization_id IS NOT NULL;
