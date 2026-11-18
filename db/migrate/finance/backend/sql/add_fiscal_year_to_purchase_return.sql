-- =============================================================================
-- Add fiscal_year_id to purchase_return (list + create support in service layer)
-- Pattern: Same as add_fiscal_year_to_purchase_invoice.sql / purchase_order
-- =============================================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'purchase_return' AND column_name = 'fiscal_year_id'
    ) THEN
        ALTER TABLE public.purchase_return
            ADD COLUMN fiscal_year_id UUID NULL REFERENCES fiscal_years(id) ON DELETE SET NULL;
    END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_purchase_return_fiscal_year_id ON public.purchase_return(fiscal_year_id);
