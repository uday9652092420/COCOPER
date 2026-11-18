/**
 * File: backend/database/batch_stocks_item_batches_transaction_ledgers_indexes.sql
 * Purpose: Create proper indexes for batch_stocks, item_batches, and transaction_ledgers tables
 * Date: 2026-02-20
 * 
 * This script creates comprehensive indexes to optimize query performance for:
 * - Batch stock lookups
 * - Item batch searches
 * - Transaction ledger queries
 */

-- ============================================================
-- 1. BATCH_STOCKS TABLE INDEXES
-- ============================================================

-- Primary lookup by warehouse and batch (UNIQUE constraint already exists)
CREATE INDEX IF NOT EXISTS idx_batch_stocks_product_id 
ON public.batch_stocks(product_id);

CREATE INDEX IF NOT EXISTS idx_batch_stocks_warehouse_id 
ON public.batch_stocks(warehouse_id);

CREATE INDEX IF NOT EXISTS idx_batch_stocks_item_batch_id 
ON public.batch_stocks(item_batch_id);

-- Composite index for warehouse + product queries
CREATE INDEX IF NOT EXISTS idx_batch_stocks_warehouse_product 
ON public.batch_stocks(warehouse_id, product_id);

-- Index for quantity-based queries (finding low stock)
CREATE INDEX IF NOT EXISTS idx_batch_stocks_quantity 
ON public.batch_stocks(quantity);

-- Index for final_quantity calculations (generated column)
CREATE INDEX IF NOT EXISTS idx_batch_stocks_final_quantity 
ON public.batch_stocks(final_quantity);

-- Index for reserved/committed/transit status queries
CREATE INDEX IF NOT EXISTS idx_batch_stocks_reserved 
ON public.batch_stocks(reserved) WHERE reserved > 0;

CREATE INDEX IF NOT EXISTS idx_batch_stocks_commited 
ON public.batch_stocks(commited) WHERE commited > 0;

CREATE INDEX IF NOT EXISTS idx_batch_stocks_transit 
ON public.batch_stocks(transit) WHERE transit > 0;

-- Composite index for warehouse + reserved (common query: find available stock)
CREATE INDEX IF NOT EXISTS idx_batch_stocks_warehouse_reserved 
ON public.batch_stocks(warehouse_id, reserved, commited);

-- ============================================================
-- 2. ITEM_BATCHES TABLE INDEXES
-- ============================================================

-- Primary lookup by product
CREATE INDEX IF NOT EXISTS idx_item_batches_product_id 
ON public.item_batches(product_id);

-- Search by batch number (frequently used)
CREATE INDEX IF NOT EXISTS idx_item_batches_batch_number 
ON public.item_batches(batch_number);

-- Search by serial number
CREATE INDEX IF NOT EXISTS idx_item_batches_serial_number 
ON public.item_batches(serial_number);

-- Date range queries for expiry
CREATE INDEX IF NOT EXISTS idx_item_batches_expiry_date 
ON public.item_batches(expiry_date);

-- Date range queries for manufacturing
CREATE INDEX IF NOT EXISTS idx_item_batches_mfg_date 
ON public.item_batches(mfg_date);

-- Find expired batches (common query)
CREATE INDEX IF NOT EXISTS idx_item_batches_expiry_check 
ON public.item_batches(expiry_date) WHERE expiry_date IS NOT NULL;

-- Composite index: product + batch number (unique lookup)
CREATE INDEX IF NOT EXISTS idx_item_batches_product_batch 
ON public.item_batches(product_id, batch_number);

-- Composite index: product + expiry (find non-expired batches for a product)
CREATE INDEX IF NOT EXISTS idx_item_batches_product_expiry 
ON public.item_batches(product_id, expiry_date);

-- Index for creation/update tracking
CREATE INDEX IF NOT EXISTS idx_item_batches_created_date 
ON public.item_batches(created_date);

CREATE INDEX IF NOT EXISTS idx_item_batches_updated_date 
ON public.item_batches(updated_date);

-- ============================================================
-- 3. TRANSACTION_LEDGERS TABLE INDEXES
-- ============================================================

-- Primary query driver: inventory type lookup
CREATE INDEX IF NOT EXISTS idx_transaction_ledgers_inventory_type_id 
ON public.transaction_ledgers(inventory_type_id);

-- Reference lookups
CREATE INDEX IF NOT EXISTS idx_transaction_ledgers_reference_id 
ON public.transaction_ledgers(reference_id);

CREATE INDEX IF NOT EXISTS idx_transaction_ledgers_document_id 
ON public.transaction_ledgers(document_id);

-- Batch tracking
CREATE INDEX IF NOT EXISTS idx_transaction_ledgers_item_batch_id 
ON public.transaction_ledgers(item_batch_id);

-- Serial tracking
CREATE INDEX IF NOT EXISTS idx_transaction_ledgers_item_serial_id 
ON public.transaction_ledgers(item_serial_id);

-- Lot tracking (if used)
CREATE INDEX IF NOT EXISTS idx_transaction_ledgers_item_lot_id 
ON public.transaction_ledgers(item_lot_id);

-- Product tracking
CREATE INDEX IF NOT EXISTS idx_transaction_ledgers_item_id 
ON public.transaction_ledgers(item_id);

-- Coil tracking (if used)
CREATE INDEX IF NOT EXISTS idx_transaction_ledgers_item_coil_id 
ON public.transaction_ledgers(item_coil_id);

-- Date-based queries
CREATE INDEX IF NOT EXISTS idx_transaction_ledgers_transaction_date 
ON public.transaction_ledgers(transaction_date DESC);

-- Date range index (for period queries: daily, monthly, yearly)
CREATE INDEX IF NOT EXISTS idx_transaction_ledgers_date_range 
ON public.transaction_ledgers(transaction_date, item_id);

-- Composite index: reference lookups with date (find all transactions for a reference in date range)
CREATE INDEX IF NOT EXISTS idx_transaction_ledgers_reference_date 
ON public.transaction_ledgers(reference_id, transaction_date DESC);

-- Composite index: inventory type + date (find all transactions of type in date range)
CREATE INDEX IF NOT EXISTS idx_transaction_ledgers_type_date 
ON public.transaction_ledgers(inventory_type_id, transaction_date DESC);

-- Composite index: document + date (find all items in a document)
CREATE INDEX IF NOT EXISTS idx_transaction_ledgers_document_date 
ON public.transaction_ledgers(document_id, transaction_date);

-- Quantity-based queries (find adjusted quantities)
CREATE INDEX IF NOT EXISTS idx_transaction_ledgers_quantity 
ON public.transaction_ledgers(quantity);

-- Sample quantity tracking
CREATE INDEX IF NOT EXISTS idx_transaction_ledgers_sample_quantity 
ON public.transaction_ledgers(sample_quantity) WHERE sample_quantity > 0;

-- Bonus quantity tracking
CREATE INDEX IF NOT EXISTS idx_transaction_ledgers_bonus_quantity 
ON public.transaction_ledgers(bonus_quantity) WHERE bonus_quantity > 0;

-- Price tracking indexes
CREATE INDEX IF NOT EXISTS idx_transaction_ledgers_sale_price 
ON public.transaction_ledgers(sale_price);

CREATE INDEX IF NOT EXISTS idx_transaction_ledgers_purchase_price 
ON public.transaction_ledgers(purchase_price);

-- Composite index for common report query: item + date range
CREATE INDEX IF NOT EXISTS idx_transaction_ledgers_item_date 
ON public.transaction_ledgers(item_id, transaction_date DESC);

-- Composite index for batch tracking over time
CREATE INDEX IF NOT EXISTS idx_transaction_ledgers_batch_date 
ON public.transaction_ledgers(item_batch_id, transaction_date DESC);

-- Composite index for serial tracking over time
CREATE INDEX IF NOT EXISTS idx_transaction_ledgers_serial_date 
ON public.transaction_ledgers(item_serial_id, transaction_date DESC);

-- ============================================================
-- 4. PARTIAL INDEXES (for common filtering scenarios)
-- ============================================================

-- Find pending transactions (quantity > 0)
CREATE INDEX IF NOT EXISTS idx_transaction_ledgers_pending 
ON public.transaction_ledgers(inventory_type_id, transaction_date DESC) 
WHERE quantity > 0;

-- Find completed transactions (with prices)
CREATE INDEX IF NOT EXISTS idx_transaction_ledgers_with_price 
ON public.transaction_ledgers(item_id, transaction_date DESC) 
WHERE sale_price > 0 OR purchase_price > 0;

-- Find by batch (common for batch expiry reports)
CREATE INDEX IF NOT EXISTS idx_transaction_ledgers_by_batch 
ON public.transaction_ledgers(item_batch_id) 
WHERE item_batch_id IS NOT NULL;

-- Find by serial (common for serial tracking)
CREATE INDEX IF NOT EXISTS idx_transaction_ledgers_by_serial 
ON public.transaction_ledgers(item_serial_id) 
WHERE item_serial_id IS NOT NULL;

-- ============================================================
-- 5. STATISTICS & ANALYSIS
-- ============================================================

-- Analyze the tables for query optimizer
ANALYZE public.batch_stocks;
ANALYZE public.item_batches;
ANALYZE public.transaction_ledgers;

-- ============================================================
-- NOTES
-- ============================================================
/*
Index Strategy Explanation:

1. BATCH_STOCKS:
   - Product + Warehouse lookups (most common)
   - Quantity-based searches (low stock alerts)
   - Status-based filtering (available, reserved, etc.)
   - Final quantity calculations

2. ITEM_BATCHES:
   - Product lookups (which batches for this product)
   - Batch number searches (direct batch lookup)
   - Serial number searches (if using serial-batch hybrid)
   - Expiry date searches (for expiry management)
   - Created/Updated tracking

3. TRANSACTION_LEDGERS:
   - Reference-based lookups (find all transactions for a document)
   - Batch/Serial tracking (trace item movement)
   - Date range queries (period-based reporting)
   - Item-specific tracking (ledger for specific item)
   - Composite indexes for common report patterns

Query Performance Tips:
- For date range queries: Always use transaction_date in WHERE clause with indexes
- For batch tracking: Use item_batch_id + transaction_date composite
- For reports: Use document_id or reference_id with date range
- For reconciliation: Use warehouse_id + product_id in batch_stocks
*/
