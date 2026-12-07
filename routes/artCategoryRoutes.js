import { ADMIN_ENDPOINTS } from '../shared/apiEndpoints.js';
// Art Categories. Login is checked in routes/admin.js before this router runs.
import { Router } from 'express';
import { catalogUpload } from '../middleware/catalogUpload.js';
import artCategoryController from '../controllers/artCategoryController.js';
const router = Router();
const controller = artCategoryController();
router.get(ADMIN_ENDPOINTS.ART_CATEGORY, controller.index);
router.get(ADMIN_ENDPOINTS.ART_CATEGORY_CREATE, controller.create);
router.post(ADMIN_ENDPOINTS.ART_CATEGORY_CREATE, catalogUpload, controller.store);
router.get(ADMIN_ENDPOINTS.ART_CATEGORY_BY_ID_EDIT, controller.edit);
router.post(ADMIN_ENDPOINTS.ART_CATEGORY_BY_ID_EDIT, catalogUpload, controller.update);
router.post(ADMIN_ENDPOINTS.ART_CATEGORY_BY_ID_STATUS, controller.status);
export default router;
