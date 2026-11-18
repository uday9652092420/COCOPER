/**
 * File: backend/database/sp_update_sales_return_transaction_ledger.sql
 * Purpose: Update existing transaction_ledger entries for batch/serial allocations
 * 
 * Instead of DELETE + CREATE (which generates new IDs), this UPDATEs existing
 * transaction_ledger rows to change batch_id or serial_id allocations.
 * 
 * Usage:
 *   SELECT sp_update_sales_return_transaction_ledger(
 *     p_transaction_ledger_id,  -- ID of the ledger entry to update
 *     p_quantity,               -- Updated quantity
 *     p_item_batch_id,          -- New batch ID (NULL if serial)
 *     p_item_serial_id          -- New serial ID (NULL if batch)
 *   );
 */

CREATE OR REPLACE FUNCTION public.sp_update_sales_return_transaction_ledger(
    p_transaction_ledger_id BIGINT,
    p_quantity NUMERIC(18,4),
    p_item_batch_id BIGINT DEFAULT NULL,
    p_item_serial_id BIGINT DEFAULT NULL
)
RETURNS TABLE(
    transaction_ledger_id BIGINT,
    inventory_type_id INTEGER,
    reference_id CHARACTER VARYING,
    document_id CHARACTER VARYING,
    product_id UUID,
    item_batch_id BIGINT,
    item_serial_id BIGINT,
    quantity NUMERIC(18,4),
    transaction_date TIMESTAMP
) AS $$
BEGIN
    -- Validate inputs
    IF p_transaction_ledger_id IS NULL THEN
        RAISE EXCEPTION 'Invalid parameter: transaction_ledger_id is required';
    END IF;
    
    IF p_quantity <= 0 THEN
        RAISE EXCEPTION 'Quantity must be greater than 0, got: %', p_quantity;
    END IF;
    
    -- Update the transaction ledger record, preserve all other fields
    RETURN QUERY
    UPDATE public.transaction_ledgers 
    SET 
        quantity = p_quantity,
        item_batch_id = p_item_batch_id,
        item_serial_id = p_item_serial_id
    WHERE transaction_ledger_id = p_transaction_ledger_id
    RETURNING 
        transaction_ledgers.transaction_ledger_id,
        transaction_ledgers.inventory_type_id,
        transaction_ledgers.reference_id,
        transaction_ledgers.document_id,
        transaction_ledgers.product_id,
        transaction_ledgers.item_batch_id,
        transaction_ledgers.item_serial_id,
        transaction_ledgers.quantity,
        transaction_ledgers.transaction_date;
        
END;
$$ LANGUAGE plpgsql;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION public.sp_update_sales_return_transaction_ledger TO postgres;
