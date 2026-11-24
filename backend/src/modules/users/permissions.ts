/**
 * @file permissions.ts
 * @description Fixed list of modules and actions for per-user permissions.
 */

export interface PermissionModule {
  code: string;
  name: string;
}

export interface PermissionAction {
  code: string;
  name: string;
  moduleCodes?: string[];
}

export interface PermissionCapability {
  code: string;
  name: string;
}

export const PERMISSION_MODULES: PermissionModule[] = [
  { code: 'dashboard', name: 'Dashboard' },
  { code: 'organization', name: 'Organization Master' },
  { code: 'item', name: 'Item Master' },
  { code: 'gunnybag', name: 'Gunny Bag Master' },
  { code: 'supplier', name: 'Supplier Master' },
  { code: 'customer', name: 'Customer Master' },
  { code: 'labour', name: 'Labour Master' },
  { code: 'bagpurchase', name: 'Bag Purchase Master' },
  { code: 'roles', name: 'Roles Master' },
  { code: 'users', name: 'User Master' },
  { code: 'user-permission', name: 'User Permission' },
  { code: 'branches', name: 'User Branches' },
  { code: 'branch-master', name: 'Branch Master' },
  { code: 'uom', name: 'Units of Measurements' },
  { code: 'purchase-order', name: 'Purchase Order' },
  { code: 'purchase-invoice', name: 'Purchase Invoice' },
  { code: 'sales-order', name: 'Sales Order' },
  { code: 'sales', name: 'Sales' },
  { code: 'loading-dispatch', name: 'Loading & Dispatch' },
  { code: 'customer-receipt', name: 'Customer Receipt' },
  { code: 'supplier-payment', name: 'Supplier Payment' },
  { code: 'accounts-payable-payments', name: 'Accounts Payable Payments' },
  { code: 'finance-transactions', name: 'Finance Transactions' },
  { code: 'finance-reports', name: 'Finance Reports' },
  { code: 'finance-settings', name: 'Finance Settings' },
  { code: 'accounts-mapping', name: 'Accounts Mapping' },
  { code: 'bank-cash-accounts', name: 'Bank & Cash Accounts' },
  { code: 'vat-categories', name: 'VAT Categories' },
  { code: 'labour-attendance', name: 'Labour Payment' },
  { code: 'cash-bank-expense', name: 'Cash & Bank Expenses' },
  { code: 'purchase-register', name: 'Purchase Register' },
  { code: 'sales-register', name: 'Sales Register' },
  { code: 'supplier-statement', name: 'Supplier Statement' },
  { code: 'customer-statement', name: 'Customer Statement' },
  { code: 'labour-attendance-report', name: 'Labour Attendance' },
  { code: 'pending-dispatch', name: 'Pending Dispatch' },
  { code: 'profit-loss', name: 'Profit & Loss Statement' },
  { code: 'outstanding', name: 'Outstanding' },
  { code: 'resources', name: 'Resources' },
];

export const PERMISSION_ACTIONS: PermissionAction[] = [
  { code: 'read', name: 'Read' },
  { code: 'create', name: 'Create' },
  { code: 'edit', name: 'Edit' },
  { code: 'delete', name: 'Delete' },
  { code: 'approve', name: 'Approve' },
  { code: 'post', name: 'Post', moduleCodes: ['finance-transactions'] },
  { code: 'print', name: 'Print' },
];

/** Capabilities that are independent of web module permissions. */
export const PERMISSION_CAPABILITIES: PermissionCapability[] = [
  { code: 'mobile-app.login', name: 'Mobile App Login' },
  { code: 'mobile-app.labour-attendance', name: 'Mobile App Labour Attendance' },
];

export function buildPermissionCode(moduleCode: string, actionCode: string): string {
  return `${moduleCode}.${actionCode}`;
}

/**
 * All possible permission codes (every module x every action).
 * Used to grant full permissions to newly created users by default.
 */
export function getAllPermissionCodes(): string[] {
  const codes: string[] = [];

  for (const module of PERMISSION_MODULES) {
    for (const action of PERMISSION_ACTIONS) {
      if (action.moduleCodes && !action.moduleCodes.includes(module.code)) continue;
      codes.push(buildPermissionCode(module.code, action.code));
    }
  }

  return codes;
}
