-- Enforce that an organization user can only reference a labour in the same
-- organization. Existing mappings are checked first and never rewritten.

CREATE UNIQUE INDEX IF NOT EXISTS uq_labours_id_organization
  ON labours (id, organization_id);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM organization_users ou
    LEFT JOIN labours l ON l.id = ou.labour_id
    WHERE ou.labour_id IS NOT NULL
      AND (
        l.id IS NULL
        OR l.organization_id IS DISTINCT FROM ou.organization_id
      )
  ) THEN
    RAISE EXCEPTION
      'Found missing or cross-organization user-to-labour mappings; correct them before retrying migration 31.';
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'organization_users_labour_organization_fkey'
      AND conrelid = 'organization_users'::regclass
  ) THEN
    ALTER TABLE organization_users
      ADD CONSTRAINT organization_users_labour_organization_fkey
      FOREIGN KEY (labour_id, organization_id)
      REFERENCES labours (id, organization_id)
      DEFERRABLE INITIALLY DEFERRED
      NOT VALID;
  END IF;
END$$;

ALTER TABLE organization_users
  VALIDATE CONSTRAINT organization_users_labour_organization_fkey;
