ALTER TABLE public.purchase_orders
  ADD COLUMN IF NOT EXISTS inventory_stock_source TEXT NOT NULL DEFAULT 'purchase_order';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'purchase_orders_inventory_stock_source_check'
      AND conrelid = 'public.purchase_orders'::regclass
  ) THEN
    ALTER TABLE public.purchase_orders
      ADD CONSTRAINT purchase_orders_inventory_stock_source_check
      CHECK (inventory_stock_source IN ('none', 'purchase_order', 'purchase_invoice'));
  END IF;
END;
$$;
