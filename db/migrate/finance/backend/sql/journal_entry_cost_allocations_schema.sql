/**
 * File: backend/sql/journal_entry_cost_allocations_schema.sql
 * Purpose: Store per-line cost center hierarchy amounts on journal entries.
 * Run manually in PostgreSQL before using cost center amount allocation in journal entry.
 */

CREATE TABLE IF NOT EXISTS public.journal_entry_line_cost_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_entry_line_id UUID NOT NULL REFERENCES public.journal_entry_lines(id) ON DELETE CASCADE,
  hierarchy_node_id UUID NOT NULL REFERENCES public.cost_center_hierarchy(id) ON DELETE CASCADE,
  amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT journal_entry_line_cost_allocations_unique
    UNIQUE (journal_entry_line_id, hierarchy_node_id)
);

CREATE INDEX IF NOT EXISTS idx_jel_cost_alloc_line_id
  ON public.journal_entry_line_cost_allocations(journal_entry_line_id);

CREATE INDEX IF NOT EXISTS idx_jel_cost_alloc_node_id
  ON public.journal_entry_line_cost_allocations(hierarchy_node_id);
