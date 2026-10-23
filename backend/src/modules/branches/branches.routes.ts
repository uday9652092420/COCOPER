/**
 * @file branches.routes.ts
 * @description Routes for the User Branches module.
 */

import express from 'express';
import { requireModulePermission } from '../../middleware/modulePermission.js';
import {
  createBranchHandler,
  deleteBranchHandler,
  getBranchHandler,
  getNextBranchCodeHandler,
  getUserBranchesHandler,
  listMyAssignedBranchesHandler,
  listBranchesHandler,
  setUserBranchesHandler,
  updateBranchHandler,
} from './branches.controller.js';

const router = express.Router();

router.get('/', requireModulePermission('branches', 'read'), listBranchesHandler);
router.get('/my-branches', listMyAssignedBranchesHandler);
router.get('/next-code', requireModulePermission('branches', 'create'), getNextBranchCodeHandler);
router.get('/user-branches/:userId', requireModulePermission('branches', 'read'), getUserBranchesHandler);
router.put('/user-branches/:userId', requireModulePermission('branches', 'edit'), setUserBranchesHandler);
router.get('/:id', requireModulePermission('branches', 'read'), getBranchHandler);
router.post('/', requireModulePermission('branches', 'create'), createBranchHandler);
router.put('/:id', requireModulePermission('branches', 'edit'), updateBranchHandler);
router.delete('/:id', requireModulePermission('branches', 'delete'), deleteBranchHandler);

export default router;
