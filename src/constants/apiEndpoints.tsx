/**
 * File: src/constants/apiEndpoints.ts
 * Purpose: Single source of truth for all API endpoint paths
 * 
 * Benefits:
 * - Centralized URL management (change once, updates everywhere)
 * - Easy refactoring (rename endpoint in one place)
 * - Type-safe endpoint definitions
 * - Clear API surface documentation
 * - IDE autocomplete on endpoints
 * 
 * Usage:
 * import { SALES_ENDPOINTS, AR_ENDPOINTS } from '@/constants/apiEndpoints'
 * const url = SALES_ENDPOINTS.INVOICES.LIST
 * const url = SALES_ENDPOINTS.INVOICES.GET('invoice-id')
 */

/**
 * AUTH MODULE - Authentication and User Management
 */
export const AUTH_ENDPOINTS = {
  LOGIN: '/api/auth/login',
  SESSION: '/api/auth/session',
  LOGOUT: '/api/auth/logout',
  REFRESH_TOKEN: '/api/auth/refresh-token',
  CHANGE_PASSWORD: '/api/auth/change-password',
}

/**
 * ADMIN MODULE - Users, Roles, Settings, Audit Logs
 */
export const ADMIN_ENDPOINTS = {
  USERS: {
    LIST: '/api/users',
    GET: (id: string) => `/api/users/${encodeURIComponent(id)}`,
    UPDATE_PROFILE: (id: string) => `/api/users/${encodeURIComponent(id)}/profile`,
    CREATE: '/api/users',
    UPDATE: (id: string) => `/api/users/${encodeURIComponent(id)}`,
    DELETE: (id: string) => `/api/users/${encodeURIComponent(id)}`,
    BULK: '/api/users/bulk',
  },
  ROLES: {
    LIST: '/api/roles',
    GET: (id: string) => `/api/roles/${encodeURIComponent(id)}`,
    CREATE: '/api/roles',
    UPDATE: (id: string) => `/api/roles/${encodeURIComponent(id)}`,
    DELETE: (id: string) => `/api/roles/${encodeURIComponent(id)}`,
    BULK: '/api/roles/bulk',
  },
  AUDIT_LOGS: {
    LIST: '/api/admin/audit-logs',
  },
  ROLE_PERMISSIONS: {
    LIST: '/api/role-permissions',
    GET: (roleId: string) => `/api/role-permissions/${encodeURIComponent(roleId)}`,
    GET_BY_ORG: (roleId: string, orgId: string) => `/api/role-permissions/${encodeURIComponent(roleId)}/${encodeURIComponent(orgId)}`,
    SAVE: '/api/role-permissions/save',
  },
  USER_PERMISSIONS: {
    LIST: '/api/user-permissions',
    GET: (userId: string) => `/api/user-permissions/${encodeURIComponent(userId)}`,
    SAVE: '/api/user-permissions/save',
    FETCH: '/api/user-permissions',
    DELETE: (userId: string) => `/api/user-permissions/${encodeURIComponent(userId)}`,
  },
}

/**
 * MASTERS MODULE - Organization Structure (Organizations, Business Units, Branches, Suppliers, etc.)
 */
export const MASTERS_ENDPOINTS = {
  ORGANIZATIONS: {
    LIST: '/api/masters/organizations',
    CREATE: '/api/masters/organizations',
    GET: (id: string) => `/api/masters/organizations/${encodeURIComponent(id)}`,
    UPDATE: (id: string) => `/api/masters/organizations/${encodeURIComponent(id)}`,
    DELETE: (id: string) => `/api/masters/organizations/${encodeURIComponent(id)}`,
    INITIALIZE_RESOURCES: (id: string) => `/api/masters/organizations/${encodeURIComponent(id)}/initialize-resources`,
  },
  BUSINESS_UNITS: {
    LIST: '/api/masters/business-units',
    CREATE: '/api/masters/business-units',
    GET: (id: string) => `/api/masters/business-units/${id}`,
    UPDATE: (id: string) => `/api/masters/business-units/${id}`,
    DELETE: (id: string) => `/api/masters/business-units/${id}`,
    UPLOAD_CREATE: '/api/masters/business-units/upload/create',
    UPLOAD_UPDATE: (id: string) => `/api/masters/business-units/upload/${encodeURIComponent(id)}`,
    BY_ORG: (orgId: string) => `/api/masters/business-units/org/${encodeURIComponent(orgId)}`,
  },
  BRANCHES: {
    LIST: '/api/masters/branches',
    CREATE: '/api/masters/branches',
    GET: (id: string) => `/api/masters/branches/${id}`,
    UPDATE: (id: string) => `/api/masters/branches/${id}`,
    DELETE: (id: string) => `/api/masters/branches/${id}`,
    LIMITS: '/api/masters/branches/limits',
  },
  SUPPLIERS: {
    LIST: '/api/masters/suppliers',
    CREATE: '/api/masters/suppliers',
    GET: (id: string) => `/api/masters/suppliers/${id}`,
    UPDATE: (id: string) => `/api/masters/suppliers/${id}`,
    DELETE: (id: string) => `/api/masters/suppliers/${id}`,
    ACTIVE: '/api/masters/suppliers?isActive=true',
  },
  CURRENCIES: {
    LIST: '/api/masters/currencies',
    CREATE: '/api/masters/currencies',
    GET: (id: string) => `/api/masters/currencies/${id}`,
    UPDATE: (id: string) => `/api/masters/currencies/${id}`,
    DELETE: (id: string) => `/api/masters/currencies/${id}`,
  },
  PAYMENT_TERMS: {
    LIST: '/api/masters/payment-terms',
    CREATE: '/api/masters/payment-terms',
    GET: (id: string) => `/api/masters/payment-terms/${id}`,
    UPDATE: (id: string) => `/api/masters/payment-terms/${id}`,
    DELETE: (id: string) => `/api/masters/payment-terms/${id}`,
  },
  COUNTRIES: {
    LIST: '/api/masters/countries',
    CREATE: '/api/masters/countries',
    GET: (id: string) => `/api/masters/countries/${id}`,
    UPDATE: (id: string) => `/api/masters/countries/${id}`,
    DELETE: (id: string) => `/api/masters/countries/${id}`,
    GET_CITIES: (countryId: string) => `/api/masters/countries/${countryId}/cities`,
  },
  CITIES: {
    CREATE: (countryId: string) => `/api/masters/countries/${countryId}/cities`,
    GET_BY_COUNTRY: (countryId: string) => `/api/masters/countries/${countryId}/cities`,
  },
  LANGUAGES: {
    LIST: '/api/masters/languages',
  },
  ENUMS: {
    BY_TYPE: (type: number) => `/api/masters/enums/${type}`,
  },
  PAYMENT_METHODS: {
    LIST: '/api/masters/payment-methods',
    CREATE: '/api/masters/payment-methods',
    GET: (id: string) => `/api/masters/payment-methods/${id}`,
    UPDATE: (id: string) => `/api/masters/payment-methods/${id}`,
    DELETE: (id: string) => `/api/masters/payment-methods/${id}`,
    BY_BUSINESS_UNIT: (businessUnitId: string) => `/api/masters/payment-methods?businessUnitId=${encodeURIComponent(businessUnitId)}`,
  },
  TIMEZONES: {
    LIST: '/api/masters/timezones',
  },
}

/**
 * FINANCE MODULE - Chart of Accounts, Journals, Fiscal Years, Bank Accounts, Accounts Mapping
 */
export const FINANCE_ENDPOINTS = {
  ACCOUNTS: {
    LIST: '/api/finance/accounts',
    CREATE: '/api/finance/accounts',
    GET: (id: string) => `/api/finance/accounts/${encodeURIComponent(id)}`,
    UPDATE: (id: string) => `/api/finance/accounts/${encodeURIComponent(id)}`,
    DELETE: (id: string) => `/api/finance/accounts/${encodeURIComponent(id)}`,
  },
  JOURNALS: {
    LIST: '/api/finance/journals',
    CREATE: '/api/finance/journals',
    GET: (id: string) => `/api/finance/journals/${id}`,
    UPDATE: (id: string) => `/api/finance/journals/${id}`,
    POST: (id: string) => `/api/finance/journals/${id}/post`,
  },
  YEAR_CLOSE: '/api/finance/year-close',
  FISCAL_YEARS: {
    LIST: '/api/finance/fiscal-years',
    CREATE: '/api/finance/fiscal-years',
    GET: (id: string) => `/api/finance/fiscal-years/${id}`,
    UPDATE: (id: string) => `/api/finance/fiscal-years/${id}`,
    DELETE: (id: string) => `/api/finance/fiscal-years/${id}`,
    PERIODS_CREATE: (id: string) => `/api/finance/fiscal-years/${id}/periods`,
    PERIODS_UPDATE: (fyId: string, periodId: string) => `/api/finance/fiscal-years/${fyId}/periods/${periodId}`,
    PERIODS_DELETE: (fyId: string, periodId: string) => `/api/finance/fiscal-years/${fyId}/periods/${periodId}`,
  },
  SETTINGS: {
    GET: '/api/settings/finance',
    SAVE: '/api/settings/finance',
  },
  CHECK_DATE_OVERLAP: '/api/finance/check-date-overlap',
  BANK_ACCOUNTS: {
    LIST: '/api/finance/bank-accounts',
    CREATE: '/api/finance/bank-accounts',
    GET: (id: string) => `/api/finance/bank-accounts/${id}`,
    UPDATE: (id: string) => `/api/finance/bank-accounts/${id}`,
    DELETE: (id: string) => `/api/finance/bank-accounts/${id}`,
  },
  SUPPLIER_LEDGER: {
    LIST: '/api/finance/supplier-ledger',
  },
  CUSTOMER_LEDGER: {
    LIST: '/api/finance/customer-ledger',
  },
  ACCOUNTS_MAPPING: {
    LIST: '/api/finance/accounts-mapping',
    CREATE: '/api/finance/accounts-mapping',
    GET: (id: string) => `/api/finance/accounts-mapping/${id}`,
    UPDATE: (id: string) => `/api/finance/accounts-mapping/${id}`,
    DELETE: (id: string) => `/api/finance/accounts-mapping/${id}`,
    BY_BUSINESS_UNIT: (businessUnitId: string) => `/api/finance/accounts-mapping?businessUnitId=${encodeURIComponent(businessUnitId)}`,
    GRID: (businessUnitId: string) => `/api/finance/accounts-mapping/grid/${encodeURIComponent(businessUnitId)}`,
    SAVE: '/api/finance/accounts-mapping/save',
    UPDATE_BY_CODE: (businessUnitId: string, accountCode: string) => `/api/finance/accounts-mapping/${encodeURIComponent(businessUnitId)}/${encodeURIComponent(accountCode)}`,
    CHART_OF_ACCOUNTS: (businessUnitId: string) => `/api/finance/chart-of-accounts/${encodeURIComponent(businessUnitId)}`,
    CASH_ON_HAND: (businessUnitId: string) => `/api/finance/cash-on-hand-accounts?businessUnitId=${encodeURIComponent(businessUnitId)}`,
  },
  COST_CENTERS: {
    LIST: '/api/finance/cost-centers',
    CREATE: '/api/finance/cost-centers',
    GET: (id: string) => `/api/finance/cost-centers/${id}`,
    UPDATE: (id: string) => `/api/finance/cost-centers/${id}`,
    DELETE: (id: string) => `/api/finance/cost-centers/${id}`,
    BUSINESS_UNITS: '/api/finance/business-units',
  },
  BANK_RECONCILIATION: {
    LIST: '/api/finance/bank-reconciliation',
    CREATE: '/api/finance/bank-reconciliation',
    GET: (id: string) => `/api/finance/bank-reconciliation/${id}`,
    UPDATE: (id: string) => `/api/finance/bank-reconciliation/${id}`,
    DELETE: (id: string) => `/api/finance/bank-reconciliation/${id}`,
    STATEMENTS: '/api/finance/bank-reconciliation/statements',
    BANK_STATEMENT: (id: string) => `/api/finance/bank-reconciliation/statements/${id}`,
  },
  BUDGETS: {
    LIST: '/api/finance/budgets',
    CREATE: '/api/finance/budgets',
    GET: (id: string) => `/api/finance/budgets/${encodeURIComponent(id)}`,
    UPDATE: (id: string) => `/api/finance/budgets/${encodeURIComponent(id)}`,
    DELETE: (id: string) => `/api/finance/budgets/${encodeURIComponent(id)}`,
    UPSERT: '/api/finance/budgets/upsert',
    BY_SCOPE: (businessUnitId: string, financialYearId: string) =>
      `/api/finance/budgets/by-scope?businessUnitId=${encodeURIComponent(businessUnitId)}&financialYearId=${encodeURIComponent(financialYearId)}`,
    PREVIOUS_BUDGET: (businessUnitId: string, financialYearId: string, accountId: string) =>
      `/api/finance/budgets/previous-budget?businessUnitId=${encodeURIComponent(businessUnitId)}&financialYearId=${encodeURIComponent(financialYearId)}&accountId=${encodeURIComponent(accountId)}`,
    CHECK_ENTRY_LIMITS: '/api/finance/budgets/check-entry-limits',
    VS_ACTUAL: (orgId: string, businessUnitId: string, financialYearId: string, dateTo?: string) => {
      const params = new URLSearchParams()
      params.set('orgId', orgId)
      params.set('businessUnitId', businessUnitId)
      params.set('financialYearId', financialYearId)
      if (dateTo) params.set('dateTo', dateTo)
      return `/api/finance/budget-vs-actual?${params.toString()}`
    },
    LIST_FILTERED: (orgId?: string, businessUnitId?: string) => {
      const params = new URLSearchParams()
      if (orgId) params.set('orgId', orgId)
      if (businessUnitId) params.set('businessUnitId', businessUnitId)
      const qs = params.toString()
      return qs ? `/api/finance/budgets?${qs}` : '/api/finance/budgets'
    },
  },
  PETTY_CASH: {
    LIST: '/api/finance/petty-cash',
    CREATE: '/api/finance/petty-cash',
    GET: (id: string) => `/api/finance/petty-cash/${encodeURIComponent(id)}`,
    UPDATE: (id: string) => `/api/finance/petty-cash/${encodeURIComponent(id)}`,
    DELETE: (id: string) => `/api/finance/petty-cash/${encodeURIComponent(id)}`,
    POST: (id: string) => `/api/finance/petty-cash/${encodeURIComponent(id)}/post`,
    SUBMIT: (id: string) => `/api/finance/petty-cash/${encodeURIComponent(id)}/submit`,
    APPROVE: (id: string) => `/api/finance/petty-cash/${encodeURIComponent(id)}/approve`,
    REJECT: (id: string) => `/api/finance/petty-cash/${encodeURIComponent(id)}/reject`,
    NEXT_VOUCHER: (businessUnitId: string) => `/api/finance/petty-cash/next-voucher?businessUnitId=${encodeURIComponent(businessUnitId)}`,
    NEXT_REFERENCE: '/api/finance/petty-cash/next-reference',
  },
  CHART_OF_ACCOUNTS: {
    LIST: (businessUnitId?: string) => businessUnitId
      ? `/api/finance/chart-of-accounts?businessUnitId=${encodeURIComponent(businessUnitId)}`
      : '/api/finance/chart-of-accounts',
    CREATE: '/api/finance/coa/accounts/',
    GET: (id: string, businessUnitId?: string) => businessUnitId
      ? `/api/finance/chart-of-accounts/${encodeURIComponent(businessUnitId)}/accounts/${encodeURIComponent(id)}`
      : `/api/finance/chart-of-accounts/${encodeURIComponent(id)}`,
    UPDATE: (id: string, businessUnitId?: string) => businessUnitId
      ? `/api/finance/chart-of-accounts/${encodeURIComponent(businessUnitId)}/accounts/${encodeURIComponent(id)}`
      : `/api/finance/chart-of-accounts/${encodeURIComponent(id)}`,
    DELETE: (id: string, businessUnitId?: string) => businessUnitId
      ? `/api/finance/chart-of-accounts/${encodeURIComponent(businessUnitId)}/accounts/${encodeURIComponent(id)}`
      : `/api/finance/chart-of-accounts/${encodeURIComponent(id)}`,
    TREE: '/api/finance/chart-of-accounts/tree',
    NEXT_CODE: '/api/finance/chart-of-accounts/next-code',
    PARENT_ACCOUNTS: '/api/finance/coa/parent-accounts',
    INCOME_ACCOUNTS: '/api/finance/income-accounts?businessUnitId=${encodeURIComponent(businessUnitId)}',
    EXPENSE_ACCOUNTS: '/api/finance/expense-accounts?businessUnitId=${encodeURIComponent(businessUnitId)}',
  },
  COA_ACCOUNTS:{
    GET: (id: string) => `/api/finance/coa/accounts/${encodeURIComponent(id)}`,
    PARENT_ACCOUNTS: '/api/finance/coa/parent-accounts',
    LAST_ACCOUNT: '/api/finance/coa/last-account',
    CREATE: '/api/finance/coa/accounts/',
    UPDATE: (id: string) => `/api/finance/coa/accounts/${encodeURIComponent(id)}`,
    DELETE: (id: string) => `/api/finance/coa/accounts/${encodeURIComponent(id)}`,
  },
  CASH_BANK_ACCOUNTS: {
    LIST: '/api/finance/cash-bank-accounts',
  },
  AP_ACCOUNTS: {
    LIST: '/api/finance/ap-accounts',
  },
  CURRENCIES: {
    LIST: '/api/finance/currencies',
    CREATE: '/api/finance/currencies',
    GET: (id: string) => `/api/finance/currencies/${encodeURIComponent(id)}`,
    UPDATE: (code: string) => `/api/finance/currencies/${encodeURIComponent(code)}`,
    DELETE: (id: string) => `/api/finance/currencies/${encodeURIComponent(id)}`,
    NEXT_CODE: '/api/finance/currencies/next-code',
  },
  DEPARTMENTS: {
    LIST: '/api/finance/departments',
    CREATE: '/api/finance/departments',
    GET: (id: string) => `/api/finance/departments/${encodeURIComponent(id)}`,
    UPDATE: (id: string) => `/api/finance/departments/${encodeURIComponent(id)}`,
    DELETE: (id: string) => `/api/finance/departments/${encodeURIComponent(id)}`,
    NEXT_CODE: '/api/finance/departments/next-code',
  },
  VAT_CATEGORIES: {
    LIST: '/api/finance/vat-categories',
    CREATE: '/api/finance/vat-categories',
    GET: (id: string) => `/api/finance/vat-categories/${encodeURIComponent(id)}`,
    UPDATE: (id: string) => `/api/finance/vat-categories/${encodeURIComponent(id)}`,
    DELETE: (id: string) => `/api/finance/vat-categories/${encodeURIComponent(id)}`,
    NEXT_CODE: '/api/finance/vat-categories/next-code',
  },
  GL_ACCOUNTS: {
    LIST: '/api/finance/accounts',
    LEAF_ACCOUNTS: '/api/finance/leaf-accounts',
    CASH_AND_BANK_ACCOUNTS: '/api/finance/cash-and-bank-accounts',
  },
  JOURNAL_ENTRIES: {
    LIST: '/api/finance/journal-entries',
    GET: (id: string) => `/api/finance/journal-entries/${encodeURIComponent(id)}`,
    CREATE: '/api/finance/journal-entries',
    UPDATE: (id: string) => `/api/finance/journal-entries/${encodeURIComponent(id)}`,
    DELETE: (id: string) => `/api/finance/journal-entries/${encodeURIComponent(id)}`,
    POST: (id: string) => `/api/finance/journal-entries/${encodeURIComponent(id)}/post`,
    LATEST: '/api/finance/journal-entries/latest',
    BY_REFERENCE: (reference: string) => `/api/finance/journal-entries/by-reference/${encodeURIComponent(reference)}`,
    NEXT_REFERENCE: '/api/finance/journal-entries/next-reference',
    PREVIEW: '/api/finance/journal-entries/preview',
    PREVIEW_SALES_RETURNS: '/api/finance/journal-entries/preview-sales-returns',
    CREATE_OR_UPDATE: '/api/finance/journal-entries/create-or-update',
    SALES_POSTING: '/api/finance/journal-entries/sales-posting',
    SALES_RETURNS_POSTING: '/api/finance/journal-entries/sales-returns-posting',
    PURCHASE_POSTING: '/api/finance/journal-entries/purchase-posting',
    PURCHASE_RETURN_POSTING: '/api/finance/journal-entries/purchase-return-posting',
    PREVIEW_PURCHASE_INVOICE: '/api/finance/journal-entries/preview-purchase-invoice',
    PREVIEW_PURCHASE_RETURN: '/api/finance/journal-entries/preview-purchase-return',
    PREVIEW_STOCK_TRANSFER: '/api/finance/journal-entries/preview-stock-transfer',
    PREVIEW_STOCK_TRANSFER_RECEIVABLE: '/api/finance/journal-entries/preview-stock-transfer-receivable',
    PREVIEW_POS_SALES: '/api/finance/journal-entries/preview-pos-sales',
    PREVIEW_POS_SALES_RETURNS: '/api/finance/journal-entries/preview-pos-sales-returns',
    STOCK_TRANSFER_POSTING: '/api/finance/journal-entries/stock-transfer-posting',
    POS_POSTING: '/api/finance/journal-entries/pos-posting',
    POS_SALES_RETURN_POSTING: '/api/finance/journal-entries/pos-sales-return-posting',
    RESOLVE_ACCOUNT_PARTIES: '/api/finance/journal-entries/resolve-account-parties',
  },
  OPENING_BALANCE: {
    LIST: '/api/finance/opening-balance',
    GET: (id: string) => `/api/finance/opening-balance/${encodeURIComponent(id)}`,
    CREATE: '/api/finance/opening-balance',
    UPDATE: (id: string) => `/api/finance/opening-balance/${encodeURIComponent(id)}`,
    POST: (id: string) => `/api/finance/opening-balance/${encodeURIComponent(id)}/post`,
  },
  GENERAL_LEDGER: {
    LIST: '/api/finance/general-ledger',
  },
  TRIAL_BALANCE: {
    LIST: '/api/finance/trial-balance',
  },
  PROFIT_LOSS: {
    LIST: '/api/finance/profit-loss',
  },
  MONTHLY_PROFIT: {
    SAVED_GET: '/api/finance/monthly-profit/saved',
    SAVED_PUT: '/api/finance/monthly-profit/saved',
  },
  COST_CENTER_REPORT: {
    LIST: '/api/finance/cost-center-report',
  },
  BALANCE_SHEET: {
    LIST: '/api/finance/balance-sheet',
  },
  TAX_SUMMARY: {
    LIST: '/api/finance/reports/tax-summary',
  },
}

/**
 * DASHBOARD MODULE - Statistics, Reports, Overview
 */
export const DASHBOARD_ENDPOINTS = {
  INVOICE_STATISTICS: {
    SUMMARY: '/api/dashboard/invoice-statistics',
  },
}

/**
 * INVENTORY MODULE - Products, Warehouses, Stock Management
 */
export const INVENTORY_ENDPOINTS = {
  PRODUCTS: {
    LIST: '/api/inventory/products',
    CREATE: '/api/inventory/products',
    GET: (id: string) => `/api/inventory/products/${id}`,
    SEARCH: '/api/inventory/products',
    SEARCH_FOR_QUOTATION: '/api/inventory/products',
    SEARCH_FOR_PURCHASE_REQUISITION: '/api/inventory/products',
    PRODUCT_PRICES: '/api/inventory/products/product-prices',
    TAX_RATE: '/api/inventory/products/tax-rate',
    TAX_CATEGORY_RATE: (categoryId: string) => `/api/inventory/products/tax-categories/${encodeURIComponent(categoryId)}/rate`,
    FOR_DISCOUNT_SCOPE: '/api/inventory/products/discount-scope',
    DISCOUNT_SCOPE_CATEGORIES: '/api/inventory/products/discount-scope/categories',
    DISCOUNT_SCOPE_BRANDS: '/api/inventory/products/discount-scope/brands',
    DISCOUNT_SCOPE_SUPPLIERS: '/api/inventory/products/discount-scope/suppliers',
    DISCOUNT_CONDITIONS_BRANCHES: '/api/inventory/products/discount-scope/branches',
    DISCOUNT_PERCENTAGE_NEXT_ID: '/api/inventory/discount-percentage-config/next-id',
    DISCOUNT_PERCENTAGE_SAVE: '/api/inventory/discount-percentage-config/save',
    DISCOUNT_PERCENTAGE_LIST: '/api/inventory/discount-percentage-config',
    DISCOUNT_PERCENTAGE_GET: (id: string) => `/api/inventory/discount-percentage-config/${encodeURIComponent(id)}`,
    DISCOUNT_PERCENTAGE_UPDATE: (id: string) => `/api/inventory/discount-percentage-config/${encodeURIComponent(id)}`,
    DISCOUNT_PERCENTAGE_DELETE: (id: string) => `/api/inventory/discount-percentage-config/${encodeURIComponent(id)}`,
    DISCOUNT_PERCENTAGE_CHECK_PRIORITY: '/api/inventory/discount-percentage-config/check-priority',
    FIXED_AMOUNT_DISCOUNT_SAVE: '/api/inventory/fixed-amount-discount-config/save',
    FIXED_AMOUNT_DISCOUNT_LIST: '/api/inventory/fixed-amount-discount-config',
    FIXED_AMOUNT_DISCOUNT_GET: (id: string) => `/api/inventory/fixed-amount-discount-config/${encodeURIComponent(id)}`,
    FIXED_AMOUNT_DISCOUNT_UPDATE: (id: string) => `/api/inventory/fixed-amount-discount-config/${encodeURIComponent(id)}`,
    FIXED_AMOUNT_DISCOUNT_DELETE: (id: string) => `/api/inventory/fixed-amount-discount-config/${encodeURIComponent(id)}`,
    FIXED_AMOUNT_DISCOUNT_CHECK_PRIORITY: '/api/inventory/fixed-amount-discount-config/check-priority',
    COUPON_DISCOUNT: {
      LIST: '/api/inventory/coupon-discount-config',
      SAVE: '/api/inventory/coupon-discount-config/save',
      GET: (id: string) => `/api/inventory/coupon-discount-config/${encodeURIComponent(id)}`,
      UPDATE: (id: string) => `/api/inventory/coupon-discount-config/${encodeURIComponent(id)}`,
      DELETE: (id: string) => `/api/inventory/coupon-discount-config/${encodeURIComponent(id)}`,
      CHECK_PRIORITY: '/api/inventory/coupon-discount-config/check-priority',
    },
    SEASONAL_OFFER: {
      LIST: '/api/inventory/seasonal-offer-config',
      SAVE: '/api/inventory/seasonal-offer-config/save',
      ACTIVATE: '/api/inventory/seasonal-offer-config/activate',
      GET: (id: string) => `/api/inventory/seasonal-offer-config/${encodeURIComponent(id)}`,
      UPDATE: (id: string) => `/api/inventory/seasonal-offer-config/${encodeURIComponent(id)}`,
      DELETE: (id: string) => `/api/inventory/seasonal-offer-config/${encodeURIComponent(id)}`,
      CHECK_PRIORITY: '/api/inventory/seasonal-offer-config/check-priority',
    },
    BUNDLE_PRICING: {
      SAVE: '/api/inventory/bundle-pricing-config/save',
      LIST: '/api/inventory/bundle-pricing-config',
      GET: (id: string) => `/api/inventory/bundle-pricing-config/${encodeURIComponent(id)}`,
      DELETE: (id: string) => `/api/inventory/bundle-pricing-config/${encodeURIComponent(id)}`,
      CHECK_PRIORITY: '/api/inventory/bundle-pricing-config/check-priority',
    },
    MEMBER_PRICING: {
      SAVE: '/api/inventory/member-pricing-config/save',
      LIST: '/api/inventory/member-pricing-config',
      GET: (id: string) => `/api/inventory/member-pricing-config/${encodeURIComponent(id)}`,
      UPDATE: (id: string) => `/api/inventory/member-pricing-config/${encodeURIComponent(id)}`,
      DELETE: (id: string) => `/api/inventory/member-pricing-config/${encodeURIComponent(id)}`,
      CHECK_PRIORITY: '/api/inventory/member-pricing-config/check-priority',
    },
  },
  PRICE_LISTS: {
    LIST: '/api/inventory/price-lists',
    CREATE: '/api/inventory/price-lists',
    GET: (id: string) => `/api/inventory/price-lists/${id}`,
    UPDATE: (id: string) => `/api/inventory/price-lists/${id}`,
    DELETE: (id: string) => `/api/inventory/price-lists/${id}`,
    LATEST_PRICE: '/api/inventory/price-lists/latest-price',
    CREDIT_PRICE: '/api/inventory/price-lists/credit-price',
    LATEST_PRICE_LEGACY: '/api/price-lists/latest-price',
    UNIT_PRICE: (priceListId: string, productId: string) => `/api/inventory/price-lists/unit-price/${encodeURIComponent(priceListId)}/${encodeURIComponent(productId)}`,
    ITEMS: (priceListId: string) => `/api/inventory/price-lists/${encodeURIComponent(priceListId)}/items`,
    ITEM_DELETE: (productPriceId: string) => `/api/inventory/price-lists/items/${encodeURIComponent(productPriceId)}`,
    AUDIT_HISTORY: '/api/inventory/price-lists/audit/history',
    BULK_UPDATE: (priceListId: string) => `/api/inventory/price-lists/${encodeURIComponent(priceListId)}/bulk`,
  },
  WAREHOUSES: {
    LIST: '/api/inventory/warehouses',
    CREATE: '/api/inventory/warehouses',
    GET: (id: string) => `/api/inventory/warehouses/${id}`,
    UPDATE: (id: string) => `/api/inventory/warehouses/${id}`,
    DELETE: (id: string) => `/api/inventory/warehouses/${id}`,
  },
  BINS: {
    LIST: '/api/inventory/bins',
    CREATE: '/api/inventory/bins',
    GET: (id: string) => `/api/inventory/bins/${id}`,
    UPDATE: (id: string) => `/api/inventory/bins/${id}`,
    DELETE: (id: string) => `/api/inventory/bins/${id}`,
  },
  CATEGORIES: {
    LIST: '/api/inventory/categories',
    CREATE: '/api/inventory/categories',
    GET: (id: string) => `/api/inventory/categories/${id}`,
    UPDATE: (id: string) => `/api/inventory/categories/${id}`,
  },
  SUB_CATEGORIES: {
    LIST: '/api/inventory/sub-categories',
    CREATE: '/api/inventory/sub-categories',
    GET: (id: string) => `/api/inventory/sub-categories/${id}`,
    UPDATE: (id: string) => `/api/inventory/sub-categories/${id}`,
  },
  BRANDS: {
    LIST: '/api/inventory/brands',
    CREATE: '/api/inventory/brands',
    GET: (id: string) => `/api/inventory/brands/${id}`,
    UPDATE: (id: string) => `/api/inventory/brands/${id}`,
    DELETE: (id: string) => `/api/inventory/brands/${id}`,
  },
  MANUFACTURERS: {
    LIST: '/api/inventory/manufacturers',
    CREATE: '/api/inventory/manufacturers',
    GET: (id: string) => `/api/inventory/manufacturers/${id}`,
    UPDATE: (id: string) => `/api/inventory/manufacturers/${id}`,
    DELETE: (id: string) => `/api/inventory/manufacturers/${id}`,
  },
  UOMS: {
    LIST: '/api/inventory/uoms',
    CREATE: '/api/inventory/uoms',
    GET: (id: string) => `/api/inventory/uoms/${id}`,
    UPDATE: (id: string) => `/api/inventory/uoms/${id}`,
    DELETE: (id: string) => `/api/inventory/uoms/${id}`,
    ACTIVE: '/api/inventory/uoms/active',
    CONVERSIONS: {
      LIST: '/api/inventory/uoms/conversions',
      CREATE: '/api/inventory/uoms/conversions',
      GET: (id: string) => `/api/inventory/uoms/conversions/${id}`,
      UPDATE: (id: string) => `/api/inventory/uoms/conversions/${id}`,
      DELETE: (id: string) => `/api/inventory/uoms/conversions/${id}`,
    },
  },
  STOCK_BALANCE: {
    LIST: '/api/inventory/stock-balance',
    BY_PRODUCT: (id: string) => `/api/inventory/stock-balance/product/${id}`,
    BY_WAREHOUSE: (id: string) => `/api/inventory/stock-balance/warehouse/${id}`,
    WAREHOUSES: '/api/inventory/stock-balance/warehouses',
    ALERTS_LOW_STOCK: '/api/inventory/stock-balance/alerts/low-stock',
    ALERTS_OUT_OF_STOCK: '/api/inventory/stock-balance/alerts/out-of-stock',
    KPI: '/api/inventory/stock-balance/kpi',
  },
  STOCK_TRANSFER: {
    CREATE: '/api/inventory/transfer',
  },
  STOCK_OPENING: {
    LIST: (businessUnitId: string) => `/api/inventory/stock-opening/list/${encodeURIComponent(businessUnitId)}`,
    CREATE: '/api/inventory/stock-opening/create',
    GET: (id: string) => `/api/inventory/stock-opening/${encodeURIComponent(id)}`,
    UPDATE: (id: string) => `/api/inventory/stock-opening/${encodeURIComponent(id)}/update`,
    UPDATE_WITH_ITEMS: (id: string) => `/api/inventory/stock-opening/${encodeURIComponent(id)}/update-with-items`,
    DELETE: (id: string) => `/api/inventory/stock-opening/${encodeURIComponent(id)}`,
    UPDATE_STOCK: (id: string) => `/api/inventory/stock-opening/${encodeURIComponent(id)}/update-stock`,
    SEARCH_ITEMS: '/api/inventory/stock-opening/search-items',
    LIST_ITEMS: '/api/inventory/stock-opening/items',
  },
  ADJUSTMENTS: {
    LIST: '/api/inventory/adjustments',
    CREATE: '/api/inventory/adjustments',
    GET: (id: string) => `/api/inventory/adjustments/${encodeURIComponent(id)}`,
    UPDATE: (id: string) => `/api/inventory/adjustments/${encodeURIComponent(id)}`,
    DELETE: (id: string) => `/api/inventory/adjustments/${encodeURIComponent(id)}`,
    NEXT_NUMBER: '/api/inventory/adjustments/next-number',
    UPDATE_STOCK: (id: string) => `/api/inventory/adjustments/${encodeURIComponent(id)}/update-stock`,
  },
  ITEM_CATEGORIES: {
    LIST: '/api/item-categories',
    CREATE: '/api/item-categories',
    GET: (id: string) => `/api/item-categories/${encodeURIComponent(id)}`,
    UPDATE: (id: string) => `/api/item-categories/${encodeURIComponent(id)}`,
    DELETE: (id: string) => `/api/item-categories/${encodeURIComponent(id)}`,
    LIST_WITH_QUERY: '/api/item-categories',
  },
  ITEM_SUB_CATEGORIES: {
    LIST: '/api/item-sub-categories',
    CREATE: '/api/item-sub-categories',
    GET: (id: string) => `/api/item-sub-categories/${encodeURIComponent(id)}`,
    UPDATE: (id: string) => `/api/item-sub-categories/${encodeURIComponent(id)}`,
    DELETE: (id: string) => `/api/item-sub-categories/${encodeURIComponent(id)}`,
  },
  WAREHOUSES_NUMERIC: {
    LIST: '/api/warehouses/numeric/list',
  },
  WAREHOUSES_GENERAL: {
    LIST: '/api/warehouses',
    CREATE: '/api/warehouses',
    GET: (id: string) => `/api/warehouses/${encodeURIComponent(id)}`,
    UPDATE: (id: string) => `/api/warehouses/${encodeURIComponent(id)}`,
    DELETE: (id: string) => `/api/warehouses/${encodeURIComponent(id)}`,
  },
  BATCH_ITEMS: {
    LIST: '/api/batch-items',
    GET: (id: string) => `/api/batch-items/${encodeURIComponent(id)}`,
    GET_SELECTED: (id: string) => `/api/batch-items/${encodeURIComponent(id)}/selected`,
  },
  SERIAL_ITEMS: {
    LIST: '/api/serial-items',
    GET: (id: string) => `/api/serial-items/${encodeURIComponent(id)}`,
    GET_SELECTED: (id: string) => `/api/serial-items/${encodeURIComponent(id)}/selected`,
  },
  DELIVERY_NOTE_ITEMS: {
    BATCHES: (invoiceId: string, detailId: string) => `/api/sales-invoices/${encodeURIComponent(invoiceId)}/items/${encodeURIComponent(detailId)}/batches`,
    SERIALS: (invoiceId: string, detailId: string) => `/api/sales-invoices/${encodeURIComponent(invoiceId)}/items/${encodeURIComponent(detailId)}/serials`,
    ALLOCATIONS: (deliveryNoteId: string, itemId: string) => `/api/sales/delivery-notes/${encodeURIComponent(deliveryNoteId)}/items/${encodeURIComponent(itemId)}/allocations`,
  },
  STOCK_AGING: {
    LIST: '/api/inventory/stock-aging',
    AGED_ITEMS: '/api/inventory/stock-aging/aged-items',
    BUCKET: (bucket: string) => `/api/inventory/stock-aging/bucket/${bucket}`,
    DETAILS: '/api/inventory/stock-aging/details',
    SERIALS: '/api/inventory/stock-aging/serials',
  },
}

/**
 * PROCUREMENT MODULE - Suppliers, Purchase Orders, Purchase Requisitions, Acknowledgements
 */
export const PROCUREMENT_ENDPOINTS = {
  SUPPLIERS: {
    LIST: '/api/procurement/suppliers',
    GET: (id: string) => `/api/procurement/suppliers/${id}`,
    CREATE: '/api/procurement/suppliers',
    UPDATE: (id: string) => `/api/procurement/suppliers/${id}`,
    DELETE: (id: string) => `/api/procurement/suppliers/${id}`,
    ATTACHMENTS: (id: string) => `/api/procurement/suppliers/${id}/attachments`,
    STATS: '/api/procurement/suppliers/stats',
  },
  PURCHASE_REQUISITIONS: {
    LIST: '/api/procurement/purchase-requisitions',
    GET: (id: string) => `/api/procurement/purchase-requisitions/${encodeURIComponent(id)}`,
    CREATE: '/api/procurement/purchase-requisitions',
    UPDATE: (id: string) => `/api/procurement/purchase-requisitions/${encodeURIComponent(id)}`,
    DELETE: (id: string) => `/api/procurement/purchase-requisitions/${encodeURIComponent(id)}`,
    APPROVE: (id: string) => `/api/procurement/purchase-requisitions/${encodeURIComponent(id)}/approve`,
    POST: (id: string) => `/api/procurement/purchase-requisitions/${encodeURIComponent(id)}/post`,
    STATS: '/api/procurement/purchase-requisitions/stats',
  },
  GRN: {
    LIST: '/api/procurement/grn',
    CREATE: '/api/procurement/grn',
    GET: (id: string) => `/api/procurement/grn/${encodeURIComponent(id)}`,
    UPDATE: (id: string) => `/api/procurement/grn/${encodeURIComponent(id)}`,
    DELETE: (id: string) => `/api/procurement/grn/${encodeURIComponent(id)}`,
    UPDATE_STOCK: (id: string) => `/api/procurement/grn/${encodeURIComponent(id)}/update-stock`,
    INVOICE_ITEMS: (id: string) => `/api/procurement/grn/${encodeURIComponent(id)}/invoice-items`,
  },
  REPORTS: {
    PO_STATUS: '/api/procurement/reports/po-status',
    PPV: '/api/procurement/reports/ppv',
  },
  ANALYTICS: {
    PPV_DASHBOARD: '/api/procurement/analytics/ppv-dashboard',
  },
  PURCHASE_ORDERS: {
    LIST: '/api/procurement/purchase-orders',
    FULLY_RECEIVED_GRN_PO_IDS: '/api/procurement/purchase-orders/fully-received-grn-po-ids',
    GRN_RECEIPT_TOTALS: (id: string) =>
      `/api/procurement/purchase-orders/${encodeURIComponent(id)}/grn-receipt-totals`,
    GET: (id: string) => `/api/procurement/purchase-orders/${encodeURIComponent(id)}`,
    CREATE: '/api/procurement/purchase-orders',
    UPDATE: (id: string) => `/api/procurement/purchase-orders/${encodeURIComponent(id)}`,
    DELETE: (id: string) => `/api/procurement/purchase-orders/${encodeURIComponent(id)}`,
    STATUS: (id: string) => `/api/procurement/purchase-orders/${encodeURIComponent(id)}/status`,
    APPLY: (id: string) => `/api/procurement/purchase-orders/${encodeURIComponent(id)}/apply`,
  },
  RFQ: {
    LIST: '/api/procurement/rfqs',
    GET: (id: string) => `/api/procurement/rfqs/${encodeURIComponent(id)}`,
    CREATE: '/api/procurement/rfqs',
    UPDATE: (id: string) => `/api/procurement/rfqs/${encodeURIComponent(id)}`,
    DELETE: (id: string) => `/api/procurement/rfqs/${encodeURIComponent(id)}`,
    SUPPLIERS: (id: string) => `/api/procurement/rfqs/${encodeURIComponent(id)}/suppliers`,
  },
  PURCHASE_RETURNS: {
    LIST: '/api/procurement/purchase-returns',
    GET: (id: string) => `/api/procurement/purchase-returns/${encodeURIComponent(id)}`,
    CREATE: '/api/procurement/purchase-returns',
    UPDATE: (id: string) => `/api/procurement/purchase-returns/${encodeURIComponent(id)}`,
    DELETE: (id: string) => `/api/procurement/purchase-returns/${encodeURIComponent(id)}`,
    POST: (id: string) => `/api/procurement/purchase-returns/${encodeURIComponent(id)}/post`,
    TRANSACTION_LEDGERS: (id: string) => `/api/procurement/purchase-returns/${encodeURIComponent(id)}/transaction-ledgers`,
  },
  PURCHASE_RETURN_ACKNOWLEDGEMENTS: {
    LIST: '/api/procurement/purchase-return-acknowledgements',
    GET: (id: string) => `/api/procurement/purchase-return-acknowledgements/${encodeURIComponent(id)}`,
    CREATE: '/api/procurement/purchase-return-acknowledgements',
    UPDATE: (id: string) => `/api/procurement/purchase-return-acknowledgements/${encodeURIComponent(id)}`,
    DELETE: (id: string) => `/api/procurement/purchase-return-acknowledgements/${encodeURIComponent(id)}`,
    ITEMS: (id: string) => `/api/procurement/purchase-return-acknowledgements/${encodeURIComponent(id)}/items`,
    UPDATE_STOCK: (id: string) =>
      `/api/procurement/purchase-return-acknowledgements/${encodeURIComponent(id)}/update-stock`,
  },
  ACKNOWLEDGEMENTS: {
    LIST: '/api/procurement/acknowledgements',
    GET: (id: string) => `/api/procurement/acknowledgements/${id}`,
    CREATE: '/api/procurement/acknowledgements',
    UPDATE: (id: string) => `/api/procurement/acknowledgements/${id}`,
    DELETE: (id: string) => `/api/procurement/acknowledgements/${id}`,
  },
  SUPPLIER_QUOTES: {
    LIST: '/api/procurement/supplier-quotes',
    CREATE: '/api/procurement/supplier-quotes',
    GET: (id: string) => `/api/procurement/supplier-quotes/${encodeURIComponent(id)}`,
    UPDATE: (id: string) => `/api/procurement/supplier-quotes/${encodeURIComponent(id)}`,
    DELETE: (id: string) => `/api/procurement/supplier-quotes/${encodeURIComponent(id)}`,
    GET_FOR_RFQ: (rfqId: string, orgId: string, businessUnitId: string) => `/api/procurement/supplier-quotes?rfq_id=${rfqId}&org_id=${orgId}&business_unit_id=${businessUnitId}`,
    GET_BY_RFQ_SUPPLIER: (rfqId: string, supplierId: string, orgId: string, businessUnitId: string) => `/api/procurement/supplier-quotes/${rfqId}/${supplierId}?org_id=${orgId}&business_unit_id=${businessUnitId}`,
    DELETE_BY_RFQ_SUPPLIER: (rfqId: string, supplierId: string, orgId: string, businessUnitId: string) => `/api/procurement/supplier-quotes/${rfqId}/${supplierId}?org_id=${orgId}&business_unit_id=${businessUnitId}`,
    COMPARISON: (rfqId: string, orgId: string, businessUnitId: string) => `/api/procurement/supplier-quotes/${rfqId}/comparison?org_id=${orgId}&business_unit_id=${businessUnitId}`,
  },
  PURCHASE_INVOICES: {
    LIST: '/api/procurement/purchase-invoices',
    GET: (id: string) => `/api/procurement/purchase-invoices/${id}`,
    CREATE: '/api/procurement/purchase-invoices',
    UPDATE: (id: string) => `/api/procurement/purchase-invoices/${id}`,
    DELETE: (id: string) => `/api/procurement/purchase-invoices/${id}`,
  },
}

/**
 * SALES MODULE - Customers, Quotations, Orders, Delivery Notes, Returns, Commissions
 */
export const SALES_ENDPOINTS = {
  CUSTOMERS: {
    LIST: '/api/sales/customers',
    GET: (id: string) => `/api/sales/customers/${id}`,
    CREATE: '/api/sales/customers',
    UPDATE: (id: string) => `/api/sales/customers/${id}`,
    DELETE: (id: string) => `/api/sales/customers/${id}`,
    NEXT_CODE: '/api/sales/customers/next-code',
  },
  QUOTATIONS: {
    LIST: '/api/sales/quotations',
    GET: (id: string) => `/api/sales/quotations/${id}`,
    NEXT_NUMBER: '/api/sales/quotations/next-number',
    CREATE: '/api/sales/quotations',
    UPDATE: (id: string) => `/api/sales/quotations/${id}`,
    DELETE: (id: string) => `/api/sales/quotations/${id}`,
  },
  ORDERS: {
    LIST: '/api/sales/orders',
    GET: (id: string) => `/api/sales/orders/${id}`,
    NEXT_NUMBER: '/api/sales/orders/next-order-no',
    AVAILABLE: '/api/sales/orders/available',
    CREATE: '/api/sales/orders',
    UPDATE: (id: string) => `/api/sales/orders/${id}`,
    DELETE: (id: string) => `/api/sales/orders/${id}`,
    UPDATE_DETAIL: (detailId: string) => `/api/sales/orders/details/${detailId}`,
  },
  DELIVERY_NOTES: {
    LIST: '/api/sales/delivery-notes',
    GET: (id: string) => `/api/sales/delivery-notes/${id}`,
    NEXT_NUMBER: '/api/sales/delivery-notes/next-number',
    CREATE: '/api/sales/delivery-notes',
    UPDATE: (id: string) => `/api/sales/delivery-notes/${id}`,
    UPDATE_STATUS: (id: string) => `/api/sales/delivery-notes/${id}/status`,
    DELETE: (id: string) => `/api/sales/delivery-notes/${id}`,
    UPDATE_STOCK: '/api/sales/delivery-notes/update-stock',
  },
  RETURNS: {
    LIST: '/api/sales/returns',
    GET: (id: string) => `/api/sales/returns/${id}`,
    NEXT_NUMBER: '/api/sales/returns/next-return-no',
    CREATE: '/api/sales/returns',
    UPDATE: (id: string) => `/api/sales/returns/${id}`,
    DELETE: (id: string) => `/api/sales/returns/${id}`,
    DETAILS_CREATE: '/api/sales/returns/details',
    DETAILS_UPDATE: (id: string) => `/api/sales/returns/details/${id}`,
    DETAILS_DELETE: (id: string) => `/api/sales/returns/details/${id}`,
  },
  REPORTS: {
    DAILY_SALES_REGISTER: '/api/sales/reports/daily-sales-register',
    DIRECT_SALES_REGISTER: '/api/sales/reports/direct-sales-register',
  },
  COMMISSIONS: {
    LIST: '/api/sales/commissions',
    GET: (id: string) => `/api/sales/commissions/${id}`,
    CREATE: '/api/sales/commissions',
    UPDATE: (id: string) => `/api/sales/commissions/${id}`,
    DELETE: (id: string) => `/api/sales/commissions/${id}`,
  },
  PAYMENTS_RECEIVED: {
    LIST: '/api/ar/payments',
    GET: (id: string) => `/api/ar/payments/${id}`,
    CREATE: '/api/ar/payments',
    UPDATE: (id: string) => `/api/ar/payments/${id}`,
    DELETE: (id: string) => `/api/ar/payments/${id}`,
  },
  CREDIT_NOTES: {
    LIST: '/api/ar/credit-notes',
    GET: (id: string) => `/api/ar/credit-notes/${id}`,
    CREATE: '/api/ar/credit-notes',
    UPDATE: (id: string) => `/api/ar/credit-notes/${id}`,
    DELETE: (id: string) => `/api/ar/credit-notes/${id}`,
  },
}

/**
 * E-INVOICES MODULE - Sales Invoices, E-Invoices, Invoice Lists
 */
export const E_INVOICES_ENDPOINTS = {
  INVOICES: {
    LIST: '/api/sales/invoices',
    GET: (id: string) => `/api/sales/invoices/${id}`,
    NEXT_NUMBER: '/api/sales/invoices/next-invoice-no',
    CREATE: '/api/sales/invoices',
    UPDATE: (id: string) => `/api/sales/invoices/${id}`,
    DELETE: (id: string) => `/api/sales/invoices/${id}`,
    SEARCH: (searchTerm: string) => `/api/sales/invoices/search?q=${encodeURIComponent(searchTerm)}`,
  },
  E_INVOICES: {
    SUBMIT_KSA: '/api/sales/e-invoice/ksa/submit',
    SUBMIT_UAE: '/api/sales/e-invoice/uae/submit',
    GET: (id: string) => `/api/sales/e-invoice/${id}`,
    LIST: '/api/sales/e-invoice',
    SEARCH: '/api/sales/e-invoice/search',
    SYNC_DETAILS_SEARCH: '/api/sales/e-invoice-sync-details/search',
  },
  INVOICE_LISTS: {
    NEXT_CODE: '/api/e-invoice/next-code',
    LIST: '/api/e-invoice',
    GET: (id: string) => `/api/e-invoice/${id}`,
    WITH_DETAILS: (id: string) => `/api/e-invoice/${id}/details`,
    CREATE: '/api/e-invoice',
    UPDATE: (id: string) => `/api/e-invoice/${id}`,
    DELETE: (id: string) => `/api/e-invoice/${id}`,
    BY_BUSINESS_UNIT: (id: string) => `/api/e-invoice/business-unit/${id}`,
    INVOICE_DETAILS: (id: string) => `/api/e-invoice/${id}/invoice-details`,
    DOWNLOAD_PDF_A3: (id: string) => `/api/e-invoice/${id}/download-pdf-a3`,
  },
  APPROVED_INVOICES: {
    LIST: '/api/invoices',
    GET: (id: string) => `/api/invoices/${id}`,
    WITH_ITEMS: (id: string) => `/api/invoices/${id}/with-items`,
    BY_BUSINESS_UNIT: (id: string) => `/api/invoices/business-unit/${id}`,
    CREATE: '/api/invoices',
    UPDATE: (id: string) => `/api/invoices/${id}`,
    DELETE: (id: string) => `/api/invoices/${id}`,
  },
}

/**
 * ACCOUNTS RECEIVABLE (AR) MODULE - Approved Invoices, Payments, Credit Notes
 */
export const AR_ENDPOINTS = {
  PAYMENTS: {
    LIST: '/api/ar/payments',
    GET: (id: string) => `/api/ar/payments/${id}`,
    CREATE: '/api/ar/payments',
    UPDATE: (id: string) => `/api/ar/payments/${id}`,
    DELETE: (id: string) => `/api/ar/payments/${id}`,
  },
  CREDIT_NOTES: {
    LIST: '/api/ar/credit-notes',
    GET: (id: string) => `/api/ar/credit-notes/${id}`,
    CREATE: '/api/ar/credit-notes',
    UPDATE: (id: string) => `/api/ar/credit-notes/${id}`,
    DELETE: (id: string) => `/api/ar/credit-notes/${id}`,
  },
  REPORTS: {
    /** Open AR balance by invoice month (6 months); sales_invoices + customer_ledger (same basis as GET /ar/aging-report) */
    RECEIVABLES_TREND: '/ar/aging-report/receivables-trend',
    RECEIVABLE_SUMMARY: '/api/ar/reports/receivable-summary',
    CUSTOMER_CREDIT_SNAPSHOT: '/api/ar/reports/receivable-summary/customer-credit-snapshot',
  },
}

/**
 * ACCOUNTS PAYABLE (AP) MODULE - Supplier Payments, Bills, Debit Notes
 */
export const AP_ENDPOINTS = {
  PAYMENTS: {
    LIST: '/api/payments',
    GET: (id: string) => `/api/payments/${id}`,
    CREATE: '/api/payments',
    UPDATE: (id: string) => `/api/payments/${id}`,
    DELETE: (id: string) => `/api/payments/${id}`,
    POST: (id: string) => `/api/payments/${id}/post`,
    VOID: (id: string) => `/api/payments/${id}/void`,
    ITEMS: (id: string) => `/api/payments/${id}/items`,
    ADVANCE: (supplierId: string) => `/api/payments/advance/${supplierId}`,
    ALLOCATIONS_BY_SUPPLIER: (id: string) => `/api/payments/allocations/supplier/${id}`,
  },
  BILLS: {
    LIST: '/api/ap/bills',
    GET: (id: string) => `/api/ap/bills/${id}`,
    CREATE: '/api/ap/bills',
    UPDATE: (id: string) => `/api/ap/bills/${id}`,
    DELETE: (id: string) => `/api/ap/bills/${id}`,
    POST: (id: string) => `/api/ap/bills/${id}/post`,
    NULLIFY: '/api/ap/bills/nullify',
  },
  DEBIT_NOTES: {
    LIST: '/api/ap/debit-notes',
    GET: (id: string) => `/api/ap/debit-notes/${id}`,
    CREATE: '/api/ap/debit-notes',
    UPDATE: (id: string) => `/api/ap/debit-notes/${id}`,
    DELETE: (id: string) => `/api/ap/debit-notes/${id}`,
    POST: (id: string) => `/api/ap/debit-notes/${id}/post`,
  },
  REPORTS: {
    OPEN_BILLS: '/api/ap/reports/open-bills',
    AGING: '/api/ap/reports/aging',
    AGING_SUMMARY: '/api/ap/reports/aging-summary',
    SUPPLIER_BALANCES: '/api/ap/reports/supplier-balances',
    /** Dashboard drawer: invoices in an aging bucket (purchase_invoice + supplier_ledger, same basis as GET /ap/aging-report) */
    AGING_INVOICES: '/api/ap/aging-report/invoices',
    AGING_INVOICE_DETAIL: (ledgerId: string) =>
      `/api/ap/aging-report/invoices/${encodeURIComponent(ledgerId)}`,
    /** Open AP balance by invoice month (6 months); uses purchase_invoice + supplier_ledger */
    PAYABLES_TREND: '/api/ap/aging-report/payables-trend',
  },
}

/**
 * SETTINGS MODULE - Taxes and Configuration
 */
export const SETTINGS_ENDPOINTS = {
  TAXES: {
    LIST: '/api/settings/taxes',
    CREATE: '/api/settings/taxes',
    GET: (id: string) => `/api/settings/taxes/${encodeURIComponent(id)}`,
    UPDATE: (id: string) => `/api/settings/taxes/${encodeURIComponent(id)}`,
    DELETE: (id: string) => `/api/settings/taxes/${encodeURIComponent(id)}`,
  },
  ORGANIZATION: {
    GET: (id: string) => `/api/masters/organizations/${encodeURIComponent(id)}`,
    SAVE: '/api/organization-settings',
  },
  RESOURCES: {
    LIST: '/api/resources',
    DEFAULT: '/api/resources/default',
  },
}

/**
 * SYSTEM MODULE - Audit Logs, Account Types, User Permissions and System Utilities
 */
export const SYSTEM_ENDPOINTS = {
  AUDIT_LOGS: {
    LIST: '/api/system/audit-logs',
  },
  ACCOUNT_TYPES: {
    LIST: '/api/account-types',
  },
  SUB_ACCOUNT_TYPES: {
    LIST: '/api/sub-account-types',
  },
  MODULE_PERMISSIONS: {
    LIST: '/api/module-permissions',
    GET: (moduleId: string) => `/api/module-permissions/${encodeURIComponent(moduleId)}`,
    GET_BY_ORG: (orgId: string) => `/api/module-permissions/org/${encodeURIComponent(orgId)}`,
    CREATE: '/api/module-permissions',
    UPDATE: (moduleId: string) => `/api/module-permissions/${encodeURIComponent(moduleId)}`,
    DELETE: (moduleId: string) => `/api/module-permissions/${encodeURIComponent(moduleId)}`,
    SAVE_BY_ORG: (orgId: string) => `/api/module-permissions/org/${encodeURIComponent(orgId)}`,
  },
  MENUS: {
    LIST: '/api/menus',
    GET: (id: string) => `/api/menus/${encodeURIComponent(id)}`,
    FLAT: '/api/menus/flat',
  },
  ROLE_PERMISSIONS: {
    GET: (roleId: string) => `/api/role-permissions/${encodeURIComponent(roleId)}`,
    GET_BY_ORG: (roleId: string, orgId: string) => `/api/role-permissions/${encodeURIComponent(roleId)}/${encodeURIComponent(orgId)}`,
    SAVE: '/api/role-permissions/save',
    LIST: '/api/role-permissions',
  },
  CRUD_PERMISSIONS: {
    GET_BY_MENU: (menuName: string, userId: string, orgId: string) => {
      const params = new URLSearchParams({ menuName, userId, orgId })
      return `/api/crud-permissions?${params.toString()}`
    },
  },
  USER_PERMISSIONS: {
    GET: (userId: string) => `/api/user-permissions/${encodeURIComponent(userId)}`,
    GET_BY_ORG: (userId: string, orgId: string) =>
      `/api/user-permissions/${encodeURIComponent(userId)}/${encodeURIComponent(orgId)}`,
    SAVE: '/api/user-permissions/save',
    LIST: '/api/user-permissions',
  },
  CSID_DETAILS: {
    GET_BY_BUSINESS_UNIT: (businessUnitId: string, isLiveCsd: boolean) => {
      const params = new URLSearchParams({ businessUnitId, isLiveCsd: String(isLiveCsd) })
      return `/api/system/csid-details?${params.toString()}`
    },
    LIST_BY_BUSINESS_UNIT: (businessUnitId: string) =>
      `/api/system/csid-details/business-unit/${encodeURIComponent(businessUnitId)}`,
    LIST: '/api/system/csid-details/list',
    GET: (id: string) => `/api/system/csid-details/${encodeURIComponent(id)}`,
    CREATE: '/api/system/csid-details',
    UPDATE: (id: string) => `/api/system/csid-details/${encodeURIComponent(id)}`,
    DELETE: (id: string) => `/api/system/csid-details/${encodeURIComponent(id)}`,
  },
  ZATCA_API_DETAILS: {
    GET_URL: (invoiceType: string, isLiveMode: boolean) => {
      const params = new URLSearchParams({ invoiceType, isLiveMode: String(isLiveMode) })
      return `/api/system/zatca-api-details/url?${params.toString()}`
    },
    GET_CONFIG: (invoiceType: string, isLiveMode: boolean) => {
      const params = new URLSearchParams({ invoiceType, isLiveMode: String(isLiveMode) })
      return `/api/system/zatca-api-details/config?${params.toString()}`
    },
    GET_BY_TYPE: (invoiceType: string) => `/api/system/zatca-api-details/by-type/${encodeURIComponent(invoiceType)}`,
    LIST: '/api/system/zatca-api-details',
    GET: (id: string) => `/api/system/zatca-api-details/${encodeURIComponent(id)}`,
    CREATE: '/api/system/zatca-api-details',
    UPDATE: (id: string) => `/api/system/zatca-api-details/${encodeURIComponent(id)}`,
    DELETE: (id: string) => `/api/system/zatca-api-details/${encodeURIComponent(id)}`,
  },
}

/**
 * ZATCA MODULE - E-Invoice Validation and Submitted Invoice Details
 */
export const ZATCA_ENDPOINTS = {
  VALIDATION: {
    VALIDATE_INVOICE: '/api/system/validate-e-invoice',
    VALIDATE_BATCH: '/api/system/validate-e-invoice-batch',
  },
  SUBMITTED_INVOICE_DETAILS: {
    LIST: '/api/zatca/submitted-invoice-details',
    GET: (id: string) => `/api/zatca/submitted-invoice-details/${encodeURIComponent(id)}`,
    CREATE: '/api/zatca/submitted-invoice-details',
    UPDATE: (id: string) => `/api/zatca/submitted-invoice-details/${encodeURIComponent(id)}`,
    DELETE: (id: string) => `/api/zatca/submitted-invoice-details/${encodeURIComponent(id)}`,
    GET_BY_INVOICE: (invoiceId: string) => `/api/zatca/submitted-invoice-details/by-invoice/${encodeURIComponent(invoiceId)}`,
    GET_BY_BUSINESS_UNIT: (businessUnitId: string) => `/api/zatca/submitted-invoice-details/business-unit/${encodeURIComponent(businessUnitId)}`,
    GET_LAST_BY_BUSINESS_UNIT: (businessUnitId: string) => `/api/zatca/submitted-invoice-details/business-unit/${encodeURIComponent(businessUnitId)}/last`,
    GET_BY_STATUS: (status: string) => `/api/zatca/submitted-invoice-details/status/${encodeURIComponent(status)}`,
    GET_BY_BUSINESS_UNIT_AND_STATUS: (businessUnitId: string, status: string) => `/api/zatca/submitted-invoice-details/business-unit/${encodeURIComponent(businessUnitId)}/status/${encodeURIComponent(status)}`,
    SEARCH: (searchTerm: string) => `/api/zatca/submitted-invoice-details/search?q=${encodeURIComponent(searchTerm)}`,
    GET_STATISTICS: (businessUnitId?: string) => businessUnitId ? `/api/zatca/submitted-invoice-details/statistics/summary?businessUnitId=${encodeURIComponent(businessUnitId)}` : '/api/zatca/submitted-invoice-details/statistics/summary',
  },
}

/**
 * LOCALIZATION MODULE - Language and Localization Settings
 */
export const LOCALIZATION_ENDPOINTS = {
  LIST: '/api/localization',
  CREATE: '/api/localization',
  UPDATE: (id?: string) => id ? `/api/localization/${encodeURIComponent(id)}` : '/api/localization',
  GET: (id: string) => `/api/localization/${encodeURIComponent(id)}`,
  RESOURCES: {
    GET: (resourceId: string) => `/api/resources/${encodeURIComponent(resourceId)}`,
    UPDATE: (resourceId: string) => `/api/resources/${encodeURIComponent(resourceId)}`,
  },
}

/**
 * ADDITIONAL CHARGES MODULE - Master Charges/Additional Charges Management
 */
export const ADDITIONAL_CHARGES_ENDPOINTS = {
  LIST: '/api/additional-charges',
  CREATE: '/api/additional-charges',
  GET: (id: string | number) => `/api/additional-charges/${encodeURIComponent(String(id))}`,
  UPDATE: (id: string | number) => `/api/additional-charges/${encodeURIComponent(String(id))}`,
  DELETE: (id: string | number) => `/api/additional-charges/${encodeURIComponent(String(id))}`,
  NEXT_CODE: '/api/additional-charges/next-code',
  ACCOUNTS_DROPDOWN: '/api/additional-charges/accounts-dropdown',
}

/**
 * SUPPLIER PAYMENTS MODULE - Supplier Payment Tracking
 */
export const SUPPLIER_PAYMENTS_ENDPOINTS = {
  LIST: '/api/payments',
  CREATE: '/api/payments',
  GET: (id: string) => `/api/payments/${encodeURIComponent(id)}`,
  UPDATE: (id: string) => `/api/payments/${encodeURIComponent(id)}`,
  DELETE: (id: string) => `/api/payments/${encodeURIComponent(id)}`,
  POST: (id: string) => `/api/payments/${encodeURIComponent(id)}/post`,
  VOID: (id: string) => `/api/payments/${encodeURIComponent(id)}/void`,
  ITEMS: (id: string) => `/api/payments/${encodeURIComponent(id)}/items`,
  ALLOCATIONS: (supplierId: string) => `/api/payments/allocations/supplier/${encodeURIComponent(supplierId)}`,
  VALIDATE: '/api/supplier-payments/validate',
  ALLOCATE: '/api/supplier-payments/allocate',
  GET_SUPPLIER_INVOICES: '/api/supplier-payments/get-supplier-invoices',
  GET_SUPPLIER_PAYMENTS: '/api/supplier-payments/get-supplier-payments',
}

/**
 * POS TERMINALS MODULE - Point of Sale Terminal Configuration
 */
export const POS_TERMINALS_ENDPOINTS = {
  LIST: '/api/masters/pos-terminals',
  CREATE: '/api/masters/pos-terminals',
  GET: (id: string) => `/api/masters/pos-terminals/${encodeURIComponent(id)}`,
  UPDATE: (id: string) => `/api/masters/pos-terminals/${encodeURIComponent(id)}`,
  DELETE: (id: string) => `/api/masters/pos-terminals/${encodeURIComponent(id)}`,
  BY_BUSINESS_UNIT: (businessUnitId: string) => `/api/masters/pos-terminals?businessUnitId=${encodeURIComponent(businessUnitId)}`,
}

/**
 * POS SESSIONS MODULE - Point of Sale Session Management
 */
export const POS_SESSIONS_ENDPOINTS = {
  LIST: '/api/masters/pos-sessions',
  CREATE: '/api/masters/pos-sessions',
  GET: (id: string) => `/api/masters/pos-sessions/${encodeURIComponent(id)}`,
  UPDATE: (id: string) => `/api/masters/pos-sessions/${encodeURIComponent(id)}`,
  DELETE: (id: string) => `/api/masters/pos-sessions/${encodeURIComponent(id)}`,
  ACTIVE: '/api/masters/pos-sessions/active',
  TERMINALS_ACTIVE: '/api/masters/pos-sessions/terminals/active',
  CLOSE: (id: string) => `/api/masters/pos-sessions/${encodeURIComponent(id)}/close`,
  ACTIVE_BY_TERMINAL: (terminalId: string) =>
    `/api/masters/pos-sessions/terminal/${encodeURIComponent(terminalId)}/active`,
  PREVIOUS_CLOSED: (terminalId: string) => `/api/masters/pos-sessions/terminal/${encodeURIComponent(terminalId)}/previous-closed`,
}

/**
 * POS CHECKOUT MODULE - Point of Sale Checkout Operations
 */
export const POS_CHECKOUT_ENDPOINTS = {
  /** Scoped per business unit + branch (session terminal). Omit params only for legacy global POS-CO- sequence. */
  NEXT_CODE: (businessUnitId: string, branchId: string) =>
    `/api/pos/checkout/next-code?businessUnitId=${encodeURIComponent(businessUnitId)}&branchId=${encodeURIComponent(branchId)}`,
  PREVIOUS: (cashierId: string, limit?: number) => `/api/pos/checkout/previous?cashierId=${encodeURIComponent(cashierId)}${limit ? `&limit=${limit}` : ''}`,
  HELD: (cashierId: string, limit?: number) => `/api/pos/checkout/held?cashierId=${encodeURIComponent(cashierId)}${limit ? `&limit=${limit}` : ''}`,
  DETAILS: (checkoutId: string) => `/api/pos/checkout/details/${encodeURIComponent(checkoutId)}`,
  DETAILS_BY_CODE: () => '/api/pos/checkout/details', // Query params: checkoutCode, businessUnitId (for Sales Return)
  FINALIZE: '/api/pos/checkout/finalize',
  HOLD: '/api/pos/checkout/hold',
  GET: (id: string) => `/api/pos/checkout/${encodeURIComponent(id)}`,
  UPDATE_STATUS: (id: string) => `/api/pos/checkout/${encodeURIComponent(id)}/status`,
  SEARCH: '/api/pos/checkout/search',
  /** Inline product search for POS checkout (SKU / name / barcode). */
  PRODUCT_SEARCH: (orgId: string, businessUnitId: string, q: string, limit = 100) =>
    `/api/pos/checkout/products/search?orgId=${encodeURIComponent(orgId)}&businessUnitId=${encodeURIComponent(businessUnitId)}&q=${encodeURIComponent(q)}&limit=${limit}`,
  EVALUATE_BUY_X_GET_Y: '/api/pos/checkout/evaluate-buy-x-get-y',
  EVALUATE_BUNDLE_PRICING: '/api/pos/checkout/evaluate-bundle-pricing',
  EVALUATE_COUPON: '/api/pos/checkout/evaluate-coupon',
  EVALUATE_AUTO_COUPON: '/api/pos/checkout/evaluate-auto-coupon',
  EVALUATE_SEASONAL_OFFER: '/api/pos/checkout/evaluate-seasonal-offer',
  EVALUATE_AUTO_SEASONAL_OFFER: '/api/pos/checkout/evaluate-auto-seasonal-offer',
  GET_PRINT_DATA: (checkoutId: string) =>
    `/api/pos/checkout/${encodeURIComponent(checkoutId)}/print-data`,
}

/**
 * POS CUSTOMERS MODULE - Point of Sale Customer Management
 */
export const POS_CUSTOMERS_ENDPOINTS = {
  CREATE: '/api/pos/customers',
  LIST: (orgId: string, businessUnitId: string) => `/api/pos/customers?orgId=${encodeURIComponent(orgId)}&businessUnitId=${encodeURIComponent(businessUnitId)}`,
  SEARCH: (mobileNumber: string, orgId: string, businessUnitId: string) => `/api/pos/customers/search/${encodeURIComponent(mobileNumber)}?orgId=${encodeURIComponent(orgId)}&businessUnitId=${encodeURIComponent(businessUnitId)}`,
}

/**
 * POS DISCOUNT RULES MODULE - Point of Sale Discount Rules
 */
export const POS_DISCOUNT_RULES_ENDPOINTS = {
  LIST: '/api/masters/discount-rules',
  CREATE: '/api/masters/discount-rules',
  GET: (id: string) => `/api/masters/discount-rules/${encodeURIComponent(id)}`,
  UPDATE: (id: string) => `/api/masters/discount-rules/${encodeURIComponent(id)}`,
  DELETE: (id: string) => `/api/masters/discount-rules/${encodeURIComponent(id)}`,
  BY_BUSINESS_UNIT: (businessUnitId: string) => `/api/masters/discount-rules?businessUnitId=${encodeURIComponent(businessUnitId)}`,
}

/**
 * POS Return/Exchange Policy — receipt footer policy lines per business unit
 */
export const RETURN_EXCHANGE_POLICY_ENDPOINTS = {
  BY_BUSINESS_UNIT: (businessUnitId: string) =>
    `/api/masters/return-exchange-policy?businessUnitId=${encodeURIComponent(businessUnitId)}`,
  SAVE: '/api/masters/return-exchange-policy',
}

/**
 * POS SALES RETURNS MODULE - Point of Sale Sales Returns
 */
export const POS_SALES_RETURNS_ENDPOINTS = {
  /** Scoped per business unit + branch (active POS session) — same as POS_CHECKOUT_ENDPOINTS.NEXT_CODE. */
  NEXT_NUMBER: (businessUnitId: string, branchId: string, menuId?: number) => {
    const base = `/api/pos/sales-returns/next-number?businessUnitId=${encodeURIComponent(businessUnitId)}&branchId=${encodeURIComponent(branchId)}`
    return menuId != null ? `${base}&menuId=${encodeURIComponent(String(menuId))}` : base
  },
  LIST: '/api/pos/sales-returns',
  CREATE: '/api/pos/sales-returns',
  GET: (returnNo: string) => `/api/pos/sales-returns/${encodeURIComponent(returnNo)}`,
  GET_BY_ID: (id: string) => `/api/pos/sales-returns/id/${encodeURIComponent(id)}`,
  GET_BY_CASHIER_ID: (cashierId: string, limit?: number) => 
    `/api/pos/sales-returns/by-cashier-id?cashier_id=${encodeURIComponent(cashierId)}${limit ? `&limit=${limit}` : ''}`,
  GET_DETAILS: (returnId: string) => `/api/pos/sales-returns/${encodeURIComponent(returnId)}/details`,
  GET_PRINT_DATA: (returnId: string) => `/api/pos/sales-returns/${encodeURIComponent(returnId)}/print-data`,
  MARK_AS_RETURNED: (returnId: string) => `/api/pos/sales-returns/${encodeURIComponent(returnId)}/mark-as-returned`,
}

/**
 * REPORTS MODULE - Report Generation and Preview
 */
export const REPORTS_ENDPOINTS = {
  INVOICE_PREVIEW: (invoiceId: string, menuId: string) => `/api/reports/invoice-preview/${invoiceId}/${menuId}`,
  BTOB_XML: (invoiceId: string | number) => `/api/e-invoice/btob/${invoiceId}/by-menu`,
  /** B2C simplified invoice XML payload (same handler shape as BTOB_XML; route may use B2C-specific data later). */
  BTOC_XML: (invoiceId: string | number) => `/api/e-invoice/btoc/${invoiceId}/by-menu`,
  AR_AGING: '/api/reports/ar/aging',
  PROFITABILITY_ANALYSIS: {
    LIST: '/api/reports/profitability-analysis',
    BRANCHES: '/api/reports/profitability-analysis/branches',
  },
  STOCK_BALANCE_REPORT: {
    LIST: '/api/inventory/stock-balance-report',
    BUSINESS_UNITS: '/api/inventory/stock-balance-report/business-units',
    WAREHOUSES: '/api/inventory/stock-balance-report/warehouses',
    BATCH_DETAILS: '/api/inventory/stock-balance-report/batch-details',
    SERIAL_DETAILS: '/api/inventory/stock-balance-report/serial-details',
  },
  STOCK_AGING_REPORT: {
    LIST: '/api/inventory/stock-aging',
    AGED_ITEMS: '/api/inventory/stock-aging/aged-items',
    BUCKET: (bucket: string) => `/api/inventory/stock-aging/bucket/${bucket}`,
    DETAILS: '/api/inventory/stock-aging/details',
    SERIALS: '/api/inventory/stock-aging/serials',
  },
  STOCK_LEDGER_REPORT: {
    LIST: '/api/inventory/stock-ledger',
    BUSINESS_UNITS: '/api/inventory/stock-ledger/business-units',
    WAREHOUSES: '/api/inventory/stock-ledger/warehouses',
  },
  INVENTORY_REORDER_REPORT: {
    LIST: '/api/inventory/reorder-report',
    BUSINESS_UNITS: '/api/inventory/reorder-report/business-units',
    WAREHOUSES: '/api/inventory/reorder-report/warehouses',
  },
  INVENTORY_VALUATION_REPORT: {
    LIST: '/api/inventory/reports/inventory-valuation',
  },
}

/**
 * Utility function to build query string from parameters
 * Filters out null, undefined, and empty string values
 */
export function buildQueryString(params: Record<string, any> | undefined | null): string {
  if (!params) return ''
  
  const filtered = Object.entries(params)
    .filter(([_, value]) => value !== null && value !== undefined && value !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join('&')
  
  return filtered ? `?${filtered}` : ''
}

/**
 * BUY X GET Y PROMOTIONS MODULE - Buy X Get Y Promotion Management
 */
export const BUY_X_GET_Y_ENDPOINTS = {
  HEADER: {
    LIST: '/api/promotions/buy-x-get-y/headers',
    CREATE: '/api/promotions/buy-x-get-y/header/save',
    GET: (promotionId: string) => `/api/promotions/buy-x-get-y/header/${encodeURIComponent(promotionId)}`,
    DETAIL: (headerId: string) => `/api/promotions/buy-x-get-y/detail/${encodeURIComponent(headerId)}`,
    UPDATE: '/api/promotions/buy-x-get-y/header/update',  // POST endpoint for full update with JSONB payload
    DELETE: (promotionId: string) => `/api/promotions/buy-x-get-y/header/${encodeURIComponent(promotionId)}`,
    CHECK_PRIORITY: '/api/promotions/buy-x-get-y/check-priority',
  },
  TRIGGER_ITEMS: {
    LIST: (promotionId: string) => `/api/promotions/buy-x-get-y/trigger-items/${encodeURIComponent(promotionId)}`,
    ADD: '/api/promotions/buy-x-get-y/trigger-item/add',
    DELETE: (triggerId: string) => `/api/promotions/buy-x-get-y/trigger-item/${encodeURIComponent(triggerId)}`,
  },
  REWARD_ITEMS: {
    LIST: (promotionId: string) => `/api/promotions/buy-x-get-y/reward-items/${encodeURIComponent(promotionId)}`,
    ADD: '/api/promotions/buy-x-get-y/reward-item/add',
    DELETE: (rewardId: string) => `/api/promotions/buy-x-get-y/reward-item/${encodeURIComponent(rewardId)}`,
  },
  CONTROL_RULES: {
    GET: (promotionId: string) => `/api/promotions/buy-x-get-y/control-rules/${encodeURIComponent(promotionId)}`,
    SAVE: '/api/promotions/buy-x-get-y/control-rules/save',
  },
  USAGE_HISTORY: {
    LIST: (promotionId: string) => `/api/promotions/buy-x-get-y/usage-history/${encodeURIComponent(promotionId)}`,
    ADD: '/api/promotions/buy-x-get-y/usage-history/add',
  },
}

/**
 * Consolidated API Endpoints Export
 * Allows importing all endpoints via: import { API_ENDPOINTS } from '@/constants/apiEndpoints'
 * Usage: API_ENDPOINTS.SALES.CUSTOMERS.LIST or API_ENDPOINTS.E_INVOICES.INVOICES.LIST
 */
export const API_ENDPOINTS = {
  AUTH: AUTH_ENDPOINTS,
  ADMIN: ADMIN_ENDPOINTS,
  MASTERS: MASTERS_ENDPOINTS,
  FINANCE: FINANCE_ENDPOINTS,
  DASHBOARD: DASHBOARD_ENDPOINTS,
  INVENTORY: INVENTORY_ENDPOINTS,
  PROCUREMENT: PROCUREMENT_ENDPOINTS,
  SALES: SALES_ENDPOINTS,
  E_INVOICES: E_INVOICES_ENDPOINTS,
  AR: AR_ENDPOINTS,
  AP: AP_ENDPOINTS,
  SETTINGS: SETTINGS_ENDPOINTS,
  SYSTEM: SYSTEM_ENDPOINTS,
  ZATCA: ZATCA_ENDPOINTS,
  REPORTS: REPORTS_ENDPOINTS,
  LOCALIZATION: LOCALIZATION_ENDPOINTS,
  ADDITIONAL_CHARGES: ADDITIONAL_CHARGES_ENDPOINTS,
  SUPPLIER_PAYMENTS: SUPPLIER_PAYMENTS_ENDPOINTS,
  POS_TERMINALS: POS_TERMINALS_ENDPOINTS,
  POS_SALES_RETURNS: POS_SALES_RETURNS_ENDPOINTS,
  BUY_X_GET_Y: BUY_X_GET_Y_ENDPOINTS,
}
