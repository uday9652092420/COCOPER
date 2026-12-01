/**
 * @file Sidebar.tsx
 * @description Application sidebar navigation with global collapse/expand support.
 */

import type React from 'react'
import { useState } from 'react'
import {
  LayoutDashboard,
  Building2,
  ShieldCheck,
  Users,
  KeyRound,
  Network,
  Ruler,
  Warehouse,
  Package,
  PackageOpen,
  ShoppingCart,
  ReceiptIndianRupee,
  FileText,
  ClipboardList,
  BarChart3,
  Landmark,
  Settings2,
  Percent,
  Link2,
  Settings,
  Languages,
  ChevronDown,
} from 'lucide-react'
import { Link, useLocation } from 'react-router'
import { useTranslation } from 'react-i18next'
import { useUIStore } from '../../store/uiStore'
import { usePermissions } from '../../hooks/usePermissions'

/**
 * @interface NavItem
 * @description Single navigation item configuration.
 */
interface NavItem {
  /** Target route path */
  to: string
  /** Display label */
  label: string
  /** Icon element */
  icon: React.ReactNode
  /** Permission module code (requires `<module>.read` for visibility). */
  module: string
  /** Keep the route available while omitting its link from the sidebar. */
  hiddenFromSidebar?: boolean
}

type SidebarSection =
  | 'main'
  | 'masters'
  | 'transactions'
  | 'financeOperations'
  | 'accountsPayable'
  | 'accountsReceivable'
  | 'financeSettings'
  | 'financeMasters'
  | 'reports'
  | 'financeReports'

/**
 * @constant primaryItems
 * @description Top-level navigation items.
 */
const primaryItems: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" />, module: 'dashboard' },
  { to: '/organization-master', label: 'Organization Master', icon: <Building2 className="h-4 w-4" />, module: 'organization' },
  { to: '/masters/roles', label: 'Roles Master', icon: <ShieldCheck className="h-4 w-4" />, module: 'roles' },
  { to: '/masters/users', label: 'User Master', icon: <Users className="h-4 w-4" />, module: 'users' },
  { to: '/masters/user-permissions', label: 'User Permission', icon: <KeyRound className="h-4 w-4" />, module: 'user-permission' },
  { to: '/masters/branches', label: 'User Branches', icon: <Network className="h-4 w-4" />, module: 'branches' },
]

/**
 * @constant masterItems
 * @description Master data section items.
 */
const masterItems: NavItem[] = [
  { to: '/masters/branch-master', label: 'Branch Master', icon: <Network className="h-4 w-4" />, module: 'branch-master' },
  { to: '/masters/uom', label: 'Units of Measurements', icon: <Ruler className="h-4 w-4" />, module: 'uom' },
  { to: '/masters/items', label: 'Items', icon: <Package className="h-4 w-4" />, module: 'item' },
  { to: '/masters/gunny-bags', label: 'Gunny Bags', icon: <PackageOpen className="h-4 w-4" />, module: 'gunnybag' },
  { to: '/masters/suppliers', label: 'Suppliers', icon: <Users className="h-4 w-4" />, module: 'supplier' },
  { to: '/masters/customers', label: 'Customers', icon: <Users className="h-4 w-4" />, module: 'customer' },
  { to: '/masters/labors', label: 'Labor Staff', icon: <Users className="h-4 w-4" />, module: 'labour' },
  { to: '/masters/bag-purchase', label: 'Bag Purchase', icon: <Users className="h-4 w-4" />, module: 'bagpurchase' },
]

/**
 * @constant transactionItems
 * @description Transaction section items.
 */
const transactionItems: NavItem[] = [
  { to: '/transactions/purchase-order', label: 'Purchase Order', icon: <ShoppingCart className="h-4 w-4" />, module: 'purchase-order' },
  { to: '/transactions/purchase-invoice', label: 'Purchase Invoice', icon: <ReceiptIndianRupee className="h-4 w-4" />, module: 'purchase-invoice' },
  { to: '/transactions/sales-orders', label: 'Sales Orders', icon: <ShoppingCart className="h-4 w-4" />, module: 'sales-order' },
  { to: '/transactions/direct-sales', label: 'Sales', icon: <ShoppingCart className="h-4 w-4" />, module: 'sales' },
  { to: '/transactions/loading-dispatch', label: 'Loading & Dispatch', icon: <ClipboardList className="h-4 w-4" />, module: 'loading-dispatch' },
  { to: '/transactions/customer-receipt', label: 'Customer Receipt', icon: <ReceiptIndianRupee className="h-4 w-4" />, module: 'customer-receipt' },
  { to: '/transactions/supplier-payment', label: 'Supplier Payment', icon: <ReceiptIndianRupee className="h-4 w-4" />, module: 'supplier-payment' },
  { to: '/transactions/labour-attendance', label: 'Labor Payment', icon: <ClipboardList className="h-4 w-4" />, module: 'labour-attendance' },
  { to: '/transactions/cash-bank-expense', label: 'Cash & Bank Expenses', icon: <ReceiptIndianRupee className="h-4 w-4" />, module: 'cash-bank-expense', hiddenFromSidebar: true },
]

const financeSettingsItems: NavItem[] = [
  { to: '/finance/settings', label: 'Finance Settings', icon: <Settings2 className="h-4 w-4" />, module: 'finance-settings' },
  { to: '/finance/accounts-mapping', label: 'Accounts Mapping', icon: <Link2 className="h-4 w-4" />, module: 'accounts-mapping' },
]

const financeMasterItems: NavItem[] = [
  { to: '/finance/masters/bank-cash-accounts', label: 'Bank & Cash Accounts', icon: <Landmark className="h-4 w-4" />, module: 'bank-cash-accounts' },
  { to: '/finance/masters/vat-categories', label: 'GST', icon: <Percent className="h-4 w-4" />, module: 'vat-categories' },
]

const financeOperationGroups: { label: string; items: NavItem[] }[] = [
  {
    label: 'Accounts Payable',
    items: [
      { to: '/reports/supplier-statement', label: 'Supplier Ledger', icon: <FileText className="h-4 w-4" />, module: 'supplier-statement' },
      { to: '/reports/ap-aging', label: 'AP Aging Report', icon: <BarChart3 className="h-4 w-4" />, module: 'finance-reports' },
    ],
  },
  {
    label: 'Accounts Receivable',
    items: [
      { to: '/reports/customer-statement', label: 'Customer Ledger', icon: <FileText className="h-4 w-4" />, module: 'customer-statement' },
      { to: '/reports/ar-aging', label: 'AR Aging Report', icon: <BarChart3 className="h-4 w-4" />, module: 'customer-statement' },
    ],
  },
]

const financeTransactionItems: NavItem[] = [
  { to: '/finance/transactions/chart-of-accounts', label: 'Chart of Accounts', icon: <Landmark className="h-4 w-4" />, module: 'finance-transactions' },
  { to: '/finance/transactions/opening-balance', label: 'Opening Balance', icon: <BarChart3 className="h-4 w-4" />, module: 'finance-transactions' },
  { to: '/finance/transactions/journal-entry', label: 'Journal Entry', icon: <FileText className="h-4 w-4" />, module: 'finance-transactions' },
  { to: '/finance/transactions/petty-cash', label: 'Petty Cash', icon: <ReceiptIndianRupee className="h-4 w-4" />, module: 'finance-transactions' },
  { to: '/finance/transactions/invoice-allocation', label: 'Invoice Allocation', icon: <Link2 className="h-4 w-4" />, module: 'finance-transactions' },
  { to: '/finance/transactions/period-close', label: 'Finance Period Close', icon: <ClipboardList className="h-4 w-4" />, module: 'finance-transactions' },
]

const financeReportItems: NavItem[] = [
  { to: '/finance/reports/general-ledger', label: 'General Ledger', icon: <FileText className="h-4 w-4" />, module: 'finance-reports' },
  { to: '/finance/reports/trial-balance', label: 'Trial Balance', icon: <BarChart3 className="h-4 w-4" />, module: 'finance-reports' },
  { to: '/finance/reports/profit-loss', label: 'Profit & Loss', icon: <BarChart3 className="h-4 w-4" />, module: 'finance-reports' },
  { to: '/finance/reports/balance-sheet', label: 'Balance Sheet', icon: <Landmark className="h-4 w-4" />, module: 'finance-reports' },
  { to: '/finance/reports/cash-flow-statement', label: 'Cash Flow Statement', icon: <ClipboardList className="h-4 w-4" />, module: 'finance-reports', hiddenFromSidebar: true },
  { to: '/finance/reports/tax-summary', label: 'Tax Summary Report', icon: <FileText className="h-4 w-4" />, module: 'finance-reports', hiddenFromSidebar: true },
  { to: '/finance/reports/profitability-analysis', label: 'Profitability Analysis', icon: <BarChart3 className="h-4 w-4" />, module: 'finance-reports', hiddenFromSidebar: true },
]

/**
 * @constant reportItems
 * @description Reporting section items.
 */
const reportItems: NavItem[] = [
  { to: '/reports/purchase-register', label: 'Purchase Register', icon: <FileText className="h-4 w-4" />, module: 'purchase-register' },
  { to: '/reports/sales-register', label: 'Sales Register', icon: <FileText className="h-4 w-4" />, module: 'sales-register' },
  { to: '/reports/supplier-statement', label: 'Supplier Statement', icon: <BarChart3 className="h-4 w-4" />, module: 'supplier-statement', hiddenFromSidebar: true },
  { to: '/reports/customer-statement', label: 'Customer Statement', icon: <BarChart3 className="h-4 w-4" />, module: 'customer-statement', hiddenFromSidebar: true },
  { to: '/reports/labour-attendance', label: 'Labour Attendance Details', icon: <FileText className="h-4 w-4" />, module: 'labour-attendance-report' },
  { to: '/reports/pending-dispatch', label: 'Pending Dispatch', icon: <ClipboardList className="h-4 w-4" />, module: 'pending-dispatch' },
  { to: '/reports/profit-loss', label: 'Profit & Loss Statement', icon: <BarChart3 className="h-4 w-4" />, module: 'profit-loss' },
]

const settingItems: NavItem[] = [
  { to: '/settings/resources', label: 'Resources', icon: <Languages className="h-4 w-4" />, module: 'resources' },
]

/**
 * @function isItemActive
 * @description Checks if a navigation item is active for the current path.
 */
const isItemActive = (currentPath: string, targetPath: string): boolean =>
  currentPath === targetPath || currentPath.startsWith(`${targetPath}/`)

/**
 * @component Sidebar
 * @description Collapsible sidebar navigation that reacts to global UI store state.
 */
export const Sidebar: React.FC = () => {
  const { t } = useTranslation()
  const location = useLocation()
  const { sidebarCollapsed } = useUIStore()
  const { can } = usePermissions()
  const [expandedSections, setExpandedSections] = useState<Record<SidebarSection, boolean>>(() => ({
    main: true,
    masters: true,
    transactions: location.pathname.startsWith('/transactions/'),
    financeOperations: true,
    accountsPayable: true,
    accountsReceivable: true,
    financeSettings: true,
    financeMasters: true,
    reports: location.pathname.startsWith('/reports/'),
    financeReports: location.pathname.startsWith('/finance/reports/'),
  }))

  const isSidebarItemVisible = (item: NavItem) =>
    !item.hiddenFromSidebar && can(item.module, 'read')
  const visiblePrimary = primaryItems.filter(isSidebarItemVisible)
  const visibleMasters = masterItems.filter(isSidebarItemVisible)
  const visibleTransactions = transactionItems.filter(isSidebarItemVisible)
  const visibleReports = reportItems.filter(isSidebarItemVisible)
  const visibleFinanceSettings = financeSettingsItems.filter(isSidebarItemVisible)
  const visibleFinanceMasters = financeMasterItems.filter(isSidebarItemVisible)
  const visibleFinanceOperationGroups = financeOperationGroups
    .map((group) => ({ ...group, items: group.items.filter(isSidebarItemVisible) }))
    .filter((group) => group.items.length > 0)
  const visibleFinanceTransactions = financeTransactionItems.filter(isSidebarItemVisible)
  const visibleFinanceReports = financeReportItems.filter(isSidebarItemVisible)
  const visibleSettings = settingItems.filter(isSidebarItemVisible)

  const baseItemClasses =
    'group flex items-center gap-2 rounded-full px-3 py-2 text-xs font-semibold text-slate-900 transition-colors'
  const baseIconClasses =
    'flex h-7 w-7 items-center justify-center rounded-full border text-slate-500 border-transparent bg-transparent group-hover:border-emerald-500/40 group-hover:bg-emerald-50'
  const toggleSection = (section: SidebarSection) => {
    setExpandedSections((current) => ({ ...current, [section]: !current[section] }))
  }
  const renderSectionToggle = (section: SidebarSection, label: string, icon?: React.ReactNode) => (
    <button
      type="button"
      className="flex w-full items-center justify-between rounded px-3 py-1 text-left text-[10px] font-bold uppercase tracking-wide text-slate-900 transition-colors hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
      aria-expanded={expandedSections[section]}
      aria-controls={`sidebar-section-${section}`}
      onClick={() => toggleSection(section)}
    >
      <span className="flex items-center gap-1">
        {icon}
        {t(label)}
      </span>
      <ChevronDown
        className={`h-3 w-3 transition-transform ${expandedSections[section] ? '' : '-rotate-90'}`}
        aria-hidden="true"
      />
    </button>
  )

  return (
    <aside
      className={`flex h-full flex-col border-r border-slate-100 bg-white/90 pb-4 pt-3 shadow-sm backdrop-blur transition-[width] duration-200 ${
        sidebarCollapsed ? 'w-16' : 'w-60'
      }`}
    >
      {/* Logo area (small when collapsed) */}
      {/* <div className="mb-3 flex items-center justify-center px-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-lime-400 text-xs font-bold text-white shadow-md">
          CO
        </div>
        {!sidebarCollapsed && (
          <div className="ml-2 flex flex-col leading-tight">
            <span className="text-[11px] font-semibold text-slate-900">COCOS</span>
            <span className="text-[10px] text-slate-500">Coconut Management</span>
          </div>
        )}
      </div> */}

      <nav className="flex-1 space-y-4 overflow-y-auto px-2">
          {visibleSettings.length > 0 && (
            <div className="space-y-1">
              {!sidebarCollapsed && (
                <p className="flex items-center gap-1 px-3 text-[10px] font-bold uppercase tracking-wide text-slate-900">
                  <Settings className="h-3 w-3" />{t('Settings')}
                </p>
              )}
              {visibleSettings.map((item) => {
                const active = isItemActive(location.pathname, item.to)
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`${baseItemClasses} ${
                      active ? 'bg-emerald-50' : 'hover:bg-slate-50'
                    }`}
                    title={sidebarCollapsed ? t(item.label) : undefined}
                  >
                    <span className={`${baseIconClasses} ${
                      active ? 'border-emerald-500/60 bg-emerald-50 text-emerald-700' : ''
                    }`}>
                      {item.icon}
                    </span>
                    {!sidebarCollapsed && <span>{t(item.label)}</span>}
                  </Link>
                )
              })}
            </div>
          )}

        {/* Primary */}
        <div className="space-y-1">
          {!sidebarCollapsed && (
            renderSectionToggle('main', 'Main')
          )}
          <div
            id="sidebar-section-main"
            hidden={!sidebarCollapsed && !expandedSections.main}
            className="space-y-1"
          >
            {visiblePrimary.filter((item) => item.module === 'dashboard').map((item) => {
              const active = isItemActive(location.pathname, item.to)
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`${baseItemClasses} ${
                    active ? 'bg-emerald-50' : 'hover:bg-slate-50'
                  }`}
                  title={sidebarCollapsed ? t(item.label) : undefined}
                >
                  <span
                    className={`${baseIconClasses} ${
                      active ? 'border-emerald-500/60 bg-emerald-50 text-emerald-700' : ''
                    }`}
                  >
                    {item.icon}
                  </span>
                  {!sidebarCollapsed && <span>{t(item.label)}</span>}
                </Link>
              )
            })}
            {visiblePrimary.filter((item) => item.module !== 'dashboard').map((item) => {
              const active = isItemActive(location.pathname, item.to)
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`${baseItemClasses} ${
                    active ? 'bg-emerald-50' : 'hover:bg-slate-50'
                  }`}
                  title={sidebarCollapsed ? t(item.label) : undefined}
                >
                  <span
                    className={`${baseIconClasses} ${
                      active ? 'border-emerald-500/60 bg-emerald-50 text-emerald-700' : ''
                    }`}
                  >
                    {item.icon}
                  </span>
                  {!sidebarCollapsed && <span>{t(item.label)}</span>}
                </Link>
              )
            })}
          </div>
        </div>

        {/* Masters */}
        <div className="space-y-1">
          {!sidebarCollapsed && (
            renderSectionToggle('masters', 'Masters')
          )}
          <div
            id="sidebar-section-masters"
            hidden={!sidebarCollapsed && !expandedSections.masters}
            className="space-y-1"
          >
            {visibleMasters.map((item) => {
              const active = isItemActive(location.pathname, item.to)
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`${baseItemClasses} ${
                    active ? 'bg-emerald-50' : 'hover:bg-slate-50'
                  }`}
                  title={sidebarCollapsed ? t(item.label) : undefined}
                >
                  <span
                    className={`${baseIconClasses} ${
                      active ? 'border-emerald-500/60 bg-emerald-50 text-emerald-700' : ''
                    }`}
                  >
                    {item.icon}
                  </span>
                  {!sidebarCollapsed && <span>{t(item.label)}</span>}
                </Link>
              )
            })}
          </div>
        </div>

        {/* Transactions */}
        <div className="space-y-1">
          {!sidebarCollapsed && (
            renderSectionToggle('transactions', 'Transactions')
          )}
          <div
            id="sidebar-section-transactions"
            hidden={!sidebarCollapsed && !expandedSections.transactions}
            className="space-y-1"
          >
            {visibleTransactions.map((item) => {
              const active = isItemActive(location.pathname, item.to)
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`${baseItemClasses} ${
                    active ? 'bg-emerald-50' : 'hover:bg-slate-50'
                  }`}
                  title={sidebarCollapsed ? t(item.label) : undefined}
                >
                  <span
                    className={`${baseIconClasses} ${
                      active ? 'border-emerald-500/60 bg-emerald-50 text-emerald-700' : ''
                    }`}
                  >
                    {item.icon}
                  </span>
                  {!sidebarCollapsed && <span>{t(item.label)}</span>}
                </Link>
              )
            })}
          </div>
        </div>


        {/* Finance sub-sections */}
        <div className="space-y-3">
          <div className="ml-3 space-y-1 border-l border-slate-200 pl-1.5">
            {!sidebarCollapsed && (
              renderSectionToggle('financeSettings', 'Finance Settings')
            )}
            <div
              id="sidebar-section-financeSettings"
              hidden={!sidebarCollapsed && !expandedSections.financeSettings}
            >
              {visibleFinanceSettings.map((item) => {
                const active = isItemActive(location.pathname, item.to)
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`${baseItemClasses} ${
                      active ? 'bg-emerald-50' : 'hover:bg-slate-50'
                    }`}
                    title={sidebarCollapsed ? t(item.label) : undefined}
                  >
                    <span className={`${baseIconClasses} ${
                      active ? 'border-emerald-500/60 bg-emerald-50 text-emerald-700' : ''
                    }`}>
                      {item.icon}
                    </span>
                    {!sidebarCollapsed && <span>{t(item.label)}</span>}
                  </Link>
                )
              })}
            </div>
          </div>
          <div className="ml-3 space-y-1 border-l border-slate-200 pl-1.5">
            {!sidebarCollapsed && (
              renderSectionToggle('financeMasters', 'Finance Masters')
            )}
            <div
              id="sidebar-section-financeMasters"
              hidden={!sidebarCollapsed && !expandedSections.financeMasters}
            >
              {visibleFinanceMasters.map((item) => {
                const active = isItemActive(location.pathname, item.to)
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`${baseItemClasses} ${
                      active ? 'bg-emerald-50' : 'hover:bg-slate-50'
                    }`}
                    title={sidebarCollapsed ? t(item.label) : undefined}
                  >
                    <span className={`${baseIconClasses} ${
                      active ? 'border-emerald-500/60 bg-emerald-50 text-emerald-700' : ''
                    }`}>
                      {item.icon}
                    </span>
                    {!sidebarCollapsed && <span>{t(item.label)}</span>}
                  </Link>
                )
              })}
            </div>
          </div>
          {visibleFinanceOperationGroups.length > 0 && (
            <div className="ml-3 space-y-1 border-l border-slate-200 pl-1.5">
              <div className="space-y-1">
                {visibleFinanceOperationGroups.map((group) => (
                  <div key={group.label} className="space-y-1">
                    {!sidebarCollapsed && (
                      <button
                        type="button"
                        className="flex w-full items-center justify-between rounded px-3 py-1 text-left text-[10px] font-bold uppercase tracking-wide text-slate-900 transition-colors hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                        aria-expanded={group.label === 'Accounts Payable' ? expandedSections.accountsPayable : expandedSections.accountsReceivable}
                        onClick={() => toggleSection(group.label === 'Accounts Payable' ? 'accountsPayable' : 'accountsReceivable')}
                      >
                        <span>{t(group.label)}</span>
                        <ChevronDown
                          className={`h-3 w-3 transition-transform ${
                            (group.label === 'Accounts Payable' ? expandedSections.accountsPayable : expandedSections.accountsReceivable)
                              ? ''
                              : '-rotate-90'
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                    )}
                    <div
                      hidden={!sidebarCollapsed && !(
                        group.label === 'Accounts Payable'
                          ? expandedSections.accountsPayable
                          : expandedSections.accountsReceivable
                      )}
                      className="space-y-1"
                    >
                      {group.items.map((item) => {
                        const active = isItemActive(location.pathname, item.to)
                        return (
                          <Link
                            key={item.to}
                            to={item.to}
                            className={`${baseItemClasses} ${
                              active ? 'bg-emerald-50' : 'hover:bg-slate-50'
                            }`}
                            title={sidebarCollapsed ? t(item.label) : undefined}
                          >
                            <span className={`${baseIconClasses} ${
                              active ? 'border-emerald-500/60 bg-emerald-50 text-emerald-700' : ''
                            }`}>
                              {item.icon}
                            </span>
                            {!sidebarCollapsed && <span>{t(item.label)}</span>}
                          </Link>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="ml-3 space-y-1 border-l border-slate-200 pl-1.5">
            {!sidebarCollapsed && (
              renderSectionToggle('financeOperations', 'Finance Operations')
            )}
            <div
              id="sidebar-section-financeOperations"
              hidden={!sidebarCollapsed && !expandedSections.financeOperations}
              className="space-y-1"
            >
              {visibleFinanceTransactions.map((item) => {
                const active = isItemActive(location.pathname, item.to)
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`${baseItemClasses} ${
                      active ? 'bg-emerald-50' : 'hover:bg-slate-50'
                    }`}
                    title={sidebarCollapsed ? t(item.label) : undefined}
                  >
                    <span className={`${baseIconClasses} ${
                      active ? 'border-emerald-500/60 bg-emerald-50 text-emerald-700' : ''
                    }`}>
                      {item.icon}
                    </span>
                    {!sidebarCollapsed && <span>{t(item.label)}</span>}
                  </Link>
                )
              })}
            </div>
          </div>
        </div>

        {/* Reports */}
        {visibleReports.length > 0 && (
          <div className="space-y-1">
            {!sidebarCollapsed && (
              renderSectionToggle('reports', 'Reports')
            )}
            <div
              id="sidebar-section-reports"
              hidden={!sidebarCollapsed && !expandedSections.reports}
              className="space-y-1"
            >
              {visibleReports.map((item) => {
                const active = isItemActive(location.pathname, item.to)
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`${baseItemClasses} ${
                      active ? 'bg-emerald-50' : 'hover:bg-slate-50'
                    }`}
                    title={sidebarCollapsed ? t(item.label) : undefined}
                  >
                    <span
                      className={`${baseIconClasses} ${
                        active ? 'border-emerald-500/60 bg-emerald-50 text-emerald-700' : ''
                      }`}
                    >
                      {item.icon}
                    </span>
                    {!sidebarCollapsed && <span>{t(item.label)}</span>}
                  </Link>
                )
              })}
            </div>
          </div>
        )}

        {visibleFinanceReports.length > 0 && (
          <div className="space-y-1">
            {!sidebarCollapsed && (
              renderSectionToggle('financeReports', 'Finance Reports')
            )}
            <div
              id="sidebar-section-financeReports"
              hidden={!sidebarCollapsed && !expandedSections.financeReports}
              className="space-y-1"
            >
              {visibleFinanceReports.map((item) => {
                const active = isItemActive(location.pathname, item.to)
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`${baseItemClasses} ${
                      active ? 'bg-emerald-50' : 'hover:bg-slate-50'
                    }`}
                    title={sidebarCollapsed ? t(item.label) : undefined}
                  >
                    <span className={`${baseIconClasses} ${
                      active ? 'border-emerald-500/60 bg-emerald-50 text-emerald-700' : ''
                    }`}>
                      {item.icon}
                    </span>
                    {!sidebarCollapsed && <span>{t(item.label)}</span>}
                  </Link>
                )
              })}
            </div>
          </div>
        )}

      </nav>
    </aside>
  )
}

export default Sidebar
