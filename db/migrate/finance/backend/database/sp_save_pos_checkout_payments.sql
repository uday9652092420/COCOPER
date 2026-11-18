/**
 * File: backend/database/sp_save_pos_checkout_payments.sql
 * Purpose: Save POS checkout payment tenders from JSON (finalize flow).
 *
 * Deploy:
 *   psql ... -f backend/database/pos_checkout_payments_add_payment_method_id.sql
 *   psql ... -f backend/database/sp_save_pos_checkout_payments.sql
 */

DROP FUNCTION IF EXISTS sp_save_pos_checkout_payments(UUID, JSONB, UUID);
DROP FUNCTION IF EXISTS sp_save_pos_checkout_payments(UUID, UUID, JSONB, UUID);

CREATE OR REPLACE FUNCTION sp_save_pos_checkout_payments(
  p_checkout_id UUID,
  p_payments_json JSONB,
  p_created_by UUID
)
RETURNS INT AS $$
DECLARE
  v_payment JSONB;
  v_lines_count INT := 0;
BEGIN
  IF p_checkout_id IS NULL THEN
    RAISE EXCEPTION 'Required parameter missing: checkout_id';
  END IF;

  IF p_payments_json IS NULL OR jsonb_typeof(p_payments_json) <> 'array' OR jsonb_array_length(p_payments_json) = 0 THEN
    RAISE EXCEPTION 'Payments JSON cannot be empty';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pos_checkout_header WHERE id = p_checkout_id) THEN
    RAISE EXCEPTION 'Checkout not found: %', p_checkout_id;
  END IF;

  DELETE FROM pos_checkout_payments WHERE checkout_id = p_checkout_id;

  FOR v_payment IN SELECT jsonb_array_elements(p_payments_json)
  LOOP
    v_lines_count := v_lines_count + 1;

    INSERT INTO pos_checkout_payments (
      id,
      checkout_id,
      payment_sequence,
      payment_method_id,
      tender_type,
      amount_tendered,
      change_amount,
      payment_status,
      reference_id,
      tx_id,
      authorization_code,
      card_last_4,
      authorized_at,
      created_at,
      created_by
    ) VALUES (
      gen_random_uuid(),
      p_checkout_id,
      v_lines_count,
      CASE
        WHEN v_payment->>'payment_method_id' IS NOT NULL AND v_payment->>'payment_method_id' <> ''
        THEN (v_payment->>'payment_method_id')::UUID
        ELSE NULL
      END,
      v_payment->>'tender_type',
      (v_payment->>'amount_tendered')::DECIMAL,
      COALESCE((v_payment->>'change_amount')::DECIMAL, 0),
      COALESCE(v_payment->>'payment_status', 'completed'),
      v_payment->>'reference_id',
      v_payment->>'tx_id',
      v_payment->>'authorization_code',
      v_payment->>'card_last_4',
      CASE
        WHEN v_payment->>'authorized_at' IS NOT NULL AND v_payment->>'authorized_at' <> ''
        THEN (v_payment->>'authorized_at')::TIMESTAMP WITH TIME ZONE
        ELSE CURRENT_TIMESTAMP
      END,
      CURRENT_TIMESTAMP,
      p_created_by
    );
  END LOOP;

  RAISE NOTICE '[sp_save_pos_checkout_payments] ✅ Inserted % payment(s)', v_lines_count;
  RETURN v_lines_count;

EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE '[sp_save_pos_checkout_payments] ❌ Error: %', SQLERRM;
  RAISE;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION sp_save_pos_checkout_payments(UUID, JSONB, UUID) IS
'Saves POS checkout payment tenders from JSON, including payment_method_id from POS screen.';
