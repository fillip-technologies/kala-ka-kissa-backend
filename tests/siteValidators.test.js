import test from 'node:test';
import assert from 'node:assert/strict';
import { date, array, url, consent, isClosed } from '../utils/siteValidation.js';
test('server validators reject invalid dates, URLs, art forms and missing consent', () => {
  assert.throws(() => date('2026-02-30', 'date'));
  assert.throws(() => url('javascript:alert(1)', 'link'));
  assert.throws(() => array(['unknown'], 'disciplines'));
  assert.throws(() => consent(false));
  assert.deepEqual(array('["writing"]', 'disciplines'), ['writing']);
  assert.equal(isClosed('2000-01-01'), true);
  assert.equal(isClosed('2099-01-01'), false);
});
