import { ADMIN_ENDPOINTS } from '../shared/apiEndpoints.js';
import { Router } from 'express';
import { requireSuperadmin } from '../utils/ownership.js';
import myController from '../controllers/myController.js';
const router = Router();
const controller = myController();
router.get(ADMIN_ENDPOINTS.MYTESTROUTE, requireSuperadmin, controller.index);
export default router;
