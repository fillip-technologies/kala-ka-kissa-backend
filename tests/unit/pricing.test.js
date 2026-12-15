import test from 'node:test';
import assert from 'node:assert/strict';
import { unitDb, invoke } from '../helpers/controllerTest.js';
import { defaultPricing } from '../../utils/commercePricing.js';
// Load after controllerTest registers its database mock; no live MySQL is used.
const { default: pricingController } = await import('../../controllers/pricingController.js');

const settings = {
  pricing: {
    ...defaultPricing,
    commissionPercent: 10,
    productGstPercent: 5,
    enteredIncludesGst: false,
    taxScope: 'product_and_commission',
    vendorOverrides: { '2': { commissionPercent: 0 } },
  },
  delivery: { shipping: '100' },
};
unitDb.commerceSettings = { findUnique: async () => structuredClone(settings) };
const controller = pricingController();

test('pricingController: customer preview uses platform listing settings; customer cannot spoof vendor commission', async () => {
  const result = await invoke(controller.preview, {
    account: { id: 2, role: 'buyer' }, body: { price: '1000', vendorId: 2 },
  });
  assert.equal(result.error, null);
  assert.equal(result.body.customerTotal, 125500);
  assert.equal(result.body.commissionPercent, 10);
  assert.equal('gateways' in result.body, false);
});

test('pricingController: invalid prices fail through the existing JSON error handler', async () => {
  for (const price of [undefined, '-1', '1e3', '1000.001']) {
    const result = await invoke(controller.preview, { body: { price } });
    assert.equal(result.error?.status, 422);
    assert.equal(result.body, null);
  }
});

test('pricingController: preview propagates database failures instead of displaying a fabricated amount', async () => {
  const saved = unitDb.commerceSettings.findUnique;
  try {
    unitDb.commerceSettings.findUnique = async () => { throw new Error('Database offline'); };
    const result = await invoke(controller.preview, { body: { price: '1000' } });
    assert.equal(result.error?.message, 'Database offline');
  } finally {
    unitDb.commerceSettings.findUnique = saved;
  }
});
