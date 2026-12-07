import test from 'node:test';
import assert from 'node:assert/strict';
import { paging } from '../utils/adminView.js';
import { adminError } from '../middleware/adminError.js';
function response() {
  return {
    status(code) {
      this.code = code;
      return this;
    },
    json(data) {
      this.data = data;
      return this;
    },
  };
}
test('pagination clamps invalid page', () =>
  assert.deepEqual(paging({ query: { page: '-2' } }), { page: 1, skip: 0, take: 10 }));
test('pagination calculates offset', () =>
  assert.deepEqual(paging({ query: { page: '3' } }), { page: 3, skip: 20, take: 10 }));
test('form errors are JSON so React keeps the form open', () => {
  const res = response();
  adminError({ status: 400, message: 'Invalid stock' }, {}, res, () => {});
  assert.equal(res.code, 400);
  assert.deepEqual(res.data, { success: false, message: 'Invalid stock' });
});
test('upload errors return 413', () => {
  const res = response();
  adminError({ code: 'LIMIT_FILE_SIZE' }, {}, res, () => {});
  assert.equal(res.code, 413);
});
test('duplicate record returns 409', () => {
  const res = response();
  adminError({ code: 'P2002' }, {}, res, () => {});
  assert.equal(res.code, 409);
});
test('forbidden response preserves 403', () => {
  const res = response();
  adminError({ status: 403, message: 'Superadmin access required' }, {}, res, () => {});
  assert.equal(res.code, 403);
});
