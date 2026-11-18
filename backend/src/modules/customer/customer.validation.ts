/**
 * @file customer.validation.ts
 * @description Validation for Customer Master module.
 */

import { z } from "zod";

const phoneNumberSchema = z
  .string()
  .trim()
  .regex(/^\d{10}$/, "Phone number must contain exactly 10 digits")
  .optional()
  .or(z.literal(""));

/**
 * Customer validation schema
 */
export const customerSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(1, "Customer code is required")
      .max(30, "Customer code is too long"),

    name: z
      .string()
      .trim()
      .min(1, "Customer name is required")
      .max(150, "Customer name is too long"),

    type: z.enum([
      "Premium",
      "Local",
      "Red",
    ]),

    state: z
      .string()
      .trim()
      .optional()
      .or(z.literal("")),

    address: z
      .string()
      .trim()
      .optional()
      .or(z.literal("")),

    mobile: phoneNumberSchema,

    whatsapp: phoneNumberSchema,

    contact_person: z
      .string()
      .trim()
      .optional()
      .or(z.literal("")),

    contact_person1: z
      .string()
      .trim()
      .optional()
      .or(z.literal("")),

    contact_no1: phoneNumberSchema,

    contact_person2: z
      .string()
      .trim()
      .optional()
      .or(z.literal("")),

    contact_no2: phoneNumberSchema,

    contact_person3: z
      .string()
      .trim()
      .optional()
      .or(z.literal("")),

    contact_no3: phoneNumberSchema,

    credit_limit: z
      .coerce
      .number()
      .min(0, "Credit Limit cannot be negative")
      .default(0),

    account_receivable_id: z
      .string()
      .uuid()
      .nullable()
      .optional(),

    status: z.enum([
      "Active",
      "Inactive",
    ]),

    organization_id: z
      .string()
      .nullable()
      .optional(),
  })

  /**
   * Business Rule:
   * Red Customers are Cash Only.
   * Force Credit Limit = 0
   */
  .transform((data) => ({
    ...data,
    credit_limit:
      data.type === "Red"
        ? 0
        : data.credit_limit,
  }));

export type CustomerValidation =
  z.infer<typeof customerSchema>;