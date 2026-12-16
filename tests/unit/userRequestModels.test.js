import test, { mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { unitDb as db, mockModel } from '../helpers/controllerTest.js';

mockModel('creatorWorkflowModel', {
  getVendorState: async () => ({ artistProfiles: [], podcasts: {}, events: {} }),
  getAllUserPhones: async () => ({}),
  getUserPhone: async () => '+919876543210',
});

const types = (await import('../../models/requestTypeModel.js')).default();
const requests = (await import('../../models/userRequestModel.js')).default();
const type = { id: 2, code: 'sell', name: 'Sell', kind: 'SELL', active: true };
const body = {
  title: 'My painting',
  message: 'Please review this painting.',
  consent: true,
  categoryKind: 'painting',
  categoryId: 1,
  price: '4000',
  condition: 'NEW',
  material: 'Acrylic on canvas',
  size: '24 x 36 in',
  images: ['/uploads/11111111-1111-4111-8111-111111111111.jpg'],
};
let saved;
beforeEach(() => {
  for (const name of [
    'requestType',
    'userRequest',
    'artCategory',
    'craftCategory',
    'artistProfile',
    'artProduct',
    'craftProduct',
    'commerceEntry',
    'siteSection',
    'user',
  ]) {
    db[name] = {};
    for (const method of ['findMany', 'findFirst', 'findUnique', 'create', 'update', 'upsert', 'count', 'aggregate'])
      db[name][method] = mock.fn(async (args) =>
        method === 'findMany'
          ? []
          : method === 'count'
            ? 0
            : method === 'aggregate'
              ? { _max: { id: 0 } }
              : method === 'create' || method === 'upsert'
                ? { id: 11, ...(args?.create || args?.data) }
                : method === 'update'
                  ? { id: 11, ...args?.data }
                  : null,
      );
  }
  db.$queryRaw = mock.fn(async () => [{ id: 1 }]);
  db.$transaction = mock.fn(async (operation) => operation(db));
  db.requestType.findUnique = mock.fn(async () => ({ ...type }));
  db.artCategory.findFirst = mock.fn(async () => ({ id: 1, category_name: 'Painting', status: true }));
  db.craftCategory.findFirst = mock.fn(async () => ({ id: 1, category_name: 'Craft', status: true }));
  db.artistProfile.findFirst = mock.fn(async () => ({ id: 3, artist_name: 'Artist' }));
  db.user.findUnique = mock.fn(async () => ({ id: 12, name: 'Seller Name' }));
  db.artProduct.create = mock.fn(async ({ data }) => ({
    id: 41,
    ...data,
    price: data.price,
    reserved_stock: 0,
  }));
  db.craftProduct.create = mock.fn(async ({ data }) => ({
    id: 51,
    ...data,
    price: data.price,
    reserved_stock: 0,
  }));
  db.userRequest.create = mock.fn(async ({ data }) => {
    saved = { id: 7, ...data };
    return saved;
  });
  db.userRequest.update = mock.fn(async ({ data }) => ({ id: 7, ...data }));
});
test('requestTypeModel: active/all lists, find/create and rename retain explicit data', async () => {
  await types.list(true);
  assert.deepEqual(db.requestType.findMany.mock.calls[0].arguments[0].where, { active: true });
  await types.list();
  await types.find(2);
  await types.create(type);
  await types.update(2, { ...type, name: 'Renamed' });
  assert.equal(db.requestType.update.mock.calls[0].arguments[0].data.name, 'Renamed');
});
test('requestTypeModel: absent row, permanent code and used-kind change protected', async () => {
  db.requestType.findUnique = async () => null;
  await assert.rejects(types.update(2, type), { status: 404 });
  db.requestType.findUnique = async () => type;
  await assert.rejects(types.update(2, { ...type, code: 'new-code' }), { status: 409 });
  db.userRequest.count = async () => 1;
  await assert.rejects(types.update(2, { ...type, kind: 'OTHER' }), { status: 409 });
  db.userRequest.count = async () => 0;
  await types.update(2, { ...type, kind: 'OTHER' });
});
test('userRequestModel: each fresh submission starts PENDING with owner, snapshot, empty history', async () => {
  const result = await requests.submit(12, 2, body, 'fixture-key');
  assert.equal(result.existing, false);
  assert.equal(result.row.userId, 12);
  assert.equal(result.row.status, 'PENDING');
  assert.equal(result.row.typeSnapshot.kind, 'SELL');
  assert.equal(result.row.payload.categoryName, 'Painting');
  assert.deepEqual(result.row.reviews, []);
  assert.equal(result.row.version, 0);
  assert.match(result.row.reference, /^KKK-REQ-/);
  assert.equal(db.$queryRaw.mock.callCount(), 3);
});
test('userRequestModel: identical idempotency retry returns same approved row; changed payload is 409', async () => {
  await requests.submit(12, 2, body, 'fixture-key');
  db.userRequest.findUnique = async () => ({ ...saved, status: 'APPROVED' });
  db.requestType.findUnique = async () => ({ ...type, active: false });
  const repeat = await requests.submit(12, 2, body, 'fixture-key');
  assert.equal(repeat.row.id, 7);
  assert.equal(repeat.existing, true);
  assert.equal(db.userRequest.create.mock.callCount(), 1);
  await assert.rejects(requests.submit(12, 2, { ...body, price: '5000' }, 'fixture-key'), {
    status: 409,
  });
});
test('userRequestModel: missing/disabled types, wrong category and unavailable artist never insert', async () => {
  db.requestType.findUnique = async () => null;
  await assert.rejects(requests.submit(12, 2, body), { status: 404 });
  db.requestType.findUnique = async () => ({ ...type, active: false });
  await assert.rejects(requests.submit(12, 2, body), { status: 409 });
  db.requestType.findUnique = async () => type;
  db.artCategory.findFirst = async () => null;
  await assert.rejects(requests.submit(12, 2, body), { status: 422 });
  db.requestType.findUnique = async () => ({ ...type, kind: 'BOOK_ARTIST' });
  db.artistProfile.findFirst = async () => null;
  await assert.rejects(
    requests.submit(12, 2, {
      ...body,
      categoryKind: 'other',
      categoryId: null,
      artistId: 3,
      scheduledDate: '2099-01-01',
      location: 'Delhi',
      duration: '2 hours',
    }),
    { status: 422 },
  );
  assert.equal(db.userRequest.create.mock.callCount(), 0);
});
test('userRequestModel: craft and optional-category collaboration snapshots use their own lookups', async () => {
  await requests.submit(12, 2, { ...body, categoryKind: 'craft' });
  assert.equal(saved.payload.categoryName, 'Craft');
  db.requestType.findUnique = async () => ({ ...type, kind: 'COLLABORATION' });
  await requests.submit(12, 2, {
    ...body,
    categoryKind: 'other',
    categoryId: null,
    artistId: 3,
    brandName: 'Test Brand',
    proposal: 'An exhibition collaboration.',
  });
  assert.equal(saved.payload.artistName, 'Artist');
  assert.equal(saved.payload.categoryName, '');
});
test('userRequestModel: booking past date rejected before a new submission', async () => {
  db.requestType.findUnique = async () => ({ ...type, kind: 'BOOK_ARTIST' });
  await assert.rejects(
    requests.submit(12, 2, {
      ...body,
      artistId: 3,
      scheduledDate: '2000-01-01',
      location: 'Delhi',
      duration: '2 hours',
    }),
    { status: 422 },
  );
});
test('userRequestModel: customer where cannot be overridden; admin includes only safe user contact fields', async () => {
  await requests.list({ userId: 99, status: 'PENDING' }, 2, 10, 12);
  const own = db.userRequest.findMany.mock.calls[0].arguments[0];
  assert.equal(own.where.userId, 12);
  assert.equal(own.skip, 10);
  assert.equal(own.include, undefined);
  await requests.list({}, 1);
  const admin = db.userRequest.findMany.mock.calls[1].arguments[0];
  assert.deepEqual(Object.keys(admin.include.user.select).sort(), [
    'email',
    'id',
    'name',
    'role',
  ]);
  await requests.find(7, 12);
  assert.deepEqual(db.userRequest.findFirst.mock.calls[0].arguments[0].where, {
    id: 7,
    userId: 12,
  });
  await requests.find(7);
  await requests.options();
  assert.equal(db.artCategory.findMany.mock.calls[0].arguments[0].where.status, true);
});
function pending(patch = {}) {
  db.userRequest.findFirst = async () => ({
    id: 7,
    userId: 12,
    reference: 'KKK-REQ-TEST',
    title: 'My painting',
    message: 'Please review this painting.',
    categoryKind: 'painting',
    categoryId: 1,
    status: 'PENDING',
    version: 0,
    typeSnapshot: { kind: 'SELL' },
    payload: {
      price: '4000.00',
      quantity: 2,
      condition: 'NEW',
      images: ['/uploads/11111111-1111-4111-8111-111111111111.jpg'],
    },
    reviews: [],
    ...patch,
  });
}
test('userRequestModel: approve/reject/cancel append actor history and increment version', async () => {
  pending();
  await requests.decide(7, 'APPROVED', 'Approved this artwork', 0, 1);
  const decision = db.userRequest.update.mock.calls[0].arguments[0].data;
  assert.deepEqual(decision.version, { increment: 1 });
  assert.equal(decision.reviews[0].actorKind, 'admin');
  pending();
  await requests.decide(7, 'REJECTED', 'Please provide more details', 0, 1);
  pending();
  await requests.decide(7, 'CANCELLED', 'Cancelled by requester', 0, 12, 12);
  assert.equal(
    db.userRequest.update.mock.calls[2].arguments[0].data.reviews[0].actorKind,
    'user',
  );
});
test('userRequestModel: missing/old/final decisions and unauthorized review are blocked', async () => {
  await assert.rejects(requests.decide(7, 'INVALID', '', 0, 1), { status: 422 });
  await assert.rejects(requests.decide(7, 'CANCELLED', '', 0, 1), { status: 422 });
  await assert.rejects(requests.decide(7, 'APPROVED', '', 0, 1), { status: 404 });
  pending({ version: 1 });
  await assert.rejects(requests.decide(7, 'APPROVED', '', 0, 1), { status: 409 });
  pending({ status: 'APPROVED' });
  await assert.rejects(requests.decide(7, 'APPROVED', '', 0, 1), { status: 409 });
  pending();
  await assert.rejects(requests.decide(7, 'APPROVED', '', 0, 12, 12), { status: 403 });
  await assert.rejects(requests.decide(7, 'APPROVED', '', 0, 2), { status: 403 });
  assert.equal(db.userRequest.update.mock.callCount(), 0);
});
test('userRequestModel: booking approval rechecks date and artist availability', async () => {
  pending({
    typeSnapshot: { kind: 'BOOK_ARTIST' },
    artistId: 3,
    payload: { scheduledDate: '2000-01-01' },
  });
  await assert.rejects(requests.decide(7, 'APPROVED', '', 0, 1), { status: 409 });
  pending({
    typeSnapshot: { kind: 'BOOK_ARTIST' },
    artistId: 3,
    payload: { scheduledDate: '2099-01-01' },
  });
  db.artistProfile.findFirst = async () => null;
  await assert.rejects(requests.decide(7, 'APPROVED', '', 0, 1), { status: 409 });
  db.artistProfile.findFirst = async () => ({ id: 3 });
  await requests.decide(7, 'APPROVED', '', 0, 1);
});
test('userRequestModel: approved SELL/SECOND_HAND publish to catalog; owner updates price/stock safely', async () => {
  pending({ typeSnapshot: { kind: 'SECOND_HAND' }, categoryKind: 'craft', categoryId: 1 });
  const approved = await requests.decide(7, 'APPROVED', 'Approved craft listing', 0, 1);
  assert.equal(approved.payload.publishedProductType, 'craft');
  assert.equal(approved.payload.publishedProductId, 51);
  assert.equal(approved.listing.publicPath, '/crafts/51');
  assert.equal(db.commerceEntry.create.mock.callCount(), 1);

  db.userRequest.findFirst = async () => ({
    id: 7,
    userId: 12,
    status: 'APPROVED',
    typeSnapshot: { kind: 'SECOND_HAND' },
    payload: {
      publishedProductType: 'craft',
      publishedProductId: 51,
    },
  });
  db.craftProduct.findFirst = async () => ({
    id: 51,
    sku: 'REQ-7',
    additional_information: { ownerUserId: 12, sourceRequestId: 7 },
    stock: 2,
    reserved_stock: 1,
    price: '4000.00',
    status: true,
  });
  await assert.rejects(requests.updateListing(7, 12, { price: '4500.00', stock: 0 }), {
    status: 409,
  });
  db.craftProduct.update = async ({ data }) => ({
    id: 51,
    reserved_stock: 1,
    status: true,
    ...data,
  });
  const updated = await requests.updateListing(7, 12, {
    price: '4500.00',
    stock: 4,
    size: '14 x 14 in',
    material: 'Hand-thrown clay',
    title: 'Updated Pre-owned Vase',
    about: 'Updated detailed description for the vase.',
    condition: 'RESTORED',
    ownershipNote: 'Restored by the original studio in 2024.',
    active: true,
  });
  assert.equal(updated.listing.price, '4500.00');
  assert.equal(updated.listing.stock, 4);
  assert.equal(updated.listing.availableStock, 3);
  assert.equal(updated.listing.size, '14 x 14 in');
  assert.equal(updated.listing.material, 'Hand-thrown clay');
  assert.equal(updated.listing.title, 'Updated Pre-owned Vase');
  assert.equal(updated.listing.condition, 'RESTORED');
  await assert.rejects(
    requests.updateListing(7, 12, { price: '4500.00', stock: 4, condition: 'NEW' }),
    { status: 422 },
  );

  db.userRequest.findFirst = async () => ({
    id: 8,
    userId: 12,
    status: 'APPROVED',
    typeSnapshot: { kind: 'COLLABORATION' },
  });
  await assert.rejects(requests.updateListing(8, 12, { price: '4500.00', stock: 1 }), {
    status: 409,
  });
});
