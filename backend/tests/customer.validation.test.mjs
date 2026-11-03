import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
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
