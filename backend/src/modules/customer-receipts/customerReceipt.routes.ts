import { Router } from 'express';
import { requireModulePermission } from '../../middleware/modulePermission.js';
import {
  createCustomerReceiptHandler,
  deleteCustomerReceiptHandler,
  getCumulativeCustomerReceiptSummaryHandler,
  getCustomerReceiptsByCustomerHandler,
  getNextCustomerReceiptNoHandler,
  listCustomerReceiptsHandler,
  updateCustomerReceiptHandler,
  approveCustomerReceiptHandler,
  approveSupplierReceiptHandler,
  createSupplierReceiptHandler,
  deleteSupplierReceiptHandler,
  getNextSupplierReceiptNoHandler,
  listSupplierReceiptsHandler,
  updateSupplierReceiptHandler,
} from './customerReceipt.controller.js';

const router = Router();

router.get('/', requireModulePermission('customer-receipt', 'read'), listCustomerReceiptsHandler);
router.get('/next-no', requireModulePermission('customer-receipt', 'read'), getNextCustomerReceiptNoHandler);
router.get('/suppliers', requireModulePermission('customer-receipt', 'read'), listSupplierReceiptsHandler);
router.get('/suppliers/next-no', requireModulePermission('customer-receipt', 'read'), getNextSupplierReceiptNoHandler);
router.get('/cumulative/:customerId', requireModulePermission('customer-receipt', 'read'), getCumulativeCustomerReceiptSummaryHandler);
router.get('/customer/:customerId', requireModulePermission('customer-receipt', 'read'), getCustomerReceiptsByCustomerHandler);
router.post('/', requireModulePermission('customer-receipt', 'create'), createCustomerReceiptHandler);
router.post('/suppliers', requireModulePermission('customer-receipt', 'create'), createSupplierReceiptHandler);
router.put('/suppliers/:id', requireModulePermission('customer-receipt', 'edit'), updateSupplierReceiptHandler);
router.post('/suppliers/:id/approve', requireModulePermission('customer-receipt', 'approve'), approveSupplierReceiptHandler);
router.delete('/suppliers/:id', requireModulePermission('customer-receipt', 'delete'), deleteSupplierReceiptHandler);
router.put('/:id', requireModulePermission('customer-receipt', 'edit'), updateCustomerReceiptHandler);
router.post('/:id/approve', requireModulePermission('customer-receipt', 'approve'), approveCustomerReceiptHandler);
router.delete('/:id', requireModulePermission('customer-receipt', 'delete'), deleteCustomerReceiptHandler);

export default router;
