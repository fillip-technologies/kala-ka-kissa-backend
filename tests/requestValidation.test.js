import test from 'node:test';
import assert from 'node:assert/strict';
import { requestInput, requestTypeInput, requestFilters } from '../utils/requestValidation.js';
const image = '/uploads/11111111-1111-4111-8111-111111111111.jpg';
const base = {
  title: 'Test request',
  message: 'Please review my request.',
  consent: true,
  categoryKind: 'painting',
  categoryId: 1,
};
const sale = {
  ...base,
  price: '4000',
  condition: 'NEW',
  material: 'Acrylic on canvas',
  size: '24 x 36 in',
  images: [image],
};

test('request types: explicit valid fields, no role/status mass assignment', () => {
  assert.deepEqual(
    requestTypeInput({
      code: 'sell-new',
      name: 'Sell New',
      kind: 'SELL',
      active: true,
      role: 'admin',
    }),
    { code: 'sell-new', name: 'Sell New', kind: 'SELL', description: '', active: true },
  );
  for (const patch of [
    null,
    [],
    { code: 'Bad', active: true },
    { code: 'x'.repeat(81), name: 'Valid', kind: 'SELL', active: true },
    { code: 'safe', name: 'Safe', kind: 'BAD', active: true },
    { code: 'safe', name: 'Safe', kind: 'OTHER', active: 'true' },
  ])
    assert.throws(() => requestTypeInput(patch), { status: 422 });
});
test('selling validation normalizes money, ignores forged identity and requires uploaded image URLs', () => {
  const result = requestInput(
    { ...sale, userId: 99, status: 'APPROVED', reviews: [{ status: 'APPROVED' }] },
    'SELL',
  );
  assert.equal(result.payload.price, '4000.00');
  assert.equal(result.payload.quantity, 1);
  assert.equal(result.userId, undefined);
  assert.equal(result.status, undefined);
  for (const patch of [
    { price: 0 },
    { price: -1 },
    { price: '1000000' },
    { price: '1e3' },
    { price: '1.001' },
    { quantity: 0 },
    { quantity: 1001 },
    { images: [] },
    { images: ['//attacker/x.jpg'] },
    { images: ['/private-uploads/secret'] },
    { images: Array(7).fill(image) },
    { categoryKind: 'other', categoryId: null },
    { categoryId: null },
    { artistId: 4 },
    { condition: 'USED_GOOD' },
    { consent: false },
  ])
    assert.throws(() => requestInput({ ...sale, ...patch }, 'SELL'), { status: 422 });
});
test('second hand needs condition and ownership details for each separate item', () => {
  const result = requestInput(
    { ...sale, condition: 'USED_GOOD', ownershipNote: 'Bought from an exhibition in 2020.' },
    'SECOND_HAND',
  );
  assert.equal(result.payload.condition, 'USED_GOOD');
  assert.throws(() => requestInput(sale, 'SECOND_HAND'), { status: 422 });
  assert.throws(() => requestInput({ ...sale, condition: 'USED_FAIR' }, 'SECOND_HAND'), {
    status: 422,
  });
});
test('booking requires active-selection ID, real future date, location and duration', () => {
  const booking = {
    ...base,
    artistId: 3,
    scheduledDate: '2099-01-01',
    location: 'Delhi',
    duration: '2 hours',
  };
  assert.equal(requestInput(booking, 'BOOK_ARTIST').artistId, 3);
  for (const patch of [
    { artistId: null },
    { scheduledDate: '2000-01-01' },
    { scheduledDate: '2026-02-30' },
    { location: '' },
    { duration: '' },
  ])
    assert.throws(() => requestInput({ ...booking, ...patch }, 'BOOK_ARTIST'), {
      status: 422,
    });
});
test('collaboration/other accept their own fields without HTML URLs or arbitrary payload', () => {
  const input = {
    ...base,
    categoryKind: 'other',
    categoryId: null,
    brandName: 'Test Brand',
    proposal: 'A collaboration proposal.',
    website: 'https://brand.example.test',
  };
  assert.equal(requestInput(input, 'COLLABORATION').payload.brandName, 'Test Brand');
  assert.throws(
    () => requestInput({ ...input, website: 'javascript:alert(1)' }, 'COLLABORATION'),
    { status: 422 },
  );
  assert.throws(() => requestInput({ ...input, categoryId: 1 }, 'OTHER'), { status: 422 });
  assert.deepEqual(requestInput(input, 'OTHER').payload, { consent: true });
  assert.throws(() => requestInput(input, 'UNSUPPORTED'), { status: 422 });
  for (const value of [null, [], 'bad'])
    assert.throws(() => requestInput(value, 'OTHER'), { status: 422 });
});
test('filters combine type/status/category and India-inclusive dates with bounded pagination', () => {
  assert.deepEqual(requestFilters({}), { filters: {}, page: 1, limit: 10 });
  const result = requestFilters({
    typeId: '2',
    status: 'APPROVED',
    categoryKind: 'craft',
    categoryId: '3',
    from: '2026-12-14',
    to: '2026-12-14',
    page: '2',
    userId: 999,
  });
  assert.equal(result.filters.createdAt.gte.toISOString(), '2026-12-13T18:30:00.000Z');
  assert.equal(result.filters.createdAt.lt.toISOString(), '2026-12-14T18:30:00.000Z');
  assert.equal(result.filters.userId, undefined);
  assert.equal(result.page, 2);
  for (const query of [
    { status: 'PAID' },
    { categoryId: 1 },
    { categoryKind: 'other', categoryId: 1 },
    { page: '-1' },
    { from: '2026-12-15', to: '2026-12-14' },
    { from: 'bad', to: '2026-12-14' },
    { period: 'unknown' },
  ])
    assert.throws(() => requestFilters(query), { status: 422 });
});
