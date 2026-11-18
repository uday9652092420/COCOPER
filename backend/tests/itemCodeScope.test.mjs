import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { initializeDatabase, pool } from "../src/config/db.ts";

test("item code migration replaces global uniqueness without changing existing data", async () => {
  const [migration, freshSchema, freshDeploy] = await Promise.all([
    readFile(new URL("../../db/migrate/58_item_code_constraint_repair.sql", import.meta.url), "utf8"),
    readFile(new URL("../../db/item_master.sql", import.meta.url), "utf8"),
    readFile(new URL("../../db/deploy_fresh.sql", import.meta.url), "utf8"),
  ]);
  const duplicateGuard = migration.indexOf("HAVING COUNT(*) > 1");
  const constraintDrop = migration.indexOf("DROP CONSTRAINT IF EXISTS items_code_key");
  const scopedIndex = migration.indexOf("CREATE UNIQUE INDEX IF NOT EXISTS uq_items_organization_code");
  const globalIndex = migration.indexOf("CREATE UNIQUE INDEX IF NOT EXISTS uq_items_global_code");

  assert.notEqual(duplicateGuard, -1);
  assert.ok(duplicateGuard < constraintDrop);
  assert.ok(constraintDrop < scopedIndex);
  assert.ok(scopedIndex < globalIndex);
  assert.match(migration, /ON public\.items \(organization_id, code\)\s+WHERE organization_id IS NOT NULL/);
  assert.match(migration, /ON public\.items \(code\)\s+WHERE organization_id IS NULL/);
  assert.match(migration, /DROP INDEX IF EXISTS public\.items_code_key/);
  assert.doesNotMatch(migration, /DELETE\s+FROM|UPDATE\s+public\.items/i);
  assert.match(freshSchema, /DROP CONSTRAINT IF EXISTS items_code_key/);
  assert.match(freshSchema, /uq_items_organization_code/);
  assert.match(freshSchema, /uq_items_global_code/);
  assert.match(freshDeploy, /migrate\/58_item_code_constraint_repair\.sql/);
});

test("backend refuses to start while the global item-code constraint remains", async () => {
  const originalQuery = pool.query;
  pool.query = async (query) => {
    const sql = String(query);
    if (sql.includes("information_schema.columns")) return { rows: [] };
    if (sql.includes("global_code_indexes")) {
      return {
        rows: [{
          has_global_supplier_code_unique: false,
          has_supplier_scoped_code_index: true,
          has_global_customer_code_unique: false,
          has_customer_scoped_code_index: true,
          has_global_item_code_unique: true,
          has_item_scoped_code_index: true,
          has_item_global_code_index: true,
        }],
      };
    }
    return { rows: [] };
  };

  try {
    await assert.rejects(
      initializeDatabase(),
      /items: db\/migrate\/58_item_code_constraint_repair\.sql/,
    );
  } finally {
    pool.query = originalQuery;
  }
});
