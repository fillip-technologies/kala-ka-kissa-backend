import { ADMIN_ENDPOINTS } from '../shared/apiEndpoints.js';
// Stories of Artists. Login is checked in routes/admin.js before this router runs.
import { Router } from 'express';
import { requireSuperadmin } from '../utils/ownership.js';
import { catalogUpload } from '../middleware/catalogUpload.js';
import artistStoryController from '../controllers/artistStoryController.js';
const router = Router();
const controller = artistStoryController();
router.get(ADMIN_ENDPOINTS.ARTIST_STORIES, controller.index);
router.get(ADMIN_ENDPOINTS.ARTIST_STORIES_CREATE, controller.create);
router.post(ADMIN_ENDPOINTS.ARTIST_STORIES_CREATE, catalogUpload, controller.store);
router.get(ADMIN_ENDPOINTS.ARTIST_STORIES_BY_ID_EDIT, controller.edit);
router.post(ADMIN_ENDPOINTS.ARTIST_STORIES_BY_ID_EDIT, catalogUpload, controller.update);
router.post(ADMIN_ENDPOINTS.ARTIST_STORIES_BY_ID_STATUS, requireSuperadmin, controller.status);
export default router;
