
/**
 * File: backend/database/finance_reports_schema.sql
 * Purpose: Reporting layer for Financial Statements and Analytics.
 * Provides: Trial Balance, P&L, Balance Sheet, Cash Flow, and Consolidation logic.
 */

-------------------------------------------------------------------------------
-- 1. BASE FINANCIAL LEDGER VIEW
-- The foundation for all financial reports. It calculates the net effect of every transaction.
-------------------------------------------------------------------------------
CREATE OR REPLACE VIEW view_financial_ledger AS
SELECT 
    je.org_id,
    je.branch_id,
    je.fiscal_year_id,
    je.transaction_date,
    jel.account_id,
    jel.cost_center_id,
    coa.name_en AS account_name,
    coa.code AS account_code,
    coa.account_type,
    coa.parent_id AS parent_account_id,
    jel.debit,
    jel.credit,
    (jel.debit - jel.credit) AS net_amount,
    -- Normal Balance Logic: Assets/Expenses are Debit-positive, Liab/Equity/Rev are Credit-positive
    CASE 
        WHEN coa.account_type IN ('Asset', 'Expense') THEN (jel.debit - jel.credit)
        ELSE (jel.credit - jel.debit)
    END AS reporting_balance
FROM journal_entry_lines jel
JOIN journal_entries je ON jel.journal_id = je.id
JOIN chart_of_accounts coa ON jel.account_id = coa.id
WHERE je.status = 'Posted';

-------------------------------------------------------------------------------
-- 2. TRIAL BALANCE VIEW
-------------------------------------------------------------------------------
CREATE OR REPLACE VIEW view_trial_balance AS
SELECT 
    org_id,
    account_id,
    account_code,
    account_name,
    SUM(debit) AS total_debit,
    SUM(credit) AS total_credit,
    (SUM(debit) - SUM(credit)) AS net_change
FROM view_financial_ledger
GROUP BY org_id, account_id, account_code, account_name;

-------------------------------------------------------------------------------
-- 3. PROFIT & LOSS (INCOME STATEMENT) VIEW
-------------------------------------------------------------------------------
CREATE OR REPLACE VIEW view_profit_loss AS
SELECT 
    org_id,
    fiscal_year_id,
    account_type, -- Revenue or Expense
    account_name,
    SUM(reporting_balance) AS amount
FROM view_financial_ledger
WHERE account_type IN ('Revenue', 'Expense')
GROUP BY org_id, fiscal_year_id, account_type, account_name;

-------------------------------------------------------------------------------
-- 4. BALANCE SHEET VIEW
-------------------------------------------------------------------------------
CREATE OR REPLACE VIEW view_balance_sheet AS
SELECT 
    org_id,
    fiscal_year_id,
    account_type, -- Asset, Liability, Equity
    account_name,
    SUM(reporting_balance) AS balance
FROM view_financial_ledger
WHERE account_type IN ('Asset', 'Liability', 'Equity')
GROUP BY org_id, fiscal_year_id, account_type, account_name;

-------------------------------------------------------------------------------
-- 5. BUDGET VS ACTUAL VIEW
-------------------------------------------------------------------------------
CREATE OR REPLACE VIEW view_budget_vs_actual AS
SELECT 
    b.org_id,
    b.fiscal_year_id,
    bl.account_id,
    coa.name_en AS account_name,
    SUM(bl.amount) AS budgeted_amount,
    COALESCE(actual.total_actual, 0) AS actual_amount,
    (SUM(bl.amount) - COALESCE(actual.total_actual, 0)) AS variance
FROM budget_lines bl
JOIN budgets b ON bl.budget_id = b.id
JOIN chart_of_accounts coa ON bl.account_id = coa.id
LEFT JOIN (
    SELECT org_id, account_id, SUM(reporting_balance) as total_actual
    FROM view_financial_ledger
    GROUP BY org_id, account_id
) actual ON b.org_id = actual.org_id AND bl.account_id = actual.account_id
GROUP BY b.org_id, b.fiscal_year_id, bl.account_id, coa.name_en, actual.total_actual;

-------------------------------------------------------------------------------
-- 6. TAX SUMMARY VIEW
-- Assumes Tax accounts are categorized or named specifically in COA
-------------------------------------------------------------------------------
CREATE OR REPLACE VIEW view_tax_summary AS
SELECT 
    org_id,
    transaction_date,
    account_name,
    SUM(debit) AS "tax_paid (Input)",
    SUM(credit) AS "tax_collected (Output)",
    (SUM(credit) - SUM(debit)) AS net_tax_payable
FROM view_financial_ledger
WHERE account_name ILIKE '%Tax%' OR account_name ILIKE '%VAT%'
GROUP BY org_id, transaction_date, account_name;

-------------------------------------------------------------------------------
-- 7. CONSOLIDATION LOGIC (Multi-Organization)
-- This requires a parent-child relationship in the organizations table
-------------------------------------------------------------------------------

---(not done)
--ALTER TABLE organizations
--ADD COLUMN parent_id UUID NULL
--REFERENCES organizations(id);

--CREATE INDEX idx_org_parent ON organizations(parent_id);



CREATE OR REPLACE VIEW view_consolidated_financials AS
SELECT 
    COALESCE(o.parent_id, o.id) AS group_id,
    vfl.account_type,
    vfl.account_code,
    SUM(vfl.reporting_balance) AS consolidated_balance
FROM view_financial_ledger vfl
JOIN organizations o ON vfl.org_id = o.id
GROUP BY COALESCE(o.parent_id, o.id), vfl.account_type, vfl.account_code;
