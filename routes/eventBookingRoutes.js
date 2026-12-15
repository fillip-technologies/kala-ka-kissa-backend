import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { protect } from '../middleware/auth.js';
import { PUBLIC_ENDPOINTS } from '../shared/apiEndpoints.js';
import eventBookingController from '../controllers/eventBookingController.js';
const router = Router(), controller = eventBookingController();
router.post(PUBLIC_ENDPOINTS.EVENT_BOOK, protect('user'), rateLimit({ windowMs: 60000, limit: 20 }), controller.store);
router.get(PUBLIC_ENDPOINTS.EVENT_BOOKINGS, protect('user'), controller.mine);
export default router;
