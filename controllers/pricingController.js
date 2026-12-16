import commerceSettingsModel, { vendorPricing } from '../models/commerceSettingsModel.js';
import {
  COMMISSION_CATEGORY_DEFAULTS,
  SERVICE_COMMISSION_CATEGORIES,
  priceBreakdown,
} from '../utils/commercePricing.js';
import { pricingPreview } from '../utils/pricingPreview.js';

export default function pricingController() {
  return {
    async preview(req, res, next) {
      try {
        const settings = await commerceSettingsModel().get();
        const rawCategory = typeof req.body?.category === 'string' ? req.body.category.trim() : '';
        if (rawCategory && !Object.prototype.hasOwnProperty.call(COMMISSION_CATEGORY_DEFAULTS, rawCategory)) {
          return res.status(422).json({ message: 'Invalid commission category' });
        }
        // Approved customer artworks currently use the platform-managed seller (ID 1).
        // Never use a vendor ID supplied by a customer to select a cheaper commission.
        const pricing = vendorPricing(settings.pricing, 1, rawCategory);
        const current = priceBreakdown(req.body?.price, pricing);
        const shipping = SERVICE_COMMISSION_CATEGORIES.has(rawCategory) ? '0.00' : settings.delivery.shipping;
        return res.json({
          ...pricingPreview(current, pricing, shipping),
          category: rawCategory || null,
        });
      } catch (error) {
        next(error);
      }
    },
  };
}
