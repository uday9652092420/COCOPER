ALTER TABLE public.loading_dispatch
  ADD COLUMN IF NOT EXISTS organization_id UUID
    REFERENCES public.organizations(id) ON DELETE CASCADE;

WITH unique_warehouse_scope AS (
  SELECT code, MIN(organization_id::text)::uuid AS organization_id
  FROM public.warehouses
  WHERE organization_id IS NOT NULL
  GROUP BY code
  HAVING COUNT(DISTINCT organization_id) = 1
)
UPDATE public.loading_dispatch dispatch
SET organization_id = warehouse.organization_id
FROM unique_warehouse_scope warehouse
WHERE dispatch.organization_id IS NULL
  AND dispatch.warehouse_id = warehouse.code;

CREATE INDEX IF NOT EXISTS loading_dispatch_organization_id_idx
  ON public.loading_dispatch (organization_id);
