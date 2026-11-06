import { pool } from '../../config/db.js';

export interface ResourceLabelInput {
  screenCode: string;
  languageCode: string;
  resourceKey: string;
  displayName: string;
  resourceValue: string;
}

export interface ResourceLabel extends ResourceLabelInput {
  id: string;
  updatedAt: string;
}

export async function listResourceLanguages(organizationId: string): Promise<string[]> {
  const { rows } = await pool.query<{ language_code: string }>(
    `SELECT DISTINCT language_code
       FROM resources
      WHERE org_id = $1
      ORDER BY language_code`,
    [organizationId],
  );
  return Array.from(new Set(['en', 'te', 'ta', 'kn', 'hi', ...rows.map((row) => row.language_code)])).sort();
}

export async function listResourceLabels(
  organizationId: string,
  screenCode: string,
  languageCode: string,
): Promise<ResourceLabel[]> {
  const { rows } = await pool.query(
    `SELECT r.id, r.menu_id AS "screenCode", r.language_code AS "languageCode",
            r.resource_key AS "resourceKey",
            COALESCE(m.display_name, r.resource_key) AS "displayName",
            COALESCE(NULLIF(m.resource_value, ''), r.resource_value) AS "resourceValue",
            GREATEST(r.updated_at, COALESCE(m.updated_at, r.updated_at)) AS "updatedAt"
       FROM resources r
       LEFT JOIN resources_meta m
         ON m.org_id = r.org_id
        AND m.menu_id = r.menu_id
        AND m.language_code = r.language_code
        AND m.resource_key = r.resource_key
      WHERE r.org_id = $1 AND r.menu_id = $2 AND r.language_code = $3
      ORDER BY "displayName", r.resource_key`,
    [organizationId, screenCode, languageCode],
  );
  return rows;
}

export async function listResourceTranslations(
  organizationId: string,
  languageCode: string,
): Promise<Record<string, string>> {
  const { rows } = await pool.query<{ resource_key: string; resource_value: string }>(
    `SELECT r.resource_key,
            COALESCE(NULLIF(m.resource_value, ''), r.resource_value) AS resource_value
       FROM resources r
       LEFT JOIN resources_meta m
         ON m.org_id = r.org_id
        AND m.menu_id = r.menu_id
        AND m.language_code = r.language_code
        AND m.resource_key = r.resource_key
      WHERE r.org_id = $1 AND r.language_code = $2
        AND COALESCE(NULLIF(m.resource_value, ''), r.resource_value) <> ''
      ORDER BY r.menu_id, r.resource_key`,
    [organizationId, languageCode],
  );
  return Object.fromEntries(rows.map((row) => [row.resource_key, row.resource_value]));
}

export async function saveResourceLabels(
  organizationId: string,
  labels: ResourceLabelInput[],
): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const label of labels) {
      const values = [organizationId, label.screenCode, label.languageCode, label.resourceKey, label.resourceValue];
      await client.query(
        `INSERT INTO resources (org_id, menu_id, language_code, resource_key, resource_value)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (org_id, menu_id, language_code, resource_key)
         DO UPDATE SET resource_value = EXCLUDED.resource_value, updated_at = CURRENT_TIMESTAMP`,
        values,
      );
      await client.query(
        `INSERT INTO resources_meta
           (org_id, menu_id, language_code, resource_key, resource_value, display_name)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (org_id, menu_id, language_code, resource_key)
         DO UPDATE SET resource_value = EXCLUDED.resource_value,
                       display_name = EXCLUDED.display_name,
                       updated_at = CURRENT_TIMESTAMP`,
        [...values, label.displayName],
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}