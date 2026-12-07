// File: tests/ownership.test.js
// Purpose: Automated checks for expected behavior.

import test from 'node:test';
import assert from 'node:assert/strict';
import { adminIdentity, vendorWhere, requireSuperadmin } from '../utils/ownership.js';
test('identity excludes password and distinguishes vendor', () => {
  const account = adminIdentity({
    id: 2,
    username: 'vendor',
    email: 'v@example.com',
    password: 'secret',
  });
  assert.equal(account.role, 'vendor');
  assert.equal(account.password, undefined);
});
test('ownership cannot be overridden by supplied filters', () => {
  assert.deepEqual(vendorWhere({ id: 2 }, { vender_id: 1, status: true }), {
    vender_id: 2,
    status: true,
  });
  assert.throws(() => vendorWhere(null));
});
test('global modules reject vendor access', () => {
  requireSuperadmin({ account: { id: 2 } }, {}, (err) => assert.equal(err.status, 403));
  requireSuperadmin({ account: { id: 1 } }, {}, (err) => assert.equal(err, undefined));
});
