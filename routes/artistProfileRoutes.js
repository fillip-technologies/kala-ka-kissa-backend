import { ADMIN_ENDPOINTS } from '../shared/apiEndpoints.js';
// Artist Profiles. Login is checked in routes/admin.js before this router runs.
import { Router } from 'express';
import { requireSuperadmin } from '../utils/ownership.js';
import { catalogUpload } from '../middleware/catalogUpload.js';
import artistProfileController from '../controllers/artistProfileController.js';
const router = Router();
const controller = artistProfileController();
router.get(ADMIN_ENDPOINTS.ARTIST_PROFILES, controller.index);
router.get(ADMIN_ENDPOINTS.ARTIST_PROFILES_CREATE, controller.create);
router.post(ADMIN_ENDPOINTS.ARTIST_PROFILES_CREATE, catalogUpload, controller.store);
router.get(ADMIN_ENDPOINTS.ARTIST_PROFILES_BY_ID_EDIT, controller.edit);
router.post(ADMIN_ENDPOINTS.ARTIST_PROFILES_BY_ID_EDIT, catalogUpload, controller.update);
router.post(ADMIN_ENDPOINTS.ARTIST_PROFILES_BY_ID_STATUS, requireSuperadmin, controller.status);
export default router;
