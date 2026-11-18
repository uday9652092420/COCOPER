CREATE TABLE IF NOT EXISTS finance_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  code VARCHAR(40) NOT NULL,
  name VARCHAR(160) NOT NULL,
  account_type VARCHAR(20) NOT NULL CHECK (account_type IN ('Assets', 'Liabilities', 'Equity', 'Income', 'Expenses')),
  sub_type VARCHAR(30) NOT NULL DEFAULT 'Account' CHECK (sub_type IN ('Group', 'Sub Group', 'Account')),
  parent_id UUID,
  description TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, code),
  UNIQUE (id, organization_id),
  FOREIGN KEY (parent_id, organization_id)
    REFERENCES finance_accounts(id, organization_id) ON DELETE RESTRICT,
  CHECK (parent_id IS NULL OR parent_id <> id)
);

CREATE INDEX IF NOT EXISTS idx_finance_accounts_org_type
  ON finance_accounts (organization_id, account_type, code);

CREATE TABLE IF NOT EXISTS finance_periods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  fiscal_year VARCHAR(20) NOT NULL,
  period_number SMALLINT NOT NULL CHECK (period_number BETWEEN 1 AND 13),
  period_name VARCHAR(80) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status VARCHAR(10) NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'Closed')),
  closed_at TIMESTAMPTZ,
  closed_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, fiscal_year, period_number),
  CHECK (start_date <= end_date)
);

CREATE INDEX IF NOT EXISTS idx_finance_periods_org_dates
  ON finance_periods (organization_id, start_date, end_date);

CREATE TABLE IF NOT EXISTS finance_journals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES branches(id) ON DELETE RESTRICT,
  voucher_number VARCHAR(80) NOT NULL,
  entry_date DATE NOT NULL,
  reference VARCHAR(160) NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  status VARCHAR(12) NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Posted', 'Reversed')),
  source_type VARCHAR(40),
  source_id TEXT,
  reversal_of UUID,
  created_by TEXT,
  posted_by TEXT,
  posted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, voucher_number),
  UNIQUE (id, organization_id),
  FOREIGN KEY (reversal_of, organization_id)
    REFERENCES finance_journals(id, organization_id) ON DELETE RESTRICT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_finance_journals_org_source
  ON finance_journals (organization_id, source_type, source_id)
  WHERE source_type IS NOT NULL AND source_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_finance_journals_org_date
  ON finance_journals (organization_id, entry_date, status);
CREATE INDEX IF NOT EXISTS idx_finance_journals_branch
  ON finance_journals (organization_id, branch_id, entry_date);

CREATE TABLE IF NOT EXISTS finance_journal_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  journal_id UUID NOT NULL,
  line_number SMALLINT NOT NULL CHECK (line_number > 0),
  account_id UUID NOT NULL,
  branch_id UUID REFERENCES branches(id) ON DELETE RESTRICT,
  cost_center VARCHAR(120),
  narration TEXT NOT NULL DEFAULT '',
  debit NUMERIC(20, 4) NOT NULL DEFAULT 0 CHECK (debit >= 0),
  credit NUMERIC(20, 4) NOT NULL DEFAULT 0 CHECK (credit >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (journal_id, organization_id)
    REFERENCES finance_journals(id, organization_id) ON DELETE CASCADE,
  FOREIGN KEY (account_id, organization_id)
    REFERENCES finance_accounts(id, organization_id) ON DELETE RESTRICT,
  UNIQUE (journal_id, line_number),
  CHECK ((debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0))
);

CREATE INDEX IF NOT EXISTS idx_finance_lines_org_account
  ON finance_journal_lines (organization_id, account_id);
CREATE INDEX IF NOT EXISTS idx_finance_lines_journal
  ON finance_journal_lines (organization_id, journal_id);

CREATE TABLE IF NOT EXISTS finance_budgets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name VARCHAR(160) NOT NULL,
  fiscal_year VARCHAR(20) NOT NULL,
  status VARCHAR(12) NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Pending', 'Approved', 'Rejected')),
  copied_from_id UUID,
  created_by TEXT,
  approved_by TEXT,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (id, organization_id),
  FOREIGN KEY (copied_from_id, organization_id)
    REFERENCES finance_budgets(id, organization_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_finance_budgets_org_year
  ON finance_budgets (organization_id, fiscal_year, status);

CREATE TABLE IF NOT EXISTS finance_budget_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  budget_id UUID NOT NULL,
  period_start DATE NOT NULL,
  account_id UUID NOT NULL,
  cost_center VARCHAR(120) NOT NULL DEFAULT '',
  amount NUMERIC(20, 4) NOT NULL CHECK (amount >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (budget_id, organization_id)
    REFERENCES finance_budgets(id, organization_id) ON DELETE CASCADE,
  FOREIGN KEY (account_id, organization_id)
    REFERENCES finance_accounts(id, organization_id) ON DELETE RESTRICT,
  UNIQUE (budget_id, period_start, account_id, cost_center)
);

CREATE INDEX IF NOT EXISTS idx_finance_budget_lines_org_period
  ON finance_budget_lines (organization_id, period_start, account_id);

CREATE TABLE IF NOT EXISTS finance_currencies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  code VARCHAR(3) NOT NULL,
  name VARCHAR(100) NOT NULL,
  symbol VARCHAR(8) NOT NULL,
  decimal_places SMALLINT NOT NULL DEFAULT 2 CHECK (decimal_places BETWEEN 0 AND 4),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, code),
  UNIQUE (id, organization_id)
);

CREATE TABLE IF NOT EXISTS finance_tax_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  code VARCHAR(40) NOT NULL,
  name VARCHAR(120) NOT NULL,
  rate NUMERIC(9, 6) NOT NULL CHECK (rate >= 0 AND rate <= 100),
  description TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, code),
  UNIQUE (id, organization_id)
);

ALTER TABLE finance_journal_lines
  ADD COLUMN IF NOT EXISTS tax_category_id UUID,
  ADD COLUMN IF NOT EXISTS taxable_amount NUMERIC(20, 4) NOT NULL DEFAULT 0 CHECK (taxable_amount >= 0),
  ADD COLUMN IF NOT EXISTS tax_amount NUMERIC(20, 4) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'finance_journal_lines_tax_category_fk') THEN
    ALTER TABLE finance_journal_lines
      ADD CONSTRAINT finance_journal_lines_tax_category_fk
      FOREIGN KEY (tax_category_id, organization_id)
      REFERENCES finance_tax_categories(id, organization_id) ON DELETE RESTRICT;
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS finance_bank_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name VARCHAR(160) NOT NULL,
  account_type VARCHAR(10) NOT NULL CHECK (account_type IN ('Bank', 'Cash')),
  bank_name VARCHAR(120) NOT NULL DEFAULT '',
  account_number VARCHAR(80) NOT NULL DEFAULT '',
  currency_id UUID NOT NULL,
  ledger_account_id UUID,
  opening_balance NUMERIC(20, 4) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (id, organization_id),
  FOREIGN KEY (currency_id, organization_id)
    REFERENCES finance_currencies(id, organization_id) ON DELETE RESTRICT,
  FOREIGN KEY (ledger_account_id, organization_id)
    REFERENCES finance_accounts(id, organization_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_finance_bank_accounts_org
  ON finance_bank_accounts (organization_id, account_type, name);

CREATE TABLE IF NOT EXISTS finance_settings (
  organization_id UUID PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  base_currency_id UUID,
  fiscal_year_start_month SMALLINT NOT NULL DEFAULT 1 CHECK (fiscal_year_start_month BETWEEN 1 AND 12),
  voucher_prefix VARCHAR(20) NOT NULL DEFAULT 'JV',
  decimal_places SMALLINT NOT NULL DEFAULT 2 CHECK (decimal_places BETWEEN 0 AND 4),
  approval_required BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (base_currency_id, organization_id)
    REFERENCES finance_currencies(id, organization_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS finance_account_mappings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  transaction_type VARCHAR(40) NOT NULL,
  debit_account_id UUID NOT NULL,
  credit_account_id UUID NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (debit_account_id, organization_id)
    REFERENCES finance_accounts(id, organization_id) ON DELETE RESTRICT,
  FOREIGN KEY (credit_account_id, organization_id)
    REFERENCES finance_accounts(id, organization_id) ON DELETE RESTRICT,
  UNIQUE (organization_id, transaction_type)
);

CREATE TABLE IF NOT EXISTS finance_invoice_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  account_type VARCHAR(10) NOT NULL CHECK (account_type IN ('AP', 'AR')),
  invoice_id TEXT NOT NULL,
  payment_id TEXT NOT NULL,
  amount NUMERIC(20, 4) NOT NULL CHECK (amount > 0),
  allocated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by TEXT,
  UNIQUE (organization_id, account_type, invoice_id, payment_id)
);

CREATE INDEX IF NOT EXISTS idx_finance_allocations_org_invoice
  ON finance_invoice_allocations (organization_id, account_type, invoice_id);

ALTER TABLE purchase_invoices ADD COLUMN IF NOT EXISTS due_date DATE;
ALTER TABLE direct_sales ADD COLUMN IF NOT EXISTS due_date DATE;
