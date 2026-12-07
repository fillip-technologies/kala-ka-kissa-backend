import test from 'node:test';
import assert from 'node:assert/strict';
import {
  profileWhere,
  ownProfile,
  selectedArtist,
  publishedArtistAllowed,
} from '../utils/artistAccess.js';
import { createAccountProfile } from '../models/artistProfileModel.js';
import craftProductController from '../controllers/craftProductController.js';
import artistProfileController from '../controllers/artistProfileController.js';
function fail(error) {
  throw error;
}

const vendor = { id: 22 },
  superadmin = { id: 1 };
const profile = { id: 8, vender_id: 22, artist_name: 'Own artist', status: true };
const response = () => ({
  code: 200,
  status(code) {
    this.code = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

test('vendor is scoped to own profile; superadmin profile scope includes all accounts', () => {
  assert.deepEqual(profileWhere(vendor, { status: true }), { status: true, vender_id: 22 });
  assert.deepEqual(profileWhere(superadmin, { status: true }), { status: true });
  assert.equal(ownProfile([profile]), profile);
  assert.throws(
    () => ownProfile([profile, { id: 9 }]),
    (error) => error.status === 409,
  );
});
test('artist is injected for a vendor; a forged artist ID is forbidden', () => {
  assert.equal(selectedArtist(vendor, profile, ''), '8');
  assert.equal(selectedArtist(vendor, profile, '8'), '8');
  assert.throws(
    () => selectedArtist(vendor, profile, '999'),
    (error) => error.status === 403,
  );
  assert.throws(
    () => selectedArtist(vendor, null, ''),
    (error) => error.status === 422,
  );
  assert.equal(selectedArtist(superadmin, null, '999'), '999');
});
test('superadmin publication may link another artist without weakening vendor ownership', () => {
  assert.equal(publishedArtistAllowed({ vender_id: 1, artist: { vender_id: 22 } }), true);
  assert.equal(publishedArtistAllowed({ vender_id: 22, artist: { vender_id: 23 } }), false);
  assert.equal(publishedArtistAllowed({ vender_id: 22, artist: { vender_id: 22 } }), true);
});
// Locked dropdowns and duplicate profile attempts are exercised through actual
// MySQL/HTTP routes in site-api.integration.js. Unit checks cover the new error flow.
test('fresh edit controller forwards invalid IDs before querying a model', async () => {
  await assert.rejects(
    craftProductController().edit(
      { account: vendor, params: { id: 'not-an-id' } },
      response(),
      fail,
    ),
    (error) => error.status === 400,
  );
});
test('fresh profile store rejects invalid status without creating a row or image', async () => {
  await assert.rejects(
    artistProfileController().store(
      { account: vendor, body: { status: 'true' } },
      response(),
      fail,
    ),
    (error) => error.status === 400,
  );
});
test('fresh status controller forwards invalid IDs instead of sending success', async () => {
  const res = response();
  await assert.rejects(
    artistProfileController().status(
      { account: vendor, params: { id: '-1' }, body: { status: '1' } },
      res,
      fail,
    ),
    (error) => error.status === 400,
  );
  assert.equal(res.body, undefined);
});
test('profile creation locks the account before checking duplicates and creates only once', async () => {
  const order = [];
  let count = 0;
  const transaction = {
    $queryRaw: async (strings, id) => {
      assert.ok(strings.join('').includes('FOR UPDATE'));
      assert.equal(id, 22);
      order.push('lock');
    },
    artistProfile: {
      count: async () => {
        order.push('count');
        return count;
      },
      create: async () => {
        order.push('create');
        count++;
      },
    },
  };
  await createAccountProfile(transaction, 22, { artist_name: 'My profile' });
  await assert.rejects(
    createAccountProfile(transaction, 22, { artist_name: 'Another profile' }),
    (error) => error.status === 409,
  );
  assert.equal(count, 1);
  assert.deepEqual(order, ['lock', 'count', 'create', 'lock', 'count']);
});
