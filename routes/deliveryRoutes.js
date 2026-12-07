import { PUBLIC_ENDPOINTS } from '../shared/apiEndpoints.js';
import { Router } from 'express';
import deliveryController from '../controllers/deliveryController.js';
const router = Router();
const controller = deliveryController();
router.get(PUBLIC_ENDPOINTS.DELIVERY_PINCODES_BY_PINCODE, controller.checkPincode);
export default router;
