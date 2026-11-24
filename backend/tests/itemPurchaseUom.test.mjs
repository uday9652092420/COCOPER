import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { pool } from "../src/config/db.ts";
import { createItemRepo, updateItemRepo } from "../src/modules/item/item.repository.ts";

test("item repository persists purchase UOM and preserves it when older callers omit it", async (context) => {
  const originalQuery = pool.query;
  const queries = [];

  context.after(() => {
    pool.query = originalQuery;
  });

  pool.query = async (query, values = []) => {
    const sql = String(query);
    queries.push({ sql, values });
    return { rows: [{ purchase_uom: values[5] ?? null }], rowCount: 1 };
  };

  await createItemRepo({
    id: "item-1",
    organization_id: "org-1",
    code: "IT-01",
    name: "Coconut",
    category: "Fresh",
    uom: "Kg",
    purchase_uom: "Bag",
    status: "Active",
  });

  await updateItemRepo("item-1", {
    organization_id: "org-1",
    code: "IT-01",
    name: "Coconut",
    category: "Fresh",
    uom: "Kg",
    status: "Active",
  }, "org-1");

  const insert = queries.find(({ sql }) => sql.includes("INSERT INTO items"));
  const update = queries.find(({ sql }) => sql.includes("UPDATE items"));
  assert.ok(insert);
  assert.match(insert.sql, /purchase_uom/);
  assert.equal(insert.values[5], "Bag");
  assert.ok(update);
  assert.match(update.sql, /purchase_uom=CASE WHEN \$6 THEN \$7 ELSE purchase_uom END/);
  assert.equal(update.values[5], false);
});

test("purchase UOM migration is included for fresh installs and existing databases", async () => {
  const [migration, freshSchema, freshDeploy] = await Promise.all([
    readFile(new URL("../../db/migrate/78_item_purchase_uom.sql", import.meta.url), "utf8"),
    readFile(new URL("../../db/item_master.sql", import.meta.url), "utf8"),
    readFile(new URL("../../db/deploy_fresh.sql", import.meta.url), "utf8"),
  ]);

  assert.match(migration, /ADD COLUMN IF NOT EXISTS purchase_uom TEXT/);
  assert.match(freshSchema, /purchase_uom TEXT/);
  assert.match(freshDeploy, /migrate\/78_item_purchase_uom\.sql/);
});
