-- Migration: Add fiscal_year_id to opening_balances and update procedures

BEGIN;

-- Add column to opening_balances
ALTER TABLE public.opening_balances
  ADD COLUMN IF NOT EXISTS fiscal_year_id UUID;

-- Create index
CREATE INDEX IF NOT EXISTS idx_opening_balances_fiscal_year_id ON public.opening_balances(fiscal_year_id);

-- Update view to include fiscal_year_id (recreate view)
CREATE OR REPLACE VIEW vw_opening_balance_summary AS
SELECT
    ob.id,
    ob.org_id,
    ob.business_unit_id,
    ob.branch_id,
    ob.fiscal_year_id,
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
    ob.id, ob.org_id, ob.business_unit_id, ob.branch_id, ob.fiscal_year_id,
    ob.voucher_number, ob.transaction_number, ob.voucher_date,
    ob.posting_date, ob.reference, ob.total_debit, ob.total_credit,
    ob.is_posted, ob.is_balanced, ob.remarks, ob.transaction_type,
    ob.created_by, ob.created_at, ob.updated_by, ob.updated_at,
    ob.posted_by, ob.posted_at;

-- Update stored procedure sp_create_opening_balance to accept fiscal_year_id and set it on insert
-- Note: this replaces existing function. The exact implementation mirrors existing logic with one extra param p_fiscal_year_id.

-- Preserve existing procedure implementation but add a fiscal year param and set it on insert
CREATE OR REPLACE FUNCTION public.sp_create_opening_balance(
    p_org_id uuid,
    p_business_unit_id uuid,
    p_branch_id uuid DEFAULT NULL::uuid,
    p_voucher_date date DEFAULT CURRENT_DATE,
    p_remarks text DEFAULT NULL::text,
    p_created_by uuid DEFAULT NULL::uuid,
    p_lines_json jsonb DEFAULT '[]'::jsonb,
    p_voucher_no character varying DEFAULT NULL::character varying,
    p_fiscal_year_id uuid DEFAULT NULL::uuid)
    RETURNS TABLE(opening_balance_id uuid, voucher_number character varying, total_debit numeric, total_credit numeric, line_count integer, message text, success boolean)
    LANGUAGE 'plpgsql'
AS $BODY$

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
    fiscal_year_id,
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
    p_fiscal_year_id,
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
$BODY$;

ALTER FUNCTION public.sp_create_opening_balance(uuid, uuid, uuid, date, text, uuid, jsonb, character varying)
    OWNER TO myuser;

COMMIT;
