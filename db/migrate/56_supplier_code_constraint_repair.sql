-- Repair databases restored from snapshots that still contain the legacy
-- global supplier-code constraint, even if migration 36 was already recorded.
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
