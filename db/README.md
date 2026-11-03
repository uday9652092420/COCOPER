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
  item codes are unique within each organization rather than globally. Run
  this migration once when upgrading; fresh installs get the same indexes
  directly from `item_master.sql`.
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
- The live database has **no custom functions, procedures, views or triggers**;
  `updated_at` is maintained by application code. See `common_functions.sql`.
