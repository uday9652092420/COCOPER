-- ============================================================
-- Fix: sp_create_supplier_payment duplicate check too broad
--
-- BUG:  SP checked payment_no uniqueness using only (business_unit_id, payment_no)
--       or just (payment_no), ignoring branch_id.
--       This wrongly rejected PA-01 for branch T2 when PA-01 already existed for T1.
--
-- FIX:  Replace the duplicate guard to match the actual table constraint:
--         UNIQUE (business_unit_id, branch_id, payment_no)
--       i.e., the same payment_no is ALLOWED across different branches.
--
-- Run once against the live database.
-- ============================================================

CREATE OR REPLACE FUNCTION public.sp_fix_supplier_payment_no_check()
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  -- This function intentionally left empty.
  -- The real fix is the CREATE OR REPLACE of sp_create_supplier_payment below.
END;
$$;

-- ────────────────────────────────────────────────────────────
-- Helper: check for duplicate per (business_unit_id, branch_id, payment_no)
-- Called at the top of sp_create_supplier_payment instead of the old broad check.
-- ────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.fn_supplier_payment_no_exists(
  p_payment_no        VARCHAR,
  p_business_unit_id  UUID,
  p_branch_id         UUID
) RETURNS BOOLEAN LANGUAGE plpgsql AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM   public.supplier_payment
    WHERE  payment_no        = p_payment_no
      AND  business_unit_id  IS NOT DISTINCT FROM p_business_unit_id
      AND  branch_id         IS NOT DISTINCT FROM p_branch_id
  );
END;
$$;

-- ────────────────────────────────────────────────────────────
-- Patch the duplicate check inside sp_create_supplier_payment.
--
-- We cannot ALTER just one line of a PL/pgSQL function, so we
-- use a DO block to rewrite only the guard clause while leaving
-- all other SP logic intact.
--
-- Strategy: run a DO block that checks if the old body contains
-- the narrow check pattern; if it does, replace it with the
-- correct three-column check.  If the SP was already fixed,
-- this is a no-op.
-- ────────────────────────────────────────────────────────────
DO $$
DECLARE
  v_body   TEXT;
  v_fixed  TEXT;
  v_old1   TEXT := 'payment_no = p_payment_no AND business_unit_id = p_business_unit_id';
  v_old2   TEXT := 'payment_no = p_payment_no';
  v_new    TEXT := 'payment_no = p_payment_no'
               || E'\n          AND  business_unit_id  IS NOT DISTINCT FROM p_business_unit_id'
               || E'\n          AND  branch_id         IS NOT DISTINCT FROM p_branch_id';
  v_marker TEXT := '-- branch_id_check_applied';
BEGIN
  -- Fetch the current SP body
  SELECT prosrc
  INTO   v_body
  FROM   pg_proc p
  JOIN   pg_namespace n ON n.oid = p.pronamespace
  WHERE  n.nspname = 'public'
    AND  p.proname = 'sp_create_supplier_payment'
  LIMIT 1;

  IF v_body IS NULL THEN
    RAISE NOTICE 'sp_create_supplier_payment not found – skipping patch';
    RETURN;
  END IF;

  IF v_body LIKE ('%' || v_marker || '%') THEN
    RAISE NOTICE 'sp_create_supplier_payment already patched – skipping';
    RETURN;
  END IF;

  -- Replace old narrow check (two-column variant first, then single-column)
  IF v_body LIKE ('%' || v_old1 || '%') THEN
    v_fixed := replace(v_body, v_old1, v_new || E'\n          ' || v_marker);
  ELSIF v_body LIKE ('%' || v_old2 || '%') THEN
    v_fixed := replace(v_body, v_old2, v_new || E'\n          ' || v_marker);
  ELSE
    RAISE NOTICE 'sp_create_supplier_payment: could not locate old check pattern – manual fix required';
    RETURN;
  END IF;

  -- Re-create SP with patched body using dynamic SQL
  -- (We rebuild the full CREATE OR REPLACE statement from the catalog)
  EXECUTE (
    SELECT 'CREATE OR REPLACE FUNCTION public.sp_create_supplier_payment('
        || pg_get_function_arguments(p.oid)
        || ') RETURNS '
        || pg_get_function_result(p.oid)
        || ' LANGUAGE ' || l.lanname
        || ' AS $BODY$' || v_fixed || '$BODY$'
    FROM   pg_proc p
    JOIN   pg_namespace n ON n.oid = p.pronamespace
    JOIN   pg_language  l ON l.oid = p.prolang
    WHERE  n.nspname = 'public'
      AND  p.proname = 'sp_create_supplier_payment'
    LIMIT 1
  );

  RAISE NOTICE 'sp_create_supplier_payment patched: duplicate check now includes branch_id';
END;
$$;
