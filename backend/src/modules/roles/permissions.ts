/**
 * @file permissions.ts
 * @description Fixed list of permission codes available in the application.
 */

export interface PermissionDef {
  module: string;
  code: string;
  name: string;
}

const financePermissionModules = [
  { module: 'Finance Transactions', code: 'finance-transactions' },
  { module: 'Finance Reports', code: 'finance-reports' },
  { module: 'Finance Settings', code: 'finance-settings' },
  { module: 'Accounts Mapping', code: 'accounts-mapping' },
  { module: 'Bank & Cash Accounts', code: 'bank-cash-accounts' },
  { module: 'VAT Categories', code: 'vat-categories' },
  { module: 'Accounts Payable Payments', code: 'accounts-payable-payments' },
];

const financePermissionActions = [
  { code: 'read', name: 'Read' },
  { code: 'create', name: 'Create' },
  { code: 'edit', name: 'Edit' },
  { code: 'delete', name: 'Delete' },
  { code: 'approve', name: 'Approve' },
  { code: 'post', name: 'Post' },
  { code: 'print', name: 'Print' },
];

const financePermissions: PermissionDef[] = financePermissionModules.flatMap((module) =>
  financePermissionActions
    .filter((action) => action.code !== 'post' || module.code === 'finance-transactions')
    .map((action) => ({
      module: module.module,
      code: `${module.code}.${action.code}`,
      name: action.name,
    })),
);

export const AVAILABLE_PERMISSIONS: PermissionDef[] = [
  { module: 'Dashboard', code: 'dashboard.view', name: 'View Dashboard' },
  { module: 'Organization', code: 'organization.view', name: 'View Organization' },
  { module: 'Organization', code: 'organization.edit', name: 'Edit Organization' },

  { module: 'Masters', code: 'masters.item', name: 'Item Master' },
  { module: 'Masters', code: 'masters.gunnybag', name: 'Gunny Bag Master' },
  { module: 'Masters', code: 'masters.supplier', name: 'Supplier Master' },
  { module: 'Masters', code: 'masters.customer', name: 'Customer Master' },
  { module: 'Masters', code: 'masters.labour', name: 'Labour Master' },
  { module: 'Masters', code: 'masters.bagpurchase', name: 'Bag Purchase Master' },
  { module: 'Masters', code: 'masters.roles', name: 'Roles Master' },
  { module: 'Masters', code: 'masters.users', name: 'User Master' },
  { module: 'Masters', code: 'masters.branches', name: 'Branches Master' },

  { module: 'Transactions', code: 'transactions.purchase-order', name: 'Purchase Order' },
  { module: 'Transactions', code: 'transactions.purchase-invoice', name: 'Purchase Invoice' },
  { module: 'Transactions', code: 'transactions.sales', name: 'Sales' },
  { module: 'Transactions', code: 'transactions.loading-dispatch', name: 'Loading & Dispatch' },
  { module: 'Transactions', code: 'transactions.customer-receipt', name: 'Customer Receipt' },
  { module: 'Transactions', code: 'transactions.supplier-payment', name: 'Supplier Payment' },
  { module: 'Transactions', code: 'transactions.accounts-payable-payments', name: 'Accounts Payable Payments' },
  { module: 'Transactions', code: 'transactions.labour-attendance', name: 'Labour Payment' },
  { module: 'Transactions', code: 'transactions.cash-bank-expense', name: 'Cash & Bank Expenses' },

  { module: 'Reports', code: 'reports.view', name: 'View Reports' },
  ...financePermissions,
];

export const ALL_PERMISSION_CODES: string[] = AVAILABLE_PERMISSIONS.map((p) => p.code);
