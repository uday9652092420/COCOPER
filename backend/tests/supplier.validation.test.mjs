import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { initializeDatabase, pool } from "../src/config/db.ts";
import { listSupplierPayableAccountsRepo } from "../src/modules/suppliers/supplier.repository.ts";
import { validateSupplierPayload } from "../src/modules/suppliers/supplier.validation.ts";

test("supplier code migration replaces global uniqueness with organization scope", async () => {
  const [migration, freshSchema] = await Promise.all([
    readFile(new URL("../../db/migrate/36_supplier_code_organization_scope.sql", import.meta.url), "utf8"),
    readFile(new URL("../../db/deploy_fresh.sql", import.meta.url), "utf8"),
  ]);
  const duplicateGuard = migration.indexOf("HAVING COUNT(*) > 1");
  const constraintDrop = migration.indexOf("DROP CONSTRAINT IF EXISTS suppliers_code_key");
  const scopedIndex = migration.indexOf("CREATE UNIQUE INDEX IF NOT EXISTS uq_suppliers_organization_code");

  assert.notEqual(duplicateGuard, -1);
  assert.ok(duplicateGuard < constraintDrop);
  assert.ok(constraintDrop < scopedIndex);
  assert.match(migration, /ON suppliers \(organization_id, code\)/);
  assert.match(migration, /WHERE organization_id IS NOT NULL/);
  assert.doesNotMatch(migration, /DROP INDEX|DROP TABLE|DROP COLUMN/i);
  assert.doesNotMatch(migration, /DELETE\s+FROM|UPDATE\s+suppliers/i);
  assert.match(freshSchema, /migrate\/36_supplier_code_organization_scope\.sql/);
});

test("supplier code repair migration removes a stale global constraint from restored databases", async () => {
  const [migration, freshSchema] = await Promise.all([
    readFile(new URL("../../db/migrate/56_supplier_code_constraint_repair.sql", import.meta.url), "utf8"),
    readFile(new URL("../../db/deploy_fresh.sql", import.meta.url), "utf8"),
  ]);
  const duplicateGuard = migration.indexOf("HAVING COUNT(*) > 1");
  const constraintDrop = migration.indexOf("DROP CONSTRAINT IF EXISTS suppliers_code_key");
  const scopedIndex = migration.indexOf("CREATE UNIQUE INDEX IF NOT EXISTS uq_suppliers_organization_code");

  assert.notEqual(duplicateGuard, -1);
  assert.ok(duplicateGuard < constraintDrop);
  assert.ok(constraintDrop < scopedIndex);
  assert.match(migration, /ON suppliers \(organization_id, code\)/);
  assert.match(freshSchema, /migrate\/56_supplier_code_constraint_repair\.sql/);
});

test("backend refuses to start when supplier codes are still globally unique", async () => {
  const originalQuery = pool.query;
  pool.query = async (query) => {
    const sql = String(query);
    if (sql.includes("information_schema.columns")) return { rows: [] };
    if (sql.includes("pg_index")) {
      return {
        rows: [{
          has_global_supplier_code_unique: true,
          has_supplier_scoped_code_index: true,
          has_global_customer_code_unique: false,
          has_customer_scoped_code_index: true,
          has_global_item_code_unique: false,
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
      /suppliers: db\/migrate\/56_supplier_code_constraint_repair\.sql/,
    );
  } finally {
    pool.query = originalQuery;
  }
});

test("supplier phone fields allow blank values and accept 10 digits", () => {
  assert.equal(validateSupplierPayload({
    code: "SUP-01",
    name: "Test Supplier",
    mobile: "1234567890",
    whatsapp: "0987654321",
    contact_no1: "1112223333",
    contact_no2: "",
    contact_no3: undefined,
  }), null);
});

test("supplier phone fields reject letters and lengths other than 10", () => {
  for (const value of ["123456789", "12345678901", "12345abc90", "+123456789"]) {
    for (const field of ["mobile", "whatsapp", "contact_no1", "contact_no2", "contact_no3"]) {
      const errors = validateSupplierPayload({
        code: "SUP-01",
        name: "Test Supplier",
        [field]: value,
      });
      assert.ok(errors?.[field], `${field} should reject ${value}`);
    }
  }
});

test("supplier payable account accepts a UUID and rejects malformed references", () => {
  const supplier = {
    code: "SUP-01",
    name: "Test Supplier",
  };

  assert.equal(validateSupplierPayload({
    ...supplier,
    account_id: "8a49f76e-d05c-4a2d-b1ab-7e5a667a4a32",
  }), null);

  assert.ok(validateSupplierPayload({
    ...supplier,
    account_id: "not-an-account-id",
  })?.account_id);
});

test("supplier payable options include chart accounts beneath the Accounts Payable hierarchy", async () => {
  const originalQuery = pool.query;
  const organizationId = "organization-1";
  const payableAccount = {
    id: "account-1",
    code: "LB301001",
    name: "Domestic Suppliers",
  };
  let queryText = "";

  pool.query = async (query, values = []) => {
    queryText = query.replace(/\s+/g, " ").trim();
    assert.deepEqual(values, [
      organizationId,
      "Liabilities",
      ["%accounts payable%", "%account payable%", "%payables%", "%trade creditors%"],
    ]);
    return { rows: [payableAccount], rowCount: 1 };
  };

  try {
    const accounts = await listSupplierPayableAccountsRepo(organizationId);

    assert.deepEqual(accounts, [payableAccount]);
    assert.match(queryText, /WITH RECURSIVE account_hierarchy/);
    assert.match(queryText, /parent\.id = child\.parent_id/);
    assert.match(queryText, /parent\.root_id/);
    assert.match(queryText, /account\.id IN \( SELECT id FROM account_hierarchy WHERE id <> root_id \)/);
    assert.match(queryText, /child\.parent_id = account\.id/);
  } finally {
    pool.query = originalQuery;
  }
});

test("supplier payable account migration is included in fresh deployments", async () => {
  const [migration, freshSchema] = await Promise.all([
    readFile(new URL("../../db/migrate/52_supplier_account_payable.sql", import.meta.url), "utf8"),
    readFile(new URL("../../db/deploy_fresh.sql", import.meta.url), "utf8"),
  ]);

  assert.match(migration, /ADD COLUMN IF NOT EXISTS account_id UUID/);
  assert.match(migration, /FOREIGN KEY \(account_id, organization_id\)/);
  assert.match(migration, /REFERENCES finance_accounts\(id, organization_id\)/);
  assert.match(freshSchema, /migrate\/52_supplier_account_payable\.sql/);
});
