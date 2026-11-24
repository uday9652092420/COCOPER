
import { Pool } from 'pg';
import { DB_CONFIG } from './env.js';



export const pool = new Pool({
  host: DB_CONFIG.DB_HOST,
  port: Number(DB_CONFIG.DB_PORT),
  database: DB_CONFIG.DB_NAME,
  user: DB_CONFIG.DB_USER,
  password: DB_CONFIG.DB_PASSWORD,
  connectionString: DB_CONFIG.DATABASE_URL,
});

export async function initializeDatabase(): Promise<void> {
  await pool.query("SELECT 1");
  const { rows: missingSchema } = await pool.query<{ table_name: string; column_name: string }>(`
    SELECT expected.table_name, expected.column_name
    FROM (VALUES
      ('branches', 'latitude'),
      ('branches', 'longitude'),
      ('branches', 'attendance_radius_meters'),
      ('branches', 'attendance_geofence_enabled'),
      ('user_branches', 'organization_id'),
      ('organization_users', 'branch_id'),
      ('organization_users', 'labour_id'),
      ('mobile_labour_attendance', 'labour_id'),
      ('labours', 'loading_10_tons_amount'),
      ('labours', 'loading_20_tons_amount'),
      ('labour_attendance', 'labour_id'),
      ('labour_attendance', 'labour_name'),
      ('labour_attendance', 'type'),
      ('labour_attendance', 'attendance_date'),
      ('labour_attendance', 'shift'),
      ('labour_attendance', 'in_time'),
      ('labour_attendance', 'out_time'),
      ('labour_attendance', 'hours'),
      ('labour_attendance', 'morning_ot'),
      ('labour_attendance', 'evening_ot'),
      ('labour_attendance', 'ot_hours'),
      ('labour_attendance', 'ot_rate'),
      ('labour_attendance', 'loading_10_tons_amount'),
      ('labour_attendance', 'loading_20_tons_amount'),
      ('labour_attendance', 'total_ot_amount'),
      ('labour_attendance', 'organization_id'),
      ('labour_attendance', 'payment_group_id'),
      ('labour_attendance', 'payment_status'),
      ('labour_attendance', 'payment_created_at'),
      ('labour_attendance', 'created_at'),
      ('sales_orders', 'approved_by'),
      ('sales_orders', 'approved_at'),
      ('sales_orders', 'updated_by'),
      ('sales_orders', 'updated_at'),
      ('direct_sales', 'item_stock_posted'),
      ('direct_sales', 'apply_loading_charges_to_customer'),
      ('resources', 'id'),
      ('resources', 'org_id'),
      ('resources', 'menu_id'),
      ('resources', 'language_code'),
      ('resources', 'resource_key'),
      ('resources', 'resource_value'),
      ('resources_meta', 'id'),
      ('resources_meta', 'org_id'),
      ('resources_meta', 'menu_id'),
      ('resources_meta', 'language_code'),
      ('resources_meta', 'resource_key'),
      ('resources_meta', 'resource_value'),
      ('resources_meta', 'display_name'),
      ('suppliers', 'account_id'),
      ('customers', 'account_receivable_id'),
      ('customer_receipts', 'bank_account_id'),
      ('supplier_receipts', 'bank_account_id'),
      ('supplier_payments', 'party_type'),
      ('supplier_payments', 'customer_id'),
      ('supplier_payments', 'bank_account_id'),
      ('items', 'purchase_uom'),
      ('supplier_payments', 'customer_invoice_id')
    ) AS expected(table_name, column_name)
    LEFT JOIN information_schema.columns actual
      ON actual.table_schema = current_schema()
      AND actual.table_name = expected.table_name
      AND actual.column_name = expected.column_name
    WHERE actual.column_name IS NULL
    ORDER BY expected.table_name, expected.column_name
  `);
  if (missingSchema.length > 0) {
    const missing = missingSchema.map(({ table_name, column_name }) => `${table_name}.${column_name}`).join(', ');
    throw new Error(
      `Database schema is missing required columns: ${missing}. Apply the pending versioned SQL migrations in db/migrate before starting the backend.`,
    );
  }

  const { rows: codeScopeSchema } = await pool.query<{
    has_global_supplier_code_unique: boolean;
    has_supplier_scoped_code_index: boolean;
    has_global_customer_code_unique: boolean;
    has_customer_scoped_code_index: boolean;
    has_global_item_code_unique: boolean;
    has_item_scoped_code_index: boolean;
    has_item_global_code_index: boolean;
  }>(`
    WITH global_code_indexes AS (
      SELECT table_meta.relname AS table_name
      FROM pg_index index_meta
      JOIN pg_class table_meta ON table_meta.oid = index_meta.indrelid
      JOIN pg_namespace schema_meta ON schema_meta.oid = table_meta.relnamespace
      JOIN pg_attribute code_column
        ON code_column.attrelid = table_meta.oid
       AND code_column.attname = 'code'
      WHERE schema_meta.nspname = 'public'
        AND table_meta.relname IN ('suppliers', 'customers', 'items')
        AND index_meta.indisunique
        AND index_meta.indnkeyatts = 1
        AND index_meta.indkey[0] = code_column.attnum
        AND index_meta.indpred IS NULL
    )
    SELECT
      EXISTS (
        SELECT 1 FROM global_code_indexes WHERE table_name = 'suppliers'
      ) AS has_global_supplier_code_unique,
      EXISTS (
        SELECT 1
        FROM pg_indexes
        WHERE schemaname = 'public'
          AND tablename = 'suppliers'
          AND indexname = 'uq_suppliers_organization_code'
      ) AS has_supplier_scoped_code_index,
      EXISTS (
        SELECT 1 FROM global_code_indexes WHERE table_name = 'customers'
      ) AS has_global_customer_code_unique,
      EXISTS (
        SELECT 1
        FROM pg_indexes
        WHERE schemaname = 'public'
          AND tablename = 'customers'
          AND indexname = 'uq_customers_organization_code'
      ) AS has_customer_scoped_code_index,
      EXISTS (
        SELECT 1 FROM global_code_indexes WHERE table_name = 'items'
      ) AS has_global_item_code_unique,
      EXISTS (
        SELECT 1
        FROM pg_indexes
        WHERE schemaname = 'public'
          AND tablename = 'items'
          AND indexname = 'uq_items_organization_code'
      ) AS has_item_scoped_code_index,
      EXISTS (
        SELECT 1
        FROM pg_indexes
        WHERE schemaname = 'public'
          AND tablename = 'items'
          AND indexname = 'uq_items_global_code'
      ) AS has_item_global_code_index
  `);

  const schemaIssues: string[] = [];
  if (codeScopeSchema[0]?.has_global_supplier_code_unique || !codeScopeSchema[0]?.has_supplier_scoped_code_index) {
    schemaIssues.push('suppliers: db/migrate/56_supplier_code_constraint_repair.sql');
  }
  if (codeScopeSchema[0]?.has_global_customer_code_unique || !codeScopeSchema[0]?.has_customer_scoped_code_index) {
    schemaIssues.push('customers: db/migrate/57_customer_code_constraint_repair.sql');
  }
  if (
    codeScopeSchema[0]?.has_global_item_code_unique
    || !codeScopeSchema[0]?.has_item_scoped_code_index
    || !codeScopeSchema[0]?.has_item_global_code_index
  ) {
    schemaIssues.push('items: db/migrate/58_item_code_constraint_repair.sql');
  }
  if (schemaIssues.length > 0) {
    throw new Error(`Organization-scoped master code constraints are invalid. Apply ${schemaIssues.join(' and ')} before starting the backend.`);
  }

  const { rows: receiptNumberIndexes } = await pool.query<{
    has_global_receipt_number_unique: boolean;
    has_org_scoped_receipt_number_index: boolean;
  }>(`
    WITH global_receipt_number_indexes AS (
      SELECT 1
      FROM pg_index index_meta
      JOIN pg_class table_meta ON table_meta.oid = index_meta.indrelid
      JOIN pg_namespace schema_meta ON schema_meta.oid = table_meta.relnamespace
      JOIN pg_attribute receipt_number
        ON receipt_number.attrelid = table_meta.oid
       AND receipt_number.attname = 'receipt_no'
      WHERE schema_meta.nspname = 'public'
        AND table_meta.relname = 'customer_receipts'
        AND index_meta.indisunique
        AND index_meta.indnkeyatts = 1
        AND index_meta.indkey[0] = receipt_number.attnum
        AND index_meta.indpred IS NULL
    )
    SELECT
      EXISTS (SELECT 1 FROM global_receipt_number_indexes) AS has_global_receipt_number_unique,
      EXISTS (
        SELECT 1
        FROM pg_indexes
        WHERE schemaname = 'public'
          AND tablename = 'customer_receipts'
          AND indexname = 'idx_customer_receipts_org_receipt_no'
      ) AS has_org_scoped_receipt_number_index
  `);
  if (
    receiptNumberIndexes[0]?.has_global_receipt_number_unique
    || !receiptNumberIndexes[0]?.has_org_scoped_receipt_number_index
  ) {
    throw new Error(
      'Customer receipt numbers must be organization-scoped. Apply db/migrate/34_customer_receipt_number_organization_scope.sql before starting the backend.',
    );
  }

  const { rows: supplierPaymentNumberIndexes } = await pool.query<{
    has_global_supplier_payment_number_unique: boolean;
    has_org_scoped_supplier_payment_number_index: boolean;
  }>(`
    WITH global_supplier_payment_number_indexes AS (
      SELECT 1
      FROM pg_index index_meta
      JOIN pg_class table_meta ON table_meta.oid = index_meta.indrelid
      JOIN pg_namespace schema_meta ON schema_meta.oid = table_meta.relnamespace
      JOIN pg_attribute payment_number
        ON payment_number.attrelid = table_meta.oid
       AND payment_number.attname = 'payment_number'
      WHERE schema_meta.nspname = 'public'
        AND table_meta.relname = 'supplier_payments'
        AND index_meta.indisunique
        AND index_meta.indnkeyatts = 1
        AND index_meta.indkey[0] = payment_number.attnum
        AND index_meta.indpred IS NULL
    )
    SELECT
      EXISTS (SELECT 1 FROM global_supplier_payment_number_indexes) AS has_global_supplier_payment_number_unique,
      EXISTS (
        SELECT 1
        FROM pg_indexes
        WHERE schemaname = 'public'
          AND tablename = 'supplier_payments'
          AND indexname = 'idx_supplier_payments_org_number'
      ) AS has_org_scoped_supplier_payment_number_index
  `);
  if (
    supplierPaymentNumberIndexes[0]?.has_global_supplier_payment_number_unique
    || !supplierPaymentNumberIndexes[0]?.has_org_scoped_supplier_payment_number_index
  ) {
    throw new Error(
      'Supplier payment numbers must be organization-scoped. Apply db/migrate/33_supplier_payment_number_organization_scope.sql before starting the backend.',
    );
  }

  console.log("Database connected successfully.");
}
