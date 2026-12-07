import commerceSettingsModel from './commerceSettingsModel.js';
import { paise } from '../utils/commercePricing.js';
export function checkDelivery(pincode, delivery) {
  if (!/^[1-9]\d{5}$/.test(pincode || ''))
    throw Object.assign(new Error('Enter a valid six-digit Indian pincode'), { status: 422 });
  const entry = delivery.pincodes.find((row) => row.pincode === pincode);
  const serviceable = entry ? entry.enabled : delivery.allIndia;
  return {
    pincode,
    serviceable,
    city: entry?.city || '',
    state: entry?.state || '',
    shippingPaise: serviceable ? paise(entry?.shipping ?? delivery.shipping) : 0,
    shippingGstPercent: delivery.shippingGstPercent,
    message: serviceable ? 'Delivery available' : 'Delivery is not available for this pincode',
  };
}
export default function deliveryModel() {
  const settings = commerceSettingsModel();
  return {
    async check(pincode) {
      return checkDelivery(pincode, (await settings.get()).delivery);
    },
  };
}
