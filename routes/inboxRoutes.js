import { ADMIN_ENDPOINTS } from '../shared/apiEndpoints.js';
// Three private inboxes are explicit, so a URL can never choose an arbitrary table.
import { Router } from 'express';
import { requireSuperadmin } from '../utils/ownership.js';
import enquiryController from '../controllers/enquiryController.js';
import submissionController from '../controllers/submissionController.js';
import applicationController from '../controllers/applicationController.js';
const router = Router();
const enquiries = enquiryController();
const submissions = submissionController();
const applications = applicationController();
router.get(ADMIN_ENDPOINTS.SITE_INBOX_ENQUIRIES, requireSuperadmin, enquiries.index);
router.post(ADMIN_ENDPOINTS.SITE_INBOX_ENQUIRIES_BY_ID_REVIEW, requireSuperadmin, enquiries.review);
router.get(ADMIN_ENDPOINTS.SITE_INBOX_SUBMISSIONS, requireSuperadmin, submissions.index);
router.post(ADMIN_ENDPOINTS.SITE_INBOX_SUBMISSIONS_BY_ID_REVIEW, requireSuperadmin, submissions.review);
router.get(ADMIN_ENDPOINTS.SITE_INBOX_APPLICATIONS, requireSuperadmin, applications.index);
router.post(ADMIN_ENDPOINTS.SITE_INBOX_APPLICATIONS_BY_ID_REVIEW, requireSuperadmin, applications.review);
router.get(ADMIN_ENDPOINTS.SITE_APPLICATIONS_BY_ID_SAMPLE, requireSuperadmin, applications.download);
export default router;
