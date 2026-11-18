/**
 * File: backend/database/sp_create_transaction_ledger_entry.sql
 * Purpose: Stored procedure to create a transaction ledger entry for delivery notes
 * 
 * Usage:
 *   SELECT sp_create_transaction_ledger_entry(
 *     p_reference_id,      -- delivery note item id
 *     p_document_id,       -- delivery note id
 *     p_product_id,
 *     p_item_batch_id,     -- optional for batch tracking
 *     p_quantity,
 *     p_sale_price,        -- optional
 *     p_item_serial_id     -- optional for serial tracking
 *   );
 */

CREATE OR REPLACE FUNCTION public.sp_create_transaction_ledger_entry(
    p_reference_id CHARACTER VARYING,
    p_document_id CHARACTER VARYING,
    p_product_id UUID,
    p_item_batch_id BIGINT DEFAULT NULL,
    p_quantity NUMERIC(18,4) DEFAULT 0,
    p_sale_price NUMERIC(18,4) DEFAULT NULL,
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
    sale_price NUMERIC(18,4),
    transaction_date TIMESTAMP
) AS $$
DECLARE
    v_inventory_type_id INTEGER := 30;  -- Default: 30 for Delivery Notes
BEGIN
    RETURN QUERY
    INSERT INTO public.transaction_ledgers (
        inventory_type_id,
        reference_id,
        document_id,
        product_id,
        item_batch_id,
        item_serial_id,
        quantity,
        sale_price,
        transaction_date
    ) 
    VALUES (
        v_inventory_type_id,
        p_reference_id,
        p_document_id,
        p_product_id,
        p_item_batch_id,
        p_item_serial_id,
        p_quantity,
        p_sale_price,
        CURRENT_TIMESTAMP
    )
    RETURNING 
        transaction_ledgers.transaction_ledger_id,
        transaction_ledgers.inventory_type_id,
        transaction_ledgers.reference_id,
        transaction_ledgers.document_id,
        transaction_ledgers.product_id,
        transaction_ledgers.item_batch_id,
        transaction_ledgers.item_serial_id,
        transaction_ledgers.quantity,
        transaction_ledgers.sale_price,
        transaction_ledgers.transaction_date;
END;
$$ LANGUAGE plpgsql;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION public.sp_create_transaction_ledger_entry TO postgres;
