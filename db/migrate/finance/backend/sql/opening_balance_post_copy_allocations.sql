/**
 * File: backend/sql/opening_balance_post_copy_allocations.sql
 * Purpose: When posting opening balance, copy hierarchy allocations to journal entry lines.
 * Run manually after opening_balance_cost_allocations_schema.sql (not a migration).
 *
 * Replaces sp_post_opening_balance to copy opening_balance_line_cost_allocations
 * into journal_entry_line_cost_allocations for each posted line.
 */

CREATE OR REPLACE FUNCTION sp_post_opening_balance(
  p_opening_balance_id UUID,
  p_org_id UUID,
  p_voucher_no VARCHAR(50),
  p_transaction_date DATE,
  p_branch_id UUID DEFAULT NULL,
  p_entry_type VARCHAR(50) DEFAULT 'Opening Balance',
  p_reference_no VARCHAR(50) DEFAULT NULL,
  p_description TEXT DEFAULT NULL,
  p_posted_by UUID DEFAULT NULL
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
  v_je_line_id UUID;
BEGIN
  SELECT id, is_posted, business_unit_id
  INTO v_balance_id_check, v_is_already_posted, v_business_unit_id
  FROM opening_balances
  WHERE id = p_opening_balance_id;

  IF v_balance_id_check IS NULL THEN
    RETURN QUERY SELECT FALSE::BOOLEAN, 'Opening balance not found'::TEXT, NULL::UUID, 0::INTEGER;
    RETURN;
  END IF;

  IF v_is_already_posted = TRUE THEN
    RETURN QUERY SELECT FALSE::BOOLEAN, 'Opening balance has already been posted'::TEXT, NULL::UUID, 0::INTEGER;
    RETURN;
  END IF;

  SELECT COUNT(*) INTO v_total_lines
  FROM opening_balance_lines
  WHERE opening_balance_id = p_opening_balance_id;

  IF v_total_lines = 0 THEN
    RETURN QUERY SELECT FALSE::BOOLEAN, 'No journal lines found for this opening balance'::TEXT, NULL::UUID, 0::INTEGER;
    RETURN;
  END IF;

  BEGIN
    v_journal_id := gen_random_uuid();

    INSERT INTO journal_entries (
      id, org_id, business_unit_id, branch_id, fiscal_year_id,
      voucher_no, transaction_date, entry_type, reference_no,
      description, status, created_by, posted_at
    ) VALUES (
      v_journal_id,
      p_org_id,
      v_business_unit_id,
      p_branch_id,
      NULL::UUID,
      p_voucher_no,
      p_transaction_date,
      p_entry_type,
      p_reference_no,
      p_description,
      'Posted'::VARCHAR,
      p_posted_by,
      NOW() AT TIME ZONE 'UTC'
    );

    FOR v_line IN
      SELECT id, account_id, cost_center_id, debit, credit, narration
      FROM opening_balance_lines
      WHERE opening_balance_id = p_opening_balance_id
      ORDER BY line_number
    LOOP
      v_je_line_id := gen_random_uuid();

      INSERT INTO journal_entry_lines (
        id, journal_id, account_id, cost_center_id,
        debit, credit, memo
      ) VALUES (
        v_je_line_id,
        v_journal_id,
        v_line.account_id,
        v_line.cost_center_id,
        v_line.debit,
        v_line.credit,
        v_line.narration
      );

      INSERT INTO public.journal_entry_line_cost_allocations (
        journal_entry_line_id, hierarchy_node_id, amount
      )
      SELECT
        v_je_line_id,
        oba.hierarchy_node_id,
        oba.amount
      FROM public.opening_balance_line_cost_allocations oba
      WHERE oba.opening_balance_line_id = v_line.id
      ON CONFLICT (journal_entry_line_id, hierarchy_node_id)
      DO UPDATE SET amount = EXCLUDED.amount;

      v_line_count := v_line_count + 1;
    END LOOP;

    IF v_line_count <> v_total_lines THEN
      RAISE EXCEPTION 'Failed to create all journal entry lines. Expected %, got %', v_total_lines, v_line_count;
    END IF;

    UPDATE opening_balances
    SET is_posted = TRUE,
        posted_at = NOW() AT TIME ZONE 'UTC',
        posted_by = p_posted_by
    WHERE id = p_opening_balance_id;

    RETURN QUERY SELECT
      TRUE::BOOLEAN,
      ('Opening balance posted successfully with ' || v_line_count::TEXT || ' GL lines')::TEXT,
      v_journal_id,
      v_line_count::INTEGER;

  EXCEPTION WHEN OTHERS THEN
    RETURN QUERY SELECT
      FALSE::BOOLEAN,
      ('Error posting opening balance: ' || SQLERRM)::TEXT,
      NULL::UUID,
      0::INTEGER;
  END;
END;
$$ LANGUAGE plpgsql;
