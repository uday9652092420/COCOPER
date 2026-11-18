/**
 * @file customer.service.ts
 * @description Service layer for Customer Master module.
 */

import {
  customerSchema,
} from "./customer.validation.js";

import {
  listCustomersRepository,
  getCustomerRepository,
  getCustomerByCodeRepository,
  createCustomerRepository,
  updateCustomerRepository,
  deleteCustomerRepository,
  getNextCustomerCodeRepository,
  listCustomerReceivableAccountsRepository,
} from "./customer.repository.js";

import type {
  Customer,
  CreateCustomerInput,
  UpdateCustomerInput,
} from "./customer.types.js";

/**
 * Get Next Customer Code
 */
export async function getNextCustomerCodeService(organizationId?: string | null): Promise<string> {
  return getNextCustomerCodeRepository(organizationId ?? null);
}

export async function listCustomerReceivableAccountsService(organizationId: string) {
  return listCustomerReceivableAccountsRepository(organizationId);
}

/**
 * List Customers
 */
export async function listCustomersService(organizationId?: string | null): Promise<Customer[]> {
  return listCustomersRepository(organizationId ?? null);
}

/**
 * Get Customer By Id
 */
export async function getCustomerService(
  id: string,
  organizationId?: string | null
): Promise<Customer> {

  const customer = await getCustomerRepository(id, organizationId ?? null);

  if (!customer) {
    throw {
      status: 404,
      message: "Customer not found",
    };
  }

  return customer;
}

/**
 * Create Customer
 */
export async function createCustomerService(
  payload: CreateCustomerInput
): Promise<Customer> {

  const validated =
    customerSchema.parse(payload);

  /**
   * Business Rule
   * Red customers cannot have credit
   */
  if (validated.type === "Red") {
    validated.credit_limit = 0;
  }

  if (validated.account_receivable_id && !validated.organization_id) {
    throw {
      status: 400,
      message: "Organization ID is required to assign an Account Receivable account",
    };
  }

  /**
   * Duplicate Code Check
   */
  const existing =
    await getCustomerByCodeRepository(
      validated.code,
      validated.organization_id ?? null
    );

  if (existing) {
    throw {
      status: 409,
      message: "Customer code already exists",
    };
  }

  return createCustomerRepository(validated);
}

/**
 * Update Customer
 */
export async function updateCustomerService(
  id: string,
  payload: UpdateCustomerInput,
  organizationId?: string | null
): Promise<Customer> {

  const existing =
    await getCustomerRepository(id, organizationId ?? null);

  if (!existing) {
    throw {
      status: 404,
      message: "Customer not found",
    };
  }

  const validated =
    customerSchema.parse(payload);

  /**
   * Business Rule
   */
  if (validated.type === "Red") {
    validated.credit_limit = 0;
  }

  if (validated.account_receivable_id === undefined) {
    validated.account_receivable_id = existing.account_receivable_id ?? null;
  }
  if (validated.account_receivable_id && !(organizationId ?? existing.organization_id)) {
    throw {
      status: 400,
      message: "Organization ID is required to assign an Account Receivable account",
    };
  }

  /**
   * Prevent Duplicate Codes
   */
  const duplicate =
    await getCustomerByCodeRepository(
      validated.code,
      organizationId ?? null
    );

  if (
    duplicate &&
    duplicate.id !== id
  ) {
    throw {
      status: 409,
      message: "Customer code already exists",
    };
  }

  return updateCustomerRepository(
    id,
    validated,
    organizationId
  );
}

/**
 * Delete Customer
 */
export async function deleteCustomerService(
  id: string,
  organizationId?: string | null
): Promise<{ message: string }> {

  const existing =
    await getCustomerRepository(id, organizationId ?? null);

  if (!existing) {
    throw {
      status: 404,
      message: "Customer not found",
    };
  }

  await deleteCustomerRepository(id, organizationId ?? null);

  return {
    message: "Customer deleted successfully",
  };
}