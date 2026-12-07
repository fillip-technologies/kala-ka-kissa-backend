import { PUBLIC_ENDPOINTS } from '../shared/apiEndpoints.js';
import { Router } from 'express';
import { publicFormLimit } from '../middleware/publicFormLimit.js';
import { coverUpload } from '../middleware/siteUpload.js';
import submissionController from '../controllers/submissionController.js';
const router = Router();
const controller = submissionController();
router.post(PUBLIC_ENDPOINTS.OPPORTUNITY_SUBMISSIONS, publicFormLimit, coverUpload, controller.store);
export default router;
