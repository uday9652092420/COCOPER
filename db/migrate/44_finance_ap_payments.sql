CREATE TABLE IF NOT EXISTS finance_ap_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  payment_number VARCHAR(80) NOT NULL,
  supplier_id TEXT NOT NULL,
  supplier_name VARCHAR(200) NOT NULL,
  branch_id UUID REFERENCES branches(id) ON DELETE RESTRICT,
  payment_date DATE NOT NULL,
  supplier_contact_no VARCHAR(40) NOT NULL DEFAULT '',
  payment_mode VARCHAR(30) NOT NULL CHECK (payment_mode IN ('Cash', 'Bank Transfer', 'Cheque', 'Credit Card', 'Other')),
  currency_id UUID NOT NULL,
  amount NUMERIC(20, 4) NOT NULL CHECK (amount > 0),
  advance_amount NUMERIC(20, 4) NOT NULL DEFAULT 0 CHECK (advance_amount >= 0),
  is_advance BOOLEAN NOT NULL DEFAULT FALSE,
  bank_account_id UUID,
  reference_number VARCHAR(120) NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  status VARCHAR(20) NOT NULL DEFAULT 'Recorded' CHECK (status IN ('Recorded', 'Voided')),
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, payment_number),
  UNIQUE (id, organization_id),
  FOREIGN KEY (currency_id, organization_id)
    REFERENCES finance_currencies(id, organization_id) ON DELETE RESTRICT,
  FOREIGN KEY (bank_account_id, organization_id)
    REFERENCES finance_bank_accounts(id, organization_id) ON DELETE RESTRICT,
  CHECK (advance_amount <= amount),
  CHECK (bank_account_id IS NOT NULL OR payment_mode IN ('Cash', 'Other'))
);

CREATE INDEX IF NOT EXISTS idx_finance_ap_payments_org_supplier_date
  ON finance_ap_payments (organization_id, supplier_id, payment_date);

CREATE INDEX IF NOT EXISTS idx_finance_ap_payments_org_branch_date
  ON finance_ap_payments (organization_id, branch_id, payment_date);
