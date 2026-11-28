import { Router } from 'express';
import { requireModulePermission } from '../../middleware/modulePermission.js';
import {
  approveSupplierPaymentHandler,
  createSupplierPaymentHandler,
  deleteSupplierPaymentHandler,
  getCumulativeSupplierPaymentSummaryHandler,
  getNextSupplierPaymentNoHandler,
  listSupplierPaymentBankAccountsHandler,
  listSupplierPaymentCustomerInvoicesHandler,
  listSupplierPaymentsHandler,
  updateSupplierPaymentHandler,
} from './supplierPayment.controller.js';

const router = Router();

router.get('/', requireModulePermission('supplier-payment', 'read', ['supplier-statement']), listSupplierPaymentsHandler);
router.get('/bank-accounts', requireModulePermission('supplier-payment', 'read'), listSupplierPaymentBankAccountsHandler);
router.get('/customer-invoices/:customerId', requireModulePermission('supplier-payment', 'read'), listSupplierPaymentCustomerInvoicesHandler);
router.get('/next-no', requireModulePermission('supplier-payment', 'read'), getNextSupplierPaymentNoHandler);
router.get('/cumulative/:supplierId', requireModulePermission('supplier-payment', 'read'), getCumulativeSupplierPaymentSummaryHandler);
router.post('/', requireModulePermission('supplier-payment', 'create'), createSupplierPaymentHandler);
router.put('/:id', requireModulePermission('supplier-payment', 'edit'), updateSupplierPaymentHandler);
router.post('/:id/approve', requireModulePermission('supplier-payment', 'approve'), approveSupplierPaymentHandler);
router.delete('/:id', requireModulePermission('supplier-payment', 'delete'), deleteSupplierPaymentHandler);

export default router;
