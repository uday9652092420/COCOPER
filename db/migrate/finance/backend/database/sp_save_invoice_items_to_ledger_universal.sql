-- ===============================================
-- Universal Transaction Ledger Function
-- Purpose: ONE function to save ALL types of items to transaction_ledgers
-- Handles: Batch (type 3), Serial (type 2), Normal/None (type 1)
-- ===============================================

DROP FUNCTION IF EXISTS sp_save_invoice_items_to_ledger(VARCHAR, VARCHAR, UUID, JSONB, INT);

CREATE OR REPLACE FUNCTION sp_save_invoice_items_to_ledger(
    p_reference_id VARCHAR,        -- invoice detail id
    p_document_id VARCHAR,         -- invoice id
    p_product_id UUID,             -- product id
    p_allocations JSONB,           -- [{id, quantity}, ...] (batch/serial/null based on tracking_type)
    p_tracking_type INT            -- 1=none, 2=serial, 3=batch
)
RETURNS TABLE (
    inserted_count INTEGER,
    tracking_type_name VARCHAR,
    status VARCHAR
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_allocation JSONB;
    v_id BIGINT;
    v_quantity NUMERIC;
    v_inserted_count INTEGER := 0;
    v_status VARCHAR := '';
    v_type_name VARCHAR := '';
BEGIN

    RAISE NOTICE '[sp_save_invoice_items_to_ledger] START - reference_id=% document_id=% tracking_type=%', 
        p_reference_id, p_document_id, p_tracking_type;

    -- Determine tracking type name
    CASE p_tracking_type
        WHEN 1 THEN v_type_name := 'NORMAL (no tracking)';
        WHEN 2 THEN v_type_name := 'SERIAL';
        WHEN 3 THEN v_type_name := 'BATCH';
        ELSE v_type_name := 'UNKNOWN';
    END CASE;

    -- If tracking_type = 1 (NORMAL/NONE) - save with both batch and serial as NULL
    IF p_tracking_type = 1 THEN
        RAISE NOTICE '[sp_save_invoice_items_to_ledger] Processing NORMAL item (tracking_type=1)';
        
        INSERT INTO transaction_ledgers (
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
            2,
            p_reference_id,
            p_document_id,
            p_product_id,
            NULL::BIGINT,          -- No batch ID
            NULL::BIGINT,          -- No serial ID
            1,                      -- Default quantity
            CURRENT_TIMESTAMP
        );
        
        v_inserted_count := 1;
        v_status := 'SUCCESS: Saved 1 normal item (no tracking)';
        
    -- If tracking_type = 3 (BATCH) - save with item_batch_id populated
    ELSIF p_tracking_type = 3 THEN
        RAISE NOTICE '[sp_save_invoice_items_to_ledger] Processing BATCH items (tracking_type=3)';
        
        IF p_allocations IS NULL OR jsonb_array_length(p_allocations) = 0 THEN
            v_status := 'SKIP: No batch allocations provided';
            RETURN QUERY SELECT 0::INTEGER, v_type_name::VARCHAR, v_status::VARCHAR;
            RETURN;
        END IF;

        -- Process each batch
        FOR v_allocation IN SELECT * FROM jsonb_array_elements(p_allocations)
        LOOP
            v_id := COALESCE(
                (v_allocation->>'item_batch_id')::BIGINT,
                (v_allocation->>'id')::BIGINT
            );
            v_quantity := COALESCE((v_allocation->>'quantity')::NUMERIC, 0);

            IF v_id IS NULL OR v_quantity <= 0 THEN
                RAISE NOTICE '[sp_save_invoice_items_to_ledger] ⏭️  Skipping invalid batch: %', v_allocation;
                CONTINUE;
            END IF;

            INSERT INTO transaction_ledgers (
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
                2,
                p_reference_id,
                p_document_id,
                p_product_id,
                v_id,                  -- ✅ Batch ID saved here
                NULL::BIGINT,          -- No serial ID
                v_quantity,
                CURRENT_TIMESTAMP
            );

            v_inserted_count := v_inserted_count + 1;
            RAISE NOTICE '[sp_save_invoice_items_to_ledger] ✅ Inserted batch_id=% qty=%', v_id, v_quantity;

        END LOOP;

        v_status := FORMAT('SUCCESS: Inserted %s batch items', v_inserted_count);

    -- If tracking_type = 2 (SERIAL) - save with item_serial_id populated
    ELSIF p_tracking_type = 2 THEN
        RAISE NOTICE '[sp_save_invoice_items_to_ledger] Processing SERIAL items (tracking_type=2)';
        
        IF p_allocations IS NULL OR jsonb_array_length(p_allocations) = 0 THEN
            v_status := 'SKIP: No serial allocations provided';
            RETURN QUERY SELECT 0::INTEGER, v_type_name::VARCHAR, v_status::VARCHAR;
            RETURN;
        END IF;

        -- Process each serial
        FOR v_allocation IN SELECT * FROM jsonb_array_elements(p_allocations)
        LOOP
            v_id := COALESCE(
                (v_allocation->>'item_serial_id')::BIGINT,
                (v_allocation->>'id')::BIGINT
            );
            v_quantity := COALESCE((v_allocation->>'quantity')::NUMERIC, 0);

            IF v_id IS NULL OR v_quantity <= 0 THEN
                RAISE NOTICE '[sp_save_invoice_items_to_ledger] ⏭️  Skipping invalid serial: %', v_allocation;
                CONTINUE;
            END IF;

            INSERT INTO transaction_ledgers (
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
                2,
                p_reference_id,
                p_document_id,
                p_product_id,
                NULL::BIGINT,          -- No batch ID
                v_id,                  -- ✅ Serial ID saved here
                v_quantity,
                CURRENT_TIMESTAMP
            );

            v_inserted_count := v_inserted_count + 1;
            RAISE NOTICE '[sp_save_invoice_items_to_ledger] ✅ Inserted serial_id=% qty=%', v_id, v_quantity;

        END LOOP;

        v_status := FORMAT('SUCCESS: Inserted %s serial items', v_inserted_count);

    ELSE
        v_status := FORMAT('ERROR: Unknown tracking_type=%s', p_tracking_type);
        RAISE NOTICE '[sp_save_invoice_items_to_ledger] ❌ %', v_status;
        RETURN QUERY SELECT 0::INTEGER, v_type_name::VARCHAR, v_status::VARCHAR;
        RETURN;
    END IF;

    RAISE NOTICE '[sp_save_invoice_items_to_ledger] ✅ COMPLETE: %', v_status;
    RETURN QUERY SELECT v_inserted_count::INTEGER, v_type_name::VARCHAR, v_status::VARCHAR;

EXCEPTION
WHEN OTHERS THEN
    v_status := FORMAT('ERROR: %s', SQLERRM);
    RAISE NOTICE '[sp_save_invoice_items_to_ledger] ❌ %', v_status;
    RETURN QUERY SELECT 0::INTEGER, v_type_name::VARCHAR, v_status::VARCHAR;
END;
$$;

\echo '✅ sp_save_invoice_items_to_ledger created (Universal function for all item types)'

-- ===============================================
-- Summary
-- ===============================================
-- ONE function to handle all cases:
--
-- INPUT: p_tracking_type (1, 2, or 3)
--        p_allocations (batch/serial/null array)
--
-- OUTPUT:
--   - Type 1 (NORMAL): Saves with item_batch_id=NULL, item_serial_id=NULL
--   - Type 2 (SERIAL): Saves with item_serial_id populated, item_batch_id=NULL
--   - Type 3 (BATCH): Saves with item_batch_id populated, item_serial_id=NULL
--
-- Example calls:
-- SELECT * FROM sp_save_invoice_items_to_ledger(
--     'detail-id', 'invoice-id', 'product-uuid'::UUID,
--     '[{"id":123,"quantity":5}]'::JSONB,
--     3  -- BATCH
-- );
--
-- SELECT * FROM sp_save_invoice_items_to_ledger(
--     'detail-id', 'invoice-id', 'product-uuid'::UUID,
--     '[{"id":456,"quantity":1}]'::JSONB,
--     2  -- SERIAL
-- );
--
-- SELECT * FROM sp_save_invoice_items_to_ledger(
--     'detail-id', 'invoice-id', 'product-uuid'::UUID,
--     NULL::JSONB,
--     1  -- NORMAL
-- );
-- ===============================================

\echo '✅ All transaction_ledgers functions created successfully'
