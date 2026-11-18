-- Read-only preflight for db/seed_finance_demo.sql.
-- Replace the three UUIDs below. Temporary tables exist only for this session.
-- The migration runner records filenames in schema_migrations.version. Fresh
-- installs may not have entries there, so deployed schema signatures are also checked.

CREATE TEMP TABLE IF NOT EXISTS finance_demo_preflight_input (
  organization_id uuid, branch_id uuid, user_id uuid
);
TRUNCATE finance_demo_preflight_input;
INSERT INTO finance_demo_preflight_input VALUES (
  '00000000-0000-0000-0000-000000000000'::uuid,
  '00000000-0000-0000-0000-000000000000'::uuid,
  '00000000-0000-0000-0000-000000000000'::uuid
);

CREATE TEMP TABLE IF NOT EXISTS finance_demo_preflight_results (
  check_name text NOT NULL,
  result text NOT NULL,
  detail text NOT NULL
);
TRUNCATE finance_demo_preflight_results;

INSERT INTO finance_demo_preflight_results
VALUES ('Connected database', 'INFO', current_database());

DO $$
DECLARE
  i record;
  check_pass boolean;
BEGIN
  SELECT * INTO i FROM finance_demo_preflight_input;
  check_pass := FALSE;
  IF to_regclass('public.organizations') IS NOT NULL THEN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.organizations WHERE id = $1)'
      INTO check_pass USING i.organization_id;
  END IF;
  INSERT INTO finance_demo_preflight_results
  VALUES ('Organization exists', CASE WHEN check_pass THEN 'PASS' ELSE 'FAIL' END,
          'Organization UUID: ' || i.organization_id::text);

  check_pass := FALSE;
  IF to_regclass('public.branches') IS NOT NULL THEN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.branches
      WHERE id = $1 AND organization_id = $2 AND UPPER(status) = ''ACTIVE'')'
      INTO check_pass USING i.branch_id, i.organization_id;
  END IF;
  INSERT INTO finance_demo_preflight_results
  VALUES ('Active branch belongs to Organization',
          CASE WHEN check_pass THEN 'PASS' ELSE 'FAIL' END,
          'Branch UUID: ' || i.branch_id::text);

  check_pass := FALSE;
  IF to_regclass('public.organization_users') IS NOT NULL
     AND to_regclass('public.user_branches') IS NOT NULL THEN
    EXECUTE 'SELECT EXISTS (
      SELECT 1 FROM public.organization_users u
      JOIN public.user_branches ub ON ub.user_id = u.id AND ub.organization_id = u.organization_id
      WHERE u.id = $1 AND u.organization_id = $2 AND ub.branch_id = $3
        AND LOWER(u.status) = ''active'')'
      INTO check_pass USING i.user_id, i.organization_id, i.branch_id;
  END IF;
  INSERT INTO finance_demo_preflight_results
  VALUES ('Active Organization user assigned to Branch',
          CASE WHEN check_pass THEN 'PASS' ELSE 'FAIL' END,
          'Organization user UUID: ' || i.user_id::text);
END
$$;

INSERT INTO finance_demo_preflight_results (check_name, result, detail)
SELECT 'Required table: ' || required.table_name,
  CASE WHEN to_regclass('public.' || required.table_name) IS NOT NULL THEN 'PASS' ELSE 'FAIL' END,
  COALESCE(to_regclass('public.' || required.table_name)::text, 'missing')
FROM (VALUES
  ('organizations'), ('organization_details'), ('branches'), ('organization_users'),
  ('user_branches'), ('finance_accounts'), ('finance_periods'), ('finance_journals'),
  ('finance_journal_lines'), ('finance_budgets'), ('finance_budget_lines'),
  ('finance_currencies'), ('finance_tax_categories'), ('finance_bank_accounts'),
  ('finance_settings'), ('finance_account_mappings'), ('finance_invoice_allocations'),
  ('finance_ap_payments'), ('purchase_invoices'), ('direct_sales'),
  ('customer_receipts'), ('customers'), ('suppliers')
) AS required(table_name);

INSERT INTO finance_demo_preflight_results
SELECT 'Migration 42 Finance core signature',
  CASE WHEN
    to_regclass('public.finance_accounts') IS NOT NULL
    AND to_regclass('public.finance_periods') IS NOT NULL
    AND to_regclass('public.finance_journals') IS NOT NULL
    AND to_regclass('public.finance_journal_lines') IS NOT NULL
    AND EXISTS (SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'finance_journal_lines'
        AND column_name = 'taxable_amount')
    AND EXISTS (SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'purchase_invoices'
        AND column_name = 'due_date')
    AND EXISTS (SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'direct_sales'
        AND column_name = 'due_date')
  THEN 'PASS' ELSE 'FAIL' END,
  'Validates the migration 42 tables and report/allocation columns.'
UNION ALL
SELECT 'Migration 43 VAT category details',
  CASE WHEN EXISTS (SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'finance_tax_categories'
        AND column_name = 'account_receivable_id')
    AND EXISTS (SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'finance_tax_categories'
        AND column_name = 'account_payable_id')
  THEN 'PASS' ELSE 'FAIL' END,
  'Validates VAT category account references.'
UNION ALL
SELECT 'Migration 44 AP payment contract',
  CASE WHEN to_regclass('public.finance_ap_payments') IS NOT NULL
    AND EXISTS (SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'finance_ap_payments'
        AND column_name = 'payment_number')
    AND EXISTS (SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'finance_ap_payments'
        AND column_name = 'branch_id')
  THEN 'PASS' ELSE 'FAIL' END,
  'Validates active Finance AP payment table and branch scope.';

DO $$
DECLARE
  migration_name text;
  is_tracked boolean;
  migration_names text[] := ARRAY[
    '42_finance_core.sql',
    '43_finance_tax_category_details.sql',
    '44_finance_ap_payments.sql'
  ];
BEGIN
  IF to_regclass('public.schema_migrations') IS NULL THEN
    INSERT INTO finance_demo_preflight_results
    VALUES ('Migration tracking', 'INFO',
      'schema_migrations is absent. Fresh installs may load these files through db/deploy_fresh.sql without version entries; use the schema-signature checks above.');
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'schema_migrations'
      AND column_name = 'version'
  ) THEN
    INSERT INTO finance_demo_preflight_results
    VALUES ('Migration tracking', 'FAIL',
      'schema_migrations exists but does not have the version column used by db/migrate/run-migrations.sh.');
    RETURN;
  END IF;

  INSERT INTO finance_demo_preflight_results
  VALUES ('Migration tracking', 'PASS',
    'Found schema_migrations.version used by db/migrate/run-migrations.sh.');

  FOREACH migration_name IN ARRAY migration_names LOOP
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.schema_migrations WHERE version = $1)'
      INTO is_tracked USING migration_name;
    INSERT INTO finance_demo_preflight_results
    VALUES ('Tracked migration: ' || migration_name,
      CASE WHEN is_tracked THEN 'PASS' ELSE 'INFO' END,
      CASE WHEN is_tracked THEN 'Migration filename is recorded.'
        ELSE 'Filename is not recorded; fresh installs may load schema through db/deploy_fresh.sql. Confirm the corresponding schema-signature check passes.' END);
  END LOOP;
END
$$;

DO $$
DECLARE
  i record;
  v_table_name text;
  row_count bigint;
  finance_tables text[] := ARRAY[
    'finance_accounts', 'finance_currencies', 'finance_tax_categories',
    'finance_bank_accounts', 'finance_account_mappings', 'finance_periods',
    'finance_journals', 'finance_journal_lines', 'finance_budgets',
    'finance_ap_payments', 'finance_invoice_allocations', 'suppliers',
    'customers', 'purchase_invoices', 'direct_sales', 'customer_receipts'
  ];
BEGIN
  SELECT * INTO i FROM finance_demo_preflight_input;
  FOREACH v_table_name IN ARRAY finance_tables LOOP
    IF to_regclass('public.' || v_table_name) IS NULL THEN
      INSERT INTO finance_demo_preflight_results
      VALUES ('Organization baseline: ' || v_table_name, 'FAIL', 'table missing');
    ELSIF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND information_schema.columns.table_name = v_table_name
        AND column_name = 'organization_id'
    ) THEN
      EXECUTE format('SELECT COUNT(*) FROM public.%I WHERE organization_id = $1', v_table_name)
        INTO row_count USING i.organization_id;
      INSERT INTO finance_demo_preflight_results
      VALUES ('Organization baseline: ' || v_table_name, 'INFO', 'rows=' || row_count::text);
    ELSE
      INSERT INTO finance_demo_preflight_results
      VALUES ('Organization baseline: ' || v_table_name, 'FAIL', 'organization_id column missing');
    END IF;
  END LOOP;
END
$$;

INSERT INTO finance_demo_preflight_results
SELECT 'Required composite tenant foreign keys',
  CASE WHEN
    EXISTS (SELECT 1 FROM pg_constraint c
      WHERE c.conrelid = to_regclass('public.finance_accounts')
        AND c.contype = 'f' AND c.confrelid = to_regclass('public.organizations'))
    AND EXISTS (SELECT 1 FROM pg_constraint c
      WHERE c.conrelid = to_regclass('public.finance_journal_lines')
        AND c.contype = 'f' AND c.confrelid = to_regclass('public.finance_accounts')
        AND cardinality(c.conkey) > 1)
    AND EXISTS (SELECT 1 FROM pg_constraint c
      WHERE c.conrelid = to_regclass('public.finance_journal_lines')
        AND c.contype = 'f' AND c.confrelid = to_regclass('public.finance_journals')
        AND cardinality(c.conkey) > 1)
  THEN 'PASS' ELSE 'FAIL' END,
  'Checks Organization ownership plus account/journal composite Organization foreign keys.';

INSERT INTO finance_demo_preflight_results
SELECT 'Branch and payment foreign keys',
  CASE WHEN
    EXISTS (SELECT 1 FROM pg_constraint c
      WHERE c.conrelid = to_regclass('public.branches')
        AND c.contype = 'f' AND c.confrelid = to_regclass('public.organizations'))
    AND EXISTS (SELECT 1 FROM pg_constraint c
      WHERE c.conrelid = to_regclass('public.user_branches')
        AND c.contype = 'f' AND c.confrelid = to_regclass('public.organization_users')
        AND cardinality(c.conkey) > 1)
    AND EXISTS (SELECT 1 FROM pg_constraint c
      WHERE c.conrelid = to_regclass('public.user_branches')
        AND c.contype = 'f' AND c.confrelid = to_regclass('public.branches')
        AND cardinality(c.conkey) > 1)
    AND EXISTS (SELECT 1 FROM pg_constraint c
      WHERE c.conrelid = to_regclass('public.finance_ap_payments')
        AND c.contype = 'f' AND c.confrelid = to_regclass('public.finance_currencies')
        AND cardinality(c.conkey) > 1)
  THEN 'PASS' ELSE 'FAIL' END,
  'Checks Organization-owned branches, assigned-user branch scoping, and AP payment currency ownership.';

SELECT check_name, result, detail
FROM finance_demo_preflight_results
ORDER BY CASE result WHEN 'FAIL' THEN 0 WHEN 'PASS' THEN 1 ELSE 2 END, check_name;
