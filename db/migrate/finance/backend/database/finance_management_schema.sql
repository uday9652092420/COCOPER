
/**
 * File: backend/database/finance_management_schema.sql
 * Purpose: Perfectly normalized schema for Financial Management.
 * Screens: Chart of Accounts, Opening Balance, Journal Entry, Petty Cash, Budget, Bank Rec, Period Close.
 */

-------------------------------------------------------------------------------
-- 1. FISCAL CALENDAR (Periods & Years)
-------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS fiscal_years (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    business_unit_id UUID,
    business_unit_name VARCHAR(255),
    year_label VARCHAR(20) NOT NULL, -- e.g., "FY-2024"
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    is_closed BOOLEAN DEFAULT FALSE,
    created_by UUID,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_by UUID,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(org_id, year_label)
);

CREATE TABLE IF NOT EXISTS accounting_periods (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fiscal_year_id UUID REFERENCES fiscal_years(id) ON DELETE CASCADE,
    period_name VARCHAR(50) NOT NULL, -- e.g., "January 2024"
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status VARCHAR(20) DEFAULT 'Open' CHECK (status IN ('Open', 'Locked')), -- Open or Locked (no Closed)
    UNIQUE(fiscal_year_id, period_name)
);

-------------------------------------------------------------------------------
-- 2. CHART OF ACCOUNTS & COST CENTERS
-------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS chart_of_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    business_unit_id UUID,
    code VARCHAR(50) NOT NULL,
    name_en VARCHAR(255) NOT NULL,
    name_ar VARCHAR(255),
    account_type VARCHAR(50) NOT NULL, -- Asset, Liability, Equity, Revenue, Expense
    parent_id UUID REFERENCES chart_of_accounts(id), -- Hierarchical Tree
    is_group BOOLEAN DEFAULT FALSE, -- If TRUE, cannot have transactions directly
    is_active BOOLEAN DEFAULT TRUE,
    currency_code CHAR(3),
    UNIQUE(org_id, business_unit_id, code)
);

CREATE TABLE IF NOT EXISTS cost_centers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    name VARCHAR(100) NOT NULL,
    code VARCHAR(50) NOT NULL,
    is_active BOOLEAN DEFAULT TRUE,
    UNIQUE(org_id, code)
);

-------------------------------------------------------------------------------
-- 3. THE GENERAL LEDGER (Journal Entries)
-------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS journal_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    branch_id UUID,
    business_unit_id UUID,
    fiscal_year_id UUID REFERENCES fiscal_years(id),
    voucher_no VARCHAR(50) NOT NULL,
    voucher_type_id INT DEFAULT 1,
    transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
    entry_type VARCHAR(50) DEFAULT 'Manual', -- Manual, Opening, PettyCash, System
    reference_no VARCHAR(100),
    description TEXT,
    status VARCHAR(20) DEFAULT 'Draft', -- Draft, Posted, Cancelled
    created_by UUID,
    posted_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(org_id, voucher_no)
);

CREATE TABLE IF NOT EXISTS journal_entry_lines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    journal_id UUID REFERENCES journal_entries(id) ON DELETE CASCADE,
    account_id UUID REFERENCES chart_of_accounts(id),
    cost_center_id UUID REFERENCES cost_centers(id),
    supplier_id INTEGER REFERENCES supplier(id),
    debit DECIMAL(18, 4) DEFAULT 0,
    credit DECIMAL(18, 4) DEFAULT 0,
    memo TEXT,
    -- For Bank Reconciliation
    is_cleared BOOLEAN DEFAULT FALSE,
    cleared_date DATE
);

-------------------------------------------------------------------------------
-- 4. BUDGETING
-------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS budgets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    fiscal_year_id UUID REFERENCES fiscal_years(id),
    name VARCHAR(100) NOT NULL,
    status VARCHAR(20) DEFAULT 'Draft',
    UNIQUE(org_id, fiscal_year_id, name)
);

CREATE TABLE IF NOT EXISTS budget_lines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    budget_id UUID REFERENCES budgets(id) ON DELETE CASCADE,
    account_id UUID REFERENCES chart_of_accounts(id),
    period_id UUID REFERENCES accounting_periods(id),
    amount DECIMAL(18, 4) NOT NULL DEFAULT 0
);

-------------------------------------------------------------------------------
-- 5. BANK RECONCILIATION
-------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS bank_statements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    account_id UUID REFERENCES chart_of_accounts(id), -- Must be a Bank type account
    statement_date DATE NOT NULL,
    closing_balance DECIMAL(18, 4) NOT NULL,
    is_reconciled BOOLEAN DEFAULT FALSE
);

-------------------------------------------------------------------------------
-- INDEXES
-------------------------------------------------------------------------------
CREATE INDEX idx_gl_account_date ON journal_entry_lines(account_id);
CREATE INDEX idx_journal_date ON journal_entries(transaction_date);
CREATE INDEX idx_budget_account ON budget_lines(account_id, period_id);
