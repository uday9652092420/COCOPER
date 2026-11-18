BEGIN;

CREATE TABLE IF NOT EXISTS public.business_units (
  id UUID PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name VARCHAR(200) NOT NULL,
  code VARCHAR(30) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT business_units_org_identity_check CHECK (id = org_id)
);

DO $$
DECLARE
  missing_columns TEXT;
BEGIN
  SELECT string_agg(required.column_name, ', ')
    INTO missing_columns
  FROM (VALUES
    ('id'),
    ('org_id'),
    ('name'),
    ('code'),
    ('is_active'),
    ('updated_at')
  ) AS required(column_name)
  WHERE NOT EXISTS (
    SELECT 1
    FROM information_schema.columns actual
    WHERE actual.table_schema = 'public'
      AND actual.table_name = 'business_units'
      AND actual.column_name = required.column_name
  );

  IF missing_columns IS NOT NULL THEN
    RAISE EXCEPTION
      'public.business_units exists but is missing compatibility columns: %',
      missing_columns;
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_index i
    JOIN pg_attribute a
      ON a.attrelid = i.indrelid AND a.attnum = i.indkey[0]
    WHERE i.indrelid = 'public.business_units'::regclass
      AND i.indisunique AND i.indnatts = 1 AND a.attname = 'id'
  ) THEN
    CREATE UNIQUE INDEX business_units_id_compat_unique
      ON public.business_units (id);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_index i
    JOIN pg_attribute a
      ON a.attrelid = i.indrelid AND a.attnum = i.indkey[0]
    WHERE i.indrelid = 'public.business_units'::regclass
      AND i.indisunique AND i.indnatts = 1 AND a.attname = 'org_id'
  ) THEN
    CREATE UNIQUE INDEX business_units_org_id_compat_unique
      ON public.business_units (org_id);
  END IF;
END
$$;

INSERT INTO public.business_units (id, org_id, name, code, is_active)
SELECT o.id, o.id, o.organization_name, o.organization_code, UPPER(o.status) = 'ACTIVE'
FROM public.organizations o
WHERE NOT EXISTS (
  SELECT 1
  FROM public.business_units bu
  WHERE bu.org_id = o.id
)
ON CONFLICT (id)
DO UPDATE SET
  org_id = EXCLUDED.org_id,
  name = EXCLUDED.name,
  code = EXCLUDED.code,
  is_active = EXCLUDED.is_active,
  updated_at = NOW();

COMMIT;
