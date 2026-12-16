import test from 'node:test';
import assert from 'node:assert/strict';
import { validateSection } from '../../utils/sectionValidation.js';
import { defaultPricing, priceBreakdown, pricingCases } from '../../utils/commercePricing.js';
import { reportRange } from '../../utils/commerceDates.js';
test('page section nested shape rejects missing/extra fields, links and wrong list types', () => {
  const template = {
    title: 'Welcome',
    links: [{ key: 'one', to: '/safe' }],
    images: { cover: '/safe.jpg' },
  };
  for (const patch of [
    null,
    [],
    { ...template, title: 1 },
    { ...template, extra: 1 },
    { links: [], images: template.images },
    { ...template, links: [] },
    { ...template, links: [{ key: 'one', to: 'javascript:alert(1)' }] },
    { ...template, images: { cover: '//attacker.test/pixel' } },
    { ...template, links: Array(61).fill(template.links[0]) },
  ])
    assert.throws(() => validateSection(patch, template), { status: 422 });
  validateSection(template, template);
  validateSection({ ...template, title: '<b>plain text</b>' }, template);
});
test('pricing distributions conserve every paise across many rates and two-decimal inputs', () => {
  for (const price of ['0.01', '1.01', '3999.99', '4000', '999999.99'])
    for (const commissionPercent of [0, 0.01, 10, 33.33])
      for (const productGstPercent of [0, 5, 12, 18]) {
        for (const row of pricingCases(
          price,
          {
            ...defaultPricing,
            commissionPercent,
            productGstPercent,
            commissionGstPercent: 18,
          },
          '50',
          12,
        )) {
          assert.equal(
            row.customerTotal,
            row.vendorPayable + row.commission + (row.gstPayable ?? row.commissionGst) + row.shipping,
          );
          for (const field of ['selling', 'commission', 'commissionGst', 'vendorPayable'])
            assert.ok(Number.isSafeInteger(row[field]));
        }
      }
  assert.throws(() => priceBreakdown('4000', { ...defaultPricing, taxScope: 'invalid' }));
  assert.ok(
    priceBreakdown('4000', {
      ...defaultPricing,
      commissionPercent: 100,
      productGstPercent: 100,
      commissionGstPercent: 100,
      taxScope: 'product_and_commission',
    }).vendorPayable >= 0,
  );
});
test('date filters respect leap day, year changes and reject reversed/excessive ranges', () => {
  assert.equal(
    reportRange({ period: 'week' }, new Date('2026-01-01T12:00Z')).from,
    '2025-12-26',
  );
  assert.equal(
    reportRange({ period: '15days' }, new Date('2026-01-01T12:00Z')).from,
    '2025-12-18',
  );
  assert.equal(
    reportRange({ period: 'custom', from: '2024-02-29', to: '2024-02-29' }).end -
      reportRange({ period: 'custom', from: '2024-02-29', to: '2024-02-29' }).start,
    86400000,
  );
  for (const query of [
    { period: 'invalid' },
    { period: 'custom', from: '2026-12-04', to: '2026-12-03' },
    { period: 'custom', from: '2024-01-01', to: '2026-01-01' },
  ])
    assert.throws(() => reportRange(query), { status: 422 });
});

// Call the actual shared functions; rejected values must fail before persistence.
const site = await import('../../utils/siteValidation.js');
const catalog = await import('../../utils/catalogValidation.js');
const { cartItems, shippingAddress } = await import('../../utils/orderInput.js');
const { defaultSections, sectionDefinition } = await import('../../utils/pageDefinitions.js');

test('site validators: text, integer, IDs and slugs reject malformed boundary values', () => {
  assert.equal(site.text(' trim ', 'name'), 'trim');
  for (const value of [null, 5, '', ' '.repeat(5), 'x'.repeat(192)])
    assert.throws(() => site.text(value, 'name'), { status: 422 });
  assert.equal(site.integer('4', 'number'), 4);
  assert.equal(site.recordId('1'), 1);
  for (const value of ['', '1.5', '-1', 'Infinity', 100001])
    assert.throws(() => site.integer(value, 'number'), { status: 422 });
  assert.equal(site.slug('safe-name-1'), 'safe-name-1');
  for (const value of [undefined, 'Upper', 'bad/path', '-prefix'])
    assert.throws(() => site.slug(value), { status: 422 });
});

test('site validators: enums, YouTube and real calendar dates', () => {
  assert.equal(site.choice('one', 'kind', ['one']), 'one');
  for (const value of [undefined, 'other'])
    assert.throws(() => site.choice(value, 'kind', ['one']), { status: 422 });
  assert.equal(site.youtube(''), '');
  assert.equal(site.youtube('abcdefghijk'), 'abcdefghijk');
  assert.throws(() => site.youtube('short'), { status: 422 });
  assert.equal(site.date('2024-02-29', 'date'), '2024-02-29');
  for (const value of ['2026-02-29', '2026-13-01', '2026/01/01'])
    assert.throws(() => site.date(value, 'date'), { status: 422 });
});

test('site validators: safe external URLs and bounded parsed lists', () => {
  assert.equal(site.url('https://example.test/path', 'link'), 'https://example.test/path');
  for (const value of ['javascript:alert(1)', '/relative', 'not-a-url'])
    assert.throws(() => site.url(value, 'link'), { status: 422 });
  assert.deepEqual(site.array('["craft"]', 'disciplines'), ['craft']);
  assert.deepEqual(site.array(['visual'], 'disciplines'), ['visual']);
  assert.deepEqual(site.array([], 'list'), []);
  for (const value of ['bad json', '{}', [3], ['x'.repeat(1001)], Array(41).fill('x')])
    assert.throws(() => site.array(value, 'list'), { status: 422 });
  for (const value of [[], ['bad']])
    assert.throws(() => site.array(value, 'disciplines'), { status: 422 });
});

test('site validators: explicit consent, email/phone normalization and closing time', () => {
  assert.equal(site.consent(true), true);
  assert.equal(site.consent('true'), true);
  for (const value of [false, 'false', 1, undefined])
    assert.throws(() => site.consent(value), { status: 422 });
  assert.equal(site.email(' USER@EXAMPLE.COM '), 'user@example.com');
  assert.throws(() => site.email('bad'), { status: 422 });
  assert.equal(site.phone(), '');
  assert.equal(site.phone('+919876543210'), '+919876543210');
  assert.throws(() => site.phone('letters'), { status: 422 });
  assert.equal(site.isClosed('2000-01-01'), true);
  assert.equal(site.isClosed('2099-01-01'), false);
});

test('catalog validators: malformed scalar, enum and serialized collection boundaries', () => {
  assert.equal(catalog.text(undefined, 'Optional', true), '');
  assert.equal(catalog.integer('0', 'count'), 0);
  for (const value of [1, '', 'a'.repeat(192)])
    assert.throws(() => catalog.text(value, 'name'), { status: 400 });
  for (const value of ['-1', '1.5', '2147483648'])
    assert.throws(() => catalog.integer(value, 'count'), { status: 400 });
  assert.equal(catalog.boolean('0', 'active'), false);
  assert.equal(catalog.boolean('1', 'active'), true);
  assert.throws(() => catalog.boolean(true, 'active'), { status: 400 });
  assert.equal(catalog.price('999999.99', 'price'), '999999.99');
  assert.throws(() => catalog.price('1000000', 'price'), { status: 400 });
  assert.equal(catalog.date('2024-02-29', 'date'), '2024-02-29');
  assert.throws(() => catalog.date('2026-02-29', 'date'), { status: 400 });
  assert.equal(catalog.youtube('', 'video'), '');
  assert.equal(catalog.youtube('abcdefghijk', 'video'), 'abcdefghijk');
  assert.throws(() => catalog.youtube('bad', 'video'), { status: 400 });
  assert.equal(catalog.choice('yes', 'kind', ['yes']), 'yes');
  assert.throws(() => catalog.choice('no', 'kind', ['yes']), { status: 400 });
  assert.deepEqual(catalog.jsonObject('', 'data'), {});
  assert.deepEqual(catalog.jsonObject('{"key":1}', 'data'), { key: 1 });
  for (const value of ['invalid', 'null', '[]'])
    assert.throws(() => catalog.jsonObject(value, 'data'), { status: 400 });
  assert.deepEqual(catalog.stringArray('["safe"]', 'tags'), ['safe']);
  for (const value of ['{}', '[1]'])
    assert.throws(() => catalog.stringArray(value, 'tags'), { status: 400 });
});

test('cart merges repeated rows deterministically and rejects aggregate over-limit', () => {
  assert.deepEqual(
    cartItems([
      { id: 'p-2', qty: 2 },
      { id: 'c-1', qty: 1 },
      { id: 'p-2', qty: 3 },
    ]).map((row) => [row.key, row.quantity]),
    [
      ['c-1', 1],
      ['p-2', 5],
    ],
  );
  assert.throws(
    () =>
      cartItems([
        { id: 'p-1', qty: 1000 },
        { id: 'p-1', qty: 1 },
      ]),
    { status: 422 },
  );
  assert.throws(() => shippingAddress(), { status: 422 });
  for (const value of [null, [], 'bad'])
    assert.throws(() => shippingAddress(value), { status: 422 });
  const valid = {
    full_name: 'Test Buyer',
    mobile: '9876543210',
    address_line1: 'Test Address',
    city: 'Delhi',
    state: 'Delhi',
    pincode: '110001',
  };
  assert.equal(shippingAddress(valid).address_line2, '');
  assert.equal(
    shippingAddress({ ...valid, address_line2: 'Second line' }).address_line2,
    'Second line',
  );
  for (const patch of [{ mobile: 'abcdefghij' }, { pincode: '000001' }])
    assert.throws(() => shippingAddress({ ...valid, ...patch }), { status: 422 });
});

test('section lookup returns matching public definition and unknown stays undefined', () => {
  const first = defaultSections[0];
  assert.equal(sectionDefinition(first.key), first);
  assert.equal(sectionDefinition('missing-fixture-key'), undefined);
});

test('rupee formatter preserves two decimal digits from integer-paise totals', async () => {
  const { rupees } = await import('../../utils/commercePricing.js');
  for (const [paise, expected] of [
    [0, '0.00'],
    [1, '0.01'],
    [452200, '4522.00'],
    [-100, '-1.00'],
  ])
    assert.equal(rupees(paise), expected);
});
