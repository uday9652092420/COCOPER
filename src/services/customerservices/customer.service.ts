/**
 * @file customer.service.ts
 * @description Customer Master API Service
 */

import { API } from "../../config/api";
import { getOrgHeader } from "../../utils/apiHeaders";

export interface CustomerResponse {
  id: string;

  code: string;

  name: string;

  type:
    | "Premium"
    | "Local"
    | "Red";

  state?: string;

  address?: string;

  mobile?: string;

  whatsapp?: string;

  contact_person?: string;

  contact_person1?: string;

  contact_no1?: string;

  contact_person2?: string;

  contact_no2?: string;

  contact_person3?: string;

  contact_no3?: string;

  credit_limit?: number;

  account_receivable_id?: string | null;

  organization_id?: string | null;

  status:
    | "Active"
    | "Inactive";

  created_at: string;
}

export interface CustomerReceivableAccount {
  id: string;
  code: string;
  name: string;
}

export async function getCustomerReceivableAccounts(): Promise<CustomerReceivableAccount[]> {
  const response = await fetch(`${API}/customers/receivable-accounts`, {
    headers: getOrgHeader(),
  });
  const data = await response.json();

  if (!response.ok) {
    throw data;
  }
  if (!Array.isArray(data.data)) {
    throw new Error("Invalid Account Receivable accounts response");
  }

  return data.data;
}

/**
 * Create Customer
 */
export async function createCustomer(
  payload: {
    code: string;

    name: string;

    type:
      | "Premium"
      | "Local"
      | "Red";

    state?: string;

    address?: string;

    mobile?: string;

    whatsapp?: string;

    contact_person?: string;

    contact_person1?: string;

    contact_no1?: string;

    contact_person2?: string;

    contact_no2?: string;

    contact_person3?: string;

    contact_no3?: string;

    credit_limit?: number;

    account_receivable_id?: string | null;

    status:
      | "Active"
      | "Inactive";
  }
): Promise<CustomerResponse> {
  const response = await fetch(
    `${API}/customers`,
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
        ...getOrgHeader(),
      },

      body: JSON.stringify(payload),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw data;
  }

  return data.data;
}

/**
 * Get Next Customer Code
 */
export async function getNextCustomerCode(): Promise<string> {
  const response = await fetch(
    `${API}/customers/next-code`,
    { headers: getOrgHeader() }
  );

  const data = await response.json();

  if (!response.ok) {
    throw data;
  }

  return data.data;
}

/**
 * Get All Customers
 */
export async function getCustomers(): Promise<CustomerResponse[]> {
  const response = await fetch(
    `${API}/customers`,
    { headers: getOrgHeader() }
  );

  const data = await response.json();

  if (!response.ok) {
    throw data;
  }

  return data.data;
}

/**
 * Get Customer By Id
 */
export async function getCustomer(
  id: string
): Promise<CustomerResponse> {
  const response = await fetch(
    `${API}/customers/${id}`,
    { headers: getOrgHeader() }
  );

  const data = await response.json();

  if (!response.ok) {
    throw data;
  }

  return data.data;
}

/**
 * Update Customer
 */
export async function updateCustomer(
  id: string,

  payload: {
    code: string;

    name: string;

    type:
      | "Premium"
      | "Local"
      | "Red";

    state?: string;

    address?: string;

    mobile?: string;

    whatsapp?: string;

    contact_person?: string;

    contact_person1?: string;

    contact_no1?: string;

    contact_person2?: string;

    contact_no2?: string;

    contact_person3?: string;

    contact_no3?: string;

    credit_limit?: number;

    account_receivable_id?: string | null;

    status:
      | "Active"
      | "Inactive";
  }
): Promise<CustomerResponse> {
  const response = await fetch(
    `${API}/customers/${id}`,
    {
      method: "PUT",

      headers: {
        "Content-Type": "application/json",
        ...getOrgHeader(),
      },

      body: JSON.stringify(payload),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw data;
  }

  return data.data;
}

/**
 * Delete Customer
 */
export async function deleteCustomer(
  id: string
): Promise<{ message: string }> {
  const response = await fetch(
    `${API}/customers/${id}`,
    {
      method: "DELETE",
      headers: getOrgHeader(),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw data;
  }

  return data;
}