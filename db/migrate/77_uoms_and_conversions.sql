BEGIN;

DO $$
BEGIN
  IF to_regclass('public.uom_categories') IS NOT NULL
     OR to_regclass('public.uoms') IS NOT NULL
     OR to_regclass('public.uom_conversions') IS NOT NULL THEN
    RAISE EXCEPTION
      'A UOM table already exists. Inspect the existing schema before applying migration 77.';
  END IF;
END
$$;

CREATE TABLE public.uom_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  CONSTRAINT uom_categories_organization_id_id_key UNIQUE (organization_id, id)
);

CREATE INDEX idx_uom_categories_organization
  ON public.uom_categories (organization_id);

CREATE TABLE public.uoms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  category_id UUID,
  name VARCHAR(50) NOT NULL CHECK (BTRIM(name) <> ''),
  name_ar VARCHAR(50),
  symbol VARCHAR(10) NOT NULL CHECK (BTRIM(symbol) <> ''),
  uom_type VARCHAR(20) NOT NULL DEFAULT 'Reference',
  conversion_ratio NUMERIC(18, 8) NOT NULL DEFAULT 1.0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uoms_organization_id_id_key UNIQUE (organization_id, id),
  CONSTRAINT uoms_category_organization_fkey
    FOREIGN KEY (organization_id, category_id)
    REFERENCES public.uom_categories (organization_id, id)
    ON DELETE RESTRICT
);

CREATE UNIQUE INDEX uq_uoms_organization_symbol
  ON public.uoms (organization_id, UPPER(symbol));
CREATE INDEX idx_uoms_organization_active_name
  ON public.uoms (organization_id, is_active, name);

CREATE TABLE public.uom_conversions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  from_uom_id UUID NOT NULL,
  to_uom_id UUID NOT NULL,
  factor NUMERIC(18, 8) NOT NULL DEFAULT 1.0 CHECK (factor > 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uom_conversions_different_units_check CHECK (from_uom_id <> to_uom_id),
  CONSTRAINT uom_conversions_ordered_pair_key UNIQUE (organization_id, from_uom_id, to_uom_id),
  CONSTRAINT uom_conversions_from_uom_fkey
    FOREIGN KEY (organization_id, from_uom_id)
    REFERENCES public.uoms (organization_id, id)
    DEFERRABLE INITIALLY DEFERRED,
  CONSTRAINT uom_conversions_to_uom_fkey
    FOREIGN KEY (organization_id, to_uom_id)
    REFERENCES public.uoms (organization_id, id)
    DEFERRABLE INITIALLY DEFERRED
);

CREATE INDEX idx_uom_conversions_organization_to
  ON public.uom_conversions (organization_id, to_uom_id);

COMMIT;
