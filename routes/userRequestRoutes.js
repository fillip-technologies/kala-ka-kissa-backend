import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import { protect } from '../middleware/auth.js';
import { PUBLIC_ENDPOINTS } from '../shared/apiEndpoints.js';
import requestTypeController from '../controllers/requestTypeController.js';
import userRequestController from '../controllers/userRequestController.js';
const router = Router(),
  controller = userRequestController();
const limit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30 });
const images = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 6, fields: 0 },
}).array('images', 6);
router.get(PUBLIC_ENDPOINTS.REQUEST_TYPES, requestTypeController().publicIndex);
// Keep fixed routes before /:id and require the existing customer session.
router.get(PUBLIC_ENDPOINTS.REQUEST_OPTIONS, protect('user'), controller.options);
router.post(
  PUBLIC_ENDPOINTS.REQUEST_IMAGES,
  protect('user'),
  limit,
  images,
  controller.upload,
);
router.post(PUBLIC_ENDPOINTS.REQUESTS, protect('user'), limit, controller.store);
router.get(PUBLIC_ENDPOINTS.REQUESTS, protect('user'), controller.mine);
router.get(PUBLIC_ENDPOINTS.REQUEST_BY_ID, protect('user'), controller.showMine);
router.post(PUBLIC_ENDPOINTS.REQUEST_CANCEL, protect('user'), controller.cancel);
router.put(PUBLIC_ENDPOINTS.REQUEST_LISTING, protect('user'), controller.updateListing);
export default router;
