import { ADMIN_ENDPOINTS } from '../shared/apiEndpoints.js';
import { Router } from 'express';
import { requireSuperadmin } from '../utils/ownership.js';
import { siteUpload } from '../middleware/siteUpload.js';
import eventController from '../controllers/eventController.js';
const router = Router();
const controller = eventController();

// /edit/new is declared before /edit/:id so Create has its own handler.
router.get(ADMIN_ENDPOINTS.SITE_EVENTS, controller.index);
router.get(ADMIN_ENDPOINTS.SITE_EVENTS_EDIT_NEW, controller.create);
router.post(ADMIN_ENDPOINTS.SITE_EVENTS_EDIT_NEW, siteUpload, controller.store);
router.get(ADMIN_ENDPOINTS.SITE_EVENTS_EDIT_BY_ID, controller.edit);
router.post(ADMIN_ENDPOINTS.SITE_EVENTS_EDIT_BY_ID, siteUpload, controller.update);
router.post(ADMIN_ENDPOINTS.SITE_EVENTS_BY_ID_TOGGLE, requireSuperadmin, controller.toggle);
router.post(ADMIN_ENDPOINTS.SITE_EVENTS_BY_ID_DELETE, controller.destroy);
export default router;
