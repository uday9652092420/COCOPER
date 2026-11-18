/**
 * @file supplier.validation.ts
 * @description Validation rules for Supplier Master module.
 */

import { SupplierCreateDTO } from "./supplier.types.js";


/**
 * Validate Supplier Payload
 */
export function validateSupplierPayload(
  payload: Partial<SupplierCreateDTO>
) {

  const errors: Record<string,string> = {};


  /**
   * Supplier Code
   */
  if(!payload.code?.trim()){

    errors.code =
      "Supplier code is required";

  }


  /**
   * Supplier Name
   */
  if(!payload.name?.trim()){

    errors.name =
      "Supplier name is required";

  }


  /**
   * Supplier Type
   */
  if(
    payload.type &&
    ![
      "Local",
      "National",
      "International"
    ].includes(payload.type)
  ){

    errors.type =
      "Invalid supplier type";

  }



  for (const [field, label] of [
    ["mobile", "Mobile"],
    ["whatsapp", "Whatsapp"],
    ["contact_no1", "Contact number"],
    ["contact_no2", "Contact number"],
    ["contact_no3", "Contact number"],
  ] as const) {
    const value = payload[field];
    if (value && !/^\d{10}$/.test(value)) {
      errors[field] = `${label} must be exactly 10 digits`;
    }
  }



  /**
   * Opening Balance
   */
  if(
    payload.opening_balance !== undefined &&
    Number(payload.opening_balance) < 0
  ){

    errors.opening_balance =
      "Opening balance cannot be negative";

  }

  if (
    payload.account_id &&
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(payload.account_id)
  ) {
    errors.account_id = "Invalid Account Payable account";
  }



  /**
   * Status
   */
  if(
    payload.status &&
    ![
      "Active",
      "Inactive"
    ].includes(payload.status)
  ){

    errors.status =
      "Invalid supplier status";

  }



  return Object.keys(errors).length
    ? errors
    : null;

}