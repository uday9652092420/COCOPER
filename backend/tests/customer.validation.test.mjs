import test from "node:test";
import assert from "node:assert/strict";
import { customerSchema } from "../src/modules/customer/customer.validation.ts";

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
