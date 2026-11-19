-- COCOPER ERP - fresh database deployment
-- Run from the repository root with:
--   psql -v ON_ERROR_STOP=1 -U postgres -d CoconutCocktailDB -f db/deploy_fresh.sql
-- This script creates schema only. It does not load demo transactions.

\set ON_ERROR_STOP on

\ir 00_types_and_extensions.sql
\ir organizations_master.sql
\ir organization_details.sql
\ir app_users.sql
\ir organization_users.sql
\ir user_access.sql
\ir 08_owner_role_registration.sql
\ir user_permissions.sql
\ir 09_email_login.sql
\ir 26_auth_sessions.sql
\ir user_branches.sql
\ir profile_docs.sql
\ir warehouse_master.sql
\ir item_master.sql
\ir gunny_bag_master.sql
\ir gunny_bag_bharthi_types.sql
\ir supplier_master.sql
\ir customer_master.sql
\ir 10_customer_supplier_organization_scoping.sql
\ir labour_master.sql
\ir 28_labour_loading_amount_columns.sql
\ir labour_attendance.sql
\ir mobile_labour_attendance.sql
\ir 27_branch_attendance_geofence.sql
\ir 18_labour_payment_batches.sql
\ir 29_labour_attendance_schema.sql
\ir bag_purchase.sql
\ir direct_sales.sql
\ir 06_transaction_tables.sql
\ir 24_item_stock_ledger.sql
\ir loading_dispatch.sql
\ir 19_loading_dispatch_entries.sql
\ir customer_receipt.sql
\ir supplier_payment.sql
\ir 30_startup_schema_compatibility.sql
\ir 31_labour_mapping_organization_constraint.sql
\ir 32_mobile_attendance_organization_constraints.sql
\ir migrate/33_supplier_payment_number_organization_scope.sql
\ir migrate/34_customer_receipt_number_organization_scope.sql
\ir migrate/35_sales_order_approval_audit.sql
\ir migrate/36_supplier_code_organization_scope.sql
\ir migrate/37_direct_sale_item_stock_posting.sql
\ir migrate/38_customer_code_organization_scope.sql
\ir migrate/39_resource_labels.sql
\ir migrate/40_admin_resource_permissions.sql
\ir migrate/41_split_resources_and_metadata.sql
\ir migrate/42_finance_core.sql
\ir migrate/43_finance_tax_category_details.sql
\ir migrate/44_finance_ap_payments.sql
\ir migrate/46_organization_business_unit_compatibility.sql
\ir migrate/47_finance_default_accounts_and_mappings.sql
\ir migrate/48_finance_sync_legacy_coa.sql
\ir migrate/49_business_unit_account_mappings.sql
\ir migrate/50_currency_catalog.sql
\ir migrate/51_finance_inr_only.sql
\ir migrate/52_supplier_account_payable.sql
\ir migrate/53_customer_account_receivable.sql
\ir migrate/54_customer_receipt_advance_mode.sql
\ir migrate/55_supplier_payment_advance_mode.sql
\ir migrate/56_supplier_code_constraint_repair.sql
\ir migrate/57_customer_code_constraint_repair.sql
\ir migrate/58_item_code_constraint_repair.sql
\ir migrate/59_purchase_invoice_inventory_voucher.sql
\ir migrate/60_purchase_invoice_apply_inventory_flags.sql
\ir migrate/61_default_purchase_charge_account_mappings.sql
\ir migrate/62_null_default_purchase_charge_account_mappings.sql
\ir migrate/63_backfill_finance_default_account_mappings.sql
\ir migrate/64_install_legacy_coa_registration_schema.sql
\ir migrate/65_business_unit_registration_trigger_identity.sql
\ir migrate/66_seed_default_coa_template_accounts.sql
