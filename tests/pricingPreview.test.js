import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultPricing, priceBreakdown } from '../utils/commercePricing.js';
import { pricingPreview } from '../utils/pricingPreview.js';

const settings = {
  ...defaultPricing,
  commissionPercent: 10,
  productGstPercent: 5,
  commissionGstPercent: 10,
  enteredIncludesGst: false,
  taxScope: 'product_and_commission',
};

test('1000 + 10% commission, then 5% GST on 1100, then 100 shipping = 1255', () => {
  const calculation = priceBreakdown('1000', settings);
  const result = pricingPreview(calculation, settings, '100');
  assert.equal(result.commission, 10000);
  assert.equal(result.current.subtotal, 110000);
  assert.equal(result.addedTax, 5500);
  assert.equal(result.selling, 115500);
  assert.equal(result.shipping, 10000);
  assert.equal(result.customerTotal, 125500);
  assert.equal(result.selling, calculation.selling); // Same utility as catalog and checkout.
});

test('configured percentage changes and decimal rounding are respected without hardcoded fees', () => {
  const changed = { ...settings, commissionPercent: '12.5', productGstPercent: '18' };
  const result = pricingPreview(priceBreakdown('999.99', changed), changed, '49.50');
  assert.equal(result.commission, 12500);
  assert.equal(result.current.subtotal, 112499);
  assert.equal(result.addedTax, 20250);
  assert.equal(result.customerTotal, 137699);
});

test('zero commission is a valid admin choice, not silently replaced by a default', () => {
  const zero = { ...settings, commissionPercent: 0 };
  const result = pricingPreview(priceBreakdown('1000', zero), zero, '100');
  assert.equal(result.commission, 0);
  assert.equal(result.customerTotal, 115000);
});

test('visibility controls redact rates, detailed settings and sensitive breakdowns', () => {
  for (const [showCommissionToVendor, showGstToVendor] of [[false, false], [true, false], [false, true]]) {
    const hidden = { ...settings, showCommissionToVendor, showGstToVendor };
    const result = pricingPreview(priceBreakdown('1000', hidden), hidden, '100');
    assert.equal(result.customerTotal, 125500);
    assert.equal(Object.hasOwn(result, 'current'), false);
    assert.equal(Object.hasOwn(result, 'commission'), showCommissionToVendor);
    assert.equal(Object.hasOwn(result, 'addedTax'), showGstToVendor);
  }
});
