import { ADMIN_ENDPOINTS } from '../shared/apiEndpoints.js';
import { Router } from 'express';
import { requireSuperadmin } from '../utils/ownership.js';
import { siteUpload } from '../middleware/siteUpload.js';
import podcastController from '../controllers/podcastController.js';
const router = Router();
const controller = podcastController();

// /edit/new is declared before /edit/:id so Create has its own handler.
router.get(ADMIN_ENDPOINTS.SITE_PODCASTS, requireSuperadmin, controller.index);
router.get(ADMIN_ENDPOINTS.SITE_PODCASTS_EDIT_NEW, requireSuperadmin, controller.create);
router.post(ADMIN_ENDPOINTS.SITE_PODCASTS_EDIT_NEW, requireSuperadmin, siteUpload, controller.store);
router.get(ADMIN_ENDPOINTS.SITE_PODCASTS_EDIT_BY_ID, requireSuperadmin, controller.edit);
router.post(ADMIN_ENDPOINTS.SITE_PODCASTS_EDIT_BY_ID, requireSuperadmin, siteUpload, controller.update);
router.post(ADMIN_ENDPOINTS.SITE_PODCASTS_BY_ID_TOGGLE, requireSuperadmin, controller.toggle);
router.post(ADMIN_ENDPOINTS.SITE_PODCASTS_BY_ID_DELETE, requireSuperadmin, controller.destroy);
export default router;
