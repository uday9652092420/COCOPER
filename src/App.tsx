/**
 * @file App.tsx
 * @description Application root with routing and authentication guard.
 */

import React from 'react'
import { HashRouter, Route, Routes, Navigate } from 'react-router'
import { Toaster } from 'sonner'
import { useAuthStore } from './store/authStore'
import { MainLayout } from './layouts/MainLayout'
import { PermissionGuard } from './components/common/PermissionGuard'
import LoginPage from './pages/Auth/LoginPage'
import DashboardPage from './pages/Dashboard/DashboardPage'
import NotFoundPage from './pages/NotFoundPage'
import BranchMasterPage from './pages/masters/BranchMasterPage'
import ItemMasterPage from './pages/masters/ItemMasterPage'
import GunnyBagMasterPage from './pages/masters/GunnyBagMasterPage'
import SupplierMasterPage from './pages/masters/SupplierMasterPage'
import CustomerMasterPage from './pages/masters/CustomerMasterPage'
import LabourMasterPage from './pages/masters/LabourMasterPage'
import PurchaseOrderPage from './pages/transactions/PurchaseOrderPage'
import PurchaseInvoicePage from './pages/transactions/PurchaseInvoicePage'
import DirectSalesPage from './pages/transactions/DirectSalesPage'
import SalesOrderPage from './pages/transactions/SalesOrderPage'
import IndirectSalesPage from './pages/transactions/IndirectSalesPage'
import LoadingDispatchPage from './pages/transactions/LoadingDispatchPage'
import SupplierPaymentPage from './pages/transactions/SupplierPaymentPage'
import LabourAttendancePage from './pages/transactions/LabourAttendancePage'
import CashBankExpensePage from './pages/transactions/CashBankExpensePage'
import CustomerReceiptPage from './pages/transactions/CustomerReceiptPage'
import PurchaseRegisterPage from './pages/reports/PurchaseRegisterPage'
import SalesRegisterPage from './pages/reports/SalesRegisterPage'
import SupplierStatementPage from './pages/reports/SupplierStatementPage'
import CustomerStatementPage from './pages/reports/CustomerStatementPage'
import LabourAttendanceReportPage from './pages/reports/LabourAttendanceReportPage'
import PendingDispatchReportPage from './pages/reports/PendingDispatchReportPage'
import ProfitLossStatementPage from './pages/reports/ProfitLossStatementPage'
import OutstandingReportPage from './pages/reports/OutstandingReportPage'
import ResourcesPage from './pages/settings/ResourcesPage'
import BagPurchasePage from './pages/masters/BagPurchasePage'
import OrganizationMasterPage from './pages/masters/OrganizationMasterPage'
import RolesMasterPage from './pages/masters/RolesMasterPage'
import UserMasterPage from './pages/masters/UserMasterPage'
import UserPermissionPage from './pages/masters/UserPermissionPage'
import BranchesMasterPage from './pages/masters/BranchesMasterPage'
import EditProfilePage from './pages/Profile/EditProfilePage'
import ChangePasswordPage from './pages/Profile/ChangePasswordPage'
import RegisterPage from './pages/Auth/RegisterPage'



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
    <HashRouter>
      <Toaster position="top-right" richColors />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
         <Route path="/register" element={<RegisterPage />} />

        <Route
          path="/"
          element={
            <RequireAuth>
              <MainLayout />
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

          {/* Reports */}
          <Route path="reports/purchase-register" element={<PermissionGuard module="purchase-register"><PurchaseRegisterPage /></PermissionGuard>} />
          <Route path="reports/sales-register" element={<PermissionGuard module="sales-register"><SalesRegisterPage /></PermissionGuard>} />
          <Route path="reports/supplier-statement" element={<PermissionGuard module="supplier-statement"><SupplierStatementPage /></PermissionGuard>} />
          <Route path="reports/customer-statement" element={<PermissionGuard module="customer-statement"><CustomerStatementPage /></PermissionGuard>} />
          <Route path="reports/labour-attendance" element={<PermissionGuard module="labour-attendance-report"><LabourAttendanceReportPage /></PermissionGuard>} />
          <Route path="reports/pending-dispatch" element={<PermissionGuard module="pending-dispatch"><PendingDispatchReportPage /></PermissionGuard>} />
          <Route path="reports/profit-loss" element={<PermissionGuard module="profit-loss"><ProfitLossStatementPage /></PermissionGuard>} />
          <Route path="reports/outstanding" element={<PermissionGuard module="outstanding"><OutstandingReportPage /></PermissionGuard>} />
          <Route path="settings/resources" element={<PermissionGuard module="resources"><ResourcesPage /></PermissionGuard>} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </HashRouter>
  )
}