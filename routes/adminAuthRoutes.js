import { ADMIN_ENDPOINTS } from '../shared/apiEndpoints.js';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { protect } from '../middleware/auth.js';
import adminAuthController from '../controllers/adminAuthController.js';
const router = Router();
const controller = adminAuthController();
const loginLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: {
    message: 'Too many attempts. Try again later.'
  }
});
router.post(ADMIN_ENDPOINTS.LOGIN, loginLimit, controller.login);
router.get(ADMIN_ENDPOINTS.ME, protect('admin'), controller.me);
router.post(ADMIN_ENDPOINTS.LOGOUT, protect('admin'), controller.logout);
export default router;
