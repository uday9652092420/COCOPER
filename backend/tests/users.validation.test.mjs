import test from "node:test";
import assert from "node:assert/strict";
import { normalizeUserMobileNo } from "../src/modules/users/users.validation.ts";

test("user mobile number accepts blank or exactly 10 digits", () => {
  assert.equal(normalizeUserMobileNo(""), null);
  assert.equal(normalizeUserMobileNo("  "), null);
  assert.equal(normalizeUserMobileNo("1234567890"), "1234567890");
});

test("user mobile number rejects letters and lengths other than 10", () => {
  for (const value of ["123456789", "12345678901", "12345abc90", "+123456789"]) {
    assert.throws(
      () => normalizeUserMobileNo(value),
      { message: "Mobile number must be exactly 10 digits" },
      `should reject ${value}`
    );
  }
});
