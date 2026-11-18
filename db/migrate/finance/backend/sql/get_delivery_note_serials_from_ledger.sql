/**
 * File: backend/sql/get_delivery_note_serials_from_ledger.sql
 * Purpose: Create function to fetch serial allocations from transaction_ledgers for a delivery note item
 * 
 * When a delivery note item is loaded into Sales Invoice, we need to fetch the actual serial allocations
 * that were selected when the delivery note was created. These are stored in transaction_ledgers table.
 */

DROP FUNCTION IF EXISTS sp_get_delivery_note_serial_allocations(uuid, uuid) CASCADE;

-- =====================================================
-- DELIVERY NOTE SERIAL ALLOCATIONS
-- =====================================================
CREATE FUNCTION sp_get_delivery_note_serial_allocations(
    p_delivery_note_id uuid,
    p_delivery_note_item_id uuid
)
RETURNS TABLE(
    id bigint,
    item_serial_id bigint,
    serial_number varchar,
    quantity numeric,
    mfd_date date,
    warranty_days integer
)
LANGUAGE SQL
STABLE
AS $$
    SELECT 
        tl.item_serial_id as id,
        tl.item_serial_id,
        isrl.serial_number,
        tl.quantity,
        isrl.mfg_date as mfd_date,
        isrl.warranty_days
    FROM public.transaction_ledgers tl
    LEFT JOIN public.item_serials isrl 
        ON tl.item_serial_id = isrl.item_serial_id
    WHERE tl.reference_id = p_delivery_note_item_id::varchar
      AND tl.document_id = p_delivery_note_id::varchar
      AND tl.inventory_type_id = 30  -- Delivery note document type (same as batch)
      AND tl.item_serial_id IS NOT NULL  -- Differentiate serial allocations
    ORDER BY tl.transaction_date DESC;
$$;
