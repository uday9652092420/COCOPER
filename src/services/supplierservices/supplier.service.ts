import { API } from "../../config/api";
import { getOrgHeader } from "../../utils/apiHeaders";


export interface SupplierResponse {
  id: string;

  code: string;

  name: string;

  type:
    | "Local"
    | "National"
    | "International";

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

  opening_balance: number;

  account_id?: string | null;

  organization_id?: string | null;

  status:
    | "Active"
    | "Inactive";

  created_at: string;
}

export interface SupplierPayableAccount {
  id: string;
  code: string;
  name: string;
}

export async function getSupplierPayableAccounts(): Promise<SupplierPayableAccount[]> {
  const response = await fetch(`${API}/suppliers/payable-accounts`, {
    headers: getOrgHeader(),
  });
  const data = await response.json();

  if (!response.ok) {
    throw data;
  }
  if (!Array.isArray(data.data)) {
    throw new Error("Invalid Account Payable accounts response");
  }

  return data.data;
}


/**
 * Create Supplier
 */
export async function createSupplier(
  payload: {
    code: string;
    name: string;

    type:
      | "Local"
      | "National"
      | "International";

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

    opening_balance:number;

    account_id?: string | null;

    status:
      | "Active"
      | "Inactive";
  }
): Promise<SupplierResponse> {


  const response = await fetch(
    `${API}/suppliers`,
    {
      method:"POST",

      headers:{
        "Content-Type":"application/json",
        ...getOrgHeader(),
      },

      body:JSON.stringify(payload),
    }
  );


  const data = await response.json();


  if(!response.ok){
    throw data;
  }


  return data.data;
}



/**
 * Get Next Supplier Code
 *
 * Example:
 * SUP-001
 * SUP-002
 */
export async function getNextSupplierCode()
:Promise<string>{


  const response = await fetch(
    `${API}/suppliers/next-code`,
    { headers: getOrgHeader() }
  );


  const data = await response.json();


  if(!response.ok){
    throw data;
  }


  return data.data;
}



/**
 * Get All Suppliers
 */
export async function getSuppliers(organizationId?: string)
:Promise<SupplierResponse[]>{

  const query = organizationId
    ? `?organizationId=${encodeURIComponent(organizationId)}`
    : ''
  const response = await fetch(
    `${API}/suppliers${query}`,
    {
      headers: {
        ...getOrgHeader(),
        ...(organizationId ? { 'x-organization-id': organizationId } : {}),
      },
    }
  );


  const data = await response.json();


  if(!response.ok){
    throw data;
  }


  return data.data;
}



/**
 * Get Supplier By Id
 */
export async function getSupplier(
 id:string
):Promise<SupplierResponse>{


 const response = await fetch(
  `${API}/suppliers/${id}`,
  { headers: getOrgHeader() }
 );


 const data = await response.json();


 if(!response.ok){
   throw data;
 }


 return data.data;

}



/**
 * Update Supplier
 */
export async function updateSupplier(
 id:string,

 payload:{
    code:string;

    name:string;

    type:
    | "Local"
    | "National"
    | "International";

    state?:string;

    address?:string;

    mobile?:string;

    whatsapp?:string;

    contact_person?:string;

    contact_person1?:string;

    contact_no1?:string;

    contact_person2?:string;

    contact_no2?:string;
    contact_person3?: string;

    contact_no3?: string;
    opening_balance:number;

    account_id?: string | null;

    status:
    | "Active"
    | "Inactive";
 }

):Promise<SupplierResponse>{


 const response = await fetch(
    `${API}/suppliers/${id}`,
    {
      method:"PUT",

      headers:{
        "Content-Type":"application/json",
        ...getOrgHeader(),
      },

      body:JSON.stringify(payload),
    }
 );


 const data = await response.json();


 if(!response.ok){
    throw data;
 }


 return data.data;

}



/**
 * Delete Supplier
 */
export async function deleteSupplier(
 id:string
):Promise<{message:string}>{


 const response = await fetch(
    `${API}/suppliers/${id}`,
    {
      method:"DELETE",
      headers: getOrgHeader(),
    }
 );


 const data = await response.json();


 if(!response.ok){
    throw data;
 }


 return data;

}