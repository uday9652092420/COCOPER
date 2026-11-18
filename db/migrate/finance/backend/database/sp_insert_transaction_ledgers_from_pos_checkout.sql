/**
 * File: backend/database/sp_insert_transaction_ledgers_from_pos_checkout.sql
 * Purpose: Insert transaction_ledgers for POS checkout (inventory_type_id = 3)
 *
 * GDN-aligned — NO extra columns on pos_checkout_items:
 *   - pos_checkout_items.checkout_id = pos_checkout_header.id (p_checkout_id)
 *   - Load all lines: WHERE pci.checkout_id = p_checkout_id
 *   - reference_id = pos_checkout_items.id
 *   - product_id / tracking_type from products via saved line
 *   - batch/serial IDs from finalize request JSON (p_items_json)
 *   - document_id = pos_checkout_header.id (= p_checkout_id)
 *   - inventory_type_id = 3 (POS Sale)
 */

DROP FUNCTION IF EXISTS sp_insert_transaction_ledgers_from_pos_checkout(UUID);
DROP FUNCTION IF EXISTS sp_insert_transaction_ledgers_from_pos_checkout(UUID, JSONB);

CREATE OR REPLACE FUNCTION sp_insert_transaction_ledgers_from_pos_checkout(
    p_checkout_id UUID,
    p_items_json JSONB
)
RETURNS TABLE (
    success BOOLEAN,
    message VARCHAR,
    ledgers_created INT
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_item RECORD;
    v_alloc JSONB;
    v_ledgers_created INT := 0;
    v_existing_count INT := 0;
    v_item_batch_id BIGINT;
    v_item_serial_id BIGINT;
    v_alloc_qty NUMERIC;
    v_batch_no VARCHAR;
    v_serial_no VARCHAR;
    v_items_with_ledger INT := 0;
    v_total_items INT := 0;
BEGIN
    RAISE NOTICE '[sp_insert_transaction_ledgers_from_pos_checkout] START checkout=%', p_checkout_id;

    IF p_checkout_id IS NULL THEN
        RETURN QUERY SELECT false, 'Checkout ID is required'::VARCHAR, 0;
        RETURN;
    END IF;

    IF p_items_json IS NULL OR jsonb_typeof(p_items_json) <> 'array' OR jsonb_array_length(p_items_json) = 0 THEN
        RETURN QUERY SELECT false, 'Items JSON is required'::VARCHAR, 0;
        RETURN;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pos_checkout_header WHERE id = p_checkout_id) THEN
        RETURN QUERY SELECT false, ('Checkout not found: ' || p_checkout_id::TEXT)::VARCHAR, 0;
        RETURN;
    END IF;

    SELECT COUNT(*)
    INTO v_existing_count
    FROM transaction_ledgers
    WHERE document_id = p_checkout_id::VARCHAR
      AND inventory_type_id = 3;

    IF v_existing_count > 0 THEN
        RETURN QUERY SELECT true, 'Transaction ledgers already created for this checkout'::VARCHAR, 0;
        RETURN;
    END IF;

    SELECT COUNT(*)
    INTO v_total_items
    FROM pos_checkout_items
    WHERE checkout_id = p_checkout_id
      AND qty > 0
      AND product_id IS NOT NULL;

    IF v_total_items = 0 THEN
        RETURN QUERY SELECT false, 'No checkout items found for transaction ledger creation'::VARCHAR, 0;
        RETURN;
    END IF;

    IF v_total_items <> jsonb_array_length(p_items_json) THEN
        RETURN QUERY SELECT false,
            ('Checkout item count mismatch: saved=' || v_total_items || ', payload=' || jsonb_array_length(p_items_json))::VARCHAR,
            0;
        RETURN;
    END IF;

    -- pos_checkout_items.checkout_id stores pos_checkout_header.id — load all lines for this checkout
    FOR v_item IN
        WITH saved AS (
            SELECT
                pci.id AS checkout_item_id,
                pci.checkout_id,
                pci.product_id,
                pci.qty,
                pci.unit_price,
                COALESCE(p.tracking_type, 1) AS tracking_type,
                ROW_NUMBER() OVER (ORDER BY pci.line_number, pci.id) AS item_seq
            FROM pos_checkout_items pci
            JOIN products p ON p.id = pci.product_id
            WHERE pci.checkout_id = p_checkout_id
              AND pci.qty > 0
              AND pci.product_id IS NOT NULL
        ),
        payload AS (
            SELECT
                t.value AS json_item,
                t.ordinality::INT AS item_seq
            FROM jsonb_array_elements(p_items_json) WITH ORDINALITY AS t(value, ordinality)
        )
        SELECT
            s.checkout_item_id,
            s.checkout_id,
            s.product_id,
            s.qty,
            s.unit_price,
            s.tracking_type,
            pl.json_item
        FROM saved s
        INNER JOIN payload pl ON pl.item_seq = s.item_seq
        ORDER BY s.item_seq
    LOOP
        -- Batch-controlled (tracking_type = 3) — allocations from JSON payload
        IF v_item.tracking_type = 3 THEN
            IF v_item.json_item->'batch_allocations' IS NOT NULL
               AND jsonb_typeof(v_item.json_item->'batch_allocations') = 'array'
               AND jsonb_array_length(v_item.json_item->'batch_allocations') > 0 THEN

                FOR v_alloc IN SELECT jsonb_array_elements(v_item.json_item->'batch_allocations')
                LOOP
                    v_item_batch_id := COALESCE(
                        NULLIF(v_alloc->>'item_batch_id', '')::BIGINT,
                        NULLIF(v_alloc->>'id', '')::BIGINT,
                        NULLIF(v_alloc->>'batch_id', '')::BIGINT
                    );

                    v_alloc_qty := COALESCE(
                        NULLIF(v_alloc->>'qty', '')::NUMERIC,
                        NULLIF(v_alloc->>'quantity', '')::NUMERIC,
                        0
                    );

                    IF v_item_batch_id IS NULL OR v_alloc_qty <= 0 THEN
                        CONTINUE;
                    END IF;

                    INSERT INTO transaction_ledgers (
                        inventory_type_id,
                        reference_id,
                        document_id,
                        product_id,
                        item_batch_id,
                        quantity,
                        sale_price,
                        transaction_date
                    ) VALUES (
                        3,
                        v_item.checkout_item_id::VARCHAR,
                        p_checkout_id::VARCHAR,
                        v_item.product_id,
                        v_item_batch_id,
                        v_alloc_qty,
                        v_item.unit_price,
                        CURRENT_TIMESTAMP
                    );

                    v_ledgers_created := v_ledgers_created + 1;
                END LOOP;

            ELSE
                v_batch_no := NULLIF(btrim(COALESCE(v_item.json_item->>'batch_no', '')), '');

                IF v_batch_no IS NOT NULL THEN
                    SELECT ib.item_batch_id
                    INTO v_item_batch_id
                    FROM item_batches ib
                    WHERE ib.product_id = v_item.product_id
                      AND ib.batch_number = v_batch_no
                    ORDER BY ib.created_date DESC NULLS LAST
                    LIMIT 1;

                    IF v_item_batch_id IS NULL THEN
                        RAISE EXCEPTION 'Unable to resolve item_batch_id for product % batch %',
                            v_item.product_id, v_batch_no;
                    END IF;

                    INSERT INTO transaction_ledgers (
                        inventory_type_id,
                        reference_id,
                        document_id,
                        product_id,
                        item_batch_id,
                        quantity,
                        sale_price,
                        transaction_date
                    ) VALUES (
                        3,
                        v_item.checkout_item_id::VARCHAR,
                        p_checkout_id::VARCHAR,
                        v_item.product_id,
                        v_item_batch_id,
                        v_item.qty,
                        v_item.unit_price,
                        CURRENT_TIMESTAMP
                    );

                    v_ledgers_created := v_ledgers_created + 1;
                ELSE
                    RAISE EXCEPTION 'Batch-controlled product % requires batch_allocations for checkout item %',
                        v_item.product_id, v_item.checkout_item_id;
                END IF;
            END IF;

        ELSIF v_item.tracking_type = 2 THEN
            IF v_item.json_item->'serial_allocations' IS NOT NULL
               AND jsonb_typeof(v_item.json_item->'serial_allocations') = 'array'
               AND jsonb_array_length(v_item.json_item->'serial_allocations') > 0 THEN

                FOR v_alloc IN SELECT jsonb_array_elements(v_item.json_item->'serial_allocations')
                LOOP
                    v_item_serial_id := COALESCE(
                        NULLIF(v_alloc->>'item_serial_id', '')::BIGINT,
                        NULLIF(v_alloc->>'id', '')::BIGINT,
                        NULLIF(v_alloc->>'serial_id', '')::BIGINT
                    );

                    v_alloc_qty := COALESCE(
                        NULLIF(v_alloc->>'qty', '')::NUMERIC,
                        NULLIF(v_alloc->>'quantity', '')::NUMERIC,
                        1
                    );

                    IF v_item_serial_id IS NULL OR v_alloc_qty <= 0 THEN
                        CONTINUE;
                    END IF;

                    INSERT INTO transaction_ledgers (
                        inventory_type_id,
                        reference_id,
                        document_id,
                        product_id,
                        item_serial_id,
                        quantity,
                        sale_price,
                        transaction_date
                    ) VALUES (
                        3,
                        v_item.checkout_item_id::VARCHAR,
                        p_checkout_id::VARCHAR,
                        v_item.product_id,
                        v_item_serial_id,
                        v_alloc_qty,
                        v_item.unit_price,
                        CURRENT_TIMESTAMP
                    );

                    v_ledgers_created := v_ledgers_created + 1;
                END LOOP;

            ELSE
                v_serial_no := NULLIF(btrim(COALESCE(v_item.json_item->>'serial_no', '')), '');

                IF v_serial_no IS NOT NULL THEN
                    SELECT iser.item_serial_id
                    INTO v_item_serial_id
                    FROM item_serials iser
                    WHERE iser.product_id = v_item.product_id
                      AND iser.serial_number = v_serial_no
                    ORDER BY iser.created_date DESC NULLS LAST
                    LIMIT 1;

                    IF v_item_serial_id IS NULL THEN
                        RAISE EXCEPTION 'Unable to resolve item_serial_id for product % serial %',
                            v_item.product_id, v_serial_no;
                    END IF;

                    INSERT INTO transaction_ledgers (
                        inventory_type_id,
                        reference_id,
                        document_id,
                        product_id,
                        item_serial_id,
                        quantity,
                        sale_price,
                        transaction_date
                    ) VALUES (
                        3,
                        v_item.checkout_item_id::VARCHAR,
                        p_checkout_id::VARCHAR,
                        v_item.product_id,
                        v_item_serial_id,
                        v_item.qty,
                        v_item.unit_price,
                        CURRENT_TIMESTAMP
                    );

                    v_ledgers_created := v_ledgers_created + 1;
                ELSE
                    RAISE EXCEPTION 'Serial-controlled product % requires serial_allocations for checkout item %',
                        v_item.product_id, v_item.checkout_item_id;
                END IF;
            END IF;

        ELSE
            INSERT INTO transaction_ledgers (
                inventory_type_id,
                reference_id,
                document_id,
                product_id,
                quantity,
                sale_price,
                transaction_date
            ) VALUES (
                3,
                v_item.checkout_item_id::VARCHAR,
                p_checkout_id::VARCHAR,
                v_item.product_id,
                v_item.qty,
                v_item.unit_price,
                CURRENT_TIMESTAMP
            );

            v_ledgers_created := v_ledgers_created + 1;
        END IF;
    END LOOP;

    IF v_ledgers_created = 0 THEN
        RETURN QUERY SELECT false,
            ('No checkout items matched for checkout_id ' || p_checkout_id::TEXT)::VARCHAR,
            0;
        RETURN;
    END IF;

    SELECT COUNT(DISTINCT reference_id)
    INTO v_items_with_ledger
    FROM transaction_ledgers
    WHERE document_id = p_checkout_id::VARCHAR
      AND inventory_type_id = 3;

    IF v_items_with_ledger <> v_total_items THEN
        RAISE EXCEPTION 'Transaction ledger validation failed: expected % checkout items, found % with ledger entries',
            v_total_items, v_items_with_ledger;
    END IF;

    RETURN QUERY SELECT true, 'Transaction ledgers created successfully'::VARCHAR, v_ledgers_created;

EXCEPTION
    WHEN OTHERS THEN
        RETURN QUERY SELECT false, SQLERRM::VARCHAR, v_ledgers_created;
END;
$$;

\echo 'sp_insert_transaction_ledgers_from_pos_checkout created successfully'
