import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultPricing, pricingCases, paise, rate } from '../utils/commercePricing.js';
import { reportRange } from '../utils/commerceDates.js';
import { checkDelivery } from '../models/deliveryModel.js';
import { encryptSecrets, decryptSecrets } from '../utils/commerceSecrets.js';
import { pack, unpack } from '../payments/billdesk.js';
import { encrypt, decrypt } from '../payments/ccavenue.js';
import { cartItems, shippingAddress } from '../utils/orderInput.js';

test('checkout rejects malformed quantities/addresses and merges duplicate products', () => {
  for (const value of [[null], [{ id: 'p-1', qty: true }], [{ id: 'p-1', qty: -1 }]])
    assert.throws(() => cartItems(value));
  assert.throws(() => shippingAddress(null));
  assert.equal(
    cartItems([
      { id: 'p-1', qty: 1 },
      { id: 'p-1', qty: 2 },
    ])[0].quantity,
    3,
  );
});

test('four GST cases match every customer total and vendor payout in supplied screenshot', () => {
  const cases = pricingCases(
    '4000',
    {
      ...defaultPricing,
      commissionPercent: 10,
      productGstPercent: 12,
      commissionGstPercent: 18,
    },
    '50',
    12,
  );
  assert.deepEqual(
    cases.map((row) => row.customerTotal),
    [452200, 449800, 500200, 497800],
  );
  assert.deepEqual(
    cases.map((row) => row.vendorPayable),
    [400000, 357143, 448000, 400000],
  );
  assert.deepEqual(
    cases.map((row) => row.addedTax),
    [7200, 47657, 7200, 52800],
  );
  assert.ok(cases.every((row) => row.shippingGst === 536));
  for (const row of cases)
    assert.equal(
      row.customerTotal,
      row.vendorPayable + row.commission + row.gstPayable + row.shipping,
    );
});

test('exclusive product + commission GST pays vendor entered price and isolates GST & commission', () => {
  const cases = pricingCases(
    '1000',
    {
      ...defaultPricing,
      commissionPercent: 10,
      productGstPercent: 5,
      commissionGstPercent: 10,
    },
    '100',
    0,
  );
  const case4 = cases[3];
  assert.equal(case4.base, 100000);
  assert.equal(case4.commission, 10000);
  assert.equal(case4.subtotal, 110000);
  assert.equal(case4.addedTax, 5500);
  assert.equal(case4.selling, 115500);
  assert.equal(case4.customerTotal, 125500);
  assert.equal(case4.vendorPayable, 100000);
  assert.equal(case4.gstPayable, 5500);
  assert.equal(case4.shipping, 10000);
});
test('money and percentage reject negative, scientific notation, excess decimals and overflow', () => {
  for (const value of ['-1', '1e3', '4.001', 'NaN', '10000000000'])
    assert.throws(() => paise(value));
  for (const value of ['101', '-1', '0.001', null]) assert.throws(() => rate(value));
  assert.equal(paise('0.01'), 1);
});
test('India dates include the boundary and calendar month, invalid ranges fail', () => {
  const today = reportRange({ period: 'today' }, new Date('2026-12-03T20:00:00Z'));
  assert.equal(today.from, '2026-12-04');
  assert.equal(today.start.toISOString(), '2026-12-03T18:30:00.000Z');
  assert.equal(reportRange({ period: 'month' }, new Date('2026-12-04')).from, '2026-12-01');
  assert.throws(() => reportRange({ period: 'custom', from: '2026-02-30', to: '2026-03-01' }));
});
test('disabled pincode overrides all-India delivery', () => {
  assert.equal(
    checkDelivery('110001', {
      allIndia: true,
      shipping: '50',
      shippingGstPercent: 12,
      pincodes: [{ pincode: '110001', enabled: false }],
    }).serviceable,
    false,
  );
  assert.throws(() => checkDelivery('000000', {}));
});
test('secrets are encrypted and authenticated; gateway crypto rejects tampered messages', () => {
  const old = process.env.COMMERCE_SECRET_KEY;
  process.env.COMMERCE_SECRET_KEY = 'test-only-stable-key-at-least-32-characters';
  try {
    const token = encryptSecrets({ keySecret: 'private-test-key' });
    assert.ok(!token.includes('private-test-key'));
    assert.equal(decryptSecrets(token).keySecret, 'private-test-key');
    assert.throws(() => decryptSecrets(token.slice(0, -4) + 'AAAA'));
    const profile = {
      clientId: 'client',
      signingKey: 'sign',
      signingKeyId: 'sign-id',
      encryptionKey: '12345678901234567890123456789012',
      encryptionKeyId: 'enc-id',
    };
    const value = pack({ amount: '4522.00' }, profile);
    assert.deepEqual(unpack(value, profile), { amount: '4522.00' });
    assert.throws(() => unpack(value + 'bad', profile));
    assert.equal(
      decrypt(encrypt('merchant_order=123', 'working-key'), 'working-key'),
      'merchant_order=123',
    );
  } finally {
    if (old === undefined) delete process.env.COMMERCE_SECRET_KEY;
    else process.env.COMMERCE_SECRET_KEY = old;
  }
});
