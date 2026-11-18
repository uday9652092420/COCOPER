-- ===================================================================
-- Customer Ledger Table
-- Purpose: Track all customer financial transactions (invoices, payments, etc.)
--          Similar to supplier_ledger but for Accounts Receivable
-- ===================================================================

CREATE TABLE IF NOT EXISTS customer_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES customers(id),
  document_type TEXT NOT NULL, -- 'invoice','payment','return','credit-note'
  document_id UUID NOT NULL,
  amount NUMERIC(14,2) NOT NULL,
  currency TEXT DEFAULT 'AED',
  posting_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  paid_amount NUMERIC(18,4) DEFAULT 0.00,
  hold_amount NUMERIC(18,4) DEFAULT 0.00,
  balance_amount NUMERIC(18,4) NOT NULL DEFAULT 0.00
);

-- Indexes to help reporting and balance calculations
CREATE INDEX IF NOT EXISTS idx_customer_ledger_customer ON customer_ledger(customer_id);
CREATE INDEX IF NOT EXISTS idx_customer_ledger_document ON customer_ledger(document_type, document_id);
CREATE INDEX IF NOT EXISTS idx_customer_ledger_posting_date ON customer_ledger(posting_date DESC);
CREATE INDEX IF NOT EXISTS idx_customer_ledger_created_at ON customer_ledger(created_at DESC);

-- ===================================================================
-- View: vw_customer_balance
-- Purpose: Calculate outstanding balance for each customer
-- Similar to vw_supplier_balance used in AP Aging
-- ===================================================================

CREATE OR REPLACE VIEW vw_customer_balance AS
SELECT
  c.id AS customer_id,
  c.name AS customer_name,
  c.vat_no AS customer_trn,
  COALESCE(SUM(CASE WHEN cl.document_type = 'invoice' THEN cl.amount ELSE 0 END), 0) AS total_invoiced,
  COALESCE(SUM(CASE WHEN cl.document_type = 'payment' THEN cl.amount ELSE 0 END), 0) AS total_paid,
  COALESCE(SUM(CASE WHEN cl.document_type = 'return' THEN cl.amount ELSE 0 END), 0) AS total_returned,
  COALESCE(SUM(CASE WHEN cl.document_type = 'credit-note' THEN cl.amount ELSE 0 END), 0) AS total_credit_notes,
  (
    COALESCE(SUM(CASE WHEN cl.document_type = 'invoice' THEN cl.amount ELSE 0 END), 0) -
    COALESCE(SUM(CASE WHEN cl.document_type = 'payment' THEN cl.amount ELSE 0 END), 0) -
    COALESCE(SUM(CASE WHEN cl.document_type = 'return' THEN cl.amount ELSE 0 END), 0) -
    COALESCE(SUM(CASE WHEN cl.document_type = 'credit-note' THEN cl.amount ELSE 0 END), 0)
  ) AS outstanding_balance,
  MAX(cl.posting_date) AS last_transaction_date
FROM customers c
LEFT JOIN customer_ledger cl ON c.id = cl.customer_id
GROUP BY c.id, c.name, c.vat_no;

-- ===================================================================
-- View: vw_customer_ledger_detail
-- Purpose: Show detailed customer ledger entries with customer info
-- Used for AR aging reports and customer statements
-- ===================================================================

CREATE OR REPLACE VIEW vw_customer_ledger_detail AS
SELECT
  cl.id,
  cl.customer_id,
  c.name AS customer_name,
  c.vat_no AS customer_trn,
  cl.document_type,
  cl.document_id,
  cl.amount,
  cl.currency,
  cl.posting_date,
  cl.created_at,
  CASE 
    WHEN cl.document_type = 'invoice' THEN 'Invoice'
    WHEN cl.document_type = 'payment' THEN 'Payment'
    WHEN cl.document_type = 'return' THEN 'Return'
    WHEN cl.document_type = 'credit-note' THEN 'Credit Note'
    ELSE cl.document_type
  END AS document_type_display
FROM customer_ledger cl
LEFT JOIN customers c ON cl.customer_id = c.id
ORDER BY cl.posting_date DESC, cl.created_at DESC;

-- ===================================================================
-- Stored Procedure: sp_create_customer_ledger_entry
-- Purpose: Create a customer ledger entry when a document is posted
-- Similar to supplier ledger creation for purchase invoices
-- ===================================================================

CREATE OR REPLACE FUNCTION sp_create_customer_ledger_entry(
  p_customer_id UUID,
  p_document_type TEXT,
  p_document_id UUID,
  p_amount NUMERIC,
  p_currency TEXT DEFAULT 'AED',
  p_posting_date DATE DEFAULT CURRENT_DATE
)
RETURNS TABLE (
  success BOOLEAN,
  ledger_id UUID,
  message VARCHAR
) AS $$
DECLARE
  v_ledger_id UUID;
BEGIN
  BEGIN
    INSERT INTO customer_ledger (
      customer_id,
      document_type,
      document_id,
      amount,
      currency,
      posting_date,
      created_at
    ) VALUES (
      p_customer_id,
      p_document_type,
      p_document_id,
      p_amount,
      p_currency,
      p_posting_date,
      NOW()
    )
    RETURNING customer_ledger.id INTO v_ledger_id;

    RETURN QUERY SELECT 
      TRUE::BOOLEAN,
      v_ledger_id,
      'Customer ledger entry created successfully'::VARCHAR;

  EXCEPTION WHEN OTHERS THEN
    RETURN QUERY SELECT 
      FALSE::BOOLEAN,
      NULL::UUID,
      ('Error: ' || SQLERRM)::VARCHAR;
  END;
END;
$$ LANGUAGE plpgsql;

-- ===================================================================
-- Permissions (if using role-based access)
-- ===================================================================

-- GRANT SELECT ON customer_ledger TO app_role;
-- GRANT SELECT ON vw_customer_balance TO app_role;
-- GRANT SELECT ON vw_customer_ledger_detail TO app_role;
-- GRANT EXECUTE ON FUNCTION sp_create_customer_ledger_entry TO app_role;
