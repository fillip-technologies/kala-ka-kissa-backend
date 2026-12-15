import { ADMIN_ENDPOINTS } from '../shared/apiEndpoints.js';
// Craft Products. Login is checked in routes/admin.js before this router runs.
import { Router } from 'express';
import { requireSuperadmin } from '../utils/ownership.js';
import { catalogUpload } from '../middleware/catalogUpload.js';
import craftProductController from '../controllers/craftProductController.js';
const router = Router();
const controller = craftProductController();
router.get(ADMIN_ENDPOINTS.CRAFT_PRODUCTS, controller.index);
router.get(ADMIN_ENDPOINTS.CRAFT_PRODUCTS_CREATE, controller.create);
router.post(ADMIN_ENDPOINTS.CRAFT_PRODUCTS_CREATE, catalogUpload, controller.store);
router.get(ADMIN_ENDPOINTS.CRAFT_PRODUCTS_BY_ID_EDIT, controller.edit);
router.post(ADMIN_ENDPOINTS.CRAFT_PRODUCTS_BY_ID_EDIT, catalogUpload, controller.update);
router.post(ADMIN_ENDPOINTS.CRAFT_PRODUCTS_BY_ID_STATUS, requireSuperadmin, controller.status);
export default router;
