/**
 * File: backend/database/pos_checkout_payments_add_payment_method_id.sql
 * Purpose: Add payment_method_id to pos_checkout_payments and save it from POS checkout JSON.
 *
 * Deploy:
 *   psql ... -f backend/database/pos_checkout_payments_add_payment_method_id.sql
 *   psql ... -f backend/database/sp_save_pos_checkout_payments.sql
 *   psql ... -f backend/database/pos_hold_procedures.sql
 */

ALTER TABLE pos_checkout_payments
ADD COLUMN IF NOT EXISTS payment_method_id UUID;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'fk_pos_checkout_payments_payment_method'
  ) THEN
    ALTER TABLE pos_checkout_payments
    ADD CONSTRAINT fk_pos_checkout_payments_payment_method
      FOREIGN KEY (payment_method_id) REFERENCES payment_methods(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_pos_checkout_payments_payment_method_id
  ON pos_checkout_payments(payment_method_id);

COMMENT ON COLUMN pos_checkout_payments.payment_method_id IS
  'Reference to payment_methods.id selected on POS payment screen';
