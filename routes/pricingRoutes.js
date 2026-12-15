import { Router } from 'express';
import { protect } from '../middleware/auth.js';
import { PUBLIC_ENDPOINTS } from '../shared/apiEndpoints.js';
import pricingController from '../controllers/pricingController.js';

const router = Router();
router.post(PUBLIC_ENDPOINTS.PRICING_PREVIEW, protect('user'), pricingController().preview);
export default router;
