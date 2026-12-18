import test, { mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mockModel, invoke, success, failure } from '../helpers/controllerTest.js';
const types = {},
  requests = {};
mockModel('requestTypeModel', types);
mockModel('userRequestModel', requests);
const saveImage = mock.fn(async () => '/uploads/fixture.jpg'),
  removeNewImages = mock.fn(async () => {});
mock.module(new URL('../../utils/images.js', import.meta.url), {
  exports: { saveImage, imageExtension: () => 'jpg' },
});
mock.module(new URL('../../utils/formImages.js', import.meta.url), {
  exports: { removeNewImages },
});
const typeController = (await import('../../controllers/requestTypeController.js')).default();
const controller = (await import('../../controllers/userRequestController.js')).default();
const row = {
  id: 7,
  userId: 12,
  status: 'PENDING',
  version: 0,
  requestHash: 'internal',
  clientKey: 'private-key',
  reviews: [],
};
beforeEach(() => {
  for (const key of ['list', 'create', 'update'])
    types[key] = mock.fn(async () => (key === 'list' ? [] : { id: 1 }));
  requests.options = mock.fn(async () => ({ categories: {}, artists: [] }));
  requests.submit = mock.fn(async () => ({ row, existing: false }));
  requests.list = mock.fn(async () => ({ rows: [row], total: 1, page: 1, limit: 10 }));
  requests.find = mock.fn(async () => row);
  requests.decide = mock.fn(async () => ({ ...row, status: 'APPROVED' }));
  requests.updateListing = mock.fn(async () => ({ ...row, status: 'APPROVED' }));
  saveImage.mock.resetCalls();
  removeNewImages.mock.resetCalls();
});
const validType = { code: 'test', name: 'Test type', kind: 'OTHER', active: true };
test('requestTypeController: public active types/admin kinds, create and edit explicit fields', async () => {
  success(await invoke(typeController.publicIndex));
  assert.equal(types.list.mock.calls[0].arguments[0], true);
  assert.ok(success(await invoke(typeController.index)).kinds.includes('BOOK_ARTIST'));
  success(await invoke(typeController.store, { body: validType }), 201);
  success(await invoke(typeController.update, { params: { id: '2' }, body: validType }));
  assert.equal(types.update.mock.calls[0].arguments[0], 2);
  failure(await invoke(typeController.store, { body: { ...validType, kind: 'BAD' } }), 422);
  failure(await invoke(typeController.update, { params: { id: '-1' }, body: validType }), 422);
});
test('userRequestController: submit uses logged-in owner/key and returns no internal hashes', async () => {
  const result = success(
    await invoke(controller.store, {
      account: { id: 12 },
      body: { typeId: 2, userId: 99, status: 'APPROVED' },
      headers: { 'idempotency-key': 'fixture-key' },
    }),
    201,
  );
  assert.equal(requests.submit.mock.calls[0].arguments[0], 12);
  assert.equal(requests.submit.mock.calls[0].arguments[3], 'fixture-key');
  assert.equal(result.row.requestHash, undefined);
  assert.equal(result.row.clientKey, undefined);
  requests.submit = async () => ({ row, existing: true });
  assert.equal(
    success(await invoke(controller.store, { body: { typeId: 2 } })).existing,
    true,
  );
  failure(
    await invoke(controller.store, {
      body: { typeId: 2 },
      headers: { 'idempotency-key': 'short' },
    }),
    422,
  );
  failure(await invoke(controller.store, { body: { typeId: 'bad' } }), 422);
});
test('userRequestController: own lists/details are scoped, admin lists are unscoped; absent rows are 404', async () => {
  success(
    await invoke(controller.mine, { account: { id: 12 }, query: { userId: 99, typeId: 2 } }),
  );
  assert.equal(requests.list.mock.calls[0].arguments[3], 12);
  success(await invoke(controller.index));
  assert.equal(requests.list.mock.calls[1].arguments.length, 3);
  success(await invoke(controller.showMine, { account: { id: 12 }, params: { id: '7' } }));
  assert.deepEqual(requests.find.mock.calls[0].arguments, [7, 12]);
  success(await invoke(controller.show, { params: { id: '7' } }));
  requests.find = async () => null;
  assert.equal((await invoke(controller.showMine, { params: { id: '7' } })).status, 404);
  assert.equal((await invoke(controller.show, { params: { id: '7' } })).status, 404);
  failure(await invoke(controller.mine, { query: { status: 'bad' } }), 422);
});
test('userRequestController: every review/cancellation requires version and rejects forged status', async () => {
  success(
    await invoke(controller.review, {
      account: { id: 1 },
      params: { id: '7' },
      body: { status: 'REJECTED', note: 'Not sufficient details', version: 0 },
    }),
  );
  assert.deepEqual(requests.decide.mock.calls[0].arguments, [
    7,
    'REJECTED',
    'Not sufficient details',
    0,
    1,
  ]);
  failure(
    await invoke(controller.review, {
      params: { id: '7' },
      body: { status: 'REJECTED', note: 'short', version: 0 },
    }),
    422,
  );
  failure(
    await invoke(controller.review, {
      params: { id: '7' },
      body: { status: 'PENDING', version: 0 },
    }),
    422,
  );
  failure(
    await invoke(controller.review, { params: { id: '7' }, body: { status: 'APPROVED' } }),
    422,
  );
  success(
    await invoke(controller.review, {
      account: { id: 1 },
      params: { id: '7' },
      body: { status: 'APPROVED', version: 0 },
    }),
  );
  success(
    await invoke(controller.cancel, {
      account: { id: 12 },
      params: { id: '7' },
      body: { version: 0, status: 'APPROVED' },
    }),
  );
  assert.deepEqual(requests.decide.mock.calls.at(-1).arguments, [
    7,
    'CANCELLED',
    'Cancelled by requester',
    0,
    12,
    12,
  ]);
});
test('userRequestController: updateListing validates price/stock and scopes to owner', async () => {
  success(
    await invoke(controller.updateListing, {
      account: { id: 12 },
      params: { id: '7' },
      body: { price: '5500.50', stock: 3 },
    }),
  );
  assert.deepEqual(requests.updateListing.mock.calls[0].arguments, [
    7,
    12,
    { price: '5500.50', stock: 3 },
  ]);
  failure(
    await invoke(controller.updateListing, {
      account: { id: 12 },
      params: { id: '7' },
      body: { price: '0', stock: 1 },
    }),
    422,
  );
  failure(
    await invoke(controller.updateListing, {
      account: { id: 12 },
      params: { id: '7' },
      body: { price: '100', stock: -1 },
    }),
    422,
  );
});
test('userRequestController: options/upload success, required files and partial cleanup on bad image', async () => {
  success(await invoke(controller.options));
  success(
    await invoke(controller.upload, { files: [{ buffer: Buffer.from('fixture') }] }),
    201,
  );
  assert.equal(saveImage.mock.callCount(), 1);
  failure(await invoke(controller.upload), 422);
  let count = 0;
  saveImage.mock.mockImplementation(async () => {
    if (count++ === 0) return '/uploads/first.jpg';
    throw Object.assign(new Error('Invalid image'), { status: 400 });
  });
  failure(await invoke(controller.upload, { files: [{}, {}] }), 400);
  assert.deepEqual(removeNewImages.mock.calls.at(-1).arguments[0], ['/uploads/first.jpg']);
});
for (const [name, method, member, input] of [
  ['requestTypeController', 'publicIndex', 'list', {}],
  ['requestTypeController', 'index', 'list', {}],
  ['requestTypeController', 'store', 'create', { body: validType }],
  ['requestTypeController', 'update', 'update', { body: validType, params: { id: '2' } }],
  ['userRequestController', 'options', 'options', {}],
  ['userRequestController', 'store', 'submit', { body: { typeId: 2 } }],
  ['userRequestController', 'mine', 'list', {}],
  ['userRequestController', 'index', 'list', {}],
  ['userRequestController', 'show', 'find', { params: { id: '7' } }],
  ['userRequestController', 'showMine', 'find', { params: { id: '7' } }],
  ['userRequestController', 'cancel', 'decide', { params: { id: '7' }, body: { version: 0 } }],
  [
    'userRequestController',
    'updateListing',
    'updateListing',
    { params: { id: '7' }, body: { price: '100', stock: 1 } },
  ],
  [
    'userRequestController',
    'review',
    'decide',
    { params: { id: '7' }, body: { version: 0, status: 'APPROVED' } },
  ],
])
  test(name + ': ' + method + ' forwards model outages instead of fake success', async () => {
    const error = new Error('Database unavailable');
    (name === 'requestTypeController' ? types : requests)[member] = async () => {
      throw error;
    };
    assert.equal(
      (
        await invoke(
          (name === 'requestTypeController' ? typeController : controller)[method],
          input,
        )
      ).error,
      error,
    );
  });
