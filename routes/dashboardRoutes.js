import { ADMIN_ENDPOINTS } from '../shared/apiEndpoints.js';
import { Router } from 'express';
import dashboardController from '../controllers/dashboardController.js';
const router = Router();
const controller = dashboardController();
router.get(ADMIN_ENDPOINTS.ROOT, controller.index);
export default router;
