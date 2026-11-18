-- ===================================================================
-- Customer Payment (Receipt Voucher) Schema
-- Similar to supplier_payment but for Accounts Receivable
-- ===================================================================

-- Main Customer Payment Table
CREATE TABLE IF NOT EXISTS customer_payment (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_no VARCHAR(50) NOT NULL UNIQUE,
  customer_id UUID NOT NULL,
  business_unit_id UUID,
  branch_id UUID,
  receipt_date DATE NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount >= 0),
  currency TEXT NOT NULL DEFAULT 'AED',
  payment_mode TEXT NOT NULL, -- 'Bank', 'Cash', 'Cheque', 'Card'
  account_id UUID, -- References Chart of Accounts (Bank/Cash account)
  account_name TEXT, -- Account name for display
  reference_no TEXT, -- For cheques or reference numbers
  cheque_date DATE, -- If payment mode is Cheque
  customer_trn TEXT,
  customer_contact_no TEXT,
  notes TEXT,
  is_advance_payment BOOLEAN DEFAULT FALSE,
  advance_amount NUMERIC(14,2) DEFAULT 0,
  org_id UUID NOT NULL,
  status VARCHAR(50) DEFAULT 'Draft', -- 'Draft', 'Posted', 'Completed'
  created_by TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_by TEXT,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Customer Payment Items (Allocations) Table
-- Stores invoice allocations for each payment
CREATE TABLE IF NOT EXISTS customer_payment_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_receipt_id UUID NOT NULL REFERENCES customer_payment(id) ON DELETE CASCADE,
  invoice_no VARCHAR(100) NOT NULL,
  invoice_date DATE,
  due_amount NUMERIC(14,2) NOT NULL CHECK (due_amount >= 0),
  allocated_amount NUMERIC(14,2) NOT NULL CHECK (allocated_amount > 0),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- ===================================================================
-- Indexes for Performance Optimization
-- ===================================================================

-- Main table indexes
CREATE INDEX IF NOT EXISTS idx_cust_receipt_no ON customer_payment(receipt_no);
CREATE INDEX IF NOT EXISTS idx_cust_customer_id ON customer_payment(customer_id);
CREATE INDEX IF NOT EXISTS idx_cust_business_unit_id ON customer_payment(business_unit_id);
CREATE INDEX IF NOT EXISTS idx_cust_branch_id ON customer_payment(branch_id);
CREATE INDEX IF NOT EXISTS idx_cust_receipt_date ON customer_payment(receipt_date DESC);
CREATE INDEX IF NOT EXISTS idx_cust_org_id ON customer_payment(org_id);
CREATE INDEX IF NOT EXISTS idx_cust_status ON customer_payment(status);
CREATE INDEX IF NOT EXISTS idx_cust_created_at ON customer_payment(created_at DESC);

-- Items table indexes
CREATE INDEX IF NOT EXISTS idx_cust_pi_payment ON customer_payment_items(customer_receipt_id);
CREATE INDEX IF NOT EXISTS idx_cust_pi_invoice ON customer_payment_items(invoice_no);
CREATE INDEX IF NOT EXISTS idx_cust_pi_created_at ON customer_payment_items(created_at DESC);

-- ===================================================================
-- Foreign Key Constraints
-- ===================================================================

-- Add foreign key constraints (if tables exist)
-- ALTER TABLE customer_payment
-- ADD CONSTRAINT fk_cust_payment_customer FOREIGN KEY (customer_id)
--   REFERENCES customer(id) ON DELETE RESTRICT;

-- ALTER TABLE customer_payment
-- ADD CONSTRAINT fk_cust_payment_bu FOREIGN KEY (business_unit_id)
--   REFERENCES business_unit(id) ON DELETE RESTRICT;

-- ALTER TABLE customer_payment
-- ADD CONSTRAINT fk_cust_payment_branch FOREIGN KEY (branch_id)
--   REFERENCES org_branch(id) ON DELETE RESTRICT;

-- ALTER TABLE customer_payment
-- ADD CONSTRAINT fk_cust_payment_account FOREIGN KEY (account_id)
--   REFERENCES chart_of_accounts(id) ON DELETE RESTRICT;

-- ===================================================================
-- Views for Reporting
-- ===================================================================

-- Customer Payment Summary View
CREATE OR REPLACE VIEW customer_payment_summary AS
SELECT 
  cp.id,
  cp.receipt_no,
  cp.customer_id,
  COALESCE(c.name, 'Unknown') AS customer_name,
  cp.business_unit_id,
  cp.branch_id,
  cp.receipt_date,
  cp.amount,
  cp.currency,
  cp.payment_mode,
  cp.status,
  cp.org_id,
  COUNT(cpi.id) AS item_count,
  COALESCE(SUM(cpi.allocated_amount), 0) AS total_allocated,
  (cp.amount - COALESCE(SUM(cpi.allocated_amount), 0)) AS remaining_amount
FROM customer_payment cp
LEFT JOIN customer c ON cp.customer_id = c.id
LEFT JOIN customer_payment_items cpi ON cp.id = cpi.customer_receipt_id
GROUP BY cp.id, cp.receipt_no, cp.customer_id, c.name, cp.business_unit_id, 
         cp.branch_id, cp.receipt_date, cp.amount, cp.currency, cp.payment_mode, 
         cp.status, cp.org_id;

-- Customer Payment with Items View
CREATE OR REPLACE VIEW customer_payment_detail AS
SELECT 
  cp.id AS payment_id,
  cp.receipt_no,
  cp.customer_id,
  cp.receipt_date,
  cp.amount,
  cp.currency,
  cp.payment_mode,
  cp.status,
  cpi.id AS item_id,
  cpi.invoice_no,
  cpi.invoice_date,
  cpi.due_amount,
  cpi.allocated_amount,
  cp.org_id
FROM customer_payment cp
LEFT JOIN customer_payment_items cpi ON cp.id = cpi.customer_receipt_id;

-- ===================================================================
-- Optional: Sample Stored Procedure for Creating Payment with Items
-- ===================================================================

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
  p_cheque_date DATE,
  p_customer_trn VARCHAR,
  p_customer_contact_no VARCHAR,
  p_notes TEXT,
  p_is_advance_payment BOOLEAN,
  p_advance_amount NUMERIC,
  p_org_id UUID,
  p_created_by VARCHAR,
  p_items_json TEXT DEFAULT NULL
)
RETURNS TABLE (
  success BOOLEAN,
  payment_id UUID,
  message VARCHAR
) AS $$
DECLARE
  v_payment_id UUID;
  v_item RECORD;
  v_items_array JSONB;
BEGIN
  BEGIN
    -- Insert main payment record
    INSERT INTO customer_payment (
      receipt_no, customer_id, business_unit_id, branch_id,
      receipt_date, amount, currency, payment_mode,
      account_id, account_name, reference_no, cheque_date,
      customer_trn, customer_contact_no, notes,
      is_advance_payment, advance_amount,
      org_id, created_by, status
    ) VALUES (
      p_receipt_no, p_customer_id, p_business_unit_id, p_branch_id,
      p_receipt_date, p_amount, p_currency, p_payment_mode,
      p_account_id, p_account_name, p_reference_no, p_cheque_date,
      p_customer_trn, p_customer_contact_no, p_notes,
      COALESCE(p_is_advance_payment, FALSE),
      COALESCE(p_advance_amount, 0),
      p_org_id, p_created_by, 'Draft'
    )
    RETURNING customer_payment.id INTO v_payment_id;

    -- Insert payment items if provided
    IF p_items_json IS NOT NULL THEN
      v_items_array := p_items_json::JSONB;
      
      FOR v_item IN 
        SELECT 
          item->>'invoice_no' AS invoice_no,
          (item->>'invoice_date')::DATE AS invoice_date,
          (item->>'due_amount')::NUMERIC AS due_amount,
          (item->>'allocated_amount')::NUMERIC AS allocated_amount
        FROM jsonb_array_elements(v_items_array) AS item
      LOOP
        INSERT INTO customer_payment_items (
          customer_receipt_id, invoice_no, invoice_date,
          due_amount, allocated_amount
        ) VALUES (
          v_payment_id, v_item.invoice_no, v_item.invoice_date,
          v_item.due_amount, v_item.allocated_amount
        );
      END LOOP;
    END IF;

    RETURN QUERY SELECT 
      TRUE::BOOLEAN,
      v_payment_id,
      'Customer payment created successfully'::VARCHAR;

  EXCEPTION WHEN OTHERS THEN
    RETURN QUERY SELECT 
      FALSE::BOOLEAN,
      NULL::UUID,
      ('Error: ' || SQLERRM)::VARCHAR;
  END;
END;
$$ LANGUAGE plpgsql;

-- ===================================================================
-- Optional: Sample Stored Procedure for Updating Payment Status
-- ===================================================================

CREATE OR REPLACE FUNCTION sp_post_customer_payment(
  p_payment_id UUID,
  p_updated_by VARCHAR
)
RETURNS TABLE (
  success BOOLEAN,
  message VARCHAR
) AS $$
BEGIN
  BEGIN
    UPDATE customer_payment
    SET 
      status = 'Posted',
      updated_by = p_updated_by,
      updated_at = now()
    WHERE id = p_payment_id;

    RETURN QUERY SELECT 
      TRUE::BOOLEAN,
      'Customer payment posted successfully'::VARCHAR;

  EXCEPTION WHEN OTHERS THEN
    RETURN QUERY SELECT 
      FALSE::BOOLEAN,
      ('Error: ' || SQLERRM)::VARCHAR;
  END;
END;
$$ LANGUAGE plpgsql;

-- ===================================================================
-- Permissions (if using role-based access)
-- ===================================================================

-- GRANT SELECT, INSERT, UPDATE ON customer_payment TO app_role;
-- GRANT SELECT, INSERT, UPDATE ON customer_payment_items TO app_role;
-- GRANT EXECUTE ON FUNCTION sp_create_customer_payment TO app_role;
-- GRANT EXECUTE ON FUNCTION sp_post_customer_payment TO app_role;
