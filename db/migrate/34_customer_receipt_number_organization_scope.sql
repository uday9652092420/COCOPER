-- Customer receipt numbers are unique within an organization, not globally.
-- Refuse to migrate if historical organization-scoped duplicates need review.
DO $$
DECLARE
  duplicate_keys TEXT;
BEGIN
  SELECT string_agg(
    format('organization_id=%s, receipt_no=%s, count=%s', organization_id, receipt_no, duplicate_count),
    E'\n'
  )
  INTO duplicate_keys
  FROM (
    SELECT organization_id, receipt_no, COUNT(*) AS duplicate_count
    FROM customer_receipts
    WHERE organization_id IS NOT NULL
    GROUP BY organization_id, receipt_no
    HAVING COUNT(*) > 1
    ORDER BY organization_id, receipt_no
    LIMIT 25
  ) duplicates;

  IF duplicate_keys IS NOT NULL THEN
    RAISE EXCEPTION 'Duplicate customer receipt numbers exist within an organization.'
      USING DETAIL = duplicate_keys;
  END IF;
END
$$;

ALTER TABLE customer_receipts
  DROP CONSTRAINT IF EXISTS customer_receipts_receipt_no_key;

CREATE UNIQUE INDEX IF NOT EXISTS idx_customer_receipts_org_receipt_no
  ON customer_receipts (organization_id, receipt_no)
  WHERE organization_id IS NOT NULL;
