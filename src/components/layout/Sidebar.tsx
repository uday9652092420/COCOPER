/**
 * @file Sidebar.tsx
 * @description Application sidebar navigation with global collapse/expand support.
 */

import type React from 'react'
import {
  LayoutDashboard,
  Building2,
  ShieldCheck,
  Users,
  KeyRound,
  Network,
  Warehouse,
  Package,
  PackageOpen,
  ShoppingCart,
  ReceiptIndianRupee,
  FileText,
  ClipboardList,
  BarChart3,
  Settings,
  Languages,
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
}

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
  { to: '/transactions/cash-bank-expense', label: 'Cash & Bank Expenses', icon: <ReceiptIndianRupee className="h-4 w-4" />, module: 'cash-bank-expense' },
]

/**
 * @constant reportItems
 * @description Reporting section items.
 */
const reportItems: NavItem[] = [
  { to: '/reports/purchase-register', label: 'Purchase Register', icon: <FileText className="h-4 w-4" />, module: 'purchase-register' },
  { to: '/reports/sales-register', label: 'Sales Register', icon: <FileText className="h-4 w-4" />, module: 'sales-register' },
  { to: '/reports/supplier-statement', label: 'Supplier Statement', icon: <BarChart3 className="h-4 w-4" />, module: 'supplier-statement' },
  { to: '/reports/customer-statement', label: 'Customer Statement', icon: <BarChart3 className="h-4 w-4" />, module: 'customer-statement' },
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

  const visiblePrimary = primaryItems.filter((item) => can(item.module, 'read'))
  const visibleMasters = masterItems.filter((item) => can(item.module, 'read'))
  const visibleTransactions = transactionItems.filter((item) => can(item.module, 'read'))
  const visibleReports = reportItems.filter((item) => can(item.module, 'read'))
  const visibleSettings = settingItems.filter((item) => can(item.module, 'read'))

  const baseItemClasses =
    'group flex items-center gap-2 rounded-full px-3 py-2 text-xs font-medium transition-colors'
  const baseIconClasses =
    'flex h-7 w-7 items-center justify-center rounded-full border text-slate-500 border-transparent bg-transparent group-hover:border-emerald-500/40 group-hover:bg-emerald-50'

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
                <p className="flex items-center gap-1 px-3 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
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
                      active ? 'bg-emerald-50 text-emerald-700' : 'text-slate-600 hover:bg-slate-50'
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
            <p className="px-3 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{t('Main')}</p>
          )}
          {visiblePrimary.filter((item) => item.module === 'dashboard').map((item) => {
            const active = isItemActive(location.pathname, item.to)
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`${baseItemClasses} ${
                  active ? 'bg-emerald-50 text-emerald-700' : 'text-slate-600 hover:bg-slate-50'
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
                  active ? 'bg-emerald-50 text-emerald-700' : 'text-slate-600 hover:bg-slate-50'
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

        {/* Masters */}
        <div className="space-y-1">
          {!sidebarCollapsed && (
            <p className="px-3 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{t('Masters')}</p>
          )}
          {visibleMasters.map((item) => {
            const active = isItemActive(location.pathname, item.to)
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`${baseItemClasses} ${
                  active ? 'bg-emerald-50 text-emerald-700' : 'text-slate-600 hover:bg-slate-50'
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

        {/* Transactions */}
        <div className="space-y-1">
          {!sidebarCollapsed && (
            <p className="px-3 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{t('Transactions')}</p>
          )}
          {visibleTransactions.map((item) => {
            const active = isItemActive(location.pathname, item.to)
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`${baseItemClasses} ${
                  active ? 'bg-emerald-50 text-emerald-700' : 'text-slate-600 hover:bg-slate-50'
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


        {/* Reports */}
        {visibleReports.length > 0 && (
          <div className="space-y-1">
            {!sidebarCollapsed && (
              <p className="px-3 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{t('Reports')}</p>
            )}
            {visibleReports.map((item) => {
              const active = isItemActive(location.pathname, item.to)
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`${baseItemClasses} ${
                    active ? 'bg-emerald-50 text-emerald-700' : 'text-slate-600 hover:bg-slate-50'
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
        )}

      </nav>
    </aside>
  )
}

export default Sidebar
