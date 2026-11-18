/**
 * File: backend/sql/opening_balance_cost_allocations_schema.sql
 * Purpose: Store per-line cost center hierarchy amounts on opening balance lines.
 * Run manually in PostgreSQL (not a migration).
 */

CREATE TABLE IF NOT EXISTS public.opening_balance_line_cost_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opening_balance_line_id UUID NOT NULL
    REFERENCES public.opening_balance_lines(id) ON DELETE CASCADE,
  hierarchy_node_id UUID NOT NULL
    REFERENCES public.cost_center_hierarchy(id) ON DELETE CASCADE,
  amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT opening_balance_line_cost_allocations_unique
    UNIQUE (opening_balance_line_id, hierarchy_node_id)
);

CREATE INDEX IF NOT EXISTS idx_obl_cost_alloc_line_id
  ON public.opening_balance_line_cost_allocations(opening_balance_line_id);

CREATE INDEX IF NOT EXISTS idx_obl_cost_alloc_node_id
  ON public.opening_balance_line_cost_allocations(hierarchy_node_id);
