import { ADMIN_ENDPOINTS } from '../shared/apiEndpoints.js';
// Craft Categories. Login is checked in routes/admin.js before this router runs.
import { Router } from 'express';
import { catalogUpload } from '../middleware/catalogUpload.js';
import craftCategoryController from '../controllers/craftCategoryController.js';
const router = Router();
const controller = craftCategoryController();
router.get(ADMIN_ENDPOINTS.CRAFT_CATEGORIES, controller.index);
router.get(ADMIN_ENDPOINTS.CRAFT_CATEGORIES_CREATE, controller.create);
router.post(ADMIN_ENDPOINTS.CRAFT_CATEGORIES_CREATE, catalogUpload, controller.store);
router.get(ADMIN_ENDPOINTS.CRAFT_CATEGORIES_BY_ID_EDIT, controller.edit);
router.post(ADMIN_ENDPOINTS.CRAFT_CATEGORIES_BY_ID_EDIT, catalogUpload, controller.update);
router.post(ADMIN_ENDPOINTS.CRAFT_CATEGORIES_BY_ID_STATUS, controller.status);
export default router;
