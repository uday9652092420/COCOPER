# COCOPER ERP — Database Deployment Guide

This folder contains the complete PostgreSQL schema for the COCOPER ERP
application (database: `CoconutCocktailDB`).

The files are maintained as a PostgreSQL deployment set for the current
backend schema. Use the checked-in runner files for a repeatable R&D release.

## Prerequisites

- PostgreSQL 13+ (pgcrypto extension is used for `gen_random_uuid()`).
- A database named `CoconutCocktailDB` (or adjust the target database).

## Quick start

```bash
# R&D / release schema only
psql -v ON_ERROR_STOP=1 -U postgres -d CoconutCocktailDB -f db/deploy_fresh.sql

# Optional local/demo environment with sample master and branch data
psql -v ON_ERROR_STOP=1 -U postgres -d CoconutCocktailDB -f db/deploy_demo.sql
```

`deploy_fresh.sql` is the supported fresh-install entry point. It includes the
following files in dependency order:

1. Core types and extensions
2. Organizations, users, roles, branches, permissions and profile documents
3. Master tables and their child tables
4. `28_labour_loading_amount_columns.sql` after `labour_master.sql`
5. `27_branch_attendance_geofence.sql` after the branch, labour, organization-user and mobile attendance tables
6. `18_labour_payment_batches.sql` and `29_labour_attendance_schema.sql`
7. Direct Sales base tables
8. `06_transaction_tables.sql` for Purchase Orders, Purchase Invoices, Sales Orders and direct-sale gunny bags
9. Loading & Dispatch, Customer Receipts and Supplier Payments
10. `30_startup_schema_compatibility.sql` for legacy startup schema compatibility
11. `31_labour_mapping_organization_constraint.sql` for same-organization
    integrity on explicit user-to-labour mappings
12. `32_mobile_attendance_organization_constraints.sql` for organization-
    scoped mobile attendance labour and branch references
13. `migrate/33_supplier_payment_number_organization_scope.sql` for
    organization-scoped supplier-payment number uniqueness
14. `migrate/34_customer_receipt_number_organization_scope.sql` for
    organization-scoped customer-receipt number uniqueness
15. `migrate/35_sales_order_approval_audit.sql` for Sales Order approval and
    update audit columns
16. `migrate/36_supplier_code_organization_scope.sql` removes the legacy global
    supplier-code constraint while retaining organization-scoped uniqueness
17. `migrate/37_direct_sale_item_stock_posting.sql` tracks whether direct-sale
    item stock has been deducted
18. `migrate/38_customer_code_organization_scope.sql` removes the legacy global
    customer-code constraint while retaining organization-scoped uniqueness
19. `migrate/42_finance_core.sql`, `43_finance_tax_category_details.sql`, and
    `44_finance_ap_payments.sql` install the organization-scoped finance ledger,
    settings, reporting, and payables schema. Fresh installs include these after
    the application tables; existing databases apply them with the numbered
    migration runner.
20. `migrate/45_finance_accounts_legacy_coa_backfill.sql` copies compatible
    legacy `chart_of_accounts` rows into `finance_accounts`, collapsing
    identical organization-wide codes shared across business units. It aborts
    when source data is ambiguous or invalid and is a no-op when the legacy
    table is absent. Apply it to existing databases with the numbered migration
    runner; it is intentionally not part of the fresh-install script.
21. `migrate/46_organization_business_unit_compatibility.sql` creates the
    legacy Finance `business_units` compatibility mapping with one row per
    Organization ID and backfills existing organizations. Organization
    registration creates the same mapping transactionally, clones the default
    legacy COA through `public.fn_clone_coa_for_business_unit`, and rolls back
    registration if cloning fails. The legacy COA tables and clone function
    must already be installed in the target database. Apply it to existing
    databases with the numbered migration runner.
22. `migrate/47_finance_default_accounts_and_mappings.sql` installs an
    idempotent Cocoper-native Finance provisioning function. New organization
    registration calls it in the same transaction after creating the
    Organization Business Unit. It is not automatically run for existing
    Organizations; invoke it explicitly for a selected Organization after
    applying the migration.
23. `migrate/48_finance_sync_legacy_coa.sql` installs idempotent default COA
    cloning and legacy-to-Finance account sync functions. Registration clones
    `coa_template_accounts` into `chart_of_accounts` and syncs those rows into
    `finance_accounts`, the table used by the current Chart of Accounts page.
    Existing Business Units can be repaired with
    `SELECT public.finance_sync_legacy_coa_accounts('<organization-uuid>');`
    after running `finance_clone_default_coa_accounts` for the target
    Business Unit. Conflicting account codes or invalid hierarchies abort
    instead of silently displaying incomplete data.
24. `migrate/49_business_unit_account_mappings.sql` installs the legacy,
    Business Unit-scoped `account_mappings` table and its idempotent default
    provisioning function, used by the Accounts Mapping grid. It provisions
    existing Business Units when the legacy `chart_of_accounts` table is
    present. Fresh installs include the migration; existing databases must
    apply it with the numbered migration runner.
25. `migrate/50_currency_catalog.sql` installs the hardcoded ISO currency
    catalog, seeds available currencies for existing organizations, and
    automatically seeds currencies for newly created organizations. Fresh
    installs include the migration; existing databases apply it with the
    numbered migration runner.
26. `migrate/51_finance_inr_only.sql` limits Finance currency selections to
    INR, sets INR as the base currency for existing and newly created
    organizations, and assigns existing Bank/Cash accounts to INR. The shared
    currency catalog remains available to non-Finance modules. Historical
    payment amounts are not converted.
27. `migrate/52_supplier_account_payable.sql` adds the optional, organization-
    scoped Finance account reference used by the Supplier Master Account
    Payable field. Fresh installs include it; existing databases apply it with
    the numbered migration runner.
28. `migrate/53_customer_account_receivable.sql` adds the optional,
    organization-scoped Finance account reference used by the Customer Master
    Account Receivable field. Fresh installs include it; existing databases
    apply it with the numbered migration runner.
29. `migrate/54_customer_receipt_advance_mode.sql` constrains customer receipt
    invoice modes to Invoice by Invoice, Cumulative, or Advance. Fresh installs
    include it; existing databases apply it with the numbered migration runner.
30. `migrate/55_supplier_payment_advance_mode.sql` allows Advance supplier
    payments and ensures they remain unlinked to purchase invoices. Fresh
    installs include it; existing databases apply it with the numbered
    migration runner.

## Optional / legacy files

- `01_organization_scoping.sql`, `03_branch_scoping.sql` and
  `05_purchase_order_organization_scoping.sql` are upgrade migrations for old
  databases. Do not run them as part of a fresh deployment.
- `21_transaction_line_pieces_base_cost.sql` is a non-destructive upgrade for
  existing databases that adds `pieces` and `base_cost` to PO, SO and invoice
  detail tables and backfills base cost from the saved transaction amount and
  pieces. Apply it once to legacy databases before relying on these values.
  Fresh installs receive the columns from `06_transaction_tables.sql`.
- `22_direct_sale_line_pieces_base_cost.sql` adds `pieces` and `base_cost` to
  Direct Sales detail lines for existing databases. Fresh installs receive them
  from `direct_sales.sql`.
- `23_item_branch_stock_pieces_base_cost.sql` adds per-branch piece inventory
  and base cost, then initializes balances from purchase invoices less Direct
  Sales. Run after migrations 21 and 22.
- `24_item_stock_ledger.sql` creates the transaction ledger for purchase and
  sales invoice inventory movements. Fresh installs include it after the
  transaction tables.
- `25_item_organization_code_uniqueness.sql` updates existing databases so
  item codes are unique within each organization rather than globally. Fresh
  installs get the same indexes directly from `item_master.sql`.
- `migrate/58_item_code_constraint_repair.sql` repairs existing databases that
  still have the legacy global `items_code_key` constraint. It checks for
  duplicate codes within an organization before applying the scoped indexes;
  run it through the numbered migration runner.
- `migrate/59_purchase_invoice_inventory_voucher.sql` moves the debit line in
  existing posted purchase-invoice vouchers to the active inventory account
  configured in the Inventory Adjustments mapping. Fresh installs include it;
  existing databases should apply it through the numbered migration runner.
- `migrate/60_purchase_invoice_apply_inventory_flags.sql` adds the per-charge
  Apply Inventory status fields to purchase invoices. Fresh installs include
  it; existing databases should apply it through the numbered migration runner.
- `migrate/61_default_purchase_charge_account_mappings.sql` adds Loading Cost,
  Market Cess, Bags & Sticks and Freight to the default Business Unit account
  mappings. Fresh installs include it; existing databases should apply it
  through the numbered migration runner.
- `migrate/62_null_default_purchase_charge_account_mappings.sql` leaves those
  four account links unset by default, while preserving any account selected
  manually. It also clears links to the system-generated `SYS-PI-*` accounts
  from the earlier provisioning behavior. Fresh installs include it; existing
  databases should apply it through the numbered migration runner.
- `migrate/63_backfill_finance_default_account_mappings.sql` provisions default
  Finance accounts and transaction mappings for existing Business Units, so
  existing organizations can post purchase invoices. Migration 81 later
  removes system-generated `SYS-*` defaults and leaves transaction mappings
  ready for administrators to configure with their own accounts.
- `migrate/64_install_legacy_coa_registration_schema.sql` installs the legacy
  COA/template tables required by organization registration and seeds a minimal
  default template when none is configured. It also initializes existing
  Business Units against that template. Fresh installs include it; existing
  databases should apply it through the numbered migration runner.
- `migrate/74_default_purchase_charge_coa_accounts.sql` adds the Stock Expenses
  subgroup and Loading Cost, Market Cess, Freight, and Bags & Sticks accounts
  to the default COA template. It clones and syncs them for existing Business
  Units and automatically fills only unmapped purchase-charge account links;
  manually selected links are preserved. Fresh installs include it, and
  existing databases should apply it through the numbered migration runner.
- `migrate/81_remove_system_generated_finance_accounts.sql` stops provisioning
  `SYS-*` accounts, removes them from COA templates and Finance mappings, and
  clears active references. Accounts used by existing journals or budgets are
  retained as inactive so historical records remain intact. Configure Finance
  transaction mappings using regular accounts after applying it.
- `migrate/75_purchase_invoice_stock_timing.sql` defers branch-stock updates
  for new Purchase Orders until their Purchase Invoice is saved, while
  preserving the recorded stock source for existing orders. Fresh installs
  include it; existing databases should apply it through the numbered
  migration runner.
- `migrate/76_direct_sale_cogs_journal_lines.sql` adds the missing COGS and
  Inventory lines to posted Direct Sale journals using recorded stock-ledger
  rates or branch stock costs. Existing partial cost entries are preserved and
  used to balance their missing counterpart. Fresh installs include it;
  existing databases should apply it through the numbered migration runner.
- `27_branch_attendance_geofence.sql` adds per-branch geofence settings,
  the nullable legacy `organization_users.branch_id` field when absent,
  organization-scoped user-branch assignment constraints, optional
  organization-user-to-labour mapping, and attendance integrity indexes. It is
  included by `deploy_fresh.sql` for a fresh install. Existing UAT databases
  must use `db/migrate/27_branch_attendance_geofence.sql` through the migration
  runner; **never run `deploy_fresh.sql` against an existing UAT database**.
  Existing branches receive no coordinates and remain geofence-disabled;
  existing mobile attendance rows remain unmapped and unchanged.
  The migration aborts if cross-organization branch assignments or duplicate
  open/linked attendance are found. Review those records before retrying; it
  never rewrites or deletes historical attendance.
  Rollback is not automatic: after application code rollback, manually remove
  the `schema_migrations` entry and run a reviewed reverse migration only if
  data written to the new columns can be safely discarded. Do not drop the
  mapping or geofence columns after administrators have populated them.
- `28_labour_loading_amount_columns.sql` adds the split labour loading fields
  and conditionally copies legacy `loading_amount` values. It never drops the
  legacy column. Conflicting non-zero values abort for manual review. Fresh
  installs already define the split fields in `labour_master.sql`; this
  migration is safe there because it uses `ADD COLUMN IF NOT EXISTS`.
- `29_labour_attendance_schema.sql` moves the legacy Web attendance table
  creation and compatibility changes out of backend startup. It adds missing
  columns without removing existing constraints or modifying attendance rows.
- `30_startup_schema_compatibility.sql` moves the remaining legacy startup DDL
  into the versioned migration runner. It is additive, transactional, and does
  not drop columns or tables. It intentionally does not repeat legacy data
  backfills: primary-user email and purchase-invoice outstanding balances are
  handled by migrations 09 and 12, and repeating the latter could overwrite a
  legitimately zero outstanding balance.
  Unique-index creation can fail on existing duplicate business keys; the
  transaction then rolls back and requires preflight/manual review rather than
  deleting or rewriting records. Fresh installs include it after all base
  tables.
- `31_labour_mapping_organization_constraint.sql` enforces organization
  boundaries on the existing `organization_users.labour_id` relationship.
  Before applying it to UAT, run
  the read-only preflight query in `docs/MOBILE_LABOUR_ATTENDANCE_API.md` and
  correct any invalid mappings through User Master. It does not create or infer
  a labour association.
  Apply it with the numbered migration runner after migration 30. Existing
  labour-to-login mappings remain one-to-one; the earlier unique index remains
  the business-rule enforcement. For rollback, first roll back application
  code if required, then drop only
  `organization_users_labour_organization_fkey`; retain the mapping column,
  index, and all mapping/attendance data.
- `32_mobile_attendance_organization_constraints.sql` is a forward-only
  migration for organization-scoped mobile attendance labour/branch references.
  It aborts on preflight inconsistencies and never rewrites attendance. Apply
  it through the numbered migration runner after migration 31; do not edit a
  migration already recorded in `schema_migrations`.
- `33_supplier_payment_number_organization_scope.sql` removes the legacy global
  supplier-payment number constraint and ensures numbers are unique within each
  organization, matching the per-organization number generation. Apply it
  through the numbered migration runner to existing databases.
- `34_customer_receipt_number_organization_scope.sql` removes the legacy global
  customer-receipt number constraint and keeps receipt numbers unique within
  each organization. It aborts before changing constraints if duplicate
  `(organization_id, receipt_no)` values exist; review those records without
  deleting or renumbering them, then retry. Apply it through the numbered
  migration runner. The migration is data-preserving; rollback requires a
  separately reviewed reverse migration and may be impossible if different
  organizations have since reused a receipt number.
- `migrate/35_sales_order_approval_audit.sql` adds the Sales Order approval and
  update audit columns required by the backend. Fresh deployments receive it
  through `deploy_fresh.sql`; existing databases must apply it through
  `migrate/run-migrations.sh` before starting the updated backend. The migration
  uses `ADD COLUMN IF NOT EXISTS` and does not change existing Sales Order rows.
- `migrate/36_supplier_code_organization_scope.sql` removes the legacy global
  supplier-code constraint, matching the organization's code-generation scope.
  It checks for duplicate supplier codes within an organization before applying
  the change and preserves all supplier records. Fresh deployments receive it
  through `deploy_fresh.sql`; existing databases apply it through the numbered
  migration runner.
- `migrate/37_direct_sale_item_stock_posting.sql` adds the direct-sale stock
  posting marker used to safely reverse stock on edits and deletes. Existing
  unlinked direct sales are marked as already posted; linked Sales Order
  invoices remain unposted. Fresh deployments receive it through
  `deploy_fresh.sql`; existing databases apply it through the migration runner.
- `migrate/38_customer_code_organization_scope.sql` removes the legacy global
  customer-code constraint, matching the organization's code-generation scope.
  It checks for duplicate customer codes within an organization before applying
  the change and preserves all customer records. Fresh deployments receive it
  through `deploy_fresh.sql`; existing databases apply it through the numbered
  migration runner.
- `17_labour_loading_amounts.sql` is a legacy script that drops
  `labours.loading_amount`. Do not run it against existing databases. Migration
  28 preserves that column and blocks on conflicting values for manual review.
- `06_purchase_invoice_sales_tables.sql` is an old destructive migration that
  drops transaction tables. Do not use it for releases; use the canonical
  `06_transaction_tables.sql` instead.
- `purchase_order.sql` and `purchase_invoice.sql` are legacy transaction
  definitions and are intentionally excluded from the runners.
- `02_master_sample_data.sql` and `04_sample_branches.sql` are optional demo
  data and are included by `deploy_demo.sql`.

## Notes

- Schema scripts use `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`
  and guarded enum types. The fresh runner stops on the first error through
  `ON_ERROR_STOP=1`.
- Migration 47 installs the Finance default-account provisioning function.
  Other `updated_at` fields are maintained by application code. See
  `common_functions.sql` for optional legacy helpers.

## Finance demo data

The demo SQL in this folder targets the active COCOPER Organization/Branch/Finance
schema. It does not use legacy GulfERP Business Unit or Cost Center tables. It
does not create legacy Opening Balance or Petty Cash workflow records.

### Schema and migration prerequisites

Deploy the existing COCOPER schema and active Finance migrations before seeding:

- Base schema from `db/deploy_fresh.sql` (organizations, branches, users,
  suppliers/customers, purchase invoices, sales, receipts and branch access).
- Migration 42: active Finance core tables and report/allocation columns.
- Migration 43: VAT category account references.
- Migration 44: Finance AP payments.

Migration 45 is an optional legacy Chart of Accounts backfill and is not used
by the demo. Migrations 46/47 provide a legacy compatibility shim and a
provisioning function; the demo seed does not call them or require Business
Unit records. The numbered migration runner,
`db/migrate/run-migrations.sh`, records applied migration filenames in
`schema_migrations.version`. Fresh installs can include migration SQL through
`db/deploy_fresh.sql` without recording those filenames. The preflight checks
both tracked filenames when available and deployed schema signatures; require
the signature checks for migrations 42–44 to pass before seeding.

### pgAdmin instructions

1. Connect pgAdmin to the intended **development** PostgreSQL database and
   open Query Tool. Never use a production connection for this seed.
2. Open `finance_demo_preflight.sql`. Replace its Organization UUID, Branch
   UUID and User UUID placeholders. The User UUID is the `organization_users.id`
   for an active user assigned to that Branch in `user_branches`.
3. Execute the entire preflight file. It reports PASS/FAIL for Organization,
   Branch, assigned User, required tables, migration signatures and key
   tenant foreign keys, plus existing organization-scoped Finance row counts.
   Resolve every FAIL before continuing. The preflight reports tracked
   migration filenames when `schema_migrations.version` exists; INFO for an
   untracked filename can be expected on a fresh install if its schema
   signature passes.
4. Open `seed_finance_demo.sql` and set `organization_id`, `branch_id`,
   `user_id` to the same confirmed UUIDs. Change
   `environment_confirmation` from `NO` to `YES` only after confirming the
   selected database is a development/test database.
5. Review the file, then execute the **complete seed file in one Query Tool
   run**. It owns a transaction and commits only after validation. If an
   exception occurs, PostgreSQL marks the transaction failed and the COMMIT
   rolls it back. The script does not connect to a database, run migrations,
   delete rows, or update existing Finance Settings or account mappings.
6. Open `finance_demo_verify.sql`, enter the same Organization and Branch UUIDs,
   and execute the complete file. It is read-only and reports counts,
   hierarchy, branch-scoped transactions, journal balance, allocation and
   report-readiness checks.
7. Demo accounts, parties and transactions use `DEMO-` or `FINDEMO-` codes,
   plus journal source type `finance-demo-seed-v2`; filter by these values to
   identify the sample rows.

### Expected rows from one successful seed

The script uses stable Organization-derived IDs and codes and inserts only
missing rows. Assuming no pre-existing rows with conflicting demo keys:

| Data | Expected |
|---|---:|
| Demo accounts | 13 (5 groups, 8 posting accounts) |
| SYS mapping accounts | 13 (5 groups, 8 posting accounts), inserted only if absent |
| Demo VAT categories | 3 (0%, 5%, 15%) |
| Demo bank/cash accounts | 2 |
| Standard account mapping types | 6 after seeding; existing mappings are preserved |
| Demo fiscal periods | 12 open periods |
| Demo budgets / lines | 1 draft budget / 12 monthly lines |
| Demo suppliers / customers | 3 / 3 |
| AP / AR invoices | 3 / 3 (one unpaid, one partially paid, one paid) |
| AP payments / customer receipts | 2 / 2 |
| Invoice allocations | 4 (two AP and two AR; total 300 per side / 600 combined) |
| Posted journals / lines | 4 / 10; each journal is balanced |

The active budget-line schema has a required `cost_center` text field with an
empty-string default and a uniqueness constraint. The demo uses that default
blank value only; it creates no Cost Center records or separate Cost Centers
module.

Currency count depends on whether the Organization already has an active
Finance currency matching its Organization currency. If Finance Settings
already exist, their values are preserved; an active configured base currency
is required for AP payment seed rows. The seed aborts if this prerequisite is
not met. The four journal transactions balance at 835 debit and 835 credit in
total; current-period Income and Expenses are each 400 so the active report's
Balance Sheet is not made unbalanced by unclosed demo profit.

Expected demo-only report data: Trial Balance debit/credit totals are 835/835;
Profit & Loss Income/Expenses are 400/400; Balance Sheet demo cash and tax
payable balances are 35/35. Tax Summary taxable/tax totals are 100/0, 100/5,
and 200/30. AP and AR aging should each show 500 more than 90 days overdue and
200 in the 31–60 day bucket; the fully paid 200 invoice is excluded. Existing
Organization activity is included by the reports, so actual page totals may be
higher or differ from these demo-only values.

### Supported test areas and limits

The active Finance schema in migrations 42-44 contains:

- `finance_accounts`, `finance_periods`, `finance_journals`,
  `finance_journal_lines`, `finance_budgets`, `finance_budget_lines`,
  `finance_currencies`, `finance_tax_categories`, `finance_bank_accounts`,
  `finance_settings`, `finance_account_mappings`, and
  `finance_invoice_allocations`.
- Migration 44 adds `finance_ap_payments`. Purchase invoices, direct sales,
  customer receipts, suppliers and customers are active COCOPER source/master
  tables with Organization IDs; branch columns are present on journal and
  invoice/payment tables where the active schema supports them.

| Finance area | Active records / dependencies | API or workflow boundary |
|---|---|---|
| Chart of Accounts | `finance_accounts`, parent accounts, Organization | `/api/finance/accounts` supports active ledger accounts |
| VAT Categories | `finance_tax_categories`, accounts receivable/payable | `/api/finance/tax-categories`; tax report reads posted journal lines |
| Finance Settings / currencies | `finance_settings`, `finance_currencies` | `/api/finance/settings`, `/api/finance/currencies`; existing settings are preserved |
| Bank/Cash Accounts | `finance_bank_accounts`, currency, ledger account | `/api/finance/bank-accounts` |
| Accounts Mapping | `finance_account_mappings`, mapping ledger accounts | `/api/finance/account-mappings`; seed inserts missing mapping types only |
| Fiscal Years / periods | `finance_periods` (`fiscal_year` is the year key) | `/api/finance/fiscal-years`, `/api/finance/periods`; there is no separate active Finance fiscal-year table |
| Journal Entries | `finance_journals`, `finance_journal_lines`, accounts, open period, assigned Branch | `/api/finance/journals`; report data requires `Posted` status |
| Budgets | `finance_budgets`, `finance_budget_lines`, periods/accounts | `/api/finance/budgets`; demo budget is Draft for budget/report testing |
| AP Payments | `finance_ap_payments`, active supplier, base currency, optional bank, Branch | Finance AP payment API; sample payment rows are `Recorded` |
| Invoice Allocation | approved `purchase_invoices`, `finance_ap_payments`; non-cancelled `direct_sales`, eligible `customer_receipts`; `finance_invoice_allocations` | `/api/finance/allocations` is the active, narrower allocation contract |
| GL / Trial Balance / P&L / Balance Sheet | Posted `finance_journals` and `finance_journal_lines`, `finance_accounts` | `/api/finance/reports/:report`; supplied report journals are branch-tagged |
| Tax Summary | Posted journal lines with VAT category, taxable amount and tax amount | `/api/finance/reports/tax-summary`; no B2B/B2C classification |
| AP / AR Aging | Approved purchase invoices / non-cancelled sales, due dates, outstanding balances, suppliers/customers | `/api/finance/aging/ap` and `/api/finance/aging/ar`; AP/AR source records are branch-tagged |
| Receipts | `customer_receipts` and customer master; no branch column in the active table | Receipt master/allocations can be sampled; legacy eligibility contract is unsupported |

Seeded data can exercise Chart of Accounts and account selection, VAT category
selection, currency/settings, bank/cash accounts, account mappings, fiscal
periods, budget comparisons, Journal Entry and report screens (General Ledger,
Trial Balance, Profit & Loss, Balance Sheet, Tax Summary), plus supported AP/AR
invoice aging and the active `/api/finance/allocations` contracts. The report
journals contain VAT taxable bases 100/200/100 and VAT 5/30/0. Posted GL data
uses the one supplied Branch. Customer receipts and allocations have no Branch
column in their active tables; they are Organization-scoped only.

Data alone does not provide missing or incompatible workflows:

- **Opening Balance:** the active generic journal API accepts an
  `opening-balance` journal type, but there is no compatible active Opening
  Balance CRUD/posting contract matching the migrated page. The seed does not
  invent one.
- **Petty Cash:** the generic journal type does not implement the migrated
  petty-cash approval workflow; no petty-cash workflow records are inserted.
- **Invoice Allocation:** active API supports approved purchase invoices with
  recorded Finance AP payments and non-cancelled sales with invoice-by-invoice
  receipts. This is narrower than the legacy workflow; do not infer support for
  all legacy selection/allocation behavior.
- **Receipt Voucher eligibility:** a complete eligibility contract is not
  represented by the active schema; seeded active customers are not a proof of
  that legacy rule.
- **Tax B2B/B2C:** the active Tax Summary groups posted journal taxable/tax
  amounts by VAT category only. It has no reliable customer B2B/B2C
  classification contract. Demo VAT categories are not such classifications.

The seed inserts Posted journals directly in SQL after checking branch
ownership, open Finance period, line count and debit/credit equality. This
intentionally bypasses API authorization and maker/approver workflows; it is
for development report data only, not a workflow test or production posting.
No authenticated browser/API/database execution was performed as part of this
change.

## Provision Finance defaults for an existing Organization

Migration 47 also provides a separate compatibility provisioning function for
existing Organizations. It is not called by the demo seed; the seed provisions
the active Finance mapping accounts and inserts only missing mapping types
without using legacy Business Unit data.

```sql
SELECT public.finance_provision_default_accounts(
  '<organization-uuid>'::uuid
);
```

Migration 81 changes this compatibility function to validate the Organization
Business Unit mapping without generating `SYS-*` accounts. Configure Finance
transaction mappings with regular accounts after applying that migration. The
demo dataset instead uses organization-scoped active Finance records. Its
default debit/credit choices use receivables/revenue for Sales,
purchases/payables for Purchase, cash/receivables for Customer Receipts,
payables/cash for Supplier Payments, inventory-adjustment-expense/inventory
for Inventory Adjustments, and petty-cash-expense/cash for Petty Cash.
