import { ADMIN_ENDPOINTS } from '../shared/apiEndpoints.js';
// Art Products. Login is checked in routes/admin.js before this router runs.
import { Router } from 'express';
import { requireSuperadmin } from '../utils/ownership.js';
import { catalogUpload } from '../middleware/catalogUpload.js';
import artProductController from '../controllers/artProductController.js';
const router = Router();
const controller = artProductController();
router.get(ADMIN_ENDPOINTS.ART_PRODUCTS, controller.index);
router.get(ADMIN_ENDPOINTS.ART_PRODUCTS_CREATE, controller.create);
router.post(ADMIN_ENDPOINTS.ART_PRODUCTS_CREATE, catalogUpload, controller.store);
router.get(ADMIN_ENDPOINTS.ART_PRODUCTS_BY_ID_EDIT, controller.edit);
router.post(ADMIN_ENDPOINTS.ART_PRODUCTS_BY_ID_EDIT, catalogUpload, controller.update);
router.post(ADMIN_ENDPOINTS.ART_PRODUCTS_BY_ID_STATUS, requireSuperadmin, controller.status);
export default router;
