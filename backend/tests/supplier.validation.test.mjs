import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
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
