-- File: backend/database/accounts_payable_schema.sql
-- Purpose: Normalized Accounts Payable schema supporting Supplier Bills, Payments, Debit Notes,
--          and reporting views/functions for AP screens (Supplier Bills, Payments, Debit Notes, AP Aging).
-- Notes:
--  - Uses UUID primary keys (requires pgcrypto/gen_random_uuid() available).
--  - Designed to integrate with an existing supplier master and supplier_ledger (if present).
--  - Includes helper functions for posting, applying payments and nullifying outstanding amounts.

-- Ensure UUID generation function is available
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-------------------------------------------------------------------------------
-- 1. CORE TABLES
-------------------------------------------------------------------------------

/*
 * ap_supplier_bill
 * Purpose: Represents supplier invoice / bill received from vendor.
 */
CREATE TABLE IF NOT EXISTS ap_supplier_bill (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id UUID NOT NULL,
  branch_id UUID,
  invoice_no VARCHAR(100) NOT NULL,
  invoice_date DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date DATE,
  total_amount NUMERIC(18,4) NOT NULL DEFAULT 0,
  outstanding_amount NUMERIC(18,4) NOT NULL DEFAULT 0,
  currency CHAR(3) DEFAULT 'AED',
  status VARCHAR(20) DEFAULT 'Draft', -- Draft, Posted, Cleared, Voided
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(supplier_id, invoice_no)
);

CREATE INDEX IF NOT EXISTS idx_ap_bill_supplier ON ap_supplier_bill(supplier_id);
CREATE INDEX IF NOT EXISTS idx_ap_bill_outstanding ON ap_supplier_bill(outstanding_amount);

 /*
  * ap_supplier_bill_line
  * Purpose: Line-level breakdown of a supplier bill (items, GL account lines, qty costs).
  */
CREATE TABLE IF NOT EXISTS ap_supplier_bill_line (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id UUID NOT NULL REFERENCES ap_supplier_bill(id) ON DELETE CASCADE,
  description TEXT,
  account_id UUID, -- optional GL account reference
  item_id UUID,    -- optional item reference
  quantity NUMERIC(18,4) DEFAULT 1,
  unit_price NUMERIC(18,4) DEFAULT 0,
  line_total NUMERIC(18,4) DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ap_bill_line_bill ON ap_supplier_bill_line(bill_id);

 /*
  * ap_supplier_payment
  * Purpose: Record of payments made to suppliers (header).
  */
CREATE TABLE IF NOT EXISTS ap_supplier_payment (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id UUID NOT NULL,
  branch_id UUID,
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  amount NUMERIC(18,4) NOT NULL CHECK (amount >= 0),
  currency CHAR(3) DEFAULT 'AED',
  payment_mode VARCHAR(50),
  reference VARCHAR(255),
  memo TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ap_payment_supplier ON ap_supplier_payment(supplier_id);

 /*
  * ap_payment_application
  * Purpose: Allocation of a payment to one or more bills (many-to-many).
  */
CREATE TABLE IF NOT EXISTS ap_payment_application (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID NOT NULL REFERENCES ap_supplier_payment(id) ON DELETE CASCADE,
  bill_id UUID NOT NULL REFERENCES ap_supplier_bill(id) ON DELETE CASCADE,
  amount_applied NUMERIC(18,4) NOT NULL CHECK (amount_applied >= 0),
  applied_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ap_app_payment ON ap_payment_application(payment_id);
CREATE INDEX IF NOT EXISTS idx_ap_app_bill ON ap_payment_application(bill_id);

 /*
  * ap_debit_note
  * Purpose: Debit note / supplier credit (when supplier owes buyer or return processed).
  */
CREATE TABLE IF NOT EXISTS ap_debit_note (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id UUID NOT NULL,
  branch_id UUID,
  note_no VARCHAR(100) NOT NULL,
  note_date DATE NOT NULL DEFAULT CURRENT_DATE,
  total_amount NUMERIC(18,4) NOT NULL DEFAULT 0,
  currency CHAR(3) DEFAULT 'AED',
  status VARCHAR(20) DEFAULT 'Draft', -- Draft, Posted, Voided
  reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(supplier_id, note_no)
);

CREATE TABLE IF NOT EXISTS ap_debit_note_line (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  debit_note_id UUID NOT NULL REFERENCES ap_debit_note(id) ON DELETE CASCADE,
  description TEXT,
  account_id UUID,
  quantity NUMERIC(18,4) DEFAULT 1,
  unit_price NUMERIC(18,4) DEFAULT 0,
  line_total NUMERIC(18,4) DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ap_debit_note_supplier ON ap_debit_note(supplier_id);

-------------------------------------------------------------------------------
-- 2. VIEWS FOR UI & REPORTING
-------------------------------------------------------------------------------

/*
 * vw_ap_open_bills
 * Purpose: Quickly return open bills with outstanding > 0 to populate bills/selection screens.
 */
CREATE OR REPLACE VIEW vw_ap_open_bills AS
SELECT
  b.id AS bill_id,
  b.supplier_id,
  b.branch_id,
  b.invoice_no,
  b.invoice_date,
  b.due_date,
  b.total_amount,
  b.outstanding_amount,
  b.currency,
  b.status
FROM ap_supplier_bill b
WHERE b.outstanding_amount > 0
ORDER BY b.due_date NULLS LAST, b.invoice_date DESC;

/*
 * vw_ap_supplier_balances
 * Purpose: Aggregated outstanding balance per supplier (for supplier list / cards).
 */
CREATE OR REPLACE VIEW vw_ap_supplier_balances AS
SELECT
  b.supplier_id,
  COUNT(*) FILTER (WHERE b.outstanding_amount > 0) AS open_bill_count,
  COALESCE(SUM(b.outstanding_amount),0) AS total_outstanding,
  COALESCE(SUM(b.total_amount),0) AS total_invoiced
FROM ap_supplier_bill b
GROUP BY b.supplier_id
ORDER BY total_outstanding DESC;

/*
 * vw_ap_aging
 * Purpose: AP Aging detail per bill with bucket classification for the AP Aging report.
 */
CREATE OR REPLACE VIEW vw_ap_aging AS
SELECT
  b.id AS bill_id,
  b.supplier_id,
  b.invoice_no,
  b.invoice_date,
  b.due_date,
  b.total_amount,
  b.outstanding_amount,
  GREATEST((CURRENT_DATE - COALESCE(b.due_date, b.invoice_date))::INT, 0) AS days_past_due,
  CASE
    WHEN b.due_date IS NULL THEN 'No Due Date'
    WHEN b.due_date >= CURRENT_DATE THEN 'Current'
    WHEN (CURRENT_DATE - b.due_date) BETWEEN 1 AND 30 THEN '1-30'
    WHEN (CURRENT_DATE - b.due_date) BETWEEN 31 AND 60 THEN '31-60'
    WHEN (CURRENT_DATE - b.due_date) BETWEEN 61 AND 90 THEN '61-90'
    ELSE '90+'
  END AS aging_bucket
FROM ap_supplier_bill b
WHERE b.outstanding_amount > 0
ORDER BY b.due_date NULLS LAST;

/*
 * vw_ap_aging_summary
 * Purpose: Aggregated aging amounts per bucket (suitable for KPI cards).
 */
CREATE OR REPLACE VIEW vw_ap_aging_summary AS
SELECT
  SUM(CASE WHEN aging_bucket = 'Current' THEN outstanding_amount ELSE 0 END) AS current_total,
  SUM(CASE WHEN aging_bucket = '1-30' THEN outstanding_amount ELSE 0 END) AS p1_30_total,
  SUM(CASE WHEN aging_bucket = '31-60' THEN outstanding_amount ELSE 0 END) AS p31_60_total,
  SUM(CASE WHEN aging_bucket = '61-90' THEN outstanding_amount ELSE 0 END) AS p61_90_total,
  SUM(CASE WHEN aging_bucket = '90+' THEN outstanding_amount ELSE 0 END) AS p90_plus_total,
  SUM(outstanding_amount) AS grand_total
FROM vw_ap_aging;

-------------------------------------------------------------------------------
-- 3. HELPER FUNCTIONS (PL/pgSQL)
-------------------------------------------------------------------------------

/*
 * fn_post_supplier_bill
 * Purpose: Post a supplier bill (mark Posted and insert supplier_ledger entry).
 * Notes: Requires supplier_ledger table to exist (shared ledger). If using a different ledger table,
 *        adapt this function to insert there.
 */
CREATE OR REPLACE FUNCTION fn_post_supplier_bill(p_bill_id UUID)
RETURNS VOID AS
$$
DECLARE
  v_bill RECORD;
BEGIN
  SELECT * INTO v_bill FROM ap_supplier_bill WHERE id = p_bill_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bill % not found', p_bill_id;
  END IF;

  IF v_bill.status = 'Posted' THEN
    RAISE NOTICE 'Bill % already posted', p_bill_id;
    RETURN;
  END IF;

  -- Update status and ensure outstanding is initialized
  UPDATE ap_supplier_bill
  SET status = 'Posted',
      outstanding_amount = COALESCE(total_amount,0)
  WHERE id = p_bill_id;

  -- Insert into shared supplier_ledger if exists (document_type = 'invoice')
  BEGIN
    INSERT INTO supplier_ledger(supplier_id, document_type, document_id, amount, currency, posting_date, created_at)
    VALUES (v_bill.supplier_id, 'invoice', p_bill_id, v_bill.total_amount, COALESCE(v_bill.currency,'AED'), v_bill.invoice_date, CURRENT_TIMESTAMP);
  EXCEPTION WHEN undefined_table THEN
    -- supplier_ledger does not exist in this DB; skip ledger insertion
    RAISE NOTICE 'supplier_ledger table not found; skipping ledger insert for bill %', p_bill_id;
  END;
END;
$$ LANGUAGE plpgsql;

 /*
  * fn_record_supplier_payment
  * Purpose: Create a payment header (returns payment id) and insert a ledger entry (if supplier_ledger exists).
  */
CREATE OR REPLACE FUNCTION fn_record_supplier_payment(
  p_supplier_id UUID,
  p_branch_id UUID,
  p_payment_date DATE,
  p_amount NUMERIC,
  p_currency CHAR(3),
  p_payment_mode TEXT,
  p_reference TEXT,
  p_memo TEXT
) RETURNS UUID AS
$$
DECLARE
  v_payment_id UUID;
BEGIN
  INSERT INTO ap_supplier_payment(supplier_id, branch_id, payment_date, amount, currency, payment_mode, reference, memo, created_at)
  VALUES (p_supplier_id, p_branch_id, p_payment_date, p_amount, COALESCE(p_currency,'AED'), p_payment_mode, p_reference, p_memo, CURRENT_TIMESTAMP)
  RETURNING id INTO v_payment_id;

  -- Insert into ledger if present
  BEGIN
    INSERT INTO supplier_ledger(supplier_id, document_type, document_id, amount, currency, posting_date, created_at)
    VALUES (p_supplier_id, 'payment', v_payment_id, p_amount, COALESCE(p_currency,'AED'), p_payment_date, CURRENT_TIMESTAMP);
  EXCEPTION WHEN undefined_table THEN
    RAISE NOTICE 'supplier_ledger table not found; skipping ledger insert for payment %', v_payment_id;
  END;

  RETURN v_payment_id;
END;
$$ LANGUAGE plpgsql;

 /*
  * fn_apply_payment
  * Purpose: Apply part or full amount of a payment to a specific bill.
  * - Creates an ap_payment_application record.
  * - Reduces bill.outstanding_amount and marks bill Cleared if fully paid.
  */
CREATE OR REPLACE FUNCTION fn_apply_payment(p_payment_id UUID, p_bill_id UUID, p_amount NUMERIC)
RETURNS VOID AS
$$
DECLARE
  v_bill RECORD;
  v_remaining NUMERIC;
BEGIN
  IF p_amount <= 0 THEN
    RAISE EXCEPTION 'Applied amount must be positive';
  END IF;

  SELECT * INTO v_bill FROM ap_supplier_bill WHERE id = p_bill_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bill % not found', p_bill_id;
  END IF;

  -- Insert application
  INSERT INTO ap_payment_application(payment_id, bill_id, amount_applied, applied_at)
  VALUES (p_payment_id, p_bill_id, p_amount, CURRENT_TIMESTAMP);

  -- Reduce outstanding (never go negative)
  v_remaining := COALESCE(v_bill.outstanding_amount,0) - p_amount;
  IF v_remaining <= 0 THEN
    UPDATE ap_supplier_bill SET outstanding_amount = 0, status = 'Cleared' WHERE id = p_bill_id;
  ELSE
    UPDATE ap_supplier_bill SET outstanding_amount = v_remaining WHERE id = p_bill_id;
  END IF;

  -- Optional: record an application entry in supplier_ledger (if needed)
  BEGIN
    INSERT INTO supplier_ledger(supplier_id, document_type, document_id, amount, currency, posting_date, created_at)
    VALUES (v_bill.supplier_id, 'payment_application', p_payment_id, p_amount, COALESCE(v_bill.currency,'AED'), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
  EXCEPTION WHEN undefined_table THEN
    -- ignore
    NULL;
  END;
END;
$$ LANGUAGE plpgsql;

 /*
  * fn_create_debit_note
  * Purpose: Create & post a debit note (supplier credit) that reduces supplier outstanding.
  * Returns the debit_note id.
  */
CREATE OR REPLACE FUNCTION fn_create_debit_note(
  p_supplier_id UUID,
  p_branch_id UUID,
  p_note_no VARCHAR,
  p_note_date DATE,
  p_total_amount NUMERIC,
  p_currency CHAR(3),
  p_reason TEXT
) RETURNS UUID AS
$$
DECLARE
  v_note_id UUID;
BEGIN
  INSERT INTO ap_debit_note(supplier_id, branch_id, note_no, note_date, total_amount, currency, status, reason, created_at)
  VALUES (p_supplier_id, p_branch_id, p_note_no, p_note_date, p_total_amount, COALESCE(p_currency,'AED'), 'Posted', p_reason, CURRENT_TIMESTAMP)
  RETURNING id INTO v_note_id;

  -- Post ledger entry (treated as credit to supplier balance)
  BEGIN
    INSERT INTO supplier_ledger(supplier_id, document_type, document_id, amount, currency, posting_date, created_at)
    VALUES (p_supplier_id, 'credit-note', v_note_id, p_total_amount, COALESCE(p_currency,'AED'), p_note_date, CURRENT_TIMESTAMP);
  EXCEPTION WHEN undefined_table THEN
    NULL;
  END;

  RETURN v_note_id;
END;
$$ LANGUAGE plpgsql;

 /*
  * fn_nullify_bills
  * Purpose: Zero-out outstanding for a list of bills (write-off) and record ledger entries.
  * Usage: Useful for manual nullify/adjustment actions from UI (e.g., small rounding-offs).
  */
CREATE OR REPLACE FUNCTION fn_nullify_bills(p_bill_ids UUID[], p_reason TEXT DEFAULT NULL)
RETURNS VOID AS
$$
DECLARE
  v_id UUID;
  v_bill RECORD;
BEGIN
  IF p_bill_ids IS NULL OR array_length(p_bill_ids,1) = 0 THEN
    RAISE EXCEPTION 'No bill ids provided';
  END IF;

  FOREACH v_id IN ARRAY p_bill_ids LOOP
    SELECT * INTO v_bill FROM ap_supplier_bill WHERE id = v_id;
    IF NOT FOUND THEN
      RAISE NOTICE 'Bill % not found; skipping', v_id;
      CONTINUE;
    END IF;

    IF COALESCE(v_bill.outstanding_amount,0) <= 0 THEN
      RAISE NOTICE 'Bill % has no outstanding amount; skipping', v_id;
      CONTINUE;
    END IF;

    -- Insert write-off ledger entry (document_type = 'writeoff')
    BEGIN
      INSERT INTO supplier_ledger(supplier_id, document_type, document_id, amount, currency, posting_date, created_at)
      VALUES (v_bill.supplier_id, 'writeoff', v_bill.id, v_bill.outstanding_amount, COALESCE(v_bill.currency,'AED'), CURRENT_DATE, CURRENT_TIMESTAMP);
    EXCEPTION WHEN undefined_table THEN
      RAISE NOTICE 'supplier_ledger not present; writeoff not recorded for bill %', v_id;
    END;

    -- Zero the outstanding and mark Cleared
    UPDATE ap_supplier_bill
    SET outstanding_amount = 0,
        status = 'Cleared',
        notes = COALESCE(notes,'') || E'\nWrite-off: ' || COALESCE(p_reason,'(no reason)') || ' @ ' || CURRENT_TIMESTAMP
    WHERE id = v_id;
  END LOOP;
END;
$$ LANGUAGE plpgsql;

-------------------------------------------------------------------------------
-- 4. SAMPLE INDEXES FOR PERFORMANCE
-------------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_ap_bill_due_date ON ap_supplier_bill(due_date);
CREATE INDEX IF NOT EXISTS idx_ap_payment_date ON ap_supplier_payment(payment_date);

-------------------------------------------------------------------------------
-- End of Accounts Payable schema
-------------------------------------------------------------------------------