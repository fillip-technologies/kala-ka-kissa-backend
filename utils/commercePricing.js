// Money calculations use integer paise. The four cases follow the supplied preview.
export function paise(value) {
  const text = String(value);
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(text))
    throw Object.assign(new Error('Invalid money amount'), { status: 422 });
  const [whole, fraction = ''] = text.split('.');
  const result = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(result)) throw new Error('Money amount is too large');
  return result;
}
export const rupees = (value) => (value / 100).toFixed(2);
export function rate(value, label = 'percentage') {
  const amount = Number(value);
  if (
    !/^\d{1,3}(\.\d{1,2})?$/.test(String(value)) ||
    !Number.isFinite(amount) ||
    amount < 0 ||
    amount > 100
  )
    throw Object.assign(new Error('Invalid ' + label), { status: 422 });
  return Math.round(amount * 100);
}
const tax = (amount, basisPoints) =>
  Number((BigInt(amount) * BigInt(basisPoints) + 5000n) / 10000n);
const withoutGst = (amount, basisPoints) => {
  const divisor = BigInt(10000 + basisPoints);
  return Number((BigInt(amount) * 10000n + divisor / 2n) / divisor);
};

export const defaultPricing = {
  commissionPercent: 0,
  productGstPercent: 0,
  commissionGstPercent: 0,
  enteredIncludesGst: true,
  taxScope: 'commission',
  showCommissionToVendor: true,
  showGstToVendor: true,
};

export function priceBreakdown(entered, settings = defaultPricing) {
  const amount = paise(entered);
  const productRate = rate(settings.productGstPercent, 'product GST');
  const commissionRate = rate(settings.commissionPercent, 'commission');
  const feeRate = rate(settings.commissionGstPercent, 'commission GST');
  if (!['commission', 'product_and_commission'].includes(settings.taxScope))
    throw new Error('Invalid tax scope');
  const base = settings.enteredIncludesGst ? withoutGst(amount, productRate) : amount;
  const productGross = settings.enteredIncludesGst
    ? amount
    : amount + tax(amount, productRate);
  const commission = tax(amount, commissionRate);
  const commissionGst = tax(commission, feeRate);
  const subtotal =
    settings.taxScope === 'commission' ? productGross + commission : base + commission;
  const addedTax =
    settings.taxScope === 'commission' ? commissionGst : tax(subtotal, productRate);
  const selling = subtotal + addedTax;
  const gstPayable = settings.taxScope === 'commission' ? commissionGst : addedTax;
  const vendorPayable = selling - commission - gstPayable;
  if (vendorPayable < 0)
    throw Object.assign(new Error('Pricing settings produce a negative vendor payable'), {
      status: 422,
    });
  return {
    entered: amount,
    base,
    productGross,
    commission,
    commissionGst,
    gstPayable,
    subtotal,
    addedTax,
    selling,
    vendorPayable,
    invoiceProductGst: selling - withoutGst(selling, productRate),
    settings: { ...settings },
  };
}

export function pricingCases(entered, settings, shipping = 0, shippingGstPercent = 0) {
  return [true, false].flatMap((enteredIncludesGst) =>
    ['commission', 'product_and_commission'].map((taxScope) => {
      const result = priceBreakdown(entered, { ...settings, enteredIncludesGst, taxScope });
      const shippingAmount = paise(shipping);
      return {
        ...result,
        shipping: shippingAmount,
        shippingGst: shippingAmount - withoutGst(shippingAmount, rate(shippingGstPercent)),
        customerTotal: result.selling + shippingAmount,
      };
    }),
  );
}
