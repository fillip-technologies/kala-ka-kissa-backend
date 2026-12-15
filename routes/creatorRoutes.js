import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import { protect } from '../middleware/auth.js';
import { PUBLIC_ENDPOINTS } from '../shared/apiEndpoints.js';
import creatorController from '../controllers/creatorController.js';

const router = Router();
const controller = creatorController();
const limit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 40 });
const images = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 4, fields: 0 },
}).array('images', 4);

router.post(PUBLIC_ENDPOINTS.CREATOR_IMAGES, protect('user'), limit, images, controller.uploadImages);
router.get(PUBLIC_ENDPOINTS.CREATOR_SUBMISSIONS, protect('user'), controller.mine);
router.post(PUBLIC_ENDPOINTS.CREATOR_SUBMISSIONS, protect('user'), limit, controller.store);

export default router;
