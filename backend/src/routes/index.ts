import { Router } from 'express';
import healthRoutes from '../modules/health/health.routes.js';
import warehouseRoutes from '../modules/warehouse/warehouse.routes.js';
import itemRoutes from "../modules/item/item.routes.js";
import gunnyBagRoutes from "../modules/gunnybag/gunnybag.routes.js";
import supplierRoutes from "../modules/suppliers/supplier.routes.js";
import customerRoutes from "../modules/customer/customer.routes.js";
import customerReceiptRoutes from "../modules/customer-receipts/customerReceipt.routes.js";
import labourStaffRoutes from "../modules/labourstaff/labourstaff.routes.js";
import bagPurchaseRoutes from "../modules/bagpurchase/bagpurchase.routes.js";
import registerRoutes from "../modules/register/register.routes.js";
import organizationRoutes from "../modules/organization/organization.routes.js";
import { listAvailableOrganizationsHandler } from "../modules/organization/organization.admin.controller.js";
import authRoutes from "../modules/auth/auth.routes.js";
import dashboardRoutes from "../modules/dashboard/dashboard.routes.js";
import rolesRoutes from "../modules/roles/roles.routes.js";
import branchesRoutes from "../modules/branches/branches.routes.js";
import usersRoutes from "../modules/users/users.routes.js";
import profileRoutes from "../modules/profile/profile.routes.js";
import purchaseOrderRoutes from "../modules/purchase-orders/purchaseOrder.routes.js";
import purchaseInvoiceRoutes from "../modules/purchase-invoices/purchaseInvoice.routes.js";
import salesOrderRoutes from "../modules/sales-orders/salesOrder.routes.js";
import directSaleRoutes from "../modules/direct-sales/directSale.routes.js";
import supplierPaymentRoutes from "../modules/supplier-payments/supplierPayment.routes.js";
import accountsPayablePaymentRoutes from "../modules/accounts-payable-payments/accountsPayablePayment.routes.js";
import labourAttendanceRoutes from "../modules/labour-attendance/labourAttendance.routes.js";
import loadingDispatchRoutes from "../modules/loading-dispatch/loadingDispatch.routes.js";
import cashBankExpenseRoutes from "../modules/cash-bank-expenses/cashBankExpense.routes.js";
import profitLossRoutes from "../modules/profit-loss/profitLoss.routes.js";
import mobileRoutes from "../modules/mobile/mobile.routes.js";
import resourcesRoutes from "../modules/resources/resources.routes.js";
import financeRoutes from "../modules/finance/finance.routes.js";
import uomRoutes from "../modules/uom/uom.routes.js";
import { requireMobileAppCapability } from '../middleware/mobileAppCapability.js';
import { requireSuperAdmin } from '../middleware/requireSuperAdmin.js';
import { requireOrganizationScope } from '../utils/requestScope.js';

const router = Router();

router.use(requireMobileAppCapability);

router.use('/health', healthRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/warehouses', requireOrganizationScope, warehouseRoutes);
router.use("/items", requireOrganizationScope, itemRoutes);
router.use("/gunny-bags", requireOrganizationScope, gunnyBagRoutes);
router.use("/suppliers", requireOrganizationScope, supplierRoutes);
router.use("/customers", requireOrganizationScope, customerRoutes);
router.use("/customer-receipts", requireOrganizationScope, customerReceiptRoutes);
router.use( "/labour-staff", requireOrganizationScope, labourStaffRoutes);
router.use(
  "/bag-purchases",
  requireOrganizationScope,
  bagPurchaseRoutes
);
router.use(
  "/auth",
  registerRoutes
);
router.use(
  "/auth",
  authRoutes
);
router.get('/organizations/available', requireSuperAdmin, listAvailableOrganizationsHandler);
router.use(
  "/organizations",
  requireOrganizationScope,
  organizationRoutes
);
router.use(
  "/roles",
  requireOrganizationScope,
  rolesRoutes
);
router.use(
  "/branches",
  requireOrganizationScope,
  branchesRoutes
);
router.use(
  "/users",
  requireOrganizationScope,
  usersRoutes
);
router.use(
  "/profile",
  profileRoutes
);
router.use(
  "/purchase-orders",
  requireOrganizationScope,
  purchaseOrderRoutes
);
router.use(
  "/purchase-invoices",
  requireOrganizationScope,
  purchaseInvoiceRoutes
);
router.use(
  "/sales-orders",
  requireOrganizationScope,
  salesOrderRoutes
);
router.use("/direct-sales", requireOrganizationScope, directSaleRoutes);
router.use("/supplier-payments", requireOrganizationScope, supplierPaymentRoutes);
router.use("/accounts-payable/payments", requireOrganizationScope, accountsPayablePaymentRoutes);
router.use("/labour-attendance", requireOrganizationScope, labourAttendanceRoutes);
router.use("/loading-dispatch", requireOrganizationScope, loadingDispatchRoutes);
router.use("/cash-bank-expenses", requireOrganizationScope, cashBankExpenseRoutes);
router.use("/profit-loss", requireOrganizationScope, profitLossRoutes);
router.use("/mobile", requireOrganizationScope, mobileRoutes);
router.use("/resources", requireOrganizationScope, resourcesRoutes);
router.use("/finance", requireOrganizationScope, financeRoutes);
router.use("/inventory/uoms", requireOrganizationScope, uomRoutes);
export default router;
