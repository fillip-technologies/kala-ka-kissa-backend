import { CALLBACK_ENDPOINTS } from '../shared/apiEndpoints.js';
// Mounted before originGuard: gateway callbacks are cross-site server requests.
// They can only trigger authenticated gateway re-fetches; request status is never trusted.
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import paymentController from '../controllers/paymentController.js';
const router = Router();
const controller = paymentController();
router.use(rateLimit({ windowMs: 60000, limit: 200 }));
router.post(CALLBACK_ENDPOINTS.WEBHOOKS_BY_GATEWAY, controller.webhook);
router.get(CALLBACK_ENDPOINTS.BY_REFERENCE, controller.callback);
router.post(CALLBACK_ENDPOINTS.BY_REFERENCE, controller.callback);
export default router;
