/**
 * @file App.tsx
 * @description Application root with routing and authentication guard.
 */

import React, { lazy } from 'react'
import { HashRouter, Route, Routes, Navigate } from 'react-router'
import { Toaster } from 'sonner'
import { useAuthStore } from './store/authStore'
import { MainLayout } from './layouts/MainLayout'
import { PermissionGuard } from './components/common/PermissionGuard'
import LoginPage from './pages/Auth/LoginPage'
import NotFoundPage from './pages/NotFoundPage'
import RegisterPage from './pages/Auth/RegisterPage'
import { FiscalYearProvider } from './context/FiscalYearContext'
const DashboardPage = lazy(() => import('./pages/Dashboard/DashboardPage'))
const BranchMasterPage = lazy(() => import('./pages/masters/BranchMasterPage'))
const UomMasterPage = lazy(() => import('./pages/masters/UomMasterPage'))
const ItemMasterPage = lazy(() => import('./pages/masters/ItemMasterPage'))
const GunnyBagMasterPage = lazy(() => import('./pages/masters/GunnyBagMasterPage'))
const SupplierMasterPage = lazy(() => import('./pages/masters/SupplierMasterPage'))
const CustomerMasterPage = lazy(() => import('./pages/masters/CustomerMasterPage'))
const LabourMasterPage = lazy(() => import('./pages/masters/LabourMasterPage'))
const PurchaseOrderPage = lazy(() => import('./pages/transactions/PurchaseOrderPage'))
const PurchaseInvoicePage = lazy(() => import('./pages/transactions/PurchaseInvoicePage'))
const DirectSalesPage = lazy(() => import('./pages/transactions/DirectSalesPage'))
const SalesOrderPage = lazy(() => import('./pages/transactions/SalesOrderPage'))
const IndirectSalesPage = lazy(() => import('./pages/transactions/IndirectSalesPage'))
const LoadingDispatchPage = lazy(() => import('./pages/transactions/LoadingDispatchPage'))
const SupplierPaymentPage = lazy(() => import('./pages/transactions/SupplierPaymentPage'))
const LabourAttendancePage = lazy(() => import('./pages/transactions/LabourAttendancePage'))
const CashBankExpensePage = lazy(() => import('./pages/transactions/CashBankExpensePage'))
const CustomerReceiptPage = lazy(() => import('./pages/transactions/CustomerReceiptPage'))
const PurchaseRegisterPage = lazy(() => import('./pages/reports/PurchaseRegisterPage'))
const SalesRegisterPage = lazy(() => import('./pages/reports/SalesRegisterPage'))
const SupplierStatementPage = lazy(() => import('./pages/reports/SupplierStatementPage'))
const CustomerStatementPage = lazy(() => import('./pages/reports/CustomerStatementPage'))
const LabourAttendanceReportPage = lazy(() => import('./pages/reports/LabourAttendanceReportPage'))
const PendingDispatchReportPage = lazy(() => import('./pages/reports/PendingDispatchReportPage'))
const ProfitLossStatementPage = lazy(() => import('./pages/reports/ProfitLossStatementPage'))
const OutstandingReportPage = lazy(() => import('./pages/reports/OutstandingReportPage'))
const ResourcesPage = lazy(() => import('./pages/settings/ResourcesPage'))
const BagPurchasePage = lazy(() => import('./pages/masters/BagPurchasePage'))
const OrganizationMasterPage = lazy(() => import('./pages/masters/OrganizationMasterPage'))
const RolesMasterPage = lazy(() => import('./pages/masters/RolesMasterPage'))
const UserMasterPage = lazy(() => import('./pages/masters/UserMasterPage'))
const UserPermissionPage = lazy(() => import('./pages/masters/UserPermissionPage'))
const BranchesMasterPage = lazy(() => import('./pages/masters/BranchesMasterPage'))
const EditProfilePage = lazy(() => import('./pages/Profile/EditProfilePage'))
const ChangePasswordPage = lazy(() => import('./pages/Profile/ChangePasswordPage'))
const FinanceModulePage = lazy(() => import('./pages/finance/FinanceModulePage'))
const AccountsPayableDashboardPage = lazy(() => import('./finance-migration/src/components/Finance/AccountsPayableDashboardPage'))
const ARAgingReportPage = lazy(() => import('./finance-migration/src/components/AccountsReceivable/ARAgingReportPage'))
const MigratedChartOfAccountsPage = lazy(() => import('./finance-migration/src/components/Finance/ChartOfAccountsPage'))
const MigratedOpeningBalancePage = lazy(() => import('./finance-migration/src/components/Finance/OpeningBalancePage'))
const MigratedPettyCashPage = lazy(() => import('./finance-migration/src/components/Finance/PettyCashEntryPage'))
const MigratedInvoiceAllocationPage = lazy(() => import('./finance-migration/src/components/Finance/InvoiceAllocationPage'))
const MigratedPeriodClosePage = lazy(() => import('./finance-migration/src/components/Finance/PeriodClosePage'))
const MigratedGeneralLedgerPage = lazy(() => import('./finance-migration/src/components/Finance/GeneralLedgerPage'))
const MigratedPaymentsPage = lazy(() => import('./finance-migration/src/components/Finance/PaymentsPage'))
const MigratedAccountsMappingPage = lazy(() => import('./finance-migration/src/components/Finance/AccountsMappingPage'))
const MigratedBankAccountsPage = lazy(() => import('./finance-migration/src/components/Finance/BankAccountsPage'))
const MigratedFinanceSettingsPage = lazy(() => import('./finance-migration/src/components/FinanceSettings/FinanceSettingsPage'))
const MigratedTrialBalanceReport = lazy(() => import('./finance-migration/src/components/Reports/TrialBalanceReport'))
const MigratedProfitLossReport = lazy(() => import('./finance-migration/src/components/Reports/ProfitLossReport'))
const MigratedBalanceSheetReport = lazy(() => import('./finance-migration/src/components/Reports/BalanceSheetReport'))
const MigratedTaxSummaryReport = lazy(() => import('./finance-migration/src/components/Reports/TaxSummaryReport'))
const MigratedProfitabilityAnalysisReport = lazy(() => import('./finance-migration/src/components/Reports/ProfitabilityAnalysisReport'))
const MigratedPaymentsReceivedPage = lazy(() => import('./finance-migration/src/components/AccountsReceivable/PaymentsReceivedPage'))

/**
 * @component RequireAuth
 * @description Auth guard that redirects unauthenticated users to login.
 */
const RequireAuth: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuthStore()
  if (!user) {
    return <Navigate to="/login" replace />
  }
  return <>{children}</>
}

/**
 * @component App
 * @description Root application component configuring routes.
 */
export default function App() {
  return (
    // Commit route changes immediately so lazy route loads cannot leave the previous module on screen.
    <HashRouter useTransitions={false}>
      <Toaster position="top-right" richColors />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
         <Route path="/register" element={<RegisterPage />} />

        <Route
          path="/"
          element={
            <RequireAuth>
              <FiscalYearProvider>
                <MainLayout />
              </FiscalYearProvider>
            </RequireAuth>
          }
        >
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<PermissionGuard module="dashboard"><DashboardPage /></PermissionGuard>} />
          <Route path="organization-master" element={<PermissionGuard module="organization"><OrganizationMasterPage /></PermissionGuard>} />
          <Route path="masters/roles" element={<PermissionGuard module="roles"><RolesMasterPage /></PermissionGuard>} />
          <Route path="masters/users" element={<PermissionGuard module="users"><UserMasterPage /></PermissionGuard>} />
          <Route path="masters/user-permissions" element={<PermissionGuard module="user-permission"><UserPermissionPage /></PermissionGuard>} />
          <Route path="masters/branches" element={<PermissionGuard module="branches"><BranchesMasterPage /></PermissionGuard>} />
          <Route path="profile" element={<EditProfilePage />} />
          <Route path="profile/password" element={<ChangePasswordPage />} />

          {/* Masters */}
         
          <Route path="masters/branch-master" element={<PermissionGuard module="branch-master"><BranchMasterPage /></PermissionGuard>} />
          <Route path="masters/uom" element={<PermissionGuard module="uom"><UomMasterPage /></PermissionGuard>} />
          <Route path="masters/items" element={<PermissionGuard module="item"><ItemMasterPage /></PermissionGuard>} />
          <Route path="masters/gunny-bags" element={<PermissionGuard module="gunnybag"><GunnyBagMasterPage /></PermissionGuard>} />
          <Route path="masters/suppliers" element={<PermissionGuard module="supplier"><SupplierMasterPage /></PermissionGuard>} />
          <Route path="masters/customers" element={<PermissionGuard module="customer"><CustomerMasterPage /></PermissionGuard>} />
          <Route path="masters/labors" element={<PermissionGuard module="labour"><LabourMasterPage /></PermissionGuard>} />
          <Route path="masters/bag-purchase" element={<PermissionGuard module="bagpurchase"><BagPurchasePage /></PermissionGuard>} />
          

          {/* Transactions */}
          <Route path="transactions/purchase-order" element={<PermissionGuard module="purchase-order"><PurchaseOrderPage /></PermissionGuard>} />
          <Route path="transactions/purchase-invoice" element={<PermissionGuard module="purchase-invoice"><PurchaseInvoicePage /></PermissionGuard>} />
          <Route path="transactions/direct-sales" element={<PermissionGuard module="sales"><DirectSalesPage /></PermissionGuard>} />
          <Route path="transactions/sales-orders" element={<PermissionGuard module="sales-order"><SalesOrderPage /></PermissionGuard>} />
          <Route path="transactions/indirect-sales" element={<PermissionGuard module="sales"><IndirectSalesPage /></PermissionGuard>} />
          <Route path="transactions/customer-receipt" element={<PermissionGuard module="customer-receipt"><CustomerReceiptPage /></PermissionGuard>} />
          <Route path="transactions/loading-dispatch" element={<PermissionGuard module="loading-dispatch"><LoadingDispatchPage /></PermissionGuard>} />
          <Route path="transactions/supplier-payment" element={<PermissionGuard module="supplier-payment"><SupplierPaymentPage /></PermissionGuard>} />
          <Route path="transactions/labour-attendance" element={<PermissionGuard module="labour-attendance"><LabourAttendancePage /></PermissionGuard>} />
          <Route path="transactions/cash-bank-expense" element={<PermissionGuard module="cash-bank-expense"><CashBankExpensePage /></PermissionGuard>} />

          {/* Finance */}
          <Route path="finance/accounts-payable/payments" element={<PermissionGuard module="accounts-payable-payments"><MigratedPaymentsPage /></PermissionGuard>} />
          <Route path="finance/settings" element={<PermissionGuard module="finance-settings"><MigratedFinanceSettingsPage /></PermissionGuard>} />
          <Route path="finance/accounts-mapping" element={<PermissionGuard module="accounts-mapping"><MigratedAccountsMappingPage /></PermissionGuard>} />
          <Route path="finance/masters/bank-cash-accounts" element={<PermissionGuard module="bank-cash-accounts"><MigratedBankAccountsPage /></PermissionGuard>} />
          <Route path="finance/masters/currencies" element={<PermissionGuard module="finance-settings"><FinanceModulePage /></PermissionGuard>} />
          <Route path="finance/masters/vat-categories" element={<PermissionGuard module="vat-categories"><FinanceModulePage /></PermissionGuard>} />
          <Route path="finance/transactions/chart-of-accounts" element={<PermissionGuard module="finance-transactions"><MigratedChartOfAccountsPage /></PermissionGuard>} />
          <Route path="finance/transactions/opening-balance" element={<PermissionGuard module="finance-transactions"><MigratedOpeningBalancePage /></PermissionGuard>} />
          <Route path="finance/transactions/journal-entry" element={<PermissionGuard module="finance-transactions"><FinanceModulePage /></PermissionGuard>} />
          <Route path="finance/transactions/petty-cash" element={<PermissionGuard module="finance-transactions"><MigratedPettyCashPage /></PermissionGuard>} />
          <Route path="finance/transactions/invoice-allocation" element={<PermissionGuard module="finance-transactions"><MigratedInvoiceAllocationPage /></PermissionGuard>} />
          <Route path="finance/transactions/period-close" element={<PermissionGuard module="finance-transactions"><MigratedPeriodClosePage /></PermissionGuard>} />
          <Route path="finance/transactions/receipt-voucher" element={<PermissionGuard module="customer-receipt"><MigratedPaymentsReceivedPage /></PermissionGuard>} />
          <Route path="finance/reports/general-ledger" element={<PermissionGuard module="finance-reports"><MigratedGeneralLedgerPage /></PermissionGuard>} />
          <Route path="finance/reports/trial-balance" element={<PermissionGuard module="finance-reports"><MigratedTrialBalanceReport /></PermissionGuard>} />
          <Route path="finance/reports/profit-loss" element={<PermissionGuard module="finance-reports"><MigratedProfitLossReport /></PermissionGuard>} />
          <Route path="finance/reports/balance-sheet" element={<PermissionGuard module="finance-reports"><MigratedBalanceSheetReport /></PermissionGuard>} />
          <Route path="finance/reports/tax-summary" element={<PermissionGuard module="finance-reports"><MigratedTaxSummaryReport /></PermissionGuard>} />
          <Route path="finance/reports/profitability-analysis" element={<PermissionGuard module="finance-reports"><MigratedProfitabilityAnalysisReport /></PermissionGuard>} />
          <Route path="reports/ap-aging" element={<PermissionGuard module="supplier-statement"><AccountsPayableDashboardPage /></PermissionGuard>} />
          <Route path="reports/ar-aging" element={<PermissionGuard module="customer-statement"><ARAgingReportPage /></PermissionGuard>} />

          {/* Reports */}
          <Route path="reports/purchase-register" element={<PermissionGuard module="purchase-register"><PurchaseRegisterPage /></PermissionGuard>} />
          <Route path="reports/sales-register" element={<PermissionGuard module="sales-register"><SalesRegisterPage /></PermissionGuard>} />
          <Route path="reports/supplier-statement" element={<PermissionGuard module="supplier-statement"><SupplierStatementPage /></PermissionGuard>} />
          <Route path="reports/customer-statement" element={<PermissionGuard module="customer-statement"><CustomerStatementPage /></PermissionGuard>} />
          <Route path="reports/labour-attendance" element={<PermissionGuard module="labour-attendance-report"><LabourAttendanceReportPage /></PermissionGuard>} />
          <Route path="reports/pending-dispatch" element={<PermissionGuard module="pending-dispatch"><PendingDispatchReportPage /></PermissionGuard>} />
          <Route path="reports/profit-loss" element={<PermissionGuard module="profit-loss"><ProfitLossStatementPage /></PermissionGuard>} />
          <Route path="reports/outstanding" element={<PermissionGuard module="outstanding"><OutstandingReportPage /></PermissionGuard>} />
          <Route path="finance/reports/:reportSlug" element={<PermissionGuard module="finance-reports"><FinanceModulePage /></PermissionGuard>} />
          <Route path="settings/resources" element={<PermissionGuard module="resources"><ResourcesPage /></PermissionGuard>} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </HashRouter>
  )
}