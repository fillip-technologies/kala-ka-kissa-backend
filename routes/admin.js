import adminChatRoutes from './adminChatRoutes.js';
import aiSettingsRoutes from './aiSettingsRoutes.js';
import requestAdminRoutes from './requestAdminRoutes.js';
import creatorAdminRoutes from './creatorAdminRoutes.js';
import eventBookingAdminRoutes from './eventBookingAdminRoutes.js';
// Registry only: /api/admin prefix is added by server.js.
import { Router } from 'express';
import { protect } from '../middleware/auth.js';
import { adminError } from '../middleware/adminError.js';
import creatorWorkflowModel from '../models/creatorWorkflowModel.js';
import adminAuthRoutes from './adminAuthRoutes.js';
import dashboardRoutes from './dashboardRoutes.js';
import artCategoryRoutes from './artCategoryRoutes.js';
import artProductRoutes from './artProductRoutes.js';
import craftCategoryRoutes from './craftCategoryRoutes.js';
import craftProductRoutes from './craftProductRoutes.js';
import artistProfileRoutes from './artistProfileRoutes.js';
import artistStoryRoutes from './artistStoryRoutes.js';
import eventRoutes from './eventRoutes.js';
import podcastRoutes from './podcastRoutes.js';
import opportunityRoutes from './opportunityRoutes.js';
import newsRoutes from './newsRoutes.js';
import homeBannerRoutes from './homeBannerRoutes.js';
import homeCraftRoutes from './homeCraftRoutes.js';
import userRoutes from './userRoutes.js';
import pageRoutes from './pageRoutes.js';
import mediaRoutes from './mediaRoutes.js';
import inboxRoutes from './inboxRoutes.js';
import myRoutes from './myRoutes.js';
import commerceAdminRoutes from './commerceAdminRoutes.js';
async function requireApprovedVendor(req, res, next) {
  try {
    if (req.account?.id === 1) return next();
    const kyc = await creatorWorkflowModel().getVendorKyc(req.account.id);
    if (kyc && kyc.status !== 'APPROVED') {
      return res.status(403).json({
        message: 'Complete vendor KYC verification and wait for Superadmin approval before accessing the panel.',
        kycStatus: kyc.status,
      });
    }
    return next();
  } catch (error) {
    return next(error);
  }
}

const router = Router();
// Login/register/KYC are handled before the vendor approval gate; operational routes require approved KYC.
router.use(adminAuthRoutes);
router.use(protect('admin'));
router.use(requireApprovedVendor);
router.use(adminChatRoutes);
router.use(aiSettingsRoutes);
router.use(eventBookingAdminRoutes);
  router.use(requestAdminRoutes);
  router.use(creatorAdminRoutes);
router.use(commerceAdminRoutes);
router.use(dashboardRoutes);
router.use(artCategoryRoutes);
router.use(artProductRoutes);
router.use(craftCategoryRoutes);
router.use(craftProductRoutes);
router.use(artistProfileRoutes);
router.use(artistStoryRoutes);
router.use(eventRoutes);
router.use(podcastRoutes);
router.use(opportunityRoutes);
router.use(newsRoutes);
router.use(homeBannerRoutes);
router.use(homeCraftRoutes);
router.use(userRoutes);
router.use(pageRoutes);
router.use(mediaRoutes);
router.use(inboxRoutes);
router.use(myRoutes);
router.use(adminError);
export default router;
