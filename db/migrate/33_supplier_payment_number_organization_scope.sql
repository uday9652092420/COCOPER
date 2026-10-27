-- Payment numbers are generated independently within each organization.
-- Remove the legacy global constraint so different organizations can reuse numbers.
DO $$
DECLARE
  duplicate_keys TEXT;
BEGIN
  SELECT string_agg(
    format('organization_id=%s, payment_number=%s, count=%s', organization_id, payment_number, duplicate_count),
    E'\n'
  )
  INTO duplicate_keys
  FROM (
    SELECT organization_id, payment_number, COUNT(*) AS duplicate_count
    FROM supplier_payments
    WHERE organization_id IS NOT NULL
    GROUP BY organization_id, payment_number
    HAVING COUNT(*) > 1
    ORDER BY organization_id, payment_number
    LIMIT 25
  ) duplicates;

  IF duplicate_keys IS NOT NULL THEN
    RAISE EXCEPTION 'Duplicate supplier payment numbers exist within an organization.'
      USING DETAIL = duplicate_keys;
  END IF;
END
$$;

ALTER TABLE supplier_payments
  DROP CONSTRAINT IF EXISTS supplier_payments_payment_number_key;

CREATE UNIQUE INDEX IF NOT EXISTS idx_supplier_payments_org_number
  ON supplier_payments (organization_id, payment_number)
  WHERE organization_id IS NOT NULL;
