import { Router } from 'express';
import { requireSuperAdmin } from '../../middleware/requireSuperAdmin.js';
import { getSuperAdminDashboardSummaryHandler } from './dashboard.controller.js';

const router = Router();

router.get('/summary', requireSuperAdmin, getSuperAdminDashboardSummaryHandler);

export default router;
