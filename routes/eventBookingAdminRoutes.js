import { Router } from 'express';
import { requireSuperadmin } from '../utils/ownership.js';
import { ADMIN_ENDPOINTS } from '../shared/apiEndpoints.js';
import eventBookingController from '../controllers/eventBookingController.js';
const router = Router();
router.get(ADMIN_ENDPOINTS.EVENT_BOOKINGS, requireSuperadmin, eventBookingController().index);
export default router;
