/**
 * File: backend/sql/get_delivery_note_batches_from_ledger.sql
 * Purpose: Create function to fetch batch allocations from transaction_ledgers for a delivery note item
 * 
 * When a delivery note item is loaded into Sales Invoice, we need to fetch the actual batch allocations
 * that were selected when the delivery note was created. These are stored in transaction_ledgers table.
 */

DROP FUNCTION IF EXISTS sp_get_delivery_note_batch_allocations(uuid, uuid) CASCADE;

-- =====================================================
-- DELIVERY NOTE BATCH ALLOCATIONS
-- =====================================================
CREATE FUNCTION sp_get_delivery_note_batch_allocations(
    p_delivery_note_id uuid,
    p_delivery_note_item_id uuid
)
RETURNS TABLE(
    id bigint,
    item_batch_id bigint,
    batch_number varchar,
    quantity numeric,
    mfd_date date,
    expiry_date date
)
LANGUAGE SQL
STABLE
AS $$
    SELECT 
        tl.item_batch_id as id,
        tl.item_batch_id,
        ib.batch_number,
        tl.quantity,
        ib.mfg_date as mfd_date,
        ib.expiry_date
    FROM public.transaction_ledgers tl
    LEFT JOIN public.item_batches ib 
        ON tl.item_batch_id = ib.item_batch_id
    WHERE tl.reference_id = p_delivery_note_item_id::varchar
      AND tl.document_id = p_delivery_note_id::varchar
      AND tl.inventory_type_id = 30  -- Delivery note document type
      AND tl.item_batch_id IS NOT NULL  -- Differentiate batch allocations
    ORDER BY tl.transaction_date DESC;
$$;
