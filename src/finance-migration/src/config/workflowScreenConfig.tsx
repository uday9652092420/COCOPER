/**
 * File: src/config/workflowScreenConfig.ts
 * Purpose: Centralized workflow configuration for all 22 screens across Finance, Inventory, Procurement, and Sales modules
 * Pattern: Map each screen to its document_id, module_id, and menu_id for easy workflow implementation
 * Usage: Import and use getWorkflowConfig(screenType) to get metadata for any screen
 */

export type ScreenType = 
  // Finance (3)
  | 'opening-balance' | 'journal-entry' | 'petty-cash'
  // Inventory (3)
  | 'stock-transfer' | 'stock-receipt' | 'stock-adjustment'
  // Procurement (9)
  | 'purchase-requisition' | 'purchase-order' | 'purchase-invoice' | 'goods-receipt' 
  | 'purchase-return' | 'purchase-payment' | 'purchase-approval' | 'vendor-management' | 'request-for-quotation'
  // Sales (8)
  | 'sales-quote' | 'sales-order' | 'sales-invoice' | 'sales-return'
  | 'sales-payment' | 'sales-approval' | 'customer-management' | 'commission'

export interface WorkflowScreenConfig {
  screenType: ScreenType
  documentId: number
  moduleId: number
  menuId: number
  module: 'Finance' | 'Inventory' | 'Procurement' | 'Sales'
  screenName: string
  description: string
}

/**
 * WORKFLOW CONFIGURATION - All 22 screens
 * Document IDs follow the pattern: 11XX (Finance), 12XX (Inventory), 13XX (Procurement), 14XX (Sales)
 */
const WORKFLOW_SCREEN_CONFIGS: Record<ScreenType, WorkflowScreenConfig> = {
  // ==================== FINANCE (3 screens) ====================
  'opening-balance': {
    screenType: 'opening-balance',
    documentId: 1102,
    moduleId: 11,
    menuId: 1102,
    module: 'Finance',
    screenName: 'Opening Balance',
    description: 'Opening Balance Entry with Maker/Approver workflow',
  },
  'journal-entry': {
    screenType: 'journal-entry',
    documentId: 1103,
    moduleId: 11,
    menuId: 1103,
    module: 'Finance',
    screenName: 'Journal Entry',
    description: 'Journal Entry with Maker/Approver workflow',
  },
  'petty-cash': {
    screenType: 'petty-cash',
    documentId: 1104,
    moduleId: 11,
    menuId: 1104,
    module: 'Finance',
    screenName: 'Petty Cash Entry',
    description: 'Petty Cash Entry with Maker/Approver workflow',
  },

  // ==================== INVENTORY (3 screens) ====================
  'stock-transfer': {
    screenType: 'stock-transfer',
    documentId: 504,
    moduleId: 5,
    menuId: 504,
    module: 'Inventory',
    screenName: 'Stock Transfer',
    description: 'Inter-warehouse stock transfer with approval',
  },
  'stock-receipt': {
    screenType: 'stock-receipt',
    documentId: 1202,
    moduleId: 12,
    menuId: 1202,
    module: 'Inventory',
    screenName: 'Stock Receipt',
    description: 'Goods receipt and stock update with approval',
  },
  'stock-adjustment': {
    screenType: 'stock-adjustment',
    documentId: 1203,
    moduleId: 12,
    menuId: 1203,
    module: 'Inventory',
    screenName: 'Stock Adjustment',
    description: 'Inventory adjustment and reconciliation',
  },

  // ==================== PROCUREMENT (8 screens) ====================
  'purchase-requisition': {
    screenType: 'purchase-requisition',
    documentId: 601,
    moduleId: 6,
    menuId: 601,
    module: 'Procurement',
    screenName: 'Purchase Requisition',
    description: 'Purchase requisition with multi-level approval',
  },
  'purchase-order': {
    screenType: 'purchase-order',
    documentId: 1302,
    moduleId: 13,
    menuId: 1302,
    module: 'Procurement',
    screenName: 'Purchase Order',
    description: 'Purchase order creation and approval',
  },
  'purchase-invoice': {
    screenType: 'purchase-invoice',
    documentId: 1303,
    moduleId: 13,
    menuId: 1303,
    module: 'Procurement',
    screenName: 'Purchase Invoice',
    description: 'Vendor invoice posting with approval',
  },
  'goods-receipt': {
    screenType: 'goods-receipt',
    documentId: 1304,
    moduleId: 13,
    menuId: 1304,
    module: 'Procurement',
    screenName: 'Goods Receipt Note',
    description: 'GRN creation with quality check approval',
  },
  'purchase-return': {
    screenType: 'purchase-return',
    documentId: 1305,
    moduleId: 13,
    menuId: 1305,
    module: 'Procurement',
    screenName: 'Purchase Return',
    description: 'Return to vendor with approval workflow',
  },
  'purchase-payment': {
    screenType: 'purchase-payment',
    documentId: 1306,
    moduleId: 13,
    menuId: 1306,
    module: 'Procurement',
    screenName: 'Purchase Payment',
    description: 'Supplier payment processing and approval',
  },
  'purchase-approval': {
    screenType: 'purchase-approval',
    documentId: 1307,
    moduleId: 13,
    menuId: 1307,
    module: 'Procurement',
    screenName: 'Purchase Approval',
    description: 'Centralized approval dashboard for all purchase docs',
  },
  'vendor-management': {
    screenType: 'vendor-management',
    documentId: 1308,
    moduleId: 13,
    menuId: 1308,
    module: 'Procurement',
    screenName: 'Vendor Management',
    description: 'Vendor master with approval workflow',
  },
  'request-for-quotation': {
    screenType: 'request-for-quotation',
    documentId: 1309,
    moduleId: 13,
    menuId: 602,
    module: 'Procurement',
    screenName: 'Request for Quotation',
    description: 'RFQ creation and quotation management from vendors',
  },

  // ==================== SALES (8 screens) ====================
  'sales-quote': {
    screenType: 'sales-quote',
    documentId: 1401,
    moduleId: 14,
    menuId: 1401,
    module: 'Sales',
    screenName: 'Sales Quote',
    description: 'Sales quotation with approval workflow',
  },
  'sales-order': {
    screenType: 'sales-order',
    documentId: 803,
    moduleId: 8,
    menuId: 803,
    module: 'Sales',
    screenName: 'Sales Order',
    description: 'Sales order creation and approval',
  },
  'sales-invoice': {
    screenType: 'sales-invoice',
    documentId: 1403,
    moduleId: 14,
    menuId: 1403,
    module: 'Sales',
    screenName: 'Sales Invoice',
    description: 'Sales invoice creation and posting',
  },
  'sales-return': {
    screenType: 'sales-return',
    documentId: 1404,
    moduleId: 14,
    menuId: 1404,
    module: 'Sales',
    screenName: 'Sales Return',
    description: 'Customer return and credit note',
  },
  'sales-payment': {
    screenType: 'sales-payment',
    documentId: 1405,
    moduleId: 14,
    menuId: 1405,
    module: 'Sales',
    screenName: 'Sales Payment',
    description: 'Customer payment collection and approval',
  },
  'sales-approval': {
    screenType: 'sales-approval',
    documentId: 1406,
    moduleId: 14,
    menuId: 1406,
    module: 'Sales',
    screenName: 'Sales Approval',
    description: 'Centralized approval dashboard for all sales docs',
  },
  'customer-management': {
    screenType: 'customer-management',
    documentId: 1407,
    moduleId: 14,
    menuId: 1407,
    module: 'Sales',
    screenName: 'Customer Management',
    description: 'Customer master with approval workflow',
  },
  'commission': {
    screenType: 'commission',
    documentId: 1408,
    moduleId: 14,
    menuId: 1408,
    module: 'Sales',
    screenName: 'Commission Management',
    description: 'Sales commission calculation and approval',
  },
}

/**
 * Get workflow configuration for a screen
 * @param screenType - The screen type (e.g., 'journal-entry', 'purchase-order')
 * @returns Workflow configuration with document_id, module_id, menu_id
 */
export function getWorkflowConfig(screenType: ScreenType): WorkflowScreenConfig {
  const config = WORKFLOW_SCREEN_CONFIGS[screenType]
  if (!config) {
    throw new Error(`Unknown screen type: ${screenType}`)
  }
  return config
}

/**
 * Get all workflow configs for a module
 * @param module - Module name (Finance, Inventory, Procurement, Sales)
 * @returns Array of configs for that module
 */
export function getWorkflowConfigsByModule(module: 'Finance' | 'Inventory' | 'Procurement' | 'Sales'): WorkflowScreenConfig[] {
  return Object.values(WORKFLOW_SCREEN_CONFIGS).filter((config) => config.module === module)
}

/**
 * Get all workflow configs
 * @returns All 22 screen configurations
 */
export function getAllWorkflowConfigs(): WorkflowScreenConfig[] {
  return Object.values(WORKFLOW_SCREEN_CONFIGS)
}

/**
 * List all screens with their document IDs (useful for reference)
 */
export function listAllScreens(): string {
  return Object.values(WORKFLOW_SCREEN_CONFIGS)
    .map((cfg) => `${cfg.screenName} (${cfg.screenType}): doc_id=${cfg.documentId}, menu_id=${cfg.menuId}`)
    .join('\n')
}
