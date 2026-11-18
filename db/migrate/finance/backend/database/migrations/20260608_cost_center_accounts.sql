-- Cost center header extensions + child accounts mapping
ALTER TABLE public.cost_centers
  ADD COLUMN IF NOT EXISTS name_arabic VARCHAR(255);

ALTER TABLE public.cost_centers
  ADD COLUMN IF NOT EXISTS account_type VARCHAR(20);

COMMENT ON COLUMN public.cost_centers.account_type IS
  'Linked chart of accounts type: expense or income';

CREATE TABLE IF NOT EXISTS public.cost_center_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cost_center_id UUID NOT NULL REFERENCES public.cost_centers(id) ON DELETE CASCADE,
  chart_of_account_id UUID NOT NULL REFERENCES public.chart_of_accounts(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT cost_center_accounts_unique UNIQUE (cost_center_id, chart_of_account_id)
);

CREATE INDEX IF NOT EXISTS idx_cost_center_accounts_cost_center_id
  ON public.cost_center_accounts(cost_center_id);

CREATE INDEX IF NOT EXISTS idx_cost_center_accounts_chart_of_account_id
  ON public.cost_center_accounts(chart_of_account_id);
