/**
 * File: backend/sql/budget_schema.sql
 * Purpose: Budget header and detail tables for fiscal-year budget management.
 */

BEGIN;

CREATE TABLE IF NOT EXISTS public.budget_header (
    budget_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    business_unit_id UUID NOT NULL REFERENCES public.business_units(id) ON DELETE RESTRICT,
    financial_year_id UUID NOT NULL REFERENCES public.fiscal_years(id) ON DELETE RESTRICT,
    budget_name VARCHAR(200) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Draft',
    created_by UUID NULL,
    created_date TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_by UUID NULL,
    updated_date TIMESTAMPTZ NULL,
    CONSTRAINT budget_header_status_check CHECK (status IN ('Draft', 'Completed', 'Approved')),
    CONSTRAINT budget_header_bu_fy_unique UNIQUE (business_unit_id, financial_year_id)
);

CREATE TABLE IF NOT EXISTS public.budget_details (
    detail_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    budget_id UUID NOT NULL REFERENCES public.budget_header(budget_id) ON DELETE CASCADE,
    account_id UUID NOT NULL REFERENCES public.chart_of_accounts(id) ON DELETE RESTRICT,
    previous_budget DECIMAL(18, 4) NOT NULL DEFAULT 0,
    current_budget DECIMAL(18, 4) NOT NULL DEFAULT 0,
    running_balance DECIMAL(18, 4) NOT NULL DEFAULT 0,
    CONSTRAINT budget_details_budget_account_unique UNIQUE (budget_id, account_id)
);

CREATE INDEX IF NOT EXISTS idx_budget_header_org ON public.budget_header(org_id);
CREATE INDEX IF NOT EXISTS idx_budget_header_bu_fy ON public.budget_header(business_unit_id, financial_year_id);
CREATE INDEX IF NOT EXISTS idx_budget_details_budget ON public.budget_details(budget_id);
CREATE INDEX IF NOT EXISTS idx_budget_details_account ON public.budget_details(account_id);

COMMIT;
