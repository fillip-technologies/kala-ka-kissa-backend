import { Router } from 'express';
import { ADMIN_ENDPOINTS } from '../shared/apiEndpoints.js';
import { requireSuperadmin } from '../utils/ownership.js';
import creatorController from '../controllers/creatorController.js';

const router = Router();
const controller = creatorController();

router.get(ADMIN_ENDPOINTS.CREATOR_SUBMISSIONS, requireSuperadmin, controller.adminIndex);
router.post(ADMIN_ENDPOINTS.CREATOR_SUBMISSION_REVIEW, requireSuperadmin, controller.adminReview);

export default router;
