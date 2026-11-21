BEGIN;

ALTER TABLE public.direct_sales
  ADD COLUMN IF NOT EXISTS apply_loading_charges_to_customer BOOLEAN NOT NULL DEFAULT TRUE;

COMMIT;
