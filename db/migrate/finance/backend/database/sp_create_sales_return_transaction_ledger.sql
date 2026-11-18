/**
 * File: backend/database/sp_create_sales_return_transaction_ledger.sql
 * Purpose: Stored procedure to create transaction ledger entries for sales returns
 * 
 * This function handles saving inventory transactions when a sales return is created.
 * It tracks the return of items in the transaction_ledgers table with:
 * - inventory_type_id = 4 (Sales Return)
 * - reference_id = sales_return_details.id (the line item)
 * - document_id = sales_return.id (the header)
 * - Supports batch tracking (item_batch_id)
 * - Supports serial tracking (item_serial_id)
 * 
 * Usage:
 *   SELECT sp_create_sales_return_transaction_ledger(
 *     p_reference_id,      -- sales_return_details.id
 *     p_document_id,       -- sales_return.id
 *     p_product_id,
 *     p_quantity,
 *     p_item_batch_id,     -- NULL if no batch tracking
 *     p_item_serial_id     -- NULL if no serial tracking
 *   );
 */

CREATE OR REPLACE FUNCTION public.sp_create_sales_return_transaction_ledger(
    p_reference_id CHARACTER VARYING,
    p_document_id CHARACTER VARYING,
    p_product_id UUID,
    p_quantity NUMERIC(18,4) DEFAULT 0,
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
DECLARE
    v_inventory_type_id INTEGER := 4;  -- Sales Return inventory type
BEGIN
    -- Validate inputs
    IF p_reference_id IS NULL OR p_document_id IS NULL OR p_product_id IS NULL THEN
        RAISE EXCEPTION 'Invalid parameters: reference_id, document_id, and product_id are required';
    END IF;
    
    -- Validate quantity is positive
    IF p_quantity <= 0 THEN
        RAISE EXCEPTION 'Quantity must be greater than 0, got: %', p_quantity;
    END IF;
    
    -- Insert transaction ledger record
    RETURN QUERY
    INSERT INTO public.transaction_ledgers (
        inventory_type_id,
        reference_id,
        document_id,
        product_id,
        item_batch_id,
        item_serial_id,
        quantity,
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
        transaction_ledgers.transaction_date;
        
END;
$$ LANGUAGE plpgsql;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION public.sp_create_sales_return_transaction_ledger TO postgres;

---
--- NEW: Create transaction ledger entries for existing sales return by sales_return_id
---

/**
 * File: sp_populate_sales_return_transaction_ledgers.sql
 * Purpose: Populate transaction_ledgers table for existing sales returns
 * 
 * This function queries existing sales_return_details and creates corresponding
 * transaction_ledger entries. Use this to retroactively populate transaction_ledgers
 * for sales returns that were already saved in the database.
 * 
 * It will:
 * 1. Find all details for the given sales_return_id
 * 2. Create transaction_ledger entry for each detail
 * 3. Skip entries that already exist (to avoid duplicates)
 * 4. Return count of created entries
 * 
 * Usage:
 *   SELECT sp_populate_sales_return_transaction_ledgers(
 *     p_sales_return_id,    -- sales_return.id
 *     p_skip_existing       -- TRUE to skip if already exists, FALSE to create all
 *   );
 */

CREATE OR REPLACE FUNCTION public.sp_populate_sales_return_transaction_ledgers(
    p_sales_return_id UUID,
    p_skip_existing BOOLEAN DEFAULT TRUE
)
RETURNS TABLE(
    created_count INTEGER,
    skipped_count INTEGER,
    error_count INTEGER,
    message TEXT
) AS $$
DECLARE
    v_inventory_type_id INTEGER := 4;  -- Sales Return
    v_created_count INTEGER := 0;
    v_skipped_count INTEGER := 0;
    v_error_count INTEGER := 0;
    v_detail RECORD;
    v_already_exists BOOLEAN;
BEGIN
    -- Validate input
    IF p_sales_return_id IS NULL THEN
        RETURN QUERY SELECT 0, 0, 1, 'ERROR: p_sales_return_id is required'::TEXT;
        RETURN;
    END IF;
    
    -- Verify sales_return exists
    IF NOT EXISTS (SELECT 1 FROM sales_returns WHERE id = p_sales_return_id) THEN
        RETURN QUERY SELECT 0, 0, 1, FORMAT('ERROR: Sales return not found: %', p_sales_return_id)::TEXT;
        RETURN;
    END IF;
    
    RAISE NOTICE '[sp_populate_sales_return_transaction_ledgers] Starting for sales_return: %', p_sales_return_id;
    
    -- Loop through all details for this sales return
    FOR v_detail IN 
        SELECT 
            id,
            product_id,
            quantity,
            NULL::BIGINT as item_batch_id,  -- We don't have batch info from sales_return_details
            NULL::BIGINT as item_serial_id  -- We don't have serial info from sales_return_details
        FROM sales_return_details
        WHERE sales_return_id = p_sales_return_id
          AND product_id IS NOT NULL
          AND quantity > 0
    LOOP
        BEGIN
            -- Check if transaction ledger entry already exists
            v_already_exists := EXISTS (
                SELECT 1 FROM transaction_ledgers
                WHERE inventory_type_id = v_inventory_type_id
                  AND reference_id = v_detail.id::TEXT
                  AND document_id = p_sales_return_id::TEXT
            );
            
            IF v_already_exists AND p_skip_existing THEN
                v_skipped_count := v_skipped_count + 1;
                RAISE NOTICE '[sp_populate_sales_return_transaction_ledgers] ⏭️  Skipping existing entry for detail: %', v_detail.id;
            ELSE
                -- Insert new transaction ledger entry
                INSERT INTO public.transaction_ledgers (
                    inventory_type_id,
                    reference_id,
                    document_id,
                    product_id,
                    item_batch_id,
                    item_serial_id,
                    quantity,
                    transaction_date
                ) 
                VALUES (
                    v_inventory_type_id,
                    v_detail.id::TEXT,
                    p_sales_return_id::TEXT,
                    v_detail.product_id,
                    v_detail.item_batch_id,
                    v_detail.item_serial_id,
                    v_detail.quantity,
                    CURRENT_TIMESTAMP
                );
                
                v_created_count := v_created_count + 1;
                RAISE NOTICE '[sp_populate_sales_return_transaction_ledgers] ✅ Created entry for detail: %, qty: %', 
                    v_detail.id, v_detail.quantity;
            END IF;
            
        EXCEPTION WHEN OTHERS THEN
            v_error_count := v_error_count + 1;
            RAISE WARNING '[sp_populate_sales_return_transaction_ledgers] ❌ Error for detail %: %', 
                v_detail.id, SQLERRM;
        END;
    END LOOP;
    
    -- Return summary
    RETURN QUERY SELECT 
        v_created_count,
        v_skipped_count,
        v_error_count,
        FORMAT('Successfully created %s entries, skipped %s existing, %s errors for sales_return: %s',
            v_created_count, v_skipped_count, v_error_count, p_sales_return_id)::TEXT;
    
    RAISE NOTICE '[sp_populate_sales_return_transaction_ledgers] ✅ COMPLETED - Created: %, Skipped: %, Errors: %',
        v_created_count, v_skipped_count, v_error_count;
        
END;
$$ LANGUAGE plpgsql;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION public.sp_populate_sales_return_transaction_ledgers TO postgres;
