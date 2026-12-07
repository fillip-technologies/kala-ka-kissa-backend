import { PUBLIC_ENDPOINTS } from '../shared/apiEndpoints.js';
import { Router } from 'express';
import { publicFormLimit } from '../middleware/publicFormLimit.js';
import enquiryController from '../controllers/enquiryController.js';
const router = Router();
const controller = enquiryController();
router.post(PUBLIC_ENDPOINTS.ENQUIRIES, publicFormLimit, controller.store);
export default router;
