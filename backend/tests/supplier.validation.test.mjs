import test from "node:test";
import assert from "node:assert/strict";
import { validateSupplierPayload } from "../src/modules/suppliers/supplier.validation.ts";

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
