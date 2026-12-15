// Secondhand (pre-owned) paintings: public flags, private seller details, admin condition choice.
import test from 'node:test';
import assert from 'node:assert/strict';
import { paintingData, craftData } from '../../utils/catalogPresentation.js';
import { applyConditionChoice, isPreOwned, publicInfo } from '../../utils/artworkCondition.js';

const row = (info) => ({
  id: 7,
  product_name: 'Old Pichwai',
  art_category: { category_name: 'Pichwai' },
  style: 'Cloth',
  size: '24 × 36 in',
  year: '2019',
  price: '9000.00',
  stock: 1,
  image_one: '/uploads/a.jpg',
  framming: 'Unframed',
  about: 'About',
  authenticity: 'Pre-owned verified submission',
  additional_information: info,
});

test('pre-owned conditions mark a painting as secondhand', () => {
  for (const condition of ['USED_GOOD', 'USED_FAIR', 'RESTORED']) {
    const p = paintingData(row({ condition }));
    assert.equal(p.secondHand, true);
    assert.equal(p.condition, condition);
    assert.ok(p.conditionLabel.startsWith('Pre-loved'));
  }
  for (const info of [{}, { condition: 'NEW' }, { condition: 'HANDMADE' }, null]) {
    const p = paintingData(row(info));
    assert.equal(p.secondHand, false);
  }
  assert.equal(isPreOwned(undefined), false);
});

test('seller contact and request references never reach the public API', () => {
  const info = {
    condition: 'USED_GOOD',
    contactPhone: '9876543210',
    ownerUserId: 12,
    sourceRequestId: 3,
    sourceReference: 'REQ-abc',
    sellerName: 'Private Person',
    ownershipNote: 'Bought from my uncle',
    dimensions: '24 × 36 in',
    presentation: { ratio: '1 / 1' },
  };
  const expected = { condition: 'USED_GOOD', dimensions: '24 × 36 in', presentation: { ratio: '1 / 1' } };
  assert.deepEqual(paintingData(row(info)).additional_information, expected);
  const craft = craftData({ ...row(info), category: { category_name: 'Pots' }, made_by: 'M', made_in: 'India' });
  assert.deepEqual(craft.additional_information, expected);
  assert.equal(craft.secondHand, true);
  assert.deepEqual(publicInfo(null), {});
  assert.deepEqual(publicInfo(['x']), {});
});

test('admin condition select sets, clears or keeps the stored condition', () => {
  assert.deepEqual(applyConditionChoice({ a: 1 }, 'RESTORED'), { a: 1, condition: 'RESTORED' });
  assert.deepEqual(applyConditionChoice({ condition: 'USED_FAIR' }, ''), {});
  // Original keeps a non-pre-owned value from a "Sell" request
  assert.deepEqual(applyConditionChoice({ condition: 'HANDMADE' }, ''), { condition: 'HANDMADE' });
  // Field not sent → untouched (same object)
  const info = { condition: 'USED_GOOD' };
  assert.equal(applyConditionChoice(info, undefined), info);
  // Anything else is rejected
  assert.equal(applyConditionChoice({}, 'BROKEN'), null);
  assert.equal(applyConditionChoice({}, 'NEW'), null);
});
