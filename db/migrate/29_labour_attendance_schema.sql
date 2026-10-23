-- Keep the legacy Web labour-attendance schema in the versioned migration
-- path. No attendance rows are updated or removed by this migration.
CREATE TABLE IF NOT EXISTS labour_attendance (
  id TEXT PRIMARY KEY,
  labour_id TEXT,
  labour_name TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL DEFAULT 'Regular',
  attendance_date DATE NOT NULL,
  shift TEXT NOT NULL DEFAULT 'Morning',
  in_time TEXT,
  out_time TEXT,
  hours NUMERIC NOT NULL DEFAULT 0,
  morning_ot NUMERIC NOT NULL DEFAULT 0,
  evening_ot NUMERIC NOT NULL DEFAULT 0,
  ot_hours NUMERIC NOT NULL DEFAULT 0,
  ot_rate NUMERIC NOT NULL DEFAULT 150,
  loading_10_tons_amount NUMERIC NOT NULL DEFAULT 0,
  loading_20_tons_amount NUMERIC NOT NULL DEFAULT 0,
  total_ot_amount NUMERIC NOT NULL DEFAULT 0,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  payment_group_id TEXT,
  payment_status TEXT NOT NULL DEFAULT 'Draft',
  payment_created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at DATE DEFAULT CURRENT_DATE
);

ALTER TABLE labour_attendance
  ADD COLUMN IF NOT EXISTS labour_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS type TEXT NOT NULL DEFAULT 'Regular',
  ADD COLUMN IF NOT EXISTS shift TEXT NOT NULL DEFAULT 'Morning',
  ADD COLUMN IF NOT EXISTS hours NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS morning_ot NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS evening_ot NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ot_hours NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ot_rate NUMERIC NOT NULL DEFAULT 150,
  ADD COLUMN IF NOT EXISTS loading_10_tons_amount NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS loading_20_tons_amount NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_ot_amount NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS payment_group_id TEXT,
  ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'Draft',
  ADD COLUMN IF NOT EXISTS payment_created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_labour_attendance_date
  ON labour_attendance (attendance_date);
CREATE INDEX IF NOT EXISTS idx_labour_attendance_labour_id
  ON labour_attendance (labour_id);
CREATE INDEX IF NOT EXISTS idx_labour_attendance_payment_group
  ON labour_attendance (payment_group_id);
