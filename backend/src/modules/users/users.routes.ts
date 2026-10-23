/**
 * @file users.routes.ts
 * @description Routes for the User Master module.
 */

import express from 'express';
import { requireModulePermission } from '../../middleware/modulePermission.js';
import {
  createUserHandler,
  deleteUserHandler,
  getPermissionOptionsHandler,
  getUserHandler,
  getUserPermissionsHandler,
  listUsersHandler,
  setUserPermissionsHandler,
  updateUserHandler,
} from './users.controller.js';

const router = express.Router();

router.get('/', requireModulePermission('users', 'read'), listUsersHandler);
router.get('/permission-options', requireModulePermission('users', 'read'), getPermissionOptionsHandler);
router.get('/:id', requireModulePermission('users', 'read'), getUserHandler);
router.get('/:id/permissions', requireModulePermission('users', 'read'), getUserPermissionsHandler);
router.put('/:id/permissions', requireModulePermission('users', 'edit'), setUserPermissionsHandler);
router.post('/', requireModulePermission('users', 'create'), createUserHandler);
router.put('/:id', requireModulePermission('users', 'edit'), updateUserHandler);
router.delete('/:id', requireModulePermission('users', 'delete'), deleteUserHandler);

export default router;
