import { PUBLIC_ENDPOINTS } from '../shared/apiEndpoints.js';
import { Router } from 'express';
import { publicFormLimit } from '../middleware/publicFormLimit.js';
import { sampleUpload } from '../middleware/siteUpload.js';
import applicationController from '../controllers/applicationController.js';
const router = Router();
const controller = applicationController();
router.post(PUBLIC_ENDPOINTS.OPPORTUNITIES_BY_SLUG_APPLICATIONS, publicFormLimit, sampleUpload, controller.store);
export default router;
