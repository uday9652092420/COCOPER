import { Router } from 'express';
import { requireModulePermission } from '../../middleware/modulePermission.js';
import {
  getLanguagesHandler,
  getLabelsHandler,
  getScreensHandler,
  getTranslationsHandler,
  saveLabelsHandler,
} from './resources.controller.js';

const router = Router();

router.get('/languages', getLanguagesHandler);
router.get('/screens', requireModulePermission('resources', 'read'), getScreensHandler);
router.get('/labels', requireModulePermission('resources', 'read'), getLabelsHandler);
router.get('/translations', getTranslationsHandler);
router.put('/labels', requireModulePermission('resources', 'edit'), saveLabelsHandler);
router.post('/import', requireModulePermission('resources', 'edit'), saveLabelsHandler);

export default router;