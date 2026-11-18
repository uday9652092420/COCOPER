/**
 * File: backend/database/opening_balance_procedures.sql
 * Purpose: Stored procedures for creating and managing opening balance entries.
 * 
 * These procedures handle:
 * - sp_create_opening_balance: Create opening balance journal entry with lines
 * - sp_validate_opening_balance: Validate that debits equal credits
 */

-- =====================================================================
-- sp_create_opening_balance
-- =====================================================================
-- Purpose: Create a journal entry for opening balances with automatic
--          voucher number generation and line creation.
--
-- Parameters:
--   p_org_id: Organization ID
--   p_business_unit_id: Business Unit ID
--   p_branch_id: Branch ID (optional)
--   p_voucher_date: Date of the opening balance
--   p_remarks: Remarks for the opening balance (optional)
--   p_created_by: User ID who created this entry (optional)
--   p_lines_json: JSON array with {accountId, debit, credit} objects
--
-- Returns:
--   Opening balance ID, voucher number, totals and status
-- =====================================================================

DROP FUNCTION IF EXISTS sp_create_opening_balance(
  UUID, UUID, UUID, DATE, TEXT, UUID, JSONB
);
DROP FUNCTION IF EXISTS sp_create_opening_balance(
  UUID, UUID, UUID, DATE, VARCHAR, TEXT, VARCHAR, UUID, JSONB
);

CREATE OR REPLACE FUNCTION sp_create_opening_balance(
  p_org_id UUID,
  p_business_unit_id UUID,
  p_branch_id UUID DEFAULT NULL,
  p_voucher_date DATE DEFAULT CURRENT_DATE,
  p_remarks TEXT DEFAULT NULL,
  p_created_by UUID DEFAULT NULL,
  p_lines_json JSONB DEFAULT '[]'::jsonb,
  p_voucher_no VARCHAR(50) DEFAULT NULL
)
RETURNS TABLE (
  opening_balance_id UUID,
  voucher_number VARCHAR,
  total_debit DECIMAL,
  total_credit DECIMAL,
  line_count INTEGER,
  message TEXT,
  success BOOLEAN
) AS $$
DECLARE
  v_opening_balance_id UUID;
  v_voucher_number VARCHAR(50);
  v_total_debit DECIMAL(18,4) := 0;
  v_total_credit DECIMAL(18,4) := 0;
  v_line_number INTEGER := 1;
  v_line JSONB;
  v_account_id UUID;
  v_account_code VARCHAR(50);
  v_account_name VARCHAR(255);
  v_debit DECIMAL(18,4);
  v_credit DECIMAL(18,4);
BEGIN
  
  -- Validate input
  IF p_org_id IS NULL OR p_business_unit_id IS NULL OR p_voucher_date IS NULL THEN
    RETURN QUERY SELECT 
      NULL::UUID,
      NULL::VARCHAR,
      0::DECIMAL,
      0::DECIMAL,
      0,
      'Organization, Business Unit, and Voucher Date are required'::TEXT,
      FALSE;
    RETURN;
  END IF;

  -- Validate lines JSON is not empty
  IF p_lines_json IS NULL OR jsonb_array_length(p_lines_json) = 0 THEN
    RETURN QUERY SELECT 
      NULL::UUID,
      NULL::VARCHAR,
      0::DECIMAL,
      0::DECIMAL,
      0,
      'At least one journal line is required'::TEXT,
      FALSE;
    RETURN;
  END IF;

  IF p_voucher_no IS NULL OR BTRIM(p_voucher_no) = '' THEN
    RETURN QUERY SELECT
      NULL::UUID,
      NULL::VARCHAR,
      0::DECIMAL,
      0::DECIMAL,
      0,
      'Voucher number from frontend document sequencing is required'::TEXT,
      FALSE;
    RETURN;
  END IF;

  -- Calculate totals and validate
  FOR v_line IN SELECT * FROM jsonb_array_elements(p_lines_json)
  LOOP
    v_account_id := (v_line->>'accountId')::UUID;
    v_debit := COALESCE((v_line->>'debit')::DECIMAL(18,4), 0);
    v_credit := COALESCE((v_line->>'credit')::DECIMAL(18,4), 0);
    
    -- Validate account exists and belongs to business unit
    IF NOT EXISTS (
      SELECT 1 FROM chart_of_accounts 
      WHERE id = v_account_id 
      AND business_unit_id = p_business_unit_id
      AND is_active = TRUE
    ) THEN
      RETURN QUERY SELECT 
        NULL::UUID,
        NULL::VARCHAR,
        0::DECIMAL,
        0::DECIMAL,
        0,
        'Account ' || v_account_id::TEXT || ' does not exist or does not belong to this business unit'::TEXT,
        FALSE;
      RETURN;
    END IF;

    v_total_debit := v_total_debit + v_debit;
    v_total_credit := v_total_credit + v_credit;
  END LOOP;

  -- NOTE: Balance validation happens at POST time, not at SAVE time
  -- This allows saving unbalanced entries during draft stage
  -- The is_balanced flag is calculated based on actual totals

  -- Use UI-provided document sequencing code exactly as-is.
  v_voucher_number := BTRIM(p_voucher_no);

  -- Create opening balance header
  v_opening_balance_id := gen_random_uuid();
  INSERT INTO opening_balances (
    id,
    org_id,
    business_unit_id,
    branch_id,
    voucher_number,
    transaction_number,
    voucher_date,
    posting_date,
    total_debit,
    total_credit,
    is_posted,
    is_balanced,
    remarks,
    transaction_type,
    created_by,
    created_at,
    updated_at
  ) VALUES (
    v_opening_balance_id,
    p_org_id,
    p_business_unit_id,
    p_branch_id,
    v_voucher_number,
    v_voucher_number,
    p_voucher_date,
    NULL,
    v_total_debit,
    v_total_credit,
    FALSE,
    ABS(v_total_debit - v_total_credit) < 0.01,
    COALESCE(p_remarks, 'Opening Balance Entry'),
    'OB',
    p_created_by,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
  );

  -- Create opening balance lines
  INSERT INTO opening_balance_lines (
    id,
    opening_balance_id,
    org_id,
    account_id,
    account_code,
    account_name,
    debit,
    credit,
    narration,
    line_number,
    cost_center_id,
    cost_center_code,
    cost_center_name,
    created_at
  )
  SELECT
    gen_random_uuid(),
    v_opening_balance_id,
    p_org_id,
    (line->>'accountId')::UUID,
    ca.code,
    ca.name_en,
    COALESCE((line->>'debit')::DECIMAL(18,4), 0),
    COALESCE((line->>'credit')::DECIMAL(18,4), 0),
    (line->>'narration')::TEXT,
    ROW_NUMBER() OVER (ORDER BY (line->>'accountId')),
    CASE WHEN line->>'costCenterId' IS NOT NULL AND line->>'costCenterId' != '' 
      THEN (line->>'costCenterId')::UUID ELSE NULL END,
    cc.code,
    cc.name,
    CURRENT_TIMESTAMP
  FROM jsonb_array_elements(p_lines_json) AS line
  JOIN chart_of_accounts ca ON ca.id = (line->>'accountId')::UUID
  LEFT JOIN cost_centers cc ON cc.id = CASE WHEN line->>'costCenterId' IS NOT NULL AND line->>'costCenterId' != '' 
    THEN (line->>'costCenterId')::UUID ELSE NULL END;

  -- Return success response
  RETURN QUERY SELECT 
    v_opening_balance_id,
    v_voucher_number,
    v_total_debit::DECIMAL,
    v_total_credit::DECIMAL,
    jsonb_array_length(p_lines_json),
    'Opening balance created successfully'::TEXT,
    TRUE;

EXCEPTION WHEN OTHERS THEN
  RETURN QUERY SELECT 
    NULL::UUID,
    NULL::VARCHAR,
    0::DECIMAL,
    0::DECIMAL,
    0,
    SQLERRM::TEXT,
    FALSE;
END;
$$ LANGUAGE plpgsql;

-- =====================================================================
-- sp_validate_opening_balance
-- =====================================================================
-- Purpose: Validate opening balance entry before posting
-- =====================================================================

CREATE OR REPLACE FUNCTION sp_validate_opening_balance(
  p_journal_id UUID
)
RETURNS TABLE (
  is_valid BOOLEAN,
  total_debit NUMERIC(18,4),
  total_credit NUMERIC(18,4),
  difference NUMERIC(18,4),
  line_count INT,
  message VARCHAR
) AS $$
DECLARE
  v_total_debit NUMERIC(18,4);
  v_total_credit NUMERIC(18,4);
  v_line_count INT;
  v_difference NUMERIC(18,4);
BEGIN
  
  -- Get totals from journal entry lines
  SELECT 
    COALESCE(SUM(debit), 0),
    COALESCE(SUM(credit), 0),
    COUNT(*)
  INTO v_total_debit, v_total_credit, v_line_count
  FROM journal_entry_lines
  WHERE journal_id = p_journal_id;

  v_difference := ABS(v_total_debit - v_total_credit);

  -- Return validation result
  RETURN QUERY SELECT 
    (v_difference <= 0.01)::BOOLEAN,
    v_total_debit,
    v_total_credit,
    v_difference,
    v_line_count,
    CASE 
      WHEN v_difference <= 0.01 THEN 'Valid - Balanced'::VARCHAR
      ELSE format('Invalid - Difference: %.2f', v_difference)::VARCHAR
    END;

EXCEPTION WHEN OTHERS THEN
  RETURN QUERY SELECT 
    FALSE,
    0::DECIMAL,
    0::DECIMAL,
    0::DECIMAL,
    0,
    SQLERRM::VARCHAR;
END;
$$ LANGUAGE plpgsql;

-- =====================================================================
-- sp_update_opening_balance
-- =====================================================================
-- Purpose: Update an existing opening balance entry with new lines.
--
-- Parameters:
--   p_opening_balance_id: ID of the opening balance to update
--   p_lines_json: JSON array with {accountId, debit, credit} objects
--   p_remarks: Updated remarks (optional)
--   p_updated_by: User ID who is updating (optional)
--
-- Returns:
--   Updated opening balance details
-- =====================================================================

CREATE OR REPLACE FUNCTION sp_update_opening_balance(
  p_opening_balance_id UUID,
  p_lines_json JSONB,
  p_remarks TEXT DEFAULT NULL,
  p_updated_by UUID DEFAULT NULL
)
RETURNS TABLE (
  opening_balance_id UUID,
  voucher_number VARCHAR,
  total_debit DECIMAL,
  total_credit DECIMAL,
  is_balanced BOOLEAN,
  line_count INTEGER,
  message TEXT,
  success BOOLEAN
) AS $$
DECLARE
  v_opening_balance_id UUID;
  v_org_id UUID;
  v_business_unit_id UUID;
  v_total_debit DECIMAL(18,4) := 0;
  v_total_credit DECIMAL(18,4) := 0;
  v_line_count INTEGER := 0;
  v_is_posted BOOLEAN := FALSE;
  v_line JSONB;
  v_account_id UUID;
  v_debit DECIMAL(18,4);
  v_credit DECIMAL(18,4);
  v_account_code VARCHAR(50);
  v_account_name VARCHAR(255);
  v_cost_center_id UUID;
  v_cost_center_code VARCHAR(50);
  v_cost_center_name VARCHAR(255);
  v_line_number INTEGER := 1;
BEGIN
  
  -- Store parameter in local variable to avoid ambiguity
  v_opening_balance_id := p_opening_balance_id;
  
  -- Validate opening balance exists and is not posted
  SELECT ob.org_id, ob.business_unit_id, ob.is_posted 
  INTO v_org_id, v_business_unit_id, v_is_posted
  FROM opening_balances ob
  WHERE ob.id = v_opening_balance_id;
  
  IF v_org_id IS NULL THEN
    RETURN QUERY SELECT 
      NULL::UUID, NULL::VARCHAR, 0::DECIMAL, 0::DECIMAL, FALSE, 0,
      'Opening balance not found'::TEXT, FALSE;
    RETURN;
  END IF;
  
  IF v_is_posted THEN
    RETURN QUERY SELECT 
      NULL::UUID, NULL::VARCHAR, 0::DECIMAL, 0::DECIMAL, FALSE, 0,
      'Cannot update a posted opening balance'::TEXT, FALSE;
    RETURN;
  END IF;
  
  -- Validate lines JSON is not empty
  IF p_lines_json IS NULL OR jsonb_array_length(p_lines_json) = 0 THEN
    RETURN QUERY SELECT 
      NULL::UUID, NULL::VARCHAR, 0::DECIMAL, 0::DECIMAL, FALSE, 0,
      'At least one journal line is required'::TEXT, FALSE;
    RETURN;
  END IF;

  -- Delete existing lines for this opening balance
  DELETE FROM opening_balance_lines 
  WHERE opening_balance_lines.opening_balance_id = v_opening_balance_id;

  -- Process each line
  FOR v_line IN SELECT * FROM jsonb_array_elements(p_lines_json)
  LOOP
    v_account_id := (v_line->>'accountId')::UUID;
    v_debit := COALESCE((v_line->>'debit')::DECIMAL(18,4), 0);
    v_credit := COALESCE((v_line->>'credit')::DECIMAL(18,4), 0);
    
    -- Get account details
    SELECT code, name_en 
    INTO v_account_code, v_account_name
    FROM chart_of_accounts
    WHERE id = v_account_id AND business_unit_id = v_business_unit_id;
    
    IF v_account_code IS NULL THEN
      RETURN QUERY SELECT 
        NULL::UUID, NULL::VARCHAR, 0::DECIMAL, 0::DECIMAL, FALSE, 0,
        'Invalid account: ' || v_account_id::TEXT::TEXT, FALSE;
      RETURN;
    END IF;

    -- Get cost center details if provided
    v_cost_center_id := CASE WHEN v_line->>'costCenterId' IS NOT NULL AND v_line->>'costCenterId' != '' 
      THEN (v_line->>'costCenterId')::UUID ELSE NULL END;
    
    IF v_cost_center_id IS NOT NULL THEN
      SELECT code, name 
      INTO v_cost_center_code, v_cost_center_name
      FROM cost_centers
      WHERE id = v_cost_center_id;
    ELSE
      v_cost_center_code := NULL;
      v_cost_center_name := NULL;
    END IF;
    
    -- Insert line
    INSERT INTO opening_balance_lines (
      opening_balance_id, org_id, account_id, account_code, account_name,
      debit, credit, narration, line_number, 
      cost_center_id, cost_center_code, cost_center_name
    ) VALUES (
      v_opening_balance_id, v_org_id, v_account_id, v_account_code, v_account_name,
      v_debit, v_credit, v_line->>'narration', v_line_number,
      v_cost_center_id,
      v_cost_center_code,
      v_cost_center_name
    );
    
    v_total_debit := v_total_debit + v_debit;
    v_total_credit := v_total_credit + v_credit;
    v_line_number := v_line_number + 1;
    v_line_count := v_line_count + 1;
  END LOOP;

  -- Update the opening balance header
  UPDATE opening_balances
  SET 
    total_debit = v_total_debit,
    total_credit = v_total_credit,
    is_balanced = ABS(v_total_debit - v_total_credit) < 0.01,
    remarks = COALESCE(p_remarks, remarks),
    updated_by = COALESCE(p_updated_by, updated_by),
    updated_at = CURRENT_TIMESTAMP
  WHERE id = v_opening_balance_id;

  -- Return updated balance
  RETURN QUERY SELECT 
    v_opening_balance_id,
    (SELECT opening_balances.voucher_number FROM opening_balances WHERE opening_balances.id = v_opening_balance_id),
    v_total_debit::DECIMAL,
    v_total_credit::DECIMAL,
    ABS(v_total_debit - v_total_credit) < 0.01,
    v_line_count,
    'Opening balance updated successfully'::TEXT,
    TRUE;
END;
$$ LANGUAGE plpgsql;

-- =====================================================================
-- sp_post_opening_balance
-- =====================================================================
-- Purpose: Post an opening balance entry to journal_entries table.
--          Creates a journal entry record with all GL lines and marks
--          the opening balance as posted.
--
-- Parameters:
--   p_opening_balance_id: Opening balance ID to post
--   p_org_id: Organization ID
--   p_voucher_no: Voucher number for the journal entry
--   p_transaction_date: Date of the journal entry
--   p_entry_type: Type of entry (e.g., 'Opening')
--   p_reference_no: Reference number (optional)
--   p_description: Description (optional)
--   p_posted_by: User ID who is posting (optional)
--
-- Returns:
--   success: Whether posting was successful
--   message: Message describing the result
--   journal_id: ID of the created journal entry (if successful)
--   line_count: Number of GL lines created
-- =====================================================================

CREATE OR REPLACE FUNCTION sp_post_opening_balance(
  p_opening_balance_id UUID,
  p_org_id UUID,
  p_voucher_no VARCHAR(50),
  p_transaction_date DATE,
  p_branch_id UUID DEFAULT NULL,
  p_entry_type VARCHAR(50) DEFAULT 'Opening Balance',
  p_reference_no VARCHAR(50) DEFAULT NULL,
  p_description TEXT DEFAULT NULL,
  p_posted_by UUID DEFAULT NULL,
  p_fiscal_year_id UUID DEFAULT NULL
)
RETURNS TABLE (
  success BOOLEAN,
  message TEXT,
  journal_id UUID,
  line_count INTEGER
) AS $$
DECLARE
  v_journal_id UUID;
  v_is_already_posted BOOLEAN;
  v_balance_id_check UUID;
  v_business_unit_id UUID;
  v_line_count INTEGER := 0;
  v_line RECORD;
  v_total_lines INTEGER := 0;
BEGIN
  
  -- Validate opening balance exists and get details
  SELECT id, is_posted, business_unit_id INTO v_balance_id_check, v_is_already_posted, v_business_unit_id
  FROM opening_balances
  WHERE id = p_opening_balance_id;
  
  IF v_balance_id_check IS NULL THEN
    RETURN QUERY SELECT FALSE::BOOLEAN, 'Opening balance not found'::TEXT, NULL::UUID, 0::INTEGER;
    RETURN;
  END IF;
  
  -- Check if already posted
  IF v_is_already_posted = TRUE THEN
    RETURN QUERY SELECT FALSE::BOOLEAN, 'Opening balance has already been posted'::TEXT, NULL::UUID, 0::INTEGER;
    RETURN;
  END IF;

  -- Count total lines expected
  SELECT COUNT(*) INTO v_total_lines
  FROM opening_balance_lines
  WHERE opening_balance_id = p_opening_balance_id;
  
  IF v_total_lines = 0 THEN
    RETURN QUERY SELECT FALSE::BOOLEAN, 'No journal lines found for this opening balance'::TEXT, NULL::UUID, 0::INTEGER;
    RETURN;
  END IF;

  BEGIN
    -- Generate journal entry ID
    v_journal_id := gen_random_uuid();
    
    -- Create journal entry with business_unit_id from opening balance
    INSERT INTO journal_entries (
      id, org_id, business_unit_id, branch_id, fiscal_year_id,
      voucher_no, transaction_date, entry_type, reference_no,
      description, status, created_by, posted_at
    ) VALUES (
      v_journal_id,
      p_org_id,
      v_business_unit_id,
      p_branch_id,
      p_fiscal_year_id,
      p_voucher_no,
      p_transaction_date,
      p_entry_type,
      p_reference_no,
      p_description,
      'Posted'::VARCHAR,
      p_posted_by,
      NOW() AT TIME ZONE 'UTC'
    );
    
    -- Create journal entry lines from opening balance lines
    FOR v_line IN
      SELECT id, account_id, cost_center_id, debit, credit, narration
      FROM opening_balance_lines
      WHERE opening_balance_id = p_opening_balance_id
      ORDER BY line_number
    LOOP
      INSERT INTO journal_entry_lines (
        id, journal_id, account_id, cost_center_id,
        debit, credit, memo
      ) VALUES (
        gen_random_uuid(),
        v_journal_id,
        v_line.account_id,
        v_line.cost_center_id,
        v_line.debit,
        v_line.credit,
        v_line.narration
      );
      
      v_line_count := v_line_count + 1;
    END LOOP;
    
    -- Verify all lines were created
    IF v_line_count <> v_total_lines THEN
      RAISE EXCEPTION 'Failed to create all journal entry lines. Expected %, got %', v_total_lines, v_line_count;
    END IF;
    
    -- Mark opening balance as posted
    UPDATE opening_balances
    SET is_posted = TRUE,
        posted_at = NOW() AT TIME ZONE 'UTC',
        posted_by = p_posted_by
    WHERE id = p_opening_balance_id;
    
    -- Return success
    RETURN QUERY SELECT
      TRUE::BOOLEAN,
      ('Opening balance posted successfully with ' || v_line_count::TEXT || ' GL lines')::TEXT,
      v_journal_id,
      v_line_count::INTEGER;
      
  EXCEPTION WHEN OTHERS THEN
    -- Return error with detailed message
    RETURN QUERY SELECT
      FALSE::BOOLEAN,
      ('Error posting opening balance: ' || SQLERRM)::TEXT,
      NULL::UUID,
      0::INTEGER;
  END;
  
END;
$$ LANGUAGE plpgsql;

-- =====================================================================
-- sp_delete_opening_balance
-- =====================================================================
-- Purpose: Delete an opening balance entry. Only allows deletion if not posted.
--          Automatically deletes associated journal_entry_lines first.
--
-- Parameters:
--   p_opening_balance_id: Opening balance ID to delete
--
-- Returns:
--   success: Whether deletion was successful
--   message: Message describing the result
--   deleted_lines: Number of GL lines deleted
-- =====================================================================

CREATE OR REPLACE FUNCTION sp_delete_opening_balance(
  p_opening_balance_id UUID
)
RETURNS TABLE (
  success BOOLEAN,
  message TEXT,
  deleted_lines INTEGER
) AS $$
DECLARE
  v_is_posted BOOLEAN;
  v_balance_id_check UUID;
  v_deleted_lines INTEGER := 0;
  v_journal_id UUID;
BEGIN
  
  -- Validate opening balance exists
  SELECT id, is_posted INTO v_balance_id_check, v_is_posted
  FROM opening_balances
  WHERE id = p_opening_balance_id;
  
  IF v_balance_id_check IS NULL THEN
    RETURN QUERY SELECT FALSE::BOOLEAN, 'Opening balance not found'::TEXT, 0::INTEGER;
    RETURN;
  END IF;
  
  -- Check if already posted - prevent deletion of posted entries
  IF v_is_posted = TRUE THEN
    RETURN QUERY SELECT FALSE::BOOLEAN, 'Cannot delete a posted opening balance'::TEXT, 0::INTEGER;
    RETURN;
  END IF;

  BEGIN
    -- Delete opening balance lines first and track count
    DELETE FROM opening_balance_lines
    WHERE opening_balance_id = p_opening_balance_id;
    
    GET DIAGNOSTICS v_deleted_lines = ROW_COUNT;
    
    -- Delete opening balance record
    DELETE FROM opening_balances
    WHERE id = p_opening_balance_id;
    
    -- If no opening balance was deleted, return error
    IF NOT FOUND THEN
      RETURN QUERY SELECT
        FALSE::BOOLEAN,
        'Failed to delete opening balance'::TEXT,
        v_deleted_lines::INTEGER;
      RETURN;
    END IF;
    
    -- Return success with actual line count
    RETURN QUERY SELECT
      TRUE::BOOLEAN,
      'Opening balance deleted successfully with ' || v_deleted_lines::TEXT || ' lines'::TEXT,
      v_deleted_lines::INTEGER;
      
  EXCEPTION WHEN OTHERS THEN
    -- Return error
    RETURN QUERY SELECT
      FALSE::BOOLEAN,
      ('Error deleting opening balance: ' || SQLERRM)::TEXT,
      0::INTEGER;
  END;
  
END;
$$ LANGUAGE plpgsql;

-- =====================================================================
-- Installation log
-- =====================================================================
DO $$ BEGIN
  RAISE NOTICE 'Created function: sp_create_opening_balance';
  RAISE NOTICE 'Created function: sp_validate_opening_balance';
  RAISE NOTICE 'Created function: sp_update_opening_balance';
  RAISE NOTICE 'Created function: sp_post_opening_balance';
  RAISE NOTICE 'Created function: sp_delete_opening_balance';
END $$;
