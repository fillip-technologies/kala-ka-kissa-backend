import commerceSettingsModel from './commerceSettingsModel.js';
import { paise } from '../utils/commercePricing.js';
import { cachedCourierRate, lookupCourierQuote } from '../utils/courierService.js';

export function checkDelivery(pincode, delivery, courierResult = null) {
  if (!/^[1-9]\d{5}$/.test(pincode || ''))
    throw Object.assign(new Error('Enter a valid six-digit Indian pincode'), { status: 422 });
  const entry = (delivery.pincodes || []).find((row) => row.pincode === pincode);
  if (entry && !entry.enabled) {
    return {
      pincode,
      serviceable: false,
      city: entry.city || '',
      state: entry.state || '',
      shippingPaise: 0,
      shippingGstPercent: delivery.shippingGstPercent,
      courierName: '',
      etaDays: '',
      codAvailable: false,
      message: 'Delivery is not available for this pincode',
    };
  }
  const activeCourier = courierResult || (!entry ? cachedCourierRate(pincode, delivery) : null);
  const serviceable = entry ? entry.enabled : Boolean(activeCourier?.serviceable || delivery.allIndia);
  return {
    pincode,
    serviceable,
    city: entry?.city || activeCourier?.city || '',
    state: entry?.state || activeCourier?.state || '',
    shippingPaise: serviceable
      ? entry
        ? paise(entry.shipping ?? delivery.shipping)
        : activeCourier
          ? activeCourier.shippingPaise
          : paise(delivery.shipping)
      : 0,
    shippingGstPercent: delivery.shippingGstPercent,
    courierName: activeCourier?.courierName || '',
    etaDays: activeCourier?.etaDays || '',
    codAvailable: activeCourier ? Boolean(activeCourier.codAvailable) : serviceable,
    message: serviceable
      ? activeCourier?.courierName
        ? `Delivery available via ${activeCourier.courierName}${activeCourier.etaDays ? ` (${activeCourier.etaDays})` : ''}`
        : 'Delivery available'
      : 'Delivery is not available for this pincode',
  };
}
export default function deliveryModel() {
  const settings = commerceSettingsModel();
  return {
    async check(pincode, options = {}) {
      const { delivery } = await settings.get();
      if (!/^[1-9]\d{5}$/.test(pincode || ''))
        throw Object.assign(new Error('Enter a valid six-digit Indian pincode'), { status: 422 });
      const courierResult = await lookupCourierQuote(pincode, delivery, options);
      return checkDelivery(pincode, delivery, courierResult);
    },
  };
}
