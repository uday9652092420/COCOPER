-- =============================================================================
-- Add fiscal_year_id to purchase_invoice (list + create support in service layer)
-- Pattern: Same as add_fiscal_year_to_goods_receipt.sql / purchase_requisition
-- =============================================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'purchase_invoice' AND column_name = 'fiscal_year_id'
    ) THEN
        ALTER TABLE public.purchase_invoice
            ADD COLUMN fiscal_year_id UUID NULL REFERENCES fiscal_years(id) ON DELETE SET NULL;
    END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_purchase_invoice_fiscal_year_id ON public.purchase_invoice(fiscal_year_id);
