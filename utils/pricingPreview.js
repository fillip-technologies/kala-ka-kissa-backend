import { paise } from './commercePricing.js';

// All amounts stay in paise, just like checkout. This only formats its calculation.
export function pricingPreview(current, pricing, shipping) {
  const shippingAmount = paise(shipping);
  const visible = pricing.showCommissionToVendor && pricing.showGstToVendor;
  return {
    entered: current.entered,
    selling: current.selling,
    shipping: shippingAmount,
    customerTotal: current.selling + shippingAmount,
    showCommission: pricing.showCommissionToVendor,
    showGst: pricing.showGstToVendor,
    ...(pricing.showCommissionToVendor ? {
      commission: current.commission,
      commissionPercent: pricing.commissionPercent,
    } : {}),
    ...(pricing.showGstToVendor ? {
      addedTax: current.addedTax,
      productGstPercent: pricing.productGstPercent,
      commissionGstPercent: pricing.commissionGstPercent,
      invoiceProductGst: current.invoiceProductGst,
      taxScope: pricing.taxScope,
    } : {}),
    ...(visible ? { current: { ...current, shipping: shippingAmount, customerTotal: current.selling + shippingAmount } } : {}),
  };
}
