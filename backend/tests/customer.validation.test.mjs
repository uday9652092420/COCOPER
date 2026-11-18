import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { initializeDatabase, pool } from "../src/config/db.ts";
import {
  createCustomerRepository,
  listCustomerReceivableAccountsRepository,
  updateCustomerRepository,
} from "../src/modules/customer/customer.repository.ts";
import { customerSchema } from "../src/modules/customer/customer.validation.ts";

test("customer code migration replaces global uniqueness with organization scope", async () => {
  const [migration, freshSchema] = await Promise.all([
    readFile(new URL("../../db/migrate/38_customer_code_organization_scope.sql", import.meta.url), "utf8"),
    readFile(new URL("../../db/deploy_fresh.sql", import.meta.url), "utf8"),
  ]);
  const duplicateGuard = migration.indexOf("HAVING COUNT(*) > 1");
  const constraintDrop = migration.indexOf("DROP CONSTRAINT IF EXISTS customers_code_key");
  const scopedIndex = migration.indexOf("CREATE UNIQUE INDEX IF NOT EXISTS uq_customers_organization_code");

  assert.notEqual(duplicateGuard, -1);
  assert.ok(duplicateGuard < constraintDrop);
  assert.ok(constraintDrop < scopedIndex);
  assert.match(migration, /ON customers \(organization_id, code\)/);
  assert.match(migration, /WHERE organization_id IS NOT NULL/);
  assert.doesNotMatch(migration, /DROP INDEX|DROP TABLE|DROP COLUMN/i);
  assert.doesNotMatch(migration, /DELETE\s+FROM|UPDATE\s+customers/i);
  assert.match(freshSchema, /migrate\/38_customer_code_organization_scope\.sql/);
});

test("customer code repair migration removes a stale global constraint from restored databases", async () => {
  const [migration, freshSchema] = await Promise.all([
    readFile(new URL("../../db/migrate/57_customer_code_constraint_repair.sql", import.meta.url), "utf8"),
    readFile(new URL("../../db/deploy_fresh.sql", import.meta.url), "utf8"),
  ]);
  const duplicateGuard = migration.indexOf("HAVING COUNT(*) > 1");
  const constraintDrop = migration.indexOf("DROP CONSTRAINT IF EXISTS customers_code_key");
  const scopedIndex = migration.indexOf("CREATE UNIQUE INDEX IF NOT EXISTS uq_customers_organization_code");

  assert.notEqual(duplicateGuard, -1);
  assert.ok(duplicateGuard < constraintDrop);
  assert.ok(constraintDrop < scopedIndex);
  assert.match(migration, /ON customers \(organization_id, code\)/);
  assert.match(migration, /WHERE organization_id IS NOT NULL/);
  assert.doesNotMatch(migration, /DROP INDEX|DROP TABLE|DROP COLUMN/i);
  assert.doesNotMatch(migration, /DELETE\s+FROM|UPDATE\s+customers/i);
  assert.match(freshSchema, /migrate\/57_customer_code_constraint_repair\.sql/);
});

test("backend refuses to start when customer codes are still globally unique", async () => {
  const originalQuery = pool.query;
  pool.query = async (query) => {
    const sql = String(query);
    if (sql.includes("information_schema.columns")) return { rows: [] };
    if (sql.includes("global_code_indexes")) {
      return {
        rows: [{
          has_global_supplier_code_unique: false,
          has_supplier_scoped_code_index: true,
          has_global_customer_code_unique: true,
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
      /customers: db\/migrate\/57_customer_code_constraint_repair\.sql/,
    );
  } finally {
    pool.query = originalQuery;
  }
});

const validCustomer = {
  code: "CUST-01",
  name: "Test Customer",
  type: "Local",
  state: "",
  address: "",
  mobile: "1234567890",
  whatsapp: "0987654321",
  contact_no1: "",
  contact_no2: "1234567890",
  contact_no3: undefined,
  credit_limit: 0,
  status: "Active",
};

test("customer phone fields accept exactly 10 digits", () => {
  assert.equal(customerSchema.safeParse(validCustomer).success, true);
});

test("customer phone fields reject non-digits and lengths other than 10", () => {
  for (const value of ["123456789", "12345678901", "12345abc90", "+123456789"]) {
    for (const field of ["mobile", "whatsapp", "contact_no1", "contact_no2", "contact_no3"]) {
      const result = customerSchema.safeParse({ ...validCustomer, [field]: value });
      assert.equal(result.success, false, `${field} should reject ${value}`);
    }
  }
});

test("optional contact numbers may remain blank", () => {
  const result = customerSchema.safeParse({
    ...validCustomer,
    contact_no1: "",
    contact_no2: undefined,
    contact_no3: "",
  });
  assert.equal(result.success, true);
});

test("customer account receivable accepts a UUID and rejects malformed references", () => {
  const accountId = "8a49f76e-d05c-4a2d-b1ab-7e5a667a4a32";

  assert.equal(customerSchema.safeParse({
    ...validCustomer,
    account_receivable_id: accountId,
  }).success, true);
  assert.equal(customerSchema.safeParse({
    ...validCustomer,
    account_receivable_id: null,
  }).success, true);
  assert.equal(customerSchema.safeParse({
    ...validCustomer,
    account_receivable_id: "not-an-account-id",
  }).success, false);
});

test("customer receivable options query Assets beneath the Accounts Receivable hierarchy", async () => {
  const originalQuery = pool.query;
  const organizationId = "organization-1";
  const receivableAccount = {
    id: "account-1",
    code: "AS1031",
    name: "Customers",
  };
  let queryText = "";

  pool.query = async (query, values = []) => {
    queryText = query.replace(/\s+/g, " ").trim();
    assert.deepEqual(values, [
      organizationId,
      "Assets",
      ["%accounts receivable%", "%account receivable%", "%trade debtors%"],
    ]);
    return { rows: [receivableAccount], rowCount: 1 };
  };

  try {
    const accounts = await listCustomerReceivableAccountsRepository(organizationId);

    assert.deepEqual(accounts, [receivableAccount]);
    assert.match(queryText, /WITH RECURSIVE account_hierarchy/);
    assert.match(queryText, /parent\.id = child\.parent_id/);
    assert.match(queryText, /parent\.root_id/);
    assert.match(queryText, /account\.id IN \( SELECT id FROM account_hierarchy WHERE id <> root_id \)/);
    assert.match(queryText, /child\.parent_id = account\.id/);
  } finally {
    pool.query = originalQuery;
  }
});

test("customer create and update persist the receivable account", async () => {
  const originalQuery = pool.query;
  const accountId = "8a49f76e-d05c-4a2d-b1ab-7e5a667a4a32";
  const organizationId = "5e8a427c-1d3f-4bbd-9497-944e692ba1a1";
  const calls = [];
  const payload = {
    ...validCustomer,
    account_receivable_id: accountId,
    organization_id: organizationId,
  };

  pool.query = async (query, values = []) => {
    calls.push({ query: query.replace(/\s+/g, " ").trim(), values });
    return { rows: [{ id: "customer-1", ...payload }], rowCount: 1 };
  };

  try {
    await createCustomerRepository(payload);
    await updateCustomerRepository("customer-1", payload, organizationId);

    assert.equal(calls[0].values[16], accountId);
    assert.equal(calls[0].values[17], organizationId);
    assert.match(calls[0].query, /\$15,\$16,\$17,\$18\s*\)/);
    assert.equal(calls[1].values[16], accountId);
    assert.equal(calls[1].values[17], "customer-1");
    assert.equal(calls[1].values[18], organizationId);
    assert.match(calls[1].query, /account_receivable_id=\$17/);
    assert.match(calls[1].query, /WHERE id=\$18 AND organization_id=\$19/);
  } finally {
    pool.query = originalQuery;
  }
});

test("customer account receivable migration is included in fresh deployments", async () => {
  const [migration, freshSchema, startupCheck] = await Promise.all([
    readFile(new URL("../../db/migrate/53_customer_account_receivable.sql", import.meta.url), "utf8"),
    readFile(new URL("../../db/deploy_fresh.sql", import.meta.url), "utf8"),
    readFile(new URL("../src/config/db.ts", import.meta.url), "utf8"),
  ]);

  assert.match(migration, /ADD COLUMN IF NOT EXISTS account_receivable_id UUID/);
  assert.match(migration, /FOREIGN KEY \(account_receivable_id, organization_id\)/);
  assert.match(migration, /REFERENCES finance_accounts\(id, organization_id\)/);
  assert.match(freshSchema, /migrate\/53_customer_account_receivable\.sql/);
  assert.match(startupCheck, /\('customers', 'account_receivable_id'\)/);
});
