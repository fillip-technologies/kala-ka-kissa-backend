import { ADMIN_ENDPOINTS } from '../shared/apiEndpoints.js';
import { Router } from 'express';
import { requireSuperadmin } from '../utils/ownership.js';
import userController from '../controllers/userController.js';
const router = Router();
const controller = userController();
router.get(ADMIN_ENDPOINTS.USERS, requireSuperadmin, controller.index);
router.post(ADMIN_ENDPOINTS.USERS_BY_ID_STATUS, requireSuperadmin, controller.status);
export default router;
