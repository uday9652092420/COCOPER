/**
 * File: backend/database/opening_balance_schema.sql
 * Purpose: Database schema for Opening Balance feature
 * Tables:
 *   1. opening_balances - Main opening balance vouchers
 *   2. opening_balance_lines - Line items (accounts)
 */

-- ============================================================================
-- SEQUENCE: Transaction Number Generator
-- ============================================================================

CREATE SEQUENCE IF NOT EXISTS seq_transaction_number 
    START WITH 1
    INCREMENT BY 1
    NO MAXVALUE
    CACHE 1;

-- ============================================================================
-- TABLE 1: opening_balances (Main Voucher Table)
-- ============================================================================

CREATE TABLE IF NOT EXISTS opening_balances (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    business_unit_id UUID NOT NULL REFERENCES business_units(id) ON DELETE CASCADE,
    branch_id UUID,
    
    -- Voucher Information
    voucher_number VARCHAR(50) UNIQUE NOT NULL,
    transaction_number VARCHAR(50),
    voucher_date DATE NOT NULL DEFAULT CURRENT_DATE,
    posting_date DATE,
    reference VARCHAR(255),
    
    -- Financial Details
    total_debit DECIMAL(18, 4) DEFAULT 0.00,
    total_credit DECIMAL(18, 4) DEFAULT 0.00,
    
    -- Status
    is_posted BOOLEAN DEFAULT FALSE,
    is_balanced BOOLEAN DEFAULT FALSE,
    
    -- Additional Info
    remarks TEXT,
    transaction_type VARCHAR(20) DEFAULT 'OB', -- Opening Balance type
    
    -- Audit Fields
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_by UUID REFERENCES users(id),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    posted_by UUID REFERENCES users(id),
    posted_at TIMESTAMP WITH TIME ZONE,
    
    -- Constraints
    -- NOTE: Balance validation (debit = credit) is enforced at POST time, not at SAVE time
    -- This allows saving unbalanced entries during draft stage
    CONSTRAINT check_date_sequence CHECK (posting_date IS NULL OR posting_date >= voucher_date)
);

-- Indexes for opening_balances
CREATE INDEX idx_opening_balances_org_id ON opening_balances(org_id);
CREATE INDEX idx_opening_balances_business_unit_id ON opening_balances(business_unit_id);
CREATE INDEX idx_opening_balances_branch_id ON opening_balances(branch_id);
CREATE INDEX idx_opening_balances_voucher_number ON opening_balances(voucher_number);
CREATE INDEX idx_opening_balances_transaction_number ON opening_balances(transaction_number);
CREATE INDEX idx_opening_balances_voucher_date ON opening_balances(voucher_date);
CREATE INDEX idx_opening_balances_is_posted ON opening_balances(is_posted);
CREATE INDEX idx_opening_balances_is_balanced ON opening_balances(is_balanced);
CREATE INDEX idx_opening_balances_created_at ON opening_balances(created_at DESC);

-- ============================================================================
-- TABLE 2: opening_balance_lines (Line Items / Accounts)
-- ============================================================================

CREATE TABLE IF NOT EXISTS opening_balance_lines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    opening_balance_id UUID NOT NULL REFERENCES opening_balances(id) ON DELETE CASCADE,
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Account Information
    account_id UUID NOT NULL REFERENCES chart_of_accounts(id) ON DELETE RESTRICT,
    account_code VARCHAR(50) NOT NULL,
    account_name VARCHAR(255) NOT NULL,
    
    -- Amounts
    debit DECIMAL(18, 4) DEFAULT 0.00,
    credit DECIMAL(18, 4) DEFAULT 0.00,
    
    -- Line Information
    narration TEXT,
    line_number INTEGER NOT NULL,
    
    -- Cost Center Reference
    cost_center_id UUID REFERENCES cost_centers(id) ON DELETE SET NULL,
    cost_center_code VARCHAR(50),
    cost_center_name VARCHAR(255),
    
    -- Audit Fields
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    -- Constraints
    CONSTRAINT check_either_debit_or_credit CHECK (
        (debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0)
    ),
    CONSTRAINT positive_amounts CHECK (debit >= 0 AND credit >= 0)
);

-- Indexes for opening_balance_lines
CREATE INDEX idx_opening_balance_lines_opening_balance_id ON opening_balance_lines(opening_balance_id);
CREATE INDEX idx_opening_balance_lines_org_id ON opening_balance_lines(org_id);
CREATE INDEX idx_opening_balance_lines_account_id ON opening_balance_lines(account_id);
CREATE INDEX idx_opening_balance_lines_account_code ON opening_balance_lines(account_code);
CREATE INDEX idx_opening_balance_lines_line_number ON opening_balance_lines(line_number);
CREATE INDEX idx_opening_balance_lines_cost_center_id ON opening_balance_lines(cost_center_id);

-- ============================================================================
-- VIEW: vw_opening_balance_summary
-- ============================================================================

CREATE OR REPLACE VIEW vw_opening_balance_summary AS
SELECT
    ob.id,
    ob.org_id,
    ob.business_unit_id,
    ob.branch_id,
    ob.voucher_number,
    ob.transaction_number,
    ob.voucher_date,
    ob.posting_date,
    ob.reference,
    ob.total_debit,
    ob.total_credit,
    ob.is_posted,
    ob.is_balanced,
    ob.remarks,
    ob.transaction_type,
    COUNT(obl.id) AS line_count,
    COALESCE(SUM(obl.debit), 0) AS calculated_debit,
    COALESCE(SUM(obl.credit), 0) AS calculated_credit,
    STRING_AGG(DISTINCT obl.cost_center_code, ', ') AS cost_centers,
    ob.created_by,
    ob.created_at,
    ob.updated_by,
    ob.updated_at,
    ob.posted_by,
    ob.posted_at
FROM opening_balances ob
LEFT JOIN opening_balance_lines obl ON ob.id = obl.opening_balance_id
GROUP BY
    ob.id, ob.org_id, ob.business_unit_id, ob.branch_id,
    ob.voucher_number, ob.transaction_number, ob.voucher_date,
    ob.posting_date, ob.reference, ob.total_debit, ob.total_credit,
    ob.is_posted, ob.is_balanced, ob.remarks, ob.transaction_type,
    ob.created_by, ob.created_at, ob.updated_by, ob.updated_at,
    ob.posted_by, ob.posted_at;

-- ============================================================================
-- FUNCTION: Generate Next Voucher Number
-- ============================================================================

CREATE OR REPLACE FUNCTION fn_generate_voucher_number(
    p_org_id UUID,
    p_business_unit_id UUID,
    p_transaction_type VARCHAR(20) DEFAULT 'OB'
)
RETURNS VARCHAR(50) AS $$
DECLARE
    v_year VARCHAR(4);
    v_month VARCHAR(2);
    v_seq_number INTEGER;
    v_voucher_number VARCHAR(50);
BEGIN
    v_year := TO_CHAR(CURRENT_DATE, 'YYYY');
    v_month := TO_CHAR(CURRENT_DATE, 'MM');
    
    -- Get next sequence number for the business unit and month
    SELECT COALESCE(MAX(CAST(SUBSTRING(voucher_number FROM '(\d+)$') AS INTEGER)), 0) + 1
    INTO v_seq_number
    FROM opening_balances
    WHERE org_id = p_org_id
    AND business_unit_id = p_business_unit_id
    AND TO_CHAR(voucher_date, 'YYYY-MM') = v_year || '-' || v_month;
    
    -- Format: OB-YYYY-MM-00001
    v_voucher_number := p_transaction_type || '-' || v_year || '-' || v_month || '-' || LPAD(v_seq_number::TEXT, 5, '0');
    
    RETURN v_voucher_number;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- FUNCTION: Create Opening Balance Entry
-- ============================================================================

CREATE OR REPLACE FUNCTION sp_create_opening_balance(
    p_org_id UUID,
    p_business_unit_id UUID,
    p_branch_id UUID DEFAULT NULL,
    p_voucher_date DATE DEFAULT CURRENT_DATE,
    p_reference VARCHAR(255) DEFAULT NULL,
    p_remarks TEXT DEFAULT NULL,
    p_transaction_type VARCHAR(20) DEFAULT 'OB',
    p_created_by UUID DEFAULT NULL,
    p_lines_json JSONB DEFAULT '[]'::jsonb
)
RETURNS TABLE (
    opening_balance_id UUID,
    voucher_number VARCHAR(50),
    transaction_number VARCHAR(50),
    total_debit DECIMAL,
    total_credit DECIMAL,
    line_count INTEGER,
    message TEXT,
    success BOOLEAN
) AS $$
DECLARE
    v_opening_balance_id UUID;
    v_voucher_number VARCHAR(50);
    v_transaction_number VARCHAR(50);
    v_total_debit DECIMAL(18, 4) := 0;
    v_total_credit DECIMAL(18, 4) := 0;
    v_line_number INTEGER := 1;
    v_line JSONB;
    v_account_id UUID;
    v_account_code_temp VARCHAR(50);
    v_account_name_temp VARCHAR(255);
    v_line_count INTEGER := 0;
BEGIN
    -- Validate business unit
    IF NOT EXISTS (SELECT 1 FROM business_units WHERE id = p_business_unit_id AND org_id = p_org_id) THEN
        RETURN QUERY SELECT 
            NULL::UUID, 
            NULL::VARCHAR(50), 
            NULL::VARCHAR(50), 
            0::DECIMAL, 
            0::DECIMAL, 
            0::INTEGER, 
            'Business unit not found'::TEXT, 
            FALSE;
        RETURN;
    END IF;
    
    -- Generate voucher number
    v_voucher_number := fn_generate_voucher_number(p_org_id, p_business_unit_id, p_transaction_type);
    
    -- Validate voucher number was generated
    IF v_voucher_number IS NULL OR v_voucher_number = '' THEN
        RETURN QUERY SELECT 
            NULL::UUID, 
            NULL::VARCHAR(50), 
            NULL::VARCHAR(50), 
            0::DECIMAL, 
            0::DECIMAL, 
            0::INTEGER, 
            'Failed to generate voucher number'::TEXT, 
            FALSE;
        RETURN;
    END IF;
    
    v_transaction_number := p_transaction_type || LPAD(CAST(nextval('seq_transaction_number') AS TEXT), 8, '0');
    
    -- Create main opening balance record
    BEGIN
        INSERT INTO opening_balances (
            org_id, business_unit_id, branch_id, voucher_number, transaction_number,
            voucher_date, reference, remarks, transaction_type, created_by
        ) VALUES (
            p_org_id, p_business_unit_id, p_branch_id, v_voucher_number, v_transaction_number,
            p_voucher_date, p_reference, p_remarks, p_transaction_type, p_created_by
        )
        RETURNING opening_balances.id INTO v_opening_balance_id;
        
        -- Validate that INSERT succeeded
        IF v_opening_balance_id IS NULL THEN
            RAISE EXCEPTION 'Failed to insert opening balance record - ID is NULL';
        END IF;
    EXCEPTION WHEN UNIQUE_VIOLATION THEN
        RETURN QUERY SELECT 
            NULL::UUID, 
            v_voucher_number::VARCHAR(50), 
            NULL::VARCHAR(50), 
            0::DECIMAL, 
            0::DECIMAL, 
            0::INTEGER, 
            ('Duplicate voucher number: ' || v_voucher_number)::TEXT, 
            FALSE;
        RETURN;
    WHEN FOREIGN_KEY_VIOLATION THEN
        RETURN QUERY SELECT 
            NULL::UUID, 
            v_voucher_number::VARCHAR(50), 
            NULL::VARCHAR(50), 
            0::DECIMAL, 
            0::DECIMAL, 
            0::INTEGER, 
            'Organization or Business Unit not found'::TEXT, 
            FALSE;
        RETURN;
    WHEN OTHERS THEN
        RETURN QUERY SELECT 
            NULL::UUID, 
            v_voucher_number::VARCHAR(50), 
            NULL::VARCHAR(50), 
            0::DECIMAL, 
            0::DECIMAL, 
            0::INTEGER, 
            ('Error inserting opening balance: ' || SQLERRM)::TEXT, 
            FALSE;
        RETURN;
    END;
    
    -- Process line items
    FOR v_line IN SELECT * FROM jsonb_array_elements(p_lines_json)
    LOOP
        -- Extract account_id - try camelCase first (from frontend), then snake_case
        v_account_id := COALESCE(
            (v_line->>'accountId')::UUID,
            (v_line->>'account_id')::UUID
        );
        
        -- Skip if no account_id found
        IF v_account_id IS NULL THEN
            CONTINUE;
        END IF;
        
        -- Get account code and name from database
        SELECT code, name_en 
        INTO v_account_code_temp, v_account_name_temp
        FROM chart_of_accounts 
        WHERE id = v_account_id AND org_id = p_org_id AND business_unit_id = p_business_unit_id
        LIMIT 1;
        
        -- Skip if account not found or missing required fields
        IF v_account_code_temp IS NULL OR v_account_name_temp IS NULL THEN
            CONTINUE;
        END IF;
        
        -- Insert line item with account details from database
        INSERT INTO opening_balance_lines (
            opening_balance_id, org_id, account_id, account_code, account_name,
            debit, credit, narration, line_number, cost_center_id, cost_center_code, cost_center_name
        ) VALUES (
            v_opening_balance_id, 
            p_org_id, 
            v_account_id,
            v_account_code_temp,
            v_account_name_temp,
            COALESCE((v_line->>'debit')::DECIMAL(18, 4), 0),
            COALESCE((v_line->>'credit')::DECIMAL(18, 4), 0),
            COALESCE((v_line->>'narration')::TEXT, ''),
            v_line_number,
            COALESCE((v_line->>'costCenterId')::UUID, (v_line->>'cost_center_id')::UUID),
            COALESCE((v_line->>'costCenterCode')::VARCHAR(50), (v_line->>'cost_center_code')::VARCHAR(50)),
            COALESCE((v_line->>'costCenterName')::VARCHAR(255), (v_line->>'cost_center_name')::VARCHAR(255))
        );
        
        v_total_debit := v_total_debit + COALESCE((v_line->>'debit')::DECIMAL(18, 4), 0);
        v_total_credit := v_total_credit + COALESCE((v_line->>'credit')::DECIMAL(18, 4), 0);
        v_line_number := v_line_number + 1;
        v_line_count := v_line_count + 1;
    END LOOP;
    
    -- Update totals and balanced status
    UPDATE opening_balances
    SET
        total_debit = v_total_debit,
        total_credit = v_total_credit,
        is_balanced = ABS(v_total_debit - v_total_credit) < 0.01
    WHERE id = v_opening_balance_id;
    
    -- Return result
    RETURN QUERY SELECT
        v_opening_balance_id,
        v_voucher_number,
        v_transaction_number,
        v_total_debit,
        v_total_credit,
        v_line_count,
        'Opening balance created successfully'::TEXT,
        TRUE;
        
EXCEPTION WHEN OTHERS THEN
    RETURN QUERY SELECT
        NULL::UUID,
        NULL::VARCHAR(50),
        NULL::VARCHAR(50),
        0::DECIMAL,
        0::DECIMAL,
        0::INTEGER,
        ('Error creating opening balance: ' || SQLERRM)::TEXT,
        FALSE;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- GRANTS (if needed)
-- ============================================================================

-- GRANT SELECT ON opening_balances TO app_user;
-- GRANT SELECT ON opening_balance_lines TO app_user;
-- GRANT SELECT ON vw_opening_balance_summary TO app_user;
-- GRANT EXECUTE ON FUNCTION fn_generate_voucher_number TO app_user;
-- GRANT EXECUTE ON FUNCTION sp_create_opening_balance TO app_user;

RAISE NOTICE 'Opening Balance schema created successfully!';
