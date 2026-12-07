import { ADMIN_ENDPOINTS } from '../shared/apiEndpoints.js';
import { Router } from 'express';
import { requireSuperadmin } from '../utils/ownership.js';
import { siteUpload } from '../middleware/siteUpload.js';
import eventController from '../controllers/eventController.js';
const router = Router();
const controller = eventController();

// /edit/new is declared before /edit/:id so Create has its own handler.
router.get(ADMIN_ENDPOINTS.SITE_EVENTS, requireSuperadmin, controller.index);
router.get(ADMIN_ENDPOINTS.SITE_EVENTS_EDIT_NEW, requireSuperadmin, controller.create);
router.post(ADMIN_ENDPOINTS.SITE_EVENTS_EDIT_NEW, requireSuperadmin, siteUpload, controller.store);
router.get(ADMIN_ENDPOINTS.SITE_EVENTS_EDIT_BY_ID, requireSuperadmin, controller.edit);
router.post(ADMIN_ENDPOINTS.SITE_EVENTS_EDIT_BY_ID, requireSuperadmin, siteUpload, controller.update);
router.post(ADMIN_ENDPOINTS.SITE_EVENTS_BY_ID_TOGGLE, requireSuperadmin, controller.toggle);
router.post(ADMIN_ENDPOINTS.SITE_EVENTS_BY_ID_DELETE, requireSuperadmin, controller.destroy);
export default router;
