-- Preserve the legacy loading_amount column while moving its values into the
-- split loading fields. Conflicting non-zero values require manual review.
ALTER TABLE labours
  ADD COLUMN IF NOT EXISTS loading_10_tons_amount NUMERIC DEFAULT 0,
  ADD COLUMN IF NOT EXISTS loading_20_tons_amount NUMERIC DEFAULT 0;

DO $$
DECLARE
  conflicting_rows BIGINT;
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'labours'
      AND column_name = 'loading_amount'
  ) THEN
    EXECUTE '
      SELECT COUNT(*)
      FROM labours
      WHERE loading_amount IS NOT NULL
        AND loading_10_tons_amount IS NOT NULL
        AND loading_10_tons_amount <> 0
        AND loading_10_tons_amount <> loading_amount
    ' INTO conflicting_rows;

    IF conflicting_rows > 0 THEN
      RAISE EXCEPTION
        'Found % labours rows with conflicting legacy and split loading amounts; review the values before retrying migration 28.',
        conflicting_rows;
    END IF;

    EXECUTE '
      UPDATE labours
      SET loading_10_tons_amount = COALESCE(loading_amount, 0)
      WHERE loading_amount IS NOT NULL
        AND COALESCE(loading_10_tons_amount, 0) = 0
    ';
  END IF;
END$$;
