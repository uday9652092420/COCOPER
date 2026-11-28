import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { pool } from "../src/config/db.ts";
import { createItemRepo, getItemByIdRepo, listItemsRepo, updateItemRepo } from "../src/modules/item/item.repository.ts";
import { validateItemPayload } from "../src/modules/item/item.validation.ts";

test("item repository persists purchase UOM and preserves it when older callers omit it", async (context) => {
  const originalQuery = pool.query;
  const queries = [];

  context.after(() => {
    pool.query = originalQuery;
  });

  pool.query = async (query, values = []) => {
    const sql = String(query);
    queries.push({ sql, values });
    if (sql.includes("FROM organization_details")) {
      return { rows: [{ timezone: "Asia/Kolkata" }], rowCount: 1 };
    }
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
  assert.match(insert.sql, /\$10::date/);
  assert.match(insert.values[9], /^\d{4}-\d{2}-\d{2}$/);
  assert.match(insert.sql, /created_at::text AS created_at/);
  assert.ok(update);
  assert.match(update.sql, /purchase_uom=CASE WHEN \$6 THEN \$7 ELSE purchase_uom END/);
  assert.equal(update.values[5], false);
  assert.match(update.sql, /created_at::text AS created_at/);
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

test("item payload accepts valid date-only creation values and rejects invalid ones", () => {
  assert.equal(validateItemPayload({
    code: "IT-01",
    name: "Coconut",
    category: "Fresh",
    uom: "Kg",
    created_at: "2026-11-27",
  }), null);
  assert.equal(validateItemPayload({
    code: "IT-01",
    name: "Coconut",
    category: "Fresh",
    uom: "Kg",
    created_at: "2026-02-30",
  })?.created_at, "Created date must be a valid calendar date");
});

test("item creation persists the date supplied by the client", async (context) => {
  const originalQuery = pool.query;
  let insertValues;

  context.after(() => {
    pool.query = originalQuery;
  });

  pool.query = async (query, values = []) => {
    assert.doesNotMatch(String(query), /FROM organization_details/);
    insertValues = values;
    return { rows: [{ created_at: values[9] }], rowCount: 1 };
  };

  const created = await createItemRepo({
    id: "IT-1795783096072",
    code: "IT-01",
    name: "Coconut",
    category: "Fresh",
    uom: "Kg",
    created_at: "2026-11-27",
    status: "Active",
    organization_id: "org-1",
  });

  assert.equal(insertValues[9], "2026-11-27");
  assert.equal(created.created_at, "2026-11-27");
});

test("item list returns the persisted creation date without deriving it from the ID", async (context) => {
  const originalQuery = pool.query;
  let listQuery = "";

  context.after(() => {
    pool.query = originalQuery;
  });

  pool.query = async (query) => {
    listQuery = String(query);
    return { rows: [{ id: "IT-1795783096072", created_at: "2026-11-27" }], rowCount: 1 };
  };

  const rows = await listItemsRepo("org-1");

  assert.equal(rows[0].created_at, "2026-11-27");
  assert.equal(typeof rows[0].created_at, "string");
  assert.match(listQuery, /created_at::text AS created_at/);
  assert.match(listQuery, /SELECT[\s\S]*created_at[\s\S]*FROM items/);
  assert.doesNotMatch(listQuery, /to_timestamp/);
});

test("item detail returns a date-only creation value", async (context) => {
  const originalQuery = pool.query;
  let detailQuery = "";

  context.after(() => {
    pool.query = originalQuery;
  });

  pool.query = async (query) => {
    detailQuery = String(query);
    return { rows: [{ id: "item-1", created_at: "2026-11-27" }], rowCount: 1 };
  };

  const item = await getItemByIdRepo("item-1", "org-1");

  assert.equal(item?.created_at, "2026-11-27");
  assert.match(detailQuery, /created_at::text AS created_at/);
});
