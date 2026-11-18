-- ============================================
-- CUSTOMER PAYMENTS MODULE - PostgreSQL Stored Procedures
-- Database: GulfERP
-- Purpose: All Insert, Update, Delete operations for customer_payment (Receipt Vouchers)
-- ============================================

-- ============================================
-- 1. CREATE PAYMENT RECORD (Insert)
-- ============================================
DROP FUNCTION IF EXISTS sp_create_customer_payment(
  VARCHAR, DATE, UUID, UUID, UUID, VARCHAR, NUMERIC, VARCHAR, UUID, VARCHAR, VARCHAR, TEXT, VARCHAR, UUID, TEXT
) CASCADE;

DROP FUNCTION IF EXISTS sp_create_customer_payment(
  VARCHAR, DATE, UUID, UUID, UUID, VARCHAR, NUMERIC, VARCHAR, UUID, VARCHAR, VARCHAR, TEXT, VARCHAR, UUID, TEXT, VARCHAR
) CASCADE;

DROP FUNCTION IF EXISTS sp_create_customer_payment(
  VARCHAR, DATE, UUID, UUID, UUID, VARCHAR, NUMERIC, VARCHAR, UUID, VARCHAR, VARCHAR, TEXT, VARCHAR, UUID, TEXT, VARCHAR, DATE
) CASCADE;

DROP FUNCTION IF EXISTS sp_create_customer_payment(
  VARCHAR, DATE, UUID, UUID, UUID, VARCHAR, NUMERIC, VARCHAR, UUID, VARCHAR, VARCHAR, TEXT, VARCHAR, UUID, TEXT, VARCHAR, DATE, BOOLEAN, NUMERIC, UUID
) CASCADE;

DROP FUNCTION IF EXISTS sp_create_customer_payment(
  VARCHAR, DATE, UUID, UUID, UUID, VARCHAR, NUMERIC, VARCHAR, UUID, VARCHAR, VARCHAR, TEXT, VARCHAR, UUID, TEXT, VARCHAR, DATE, BOOLEAN, NUMERIC, UUID, VARCHAR, UUID
) CASCADE;

CREATE OR REPLACE FUNCTION sp_create_customer_payment(
  p_receipt_no VARCHAR,
  p_receipt_date DATE,
  p_customer_id UUID,
  p_business_unit_id UUID,
  p_branch_id UUID,
  p_payment_mode VARCHAR,
  p_amount NUMERIC,
  p_currency VARCHAR,
  p_account_id UUID,
  p_account_name VARCHAR,
  p_reference_no VARCHAR,
  p_notes TEXT,
  p_created_by VARCHAR,
  p_org_id UUID,
  p_items_json TEXT DEFAULT NULL,
  p_customer_trn VARCHAR DEFAULT NULL,
  p_cheque_date DATE DEFAULT NULL,
  p_is_advance BOOLEAN DEFAULT FALSE,
  p_advance_amount NUMERIC DEFAULT 0,
  p_original_advance_id UUID DEFAULT NULL,
  p_customer_contact_no VARCHAR DEFAULT NULL,
  p_fiscal_year_id UUID DEFAULT NULL
)
RETURNS TABLE (
  success BOOLEAN,
  payment_id UUID,
  message VARCHAR
) AS $$
DECLARE
  v_payment_id UUID;
  v_payment_count INT;
  v_items JSONB;
  v_item_record JSONB;
  v_item_ledger_id UUID;
  v_item_allocated_amount NUMERIC;
  v_error_msg CHARACTER VARYING;
BEGIN
  BEGIN
    RAISE NOTICE '[sp_create_customer_payment] Starting with receipt_no=%,customer_id=%,amount=%,items_json=%', 
      p_receipt_no, p_customer_id, p_amount, p_items_json;
    
    -- Check if receipt_no already exists
    SELECT COUNT(*) INTO v_payment_count FROM customer_payment
    WHERE receipt_no = p_receipt_no AND org_id = p_org_id;

    IF v_payment_count > 0 THEN
      RAISE NOTICE '[sp_create_customer_payment] Receipt number already exists: %', p_receipt_no;
      RETURN QUERY SELECT false, NULL::UUID, 'Receipt number already exists'::VARCHAR;
      RETURN;
    END IF;

    -- Insert new payment record
    RAISE NOTICE '[sp_create_customer_payment] Inserting new payment record';
    INSERT INTO customer_payment (
      id,
      receipt_no,
      customer_id,
      business_unit_id,
      branch_id,
      receipt_date,
      amount,
      currency,
      payment_mode,
      account_id,
      account_name,
      reference_no,
      customer_trn,
      customer_contact_no,
      notes,
      cheque_date,
      status,
      org_id,
      created_by,
      is_advance_payment,
      advance_amount,
      fiscal_year_id,
      created_at,
      updated_at
    ) VALUES (
      gen_random_uuid(),
      p_receipt_no,
      p_customer_id,
      p_business_unit_id,
      p_branch_id,
      p_receipt_date,
      p_amount,
      p_currency,
      p_payment_mode,
      p_account_id,
      p_account_name,
      p_reference_no,
      p_customer_trn,
      p_customer_contact_no,
      p_notes,
      p_cheque_date,
      'Draft',
      p_org_id,
      p_created_by,
      p_is_advance,
      CASE WHEN p_is_advance THEN p_amount ELSE p_advance_amount END,
      p_fiscal_year_id,
      NOW(),
      NOW()
    ) RETURNING id INTO v_payment_id;
    
    RAISE NOTICE '[sp_create_customer_payment] Payment inserted with ID: %', v_payment_id;

    -- Insert allocation items if provided and UPDATE balance_amount in customer_ledger
    IF p_items_json IS NOT NULL AND p_items_json != '' AND p_items_json != '[]' THEN
      BEGIN
        RAISE NOTICE '[sp_create_customer_payment] Processing items JSON: %', p_items_json;
        v_items := p_items_json::JSONB;
        
        RAISE NOTICE '[sp_create_customer_payment] Parsed JSONB, array length: %', jsonb_array_length(v_items);
        
        IF v_items IS NOT NULL AND jsonb_array_length(v_items) > 0 THEN
          DECLARE
            v_total_allocated NUMERIC := 0;
          BEGIN
            FOR v_item_record IN SELECT jsonb_array_elements(v_items)
            LOOP
              -- Get customer_ledger_id from allocation
              v_item_ledger_id := (v_item_record->>'customer_ledger_id')::UUID;
              v_item_allocated_amount := (v_item_record->>'allocated_amount')::NUMERIC;
              
              RAISE NOTICE '[sp_create_customer_payment] Processing item: ledger_id=%, amount=%', v_item_ledger_id, v_item_allocated_amount;
              
              -- Track total allocated amount
              v_total_allocated := v_total_allocated + v_item_allocated_amount;
              
              -- Insert item into customer_payment_items table
              INSERT INTO customer_payment_items (
                customer_receipt_id,
                invoice_no,
                invoice_date,
                due_amount,
                allocated_amount
              ) VALUES (
                v_payment_id,
                (v_item_record->>'invoice_no')::VARCHAR,
                (v_item_record->>'invoice_date')::DATE,
                (v_item_record->>'balance_amount')::NUMERIC,
                v_item_allocated_amount
              );
              
              RAISE NOTICE '[sp_create_customer_payment] Item inserted, now updating ledger ID: %', v_item_ledger_id;
              
              -- UPDATE customer_ledger.balance_amount by reducing it
              UPDATE customer_ledger
              SET balance_amount = balance_amount - v_item_allocated_amount
              WHERE id = v_item_ledger_id;
              
              RAISE NOTICE '[sp_create_customer_payment] Ledger updated, rows affected';
              
            END LOOP;
            
            RAISE NOTICE '[sp_create_customer_payment] Finished processing % items, total allocated: %', v_total_allocated, v_total_allocated;
            
            -- ✅ UPDATE ADVANCE PAYMENT REMAINING BALANCE
            -- Case 1: If this IS an advance payment and items were allocated, this would reduce remaining_balance
            -- (For customer payments, we track advance_amount instead)
            IF p_is_advance = TRUE AND v_total_allocated > 0 THEN
              -- For advance payments, we might track it differently
              -- This can be handled in the application logic
              NULL;
            END IF;
            
            -- Case 2: If this payment is funded FROM an advance (original_advance_id provided)
            -- This is handled similarly to supplier payments
            IF p_original_advance_id IS NOT NULL AND v_total_allocated > 0 THEN
              -- Handle advance payment funding if needed
              NULL;
            END IF;
          END;
        ELSE
          RAISE NOTICE '[sp_create_customer_payment] Items JSON is empty or null';
        END IF;
      EXCEPTION WHEN OTHERS THEN
        v_error_msg := 'Error processing allocation items: ' || SQLERRM;
        RAISE NOTICE '%', v_error_msg;
        RAISE EXCEPTION '%', v_error_msg;
      END;
    ELSE
      RAISE NOTICE '[sp_create_customer_payment] No items JSON provided (or empty)';
    END IF;
    
    -- Return success
    RAISE NOTICE '[sp_create_customer_payment] Payment creation complete, returning success';
    RETURN QUERY SELECT true, v_payment_id, 'Payment created successfully'::VARCHAR;

  EXCEPTION WHEN OTHERS THEN
    v_error_msg := 'Error creating payment: ' || SQLERRM;
    RAISE NOTICE '[sp_create_customer_payment] ERROR: %', v_error_msg;
    RETURN QUERY SELECT false, NULL::UUID, v_error_msg::VARCHAR;
  END;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- 2. DELETE PAYMENT RECORD (Delete)
-- ============================================
DROP FUNCTION IF EXISTS sp_delete_customer_payment(
  UUID, VARCHAR, UUID
) CASCADE;

CREATE OR REPLACE FUNCTION sp_delete_customer_payment(
  p_payment_id UUID,
  p_updated_by VARCHAR,
  p_org_id UUID DEFAULT NULL
)
RETURNS TABLE (
  success BOOLEAN,
  message VARCHAR
) AS $$
DECLARE
  v_items_count INTEGER := 0;
  v_item RECORD;
BEGIN
  BEGIN
    -- Process each payment item to restore balance_amount BEFORE deletion
    FOR v_item IN 
      SELECT cpi.id AS item_id,
             COALESCE(cl.id, NULL::UUID) AS ledger_id,
             cpi.allocated_amount
      FROM customer_payment_items cpi
      LEFT JOIN customer_ledger cl ON cl.document_id = 
        (SELECT id FROM sales_invoices WHERE invoice_no = cpi.invoice_no LIMIT 1)
      WHERE cpi.customer_receipt_id = p_payment_id
    LOOP
      -- Restore balance_amount in customer_ledger by adding back the allocated amount
      IF v_item.ledger_id IS NOT NULL THEN
        UPDATE customer_ledger
        SET 
          balance_amount = balance_amount + v_item.allocated_amount
        WHERE id = v_item.ledger_id;
      END IF;

      v_items_count := v_items_count + 1;
    END LOOP;

    -- Delete payment items
    DELETE FROM customer_payment_items
    WHERE customer_receipt_id = p_payment_id;

    -- Delete customer_payment record
    DELETE FROM customer_payment
    WHERE id = p_payment_id
      AND (p_org_id IS NULL OR org_id = p_org_id);

    IF v_items_count > 0 THEN
      RETURN QUERY SELECT true, ('Payment and ' || v_items_count || ' allocated items deleted successfully. Balance amount restored in customer_ledger.')::VARCHAR;
    ELSE
      RETURN QUERY SELECT true, 'Payment deleted successfully. No allocated items to restore.'::VARCHAR;
    END IF;

  EXCEPTION WHEN OTHERS THEN
    RETURN QUERY SELECT false, ('Error deleting payment: ' || SQLERRM)::VARCHAR;
  END;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- 3. POST PAYMENT (Change Status to Posted)
-- ============================================
DROP FUNCTION IF EXISTS sp_post_customer_payment(
  UUID, VARCHAR, UUID
) CASCADE;

CREATE OR REPLACE FUNCTION sp_post_customer_payment(
  p_payment_id UUID,
  p_updated_by VARCHAR,
  p_org_id UUID DEFAULT NULL
)
RETURNS TABLE (
  success BOOLEAN,
  message VARCHAR
) AS $$
DECLARE
  v_current_status VARCHAR;
  v_receipt_no VARCHAR;
  v_customer_id UUID;
  v_amount NUMERIC;
  v_journal_entry_id UUID;
  v_error_msg CHARACTER VARYING;
BEGIN
  BEGIN
    -- Fetch current payment details
    SELECT status, receipt_no, customer_id, amount 
    INTO v_current_status, v_receipt_no, v_customer_id, v_amount
    FROM customer_payment 
    WHERE id = p_payment_id AND (p_org_id IS NULL OR org_id = p_org_id);

    IF NOT FOUND THEN
      RETURN QUERY SELECT false, 'Payment not found'::VARCHAR;
      RETURN;
    END IF;

    -- Check if already posted
    IF v_current_status != 'Draft' THEN
      RETURN QUERY SELECT false, ('Payment already posted. Current status: ' || v_current_status)::VARCHAR;
      RETURN;
    END IF;

    -- Update payment status to Posted
    UPDATE customer_payment
    SET 
      status = 'Posted',
      updated_by = p_updated_by,
      updated_at = NOW()
    WHERE id = p_payment_id;

    -- TODO: Create journal entries for accounting
    -- This would involve:
    -- 1. Debit Bank/Cash Account (based on payment_mode)
    -- 2. Credit Accounts Receivable (Customer)

    RETURN QUERY SELECT true, 'Payment posted successfully'::VARCHAR;

  EXCEPTION WHEN OTHERS THEN
    v_error_msg := 'Error posting payment: ' || SQLERRM;
    RETURN QUERY SELECT false, v_error_msg::VARCHAR;
  END;
END;
$$ LANGUAGE plpgsql;
