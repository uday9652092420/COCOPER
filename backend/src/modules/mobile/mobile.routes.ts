import express from 'express';
import { requireModulePermission } from '../../middleware/modulePermission.js';
import {
	checkoutMobileAttendanceHandler,
	createMobileAttendanceHandler,
	getTodayMobileAttendanceHandler,
	getMobileBootstrapHandler,
	listAssignedAttendanceBranchesHandler,
	listMobileAttendanceHandler,
	legacyCheckoutMobileAttendanceHandler,
	legacyCreateMobileAttendanceHandler,
} from './mobile.controller.js';
import { mobileApiErrorHandler } from './mobileApiError.js';

const router = express.Router();

router.get('/bootstrap', getMobileBootstrapHandler);
router.get('/attendance-branches', requireModulePermission('mobile-app', 'labour-attendance'), listAssignedAttendanceBranchesHandler);
router.get('/labour-attendance/today', requireModulePermission('mobile-app', 'labour-attendance'), getTodayMobileAttendanceHandler);
router.post('/labour-attendance/check-in', requireModulePermission('mobile-app', 'labour-attendance'), createMobileAttendanceHandler);
router.post('/labour-attendance/check-out', requireModulePermission('mobile-app', 'labour-attendance'), checkoutMobileAttendanceHandler);
router.get('/labour-attendance', requireModulePermission('mobile-app', 'labour-attendance'), listMobileAttendanceHandler);
router.post('/labour-attendance', requireModulePermission('mobile-app', 'labour-attendance'), legacyCreateMobileAttendanceHandler);
router.patch('/labour-attendance/:id/checkout', requireModulePermission('mobile-app', 'labour-attendance'), legacyCheckoutMobileAttendanceHandler);
router.use(mobileApiErrorHandler);

export default router;