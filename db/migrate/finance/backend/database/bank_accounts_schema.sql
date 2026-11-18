/**
 * File: backend/database/bank_accounts_schema.sql
 * Purpose: Schema for Bank & Cash Accounts Master Data
 * Tables: bank_accounts
 * Stored Procedures: sp_create_bank_account, sp_update_bank_account, sp_get_bank_accounts
 */

-------------------------------------------------------------------------------
-- 1. BANK ACCOUNTS TABLE
-------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS bank_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    business_unit_id UUID,
    name VARCHAR(100) NOT NULL,
    account_number VARCHAR(50),
    bank_name UUID REFERENCES chart_of_accounts(id), -- Link to Chart Account (AS1111, AS1112, etc.)
    type VARCHAR(50) DEFAULT 'Bank', -- Bank, Cash, Credit Card
    currency VARCHAR(3) DEFAULT 'USD',
    balance DECIMAL(18, 4) DEFAULT 0,
    status VARCHAR(20) DEFAULT 'Active', -- Active, Inactive
    created_by UUID,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_by UUID,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(org_id, business_unit_id, account_number)
);

CREATE INDEX idx_bank_accounts_bu ON bank_accounts(business_unit_id);
CREATE INDEX idx_bank_accounts_status ON bank_accounts(status);
CREATE INDEX idx_bank_accounts_chart_account ON bank_accounts(bank_name);

-------------------------------------------------------------------------------
-- 2. STORED PROCEDURES
-------------------------------------------------------------------------------

/**
 * SP: Create Bank Account
 * Purpose: Insert a new bank account with validation
 */
CREATE OR REPLACE FUNCTION sp_create_bank_account(
    p_org_id UUID,
    p_business_unit_id UUID,
    p_name VARCHAR,
    p_account_number VARCHAR,
    p_bank_name UUID,
    p_type VARCHAR,
    p_currency VARCHAR,
    p_status VARCHAR,
    p_created_by UUID
)
RETURNS TABLE(
    success BOOLEAN,
    id UUID,
    message VARCHAR
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_id UUID;
    v_exists BOOLEAN;
BEGIN
    -- Validate input
    IF p_name IS NULL OR TRIM(p_name) = '' THEN
        RETURN QUERY SELECT FALSE::BOOLEAN, NULL::UUID, 'Account name is required'::VARCHAR;
        RETURN;
    END IF;

    IF p_account_number IS NULL OR TRIM(p_account_number) = '' THEN
        RETURN QUERY SELECT FALSE::BOOLEAN, NULL::UUID, 'Account number is required'::VARCHAR;
        RETURN;
    END IF;

    IF p_bank_name IS NULL THEN
        RETURN QUERY SELECT FALSE::BOOLEAN, NULL::UUID, 'Chart account (bank_name) is required'::VARCHAR;
        RETURN;
    END IF;

    -- Check if account already exists
    SELECT EXISTS(
        SELECT 1 FROM bank_accounts 
        WHERE org_id = p_org_id 
        AND business_unit_id = p_business_unit_id 
        AND account_number = p_account_number
    ) INTO v_exists;

    IF v_exists THEN
        RETURN QUERY SELECT FALSE::BOOLEAN, NULL::UUID, 'Account number already exists'::VARCHAR;
        RETURN;
    END IF;

    -- Verify chart account exists and is a posting account
    SELECT EXISTS(
        SELECT 1 FROM chart_of_accounts 
        WHERE id = p_bank_name 
        AND is_group = FALSE 
        AND is_active = TRUE
    ) INTO v_exists;

    IF NOT v_exists THEN
        RETURN QUERY SELECT FALSE::BOOLEAN, NULL::UUID, 'Invalid or inactive chart account'::VARCHAR;
        RETURN;
    END IF;

    -- Insert new account
    INSERT INTO bank_accounts(
        org_id, business_unit_id, name, account_number, bank_name, 
        type, currency, status, created_by
    ) VALUES (
        p_org_id, p_business_unit_id, p_name, p_account_number, p_bank_name,
        COALESCE(p_type, 'Bank'), COALESCE(p_currency, 'USD'), 
        COALESCE(p_status, 'Active'), p_created_by
    ) RETURNING bank_accounts.id INTO v_id;

    RETURN QUERY SELECT TRUE::BOOLEAN as success, v_id as id, 'Bank account created successfully'::VARCHAR as message;

EXCEPTION WHEN OTHERS THEN
    RETURN QUERY SELECT FALSE::BOOLEAN as success, NULL::UUID as id, ('Error: ' || SQLERRM)::VARCHAR as message;
END;
$$;

/**
 * SP: Update Bank Account
 * Purpose: Update an existing bank account
 */
CREATE OR REPLACE FUNCTION sp_update_bank_account(
    p_id UUID,
    p_name VARCHAR,
    p_account_number VARCHAR,
    p_bank_name UUID,
    p_type VARCHAR,
    p_currency VARCHAR,
    p_status VARCHAR,
    p_updated_by UUID
)
RETURNS TABLE(
    success BOOLEAN,
    message VARCHAR
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_exists BOOLEAN;
BEGIN
    -- Verify account exists
    SELECT EXISTS(SELECT 1 FROM bank_accounts WHERE bank_accounts.id = p_id) INTO v_exists;
    
    IF NOT v_exists THEN
        RETURN QUERY SELECT FALSE::BOOLEAN, 'Bank account not found'::VARCHAR;
        RETURN;
    END IF;

    -- Validate chart account if provided
    IF p_bank_name IS NOT NULL THEN
        SELECT EXISTS(
            SELECT 1 FROM chart_of_accounts 
            WHERE chart_of_accounts.id = p_bank_name 
            AND chart_of_accounts.is_group = FALSE 
            AND chart_of_accounts.is_active = TRUE
        ) INTO v_exists;

        IF NOT v_exists THEN
            RETURN QUERY SELECT FALSE::BOOLEAN, 'Invalid or inactive chart account'::VARCHAR;
            RETURN;
        END IF;
    END IF;

    -- Update account
    UPDATE bank_accounts SET
        name = COALESCE(p_name, bank_accounts.name),
        account_number = COALESCE(p_account_number, bank_accounts.account_number),
        bank_name = COALESCE(p_bank_name, bank_accounts.bank_name),
        type = COALESCE(p_type, bank_accounts.type),
        currency = COALESCE(p_currency, bank_accounts.currency),
        status = COALESCE(p_status, bank_accounts.status),
        updated_by = p_updated_by,
        updated_at = CURRENT_TIMESTAMP
    WHERE bank_accounts.id = p_id;

    RETURN QUERY SELECT TRUE::BOOLEAN as success, 'Bank account updated successfully'::VARCHAR as message;

EXCEPTION WHEN OTHERS THEN
    RETURN QUERY SELECT FALSE::BOOLEAN, ('Error: ' || SQLERRM)::VARCHAR;
END;
$$;

/**
 * SP: Get Bank Accounts
 * Purpose: Fetch bank accounts with filters
 */
CREATE OR REPLACE FUNCTION sp_get_bank_accounts(
    p_org_id UUID DEFAULT NULL,
    p_business_unit_id UUID DEFAULT NULL,
    p_status VARCHAR DEFAULT NULL
)
RETURNS TABLE(
    id UUID,
    org_id UUID,
    business_unit_id UUID,
    business_unit_name VARCHAR,
    name VARCHAR,
    account_number VARCHAR,
    bank_name VARCHAR,
    chart_code VARCHAR,
    chart_name VARCHAR,
    type VARCHAR,
    currency VARCHAR,
    balance DECIMAL,
    status VARCHAR,
    created_at TIMESTAMP WITH TIME ZONE
)
LANGUAGE plpgsql
AS $$
BEGIN
    RETURN QUERY
    SELECT 
        ba.id,
        ba.org_id,
        ba.business_unit_id,
        COALESCE(bu.name, 'N/A')::VARCHAR as business_unit_name,
        ba.name,
        ba.account_number,
        COALESCE(ba.bank_name::VARCHAR, '')::VARCHAR,
        coa.code as chart_code,
        coa.name_en as chart_name,
        ba.type,
        ba.currency,
        ba.balance,
        ba.status,
        ba.created_at
    FROM bank_accounts ba
    LEFT JOIN chart_of_accounts coa ON ba.bank_name = coa.id
    LEFT JOIN business_units bu ON ba.business_unit_id = bu.id
    WHERE 
        (p_org_id IS NULL OR ba.org_id = p_org_id)
        AND (p_business_unit_id IS NULL OR ba.business_unit_id = p_business_unit_id)
        AND (p_status IS NULL OR ba.status = p_status)
    ORDER BY ba.created_at DESC;
END;
$$;

/**
 * SP: Get Bank Account By ID
 * Purpose: Fetch a single bank account by ID
 */
CREATE OR REPLACE FUNCTION sp_get_bank_account_by_id(p_id UUID)
RETURNS TABLE(
    id UUID,
    org_id UUID,
    business_unit_id UUID,
    name VARCHAR,
    account_number VARCHAR,
    bank_name VARCHAR,
    chart_code VARCHAR,
    chart_name VARCHAR,
    type VARCHAR,
    currency VARCHAR,
    balance DECIMAL,
    status VARCHAR,
    created_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE
)
LANGUAGE plpgsql
AS $$
BEGIN
    RETURN QUERY
    SELECT 
        ba.id,
        ba.org_id,
        ba.business_unit_id,
        ba.name,
        ba.account_number,
        COALESCE(ba.bank_name::VARCHAR, '')::VARCHAR,
        coa.code as chart_code,
        coa.name_en as chart_name,
        ba.type,
        ba.currency,
        ba.balance,
        ba.status,
        ba.created_at,
        ba.updated_at
    FROM bank_accounts ba
    LEFT JOIN chart_of_accounts coa ON ba.bank_name = coa.id
    WHERE ba.id = p_id;
END;
$$;

/**
 * SP: Delete Bank Account
 * Purpose: Soft delete or hard delete bank account
 */
CREATE OR REPLACE FUNCTION sp_delete_bank_account(p_id UUID)
RETURNS TABLE(
    success BOOLEAN,
    message VARCHAR
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_exists BOOLEAN;
BEGIN
    SELECT EXISTS(SELECT 1 FROM bank_accounts WHERE bank_accounts.id = p_id) INTO v_exists;
    
    IF NOT v_exists THEN
        RETURN QUERY SELECT FALSE::BOOLEAN, 'Bank account not found'::VARCHAR;
        RETURN;
    END IF;

    -- Hard delete - actually remove the record from bank_accounts table
    DELETE FROM bank_accounts WHERE bank_accounts.id = p_id;

    RETURN QUERY SELECT TRUE::BOOLEAN as success, 'Bank account deleted successfully'::VARCHAR as message;

EXCEPTION WHEN OTHERS THEN
    RETURN QUERY SELECT FALSE::BOOLEAN as success, ('Error: ' || SQLERRM)::VARCHAR as message;
END;
$$;

