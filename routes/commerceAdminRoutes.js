import { ADMIN_ENDPOINTS } from '../shared/apiEndpoints.js';
import { Router } from 'express';
import commerceAdminController from '../controllers/commerceAdminController.js';
import paymentController from '../controllers/paymentController.js';
const router = Router();
const controller = commerceAdminController();
const payment = paymentController();
function superadmin(req, res, next) {
  if (req.account.id !== 1)
    return res.status(403).json({ message: 'Superadmin access required' });
  return next();
}
// protect('admin') is already mounted in admin.js before this router.
router.get(ADMIN_ENDPOINTS.COMMERCE_ORDERS, controller.orders);
router.post(ADMIN_ENDPOINTS.COMMERCE_ITEMS_BY_ID_FULFILL, controller.fulfill);
router.get(ADMIN_ENDPOINTS.COMMERCE_INVENTORY, controller.inventory);
router.post(ADMIN_ENDPOINTS.COMMERCE_INVENTORY_BY_TYPE_BY_ID, controller.stock);
router.get(ADMIN_ENDPOINTS.COMMERCE_REPORTS, controller.reports);
router.get(ADMIN_ENDPOINTS.COMMERCE_HISTORY, controller.history);
router.get(ADMIN_ENDPOINTS.COMMERCE_PAYMENTS, controller.payments);
router.post(ADMIN_ENDPOINTS.COMMERCE_PREVIEW, controller.preview);
router.post(ADMIN_ENDPOINTS.COMMERCE_PAYMENTS_BY_REFERENCE_VERIFY, payment.adminVerify);
router.get(ADMIN_ENDPOINTS.COMMERCE_SETTINGS, superadmin, controller.getSettings);
router.put(ADMIN_ENDPOINTS.COMMERCE_SETTINGS, superadmin, controller.saveSettings);
router.post(ADMIN_ENDPOINTS.COMMERCE_PAYOUTS, superadmin, controller.payout);
router.post(ADMIN_ENDPOINTS.COMMERCE_RECONCILE, superadmin, payment.reconcile);
router.post(ADMIN_ENDPOINTS.COMMERCE_PAYMENTS_BY_REFERENCE_LINK, superadmin, payment.link);
export default router;
