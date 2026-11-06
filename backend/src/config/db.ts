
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
      ('resources_meta', 'display_name')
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

  console.log("Database connected successfully.");
}
