import { ADMIN_ENDPOINTS } from '../shared/apiEndpoints.js';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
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
const kycUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 2, fields: 30 },
}).fields([
  { name: 'aadharImage', maxCount: 1 },
  { name: 'panImage', maxCount: 1 },
]);
router.post(ADMIN_ENDPOINTS.LOGIN, loginLimit, controller.login);
router.post(ADMIN_ENDPOINTS.REGISTER, loginLimit, kycUpload, controller.register);
router.get(ADMIN_ENDPOINTS.ME, protect('admin'), controller.me);
router.get(ADMIN_ENDPOINTS.KYC, protect('admin'), controller.getKyc);
router.post(ADMIN_ENDPOINTS.KYC, protect('admin'), kycUpload, controller.submitKyc);
router.post(ADMIN_ENDPOINTS.LOGOUT, protect('admin'), controller.logout);
export default router;
