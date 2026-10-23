-- Add per-branch mobile attendance geofencing and an explicit mobile-user
-- to labour-master relationship. Existing rows remain unconfigured/unmapped.

ALTER TABLE branches
  ADD COLUMN IF NOT EXISTS latitude NUMERIC(9, 6),
  ADD COLUMN IF NOT EXISTS longitude NUMERIC(9, 6),
  ADD COLUMN IF NOT EXISTS attendance_radius_meters INTEGER NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS attendance_geofence_enabled BOOLEAN NOT NULL DEFAULT FALSE;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'branches_latitude_range_check'
      AND conrelid = 'branches'::regclass
  ) THEN
    ALTER TABLE branches
      ADD CONSTRAINT branches_latitude_range_check
      CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'branches_longitude_range_check'
      AND conrelid = 'branches'::regclass
  ) THEN
    ALTER TABLE branches
      ADD CONSTRAINT branches_longitude_range_check
      CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'branches_attendance_radius_check'
      AND conrelid = 'branches'::regclass
  ) THEN
    ALTER TABLE branches
      ADD CONSTRAINT branches_attendance_radius_check
      CHECK (attendance_radius_meters BETWEEN 1 AND 5000);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'branches_attendance_geofence_coordinates_check'
      AND conrelid = 'branches'::regclass
  ) THEN
    ALTER TABLE branches
      ADD CONSTRAINT branches_attendance_geofence_coordinates_check
      CHECK (
        NOT attendance_geofence_enabled
        OR (latitude IS NOT NULL AND longitude IS NOT NULL)
      );
  END IF;
END$$;

CREATE INDEX IF NOT EXISTS idx_branches_attendance_geofence
  ON branches (organization_id, attendance_geofence_enabled);

CREATE UNIQUE INDEX IF NOT EXISTS idx_branches_id_organization_unique
  ON branches (id, organization_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_organization_users_id_organization_unique
  ON organization_users (id, organization_id);

ALTER TABLE user_branches
  ADD COLUMN IF NOT EXISTS organization_id UUID;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM user_branches ub
    INNER JOIN organization_users ou ON ou.id = ub.user_id
    INNER JOIN branches b ON b.id = ub.branch_id
    WHERE (ub.organization_id IS NOT NULL AND ub.organization_id <> ou.organization_id)
       OR b.organization_id IS NULL
       OR b.organization_id <> ou.organization_id
  ) THEN
    RAISE EXCEPTION 'Found user_branches rows crossing organization boundaries or assigned to organization-less branches; review and correct these assignments before retrying migration 27.';
  END IF;
END$$;

UPDATE user_branches ub
SET organization_id = ou.organization_id
FROM organization_users ou
WHERE ou.id = ub.user_id
  AND ub.organization_id IS NULL;

ALTER TABLE user_branches
  ALTER COLUMN organization_id SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'user_branches_user_organization_fkey'
      AND conrelid = 'user_branches'::regclass
  ) THEN
    ALTER TABLE user_branches
      ADD CONSTRAINT user_branches_user_organization_fkey
      FOREIGN KEY (user_id, organization_id)
      REFERENCES organization_users (id, organization_id)
      ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'user_branches_branch_organization_fkey'
      AND conrelid = 'user_branches'::regclass
  ) THEN
    ALTER TABLE user_branches
      ADD CONSTRAINT user_branches_branch_organization_fkey
      FOREIGN KEY (branch_id, organization_id)
      REFERENCES branches (id, organization_id)
      ON DELETE CASCADE;
  END IF;
END$$;

CREATE INDEX IF NOT EXISTS idx_user_branches_org_user
  ON user_branches (organization_id, user_id);

ALTER TABLE organization_users
  ADD COLUMN IF NOT EXISTS branch_id UUID,
  ADD COLUMN IF NOT EXISTS labour_id TEXT;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM organization_users
    WHERE labour_id IS NOT NULL
    GROUP BY labour_id
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Found labour records mapped to multiple organization users; review the mappings before retrying migration 27.';
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'organization_users_labour_id_fkey'
      AND conrelid = 'organization_users'::regclass
  ) THEN
    ALTER TABLE organization_users
      ADD CONSTRAINT organization_users_labour_id_fkey
      FOREIGN KEY (labour_id) REFERENCES labours(id) ON DELETE SET NULL;
  END IF;
END$$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_organization_users_unique_labour
  ON organization_users (labour_id)
  WHERE labour_id IS NOT NULL;

ALTER TABLE mobile_labour_attendance
  ADD COLUMN IF NOT EXISTS labour_id TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'mobile_labour_attendance_labour_id_fkey'
      AND conrelid = 'mobile_labour_attendance'::regclass
  ) THEN
    ALTER TABLE mobile_labour_attendance
      ADD CONSTRAINT mobile_labour_attendance_labour_id_fkey
      FOREIGN KEY (labour_id) REFERENCES labours(id) ON DELETE SET NULL;
  END IF;
END$$;

CREATE INDEX IF NOT EXISTS idx_mobile_labour_attendance_labour
  ON mobile_labour_attendance (labour_id, attendance_date);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM mobile_labour_attendance
    WHERE out_time IS NULL
    GROUP BY user_id, branch_id, attendance_date
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Found multiple open mobile attendance rows for a user/branch/business date. Review these records before retrying migration 27; no historical attendance was changed.';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM mobile_labour_attendance
    WHERE labour_id IS NOT NULL
    GROUP BY labour_id, branch_id, attendance_date
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Found duplicate mapped mobile attendance for a labour/branch/business date. Review these records before retrying migration 27; no historical attendance was changed.';
  END IF;
END$$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mobile_attendance_labour_branch_date_unique
  ON mobile_labour_attendance (labour_id, branch_id, attendance_date)
  WHERE labour_id IS NOT NULL;
