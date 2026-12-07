import { PUBLIC_ENDPOINTS } from '../shared/apiEndpoints.js';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { protect } from '../middleware/auth.js';
import { signupRules, loginRules, validate } from '../middleware/publicAuthValidation.js';
import authController from '../controllers/authController.js';
const router = Router();
const controller = authController();
const loginLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: 'Too many attempts. Try again later.'
  }
});
router.post(PUBLIC_ENDPOINTS.AUTH_SIGNUP, loginLimit, signupRules, validate, controller.signup);
router.post(PUBLIC_ENDPOINTS.AUTH_LOGIN, loginLimit, loginRules, validate, controller.login);
router.get(PUBLIC_ENDPOINTS.AUTH_ME, protect('user'), controller.me);
router.post(PUBLIC_ENDPOINTS.AUTH_LOGOUT, controller.logout);
export default router;
