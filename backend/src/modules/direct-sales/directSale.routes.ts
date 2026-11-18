import { Router } from 'express'
import { requireModulePermission } from '../../middleware/modulePermission.js'
import { approveDirectSaleHandler, createDirectSaleHandler, deleteDirectSaleHandler, getDirectSaleVoucherHandler, listDirectSalesHandler, postDirectSaleVoucherHandler, updateDirectSaleHandler } from './directSale.controller.js'

const router = Router()
router.get('/', requireModulePermission('sales', 'read'), listDirectSalesHandler)
router.post('/', requireModulePermission('sales', 'create'), createDirectSaleHandler)
router.put('/:id', requireModulePermission('sales', 'edit'), updateDirectSaleHandler)
router.post('/:id/approve', requireModulePermission('sales', 'approve'), approveDirectSaleHandler)
router.get('/:id/voucher', requireModulePermission('sales', 'read'), getDirectSaleVoucherHandler)
router.post('/:id/post', requireModulePermission('sales', 'approve'), postDirectSaleVoucherHandler)
router.delete('/:id', requireModulePermission('sales', 'delete'), deleteDirectSaleHandler)

export default router