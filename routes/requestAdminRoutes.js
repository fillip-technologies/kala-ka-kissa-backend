import { Router } from 'express';
import { requireSuperadmin } from '../utils/ownership.js';
import { ADMIN_ENDPOINTS } from '../shared/apiEndpoints.js';
import requestTypeController from '../controllers/requestTypeController.js';
import userRequestController from '../controllers/userRequestController.js';
const router = Router(),
  types = requestTypeController(),
  requests = userRequestController();
// admin.js has already verified the admin cookie. Vendors cannot see private user requests.
router.get(ADMIN_ENDPOINTS.REQUEST_TYPES, requireSuperadmin, types.index);
router.post(ADMIN_ENDPOINTS.REQUEST_TYPES, requireSuperadmin, types.store);
router.put(ADMIN_ENDPOINTS.REQUEST_TYPE_BY_ID, requireSuperadmin, types.update);
router.get(ADMIN_ENDPOINTS.REQUEST_OPTIONS, requireSuperadmin, requests.options);
router.get(ADMIN_ENDPOINTS.REQUESTS, requireSuperadmin, requests.index);
router.get(ADMIN_ENDPOINTS.REQUEST_BY_ID, requireSuperadmin, requests.show);
router.post(ADMIN_ENDPOINTS.REQUEST_REVIEW, requireSuperadmin, requests.review);
export default router;
