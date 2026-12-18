import { PUBLIC_ENDPOINTS } from '../shared/apiEndpoints.js';
import { Router } from 'express';
import { publicFormLimit } from '../middleware/publicFormLimit.js';
import feedbackController from '../controllers/feedbackController.js';
const router = Router();
const controller = feedbackController();
router.post(PUBLIC_ENDPOINTS.FEEDBACK, publicFormLimit, controller.store);
export default router;
