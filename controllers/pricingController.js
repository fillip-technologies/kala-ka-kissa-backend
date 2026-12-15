import commerceSettingsModel, { vendorPricing } from '../models/commerceSettingsModel.js';
import { priceBreakdown } from '../utils/commercePricing.js';
import { pricingPreview } from '../utils/pricingPreview.js';

export default function pricingController() {
  return {
    async preview(req, res, next) {
      try {
        const settings = await commerceSettingsModel().get();
        // Approved customer artworks currently use the platform-managed seller (ID 1).
        // Never use a vendor ID supplied by a customer to select a cheaper commission.
        const pricing = vendorPricing(settings.pricing, 1);
        const current = priceBreakdown(req.body?.price, pricing);
        return res.json(pricingPreview(current, pricing, settings.delivery.shipping));
      } catch (error) {
        next(error);
      }
    },
  };
}
