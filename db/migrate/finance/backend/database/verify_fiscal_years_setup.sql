/**
 * File: backend/database/verify_fiscal_years_setup.sql
 * Purpose: Diagnostic script to verify Fiscal Years tables and stored procedures are correct
 * 
 * Run this in PostgreSQL to diagnose why data isn't saving:
 * psql -U postgres -d maipro_erp -f backend/database/verify_fiscal_years_setup.sql
 */

-- ============================================================================
-- STEP 1: Check if tables exist
-- ============================================================================
\echo '════════════════════════════════════════════════════════════════'
\echo 'STEP 1: Checking if tables exist...'
\echo '════════════════════════════════════════════════════════════════'

SELECT 
    table_name,
    CASE 
        WHEN table_name = 'fiscal_years' THEN '✓ fiscal_years EXISTS'
        WHEN table_name = 'accounting_periods' THEN '✓ accounting_periods EXISTS'
        ELSE table_name
    END as status
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN ('fiscal_years', 'accounting_periods')
ORDER BY table_name;

-- ============================================================================
-- STEP 2: Check fiscal_years table structure
-- ============================================================================
\echo '════════════════════════════════════════════════════════════════'
\echo 'STEP 2: Checking fiscal_years table columns...'
\echo '════════════════════════════════════════════════════════════════'

SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name = 'fiscal_years'
ORDER BY ordinal_position;

-- ============================================================================
-- STEP 3: Check if stored procedures exist
-- ============================================================================
\echo '════════════════════════════════════════════════════════════════'
\echo 'STEP 3: Checking if stored procedures exist...'
\echo '════════════════════════════════════════════════════════════════'

SELECT 
    routine_name,
    routine_type,
    CASE 
        WHEN routine_name LIKE 'sp_%fiscal%' THEN '✓ ' || routine_name || ' EXISTS'
        WHEN routine_name LIKE 'sp_%accounting%' THEN '✓ ' || routine_name || ' EXISTS'
        ELSE routine_name
    END as status
FROM information_schema.routines
WHERE routine_schema = 'public'
AND (routine_name LIKE 'sp_%fiscal%' OR routine_name LIKE 'sp_%accounting%')
ORDER BY routine_name;

-- ============================================================================
-- STEP 4: Check sp_create_fiscal_year parameters
-- ============================================================================
\echo '════════════════════════════════════════════════════════════════'
\echo 'STEP 4: Checking sp_create_fiscal_year signature...'
\echo '════════════════════════════════════════════════════════════════'

SELECT 
    routine_name,
    parameters,
    data_type
FROM information_schema.routines r
LEFT JOIN information_schema.parameters p ON r.routine_name = p.routine_name
WHERE r.routine_name = 'sp_create_fiscal_year'
AND r.routine_schema = 'public'
ORDER BY ordinal_position;

-- ============================================================================
-- STEP 5: Test stored procedure directly
-- ============================================================================
\echo '════════════════════════════════════════════════════════════════'
\echo 'STEP 5: Testing sp_create_fiscal_year directly...'
\echo '════════════════════════════════════════════════════════════════'

-- Test with a sample org_id (adjust if needed)
-- Using a test UUID: 11111111-1111-1111-1111-111111111111
SELECT 'Testing sp_create_fiscal_year with:' as test_info;
SELECT '  org_id: 11111111-1111-1111-1111-111111111111' as param;
SELECT '  year_label: TEST_FY_2025' as param;
SELECT '  start_date: 2025-01-01' as param;
SELECT '  end_date: 2025-12-31' as param;

-- Run the procedure
SELECT * FROM sp_create_fiscal_year(
    '11111111-1111-1111-1111-111111111111'::UUID,  -- p_org_id
    'TEST_FY_2025',                                  -- p_year_label
    '2025-01-01'::DATE,                             -- p_start_date
    '2025-12-31'::DATE,                             -- p_end_date
    NULL::UUID,                                      -- p_business_unit_id
    NULL,                                            -- p_business_unit_name
    NULL::UUID,                                      -- p_created_by
    FALSE                                            -- p_is_closed
);

-- ============================================================================
-- STEP 6: Verify data was inserted
-- ============================================================================
\echo '════════════════════════════════════════════════════════════════'
\echo 'STEP 6: Verifying test data was actually inserted...'
\echo '════════════════════════════════════════════════════════════════'

SELECT 
    id, 
    org_id, 
    year_label, 
    start_date, 
    end_date,
    business_unit_id,
    business_unit_name,
    created_by,
    created_at,
    updated_at
FROM fiscal_years
WHERE org_id = '11111111-1111-1111-1111-111111111111'::UUID
ORDER BY created_at DESC
LIMIT 5;

-- ============================================================================
-- STEP 7: Check for any constraint violations
-- ============================================================================
\echo '════════════════════════════════════════════════════════════════'
\echo 'STEP 7: Checking table constraints...'
\echo '════════════════════════════════════════════════════════════════'

SELECT 
    constraint_name,
    constraint_type,
    column_name
FROM information_schema.key_column_usage
WHERE table_name = 'fiscal_years'
ORDER BY column_name;

-- ============================================================================
-- STEP 8: Check accounting_periods table structure
-- ============================================================================
\echo '════════════════════════════════════════════════════════════════'
\echo 'STEP 8: Checking accounting_periods table columns...'
\echo '════════════════════════════════════════════════════════════════'

SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name = 'accounting_periods'
ORDER BY ordinal_position;

-- ============================================================================
-- SUMMARY
-- ============================================================================
\echo '════════════════════════════════════════════════════════════════'
\echo 'DIAGNOSTIC SUMMARY'
\echo '════════════════════════════════════════════════════════════════'

\echo 'If above shows:'
\echo '✓ fiscal_years table EXISTS with all columns'
\echo '✓ accounting_periods table EXISTS with all columns'
\echo '✓ sp_create_fiscal_year EXISTS and is callable'
\echo '✓ sp_create_accounting_period EXISTS and is callable'
\echo '✓ Test data was successfully inserted'
\echo ''
\echo 'Then the database IS SETUP CORRECTLY.'
\echo ''
\echo 'If there are errors, you need to run the ALTER script:'
\echo '  psql -U postgres -d maipro_erp -f backend/database/alter_fiscal_years_schema.sql'
\echo ''
\echo 'or the procedures script:'
\echo '  psql -U postgres -d maipro_erp -f backend/database/fiscal_years_procedures.sql'
