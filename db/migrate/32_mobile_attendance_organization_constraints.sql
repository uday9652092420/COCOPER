-- Enforce organization consistency for existing mobile attendance references.
-- Preflight first and preserve all historical attendance records.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM mobile_labour_attendance a
    LEFT JOIN labours l ON l.id = a.labour_id
    WHERE a.labour_id IS NOT NULL
      AND (
        l.id IS NULL
        OR l.organization_id IS DISTINCT FROM a.organization_id
      )
  ) THEN
    RAISE EXCEPTION
      'Found missing or cross-organization mobile-attendance labour mappings; correct them before retrying migration 32.';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM mobile_labour_attendance a
    LEFT JOIN branches b ON b.id = a.branch_id
    WHERE b.id IS NULL
       OR b.organization_id IS DISTINCT FROM a.organization_id
  ) THEN
    RAISE EXCEPTION
      'Found missing or cross-organization mobile-attendance branch mappings; correct them before retrying migration 32.';
  END IF;
END$$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_labours_id_organization
  ON labours (id, organization_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'mobile_attendance_labour_organization_fkey'
      AND conrelid = 'mobile_labour_attendance'::regclass
  ) THEN
    ALTER TABLE mobile_labour_attendance
      ADD CONSTRAINT mobile_attendance_labour_organization_fkey
      FOREIGN KEY (labour_id, organization_id)
      REFERENCES labours (id, organization_id)
      DEFERRABLE INITIALLY DEFERRED
      NOT VALID;
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'mobile_attendance_branch_organization_fkey'
      AND conrelid = 'mobile_labour_attendance'::regclass
  ) THEN
    ALTER TABLE mobile_labour_attendance
      ADD CONSTRAINT mobile_attendance_branch_organization_fkey
      FOREIGN KEY (branch_id, organization_id)
      REFERENCES branches (id, organization_id)
      DEFERRABLE INITIALLY DEFERRED
      NOT VALID;
  END IF;
END$$;

ALTER TABLE mobile_labour_attendance
  VALIDATE CONSTRAINT mobile_attendance_labour_organization_fkey,
  VALIDATE CONSTRAINT mobile_attendance_branch_organization_fkey;
