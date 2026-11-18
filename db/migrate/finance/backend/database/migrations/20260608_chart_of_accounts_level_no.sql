-- Required by fn_clone_coa_for_business_unit (plan selector default COA seeding).
-- UAT maipro_erpuat was missing these columns — COA clone failed silently on login.

ALTER TABLE public.chart_of_accounts
  ADD COLUMN IF NOT EXISTS level_no INTEGER;

COMMENT ON COLUMN public.chart_of_accounts.level_no IS 'Hierarchy depth from COA template clone';

ALTER TABLE public.coa_template_accounts
  ADD COLUMN IF NOT EXISTS level_no INTEGER;

COMMENT ON COLUMN public.coa_template_accounts.level_no IS 'Hierarchy depth in COA template';
