ALTER TABLE direct_sales
  ADD COLUMN IF NOT EXISTS item_stock_posted BOOLEAN NOT NULL DEFAULT FALSE;

-- Older sales without a linked Sales Order already deducted item stock.
-- Sales Order-linked invoices did not, so leave those unposted for safe edits/deletes.
UPDATE direct_sales
SET item_stock_posted = TRUE
WHERE sales_order_no IS NULL
  AND item_stock_posted = FALSE;
