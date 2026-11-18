import { Router } from 'express';
import { requireModulePermission } from '../../middleware/modulePermission.js';
import {
  createPaymentHandler,
  getNextPaymentNumberHandler,
  listLookupsHandler,
  listPaymentsHandler,
  listSupplierInvoicesHandler,
} from './accountsPayablePayment.controller.js';

const router = Router();

router.get('/', requireModulePermission('accounts-payable-payments', 'read'), listPaymentsHandler);
router.get('/lookups', requireModulePermission('accounts-payable-payments', 'read'), listLookupsHandler);
router.get('/next-number', requireModulePermission('accounts-payable-payments', 'read'), getNextPaymentNumberHandler);
router.get('/invoices', requireModulePermission('accounts-payable-payments', 'read'), listSupplierInvoicesHandler);
router.post('/', requireModulePermission('accounts-payable-payments', 'create'), createPaymentHandler);

export default router;
