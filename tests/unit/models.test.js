// REAL model methods with a mocked Prisma boundary. SQL execution/rollback is covered separately in MySQL tests.
import test, { mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { unitDb as db } from '../helpers/controllerTest.js';
import { defaultPricing } from '../../utils/commercePricing.js';
const { defaultDelivery } = await import('../../models/commerceSettingsModel.js');
import { encryptSecrets, decryptSecrets } from '../../utils/commerceSecrets.js';
import { createHash } from 'node:crypto';
import { cartItems } from '../../utils/orderInput.js';
import { reportRange } from '../../utils/commerceDates.js';
const tables = [
  'admin',
  'user',
  'artCategory',
  'craftCategory',
  'artProduct',
  'craftProduct',
  'artistProfile',
  'artistStory',
  'event',
  'podcast',
  'opportunity',
  'newsArticle',
  'banner',
  'craft',
  'enquiry',
  'opportunityApplication',
  'opportunitySubmission',
  'siteSection',
  'order',
  'orderItem',
  'paymentAttempt',
  'commerceEntry',
  'commerceSettings',
];
beforeEach(() => {
  for (const table of tables) {
    db[table] = {};
    for (const action of [
      'count',
      'findMany',
      'findFirst',
      'findUnique',
      'findUniqueOrThrow',
      'create',
      'update',
      'updateMany',
      'upsert',
      'delete',
      'aggregate',
    ])
      db[table][action] = mock.fn(async (args) =>
        action === 'findMany'
          ? []
          : action === 'count'
            ? 0
            : action === 'updateMany'
              ? { count: 1 }
              : action === 'aggregate'
                ? { _sum: { amount: 0 }, _max: { id: 0 } }
                : { id: 9, ...args?.data },
      );
  }
  db.$queryRaw = mock.fn(async () => []);
  db.$transaction = mock.fn(async (action) =>
    typeof action === 'function' ? action(db) : Promise.all(action),
  );
});
const models = {};
for (const name of [
  'admin',
  'user',
  'artCategory',
  'craftCategory',
  'artProduct',
  'craftProduct',
  'artistProfile',
  'artistStory',
  'event',
  'podcast',
  'opportunity',
  'news',
  'homeBanner',
  'homeCraft',
  'enquiry',
  'application',
  'submission',
  'page',
  'media',
  'dashboard',
  'my',
  'delivery',
  'commerceSettings',
  'order',
  'payment',
  'commerceAdmin',
])
  models[name] = (await import('../../models/' + name + 'Model.js')).default;
const argsOf = (fn) => fn.mock.calls.at(-1)?.arguments[0];

test('admin/user models: identity lookup, password persistence boundary, safe list and session revocation', async () => {
  const admin = models.admin(),
    user = models.user();
  await admin.findById(2);
  assert.deepEqual(argsOf(db.admin.findUnique), { where: { id: 2 } });
  await admin.findByUsername('vendor');
  assert.deepEqual(argsOf(db.admin.findUnique), { where: { username: 'vendor' } });
  await user.findById(7);
  await user.findByEmail('buyer@example.test');
  assert.equal(argsOf(db.user.findUnique).where.email, 'buyer@example.test');
  await user.create({ name: 'Buyer', password: 'hashed' });
  assert.equal(argsOf(db.user.create).data.password, 'hashed');
  await user.countByStatus();
  assert.deepEqual(argsOf(db.user.count).where, {});
  await user.countByStatus('PENDING');
  assert.equal(argsOf(db.user.count).where.status, 'PENDING');
  for (const status of ['', 'APPROVED']) {
    await user.listByStatus(status, 2);
    const args = argsOf(db.user.findMany);
    assert.equal(args.skip, 10);
    assert.equal(args.select.password, undefined);
    assert.equal(args.select.version, undefined);
  }
  await user.changeStatus(7, 'REJECTED');
  assert.deepEqual(argsOf(db.user.update).data, {
    status: 'REJECTED',
    version: { increment: 1 },
  });
});
for (const name of ['artCategory', 'craftCategory', 'artistStory'])
  test(
    name +
      'Model: CRUD owner cannot be overridden; dropdowns retain current inactive record only',
    async () => {
      const model = models[name](),
        table = db[name];
      await model.countForAccount(2);
      await model.listForAccount(2, 2);
      assert.equal(argsOf(table.findMany).where.vender_id, 2);
      assert.equal(argsOf(table.findMany).skip, 10);
      await model.findForAccount(2, 9);
      assert.deepEqual(argsOf(table.findFirst).where, { id: 9, vender_id: 2 });
      await model.createForAccount(2, { vender_id: 99, title: 'Fixture' });
      assert.equal(argsOf(table.create).data.vender_id, 2);
      await model.updateForAccount(2, 9, { status: false });
      assert.equal(argsOf(table.updateMany).where.vender_id, 2);
      if (name !== 'artistStory') {
        await model.listForDropdown(2);
        assert.equal(argsOf(table.findMany).where.OR.length, 1);
        await model.listForDropdown(2, 9);
        assert.equal(argsOf(table.findMany).where.OR.length, 2);
        await model.findForDropdown(2, 9);
        assert.equal(argsOf(table.findFirst).where.status, true);
        await model.findForDropdown(2, 9, 9);
        assert.equal(argsOf(table.findFirst).where.status, undefined);
      }
    },
  );
test('artistProfileModel: vendor uniqueness lock, superadmin scope and current inactive dropdown', async () => {
  const model = models.artistProfile();
  for (const id of [1, 2]) {
    await model.countForAccount(id);
    assert.deepEqual(argsOf(db.artistProfile.count).where, id === 1 ? {} : { vender_id: 2 });
    await model.listForAccount(id, 1);
    await model.findForAccount(id, 9);
    await model.updateForAccount(id, 9, { status: false });
    assert.equal(
      argsOf(db.artistProfile.updateMany).where.vender_id,
      id === 1 ? undefined : 2,
    );
  }
  await model.createForAccount(2, { artist_name: 'Artist' });
  assert.equal(db.$queryRaw.mock.callCount(), 1);
  assert.equal(argsOf(db.artistProfile.create).data.vender_id, 2);
  db.artistProfile.count = async () => 1;
  await assert.rejects(model.createForAccount(2, {}), { status: 409 });
  await model.createForAccount(1, {});
  await model.ownProfiles(2);
  assert.equal(argsOf(db.artistProfile.findMany).take, 2);
  await model.allForDropdown();
  for (const id of [1, 2])
    for (const current of [null, 9]) {
      await model.findForDropdown(id, 9, current);
      const where = argsOf(db.artistProfile.findFirst).where;
      assert.equal(where.vender_id, id === 1 ? undefined : 2);
      assert.equal(where.status, current ? undefined : true);
    }
  await model.listPublished();
  await model.findPublished(9);
  assert.equal(argsOf(db.artistProfile.findFirst).where.details_status, true);
});
for (const [name, type] of [
  ['artProduct', 'painting'],
  ['craftProduct', 'craft'],
])
  test(
    name + 'Model: stock edits are locked, audited and cannot invalidate reserved orders',
    async () => {
      const model = models[name](),
        table = db[name];
      await model.countForAccount(2);
      await model.listForAccount(2, 2);
      await model.findForAccount(2, 9);
      assert.equal(argsOf(table.findFirst).where.vender_id, 2);
      table.create = mock.fn(async (args) => ({ id: 9, stock: 3, ...args.data }));
      await model.createForAccount(2, { stock: 3, price: '4000' });
      assert.equal(argsOf(db.commerceEntry.create).data.kind, 'STOCK_OPENING');
      assert.equal(argsOf(db.commerceEntry.create).data.product_type, type);
      table.findFirst = async () => null;
      assert.deepEqual(await model.updateForAccount(2, 9, { stock: 3 }), { count: 0 });
      table.findFirst = mock.fn(async () => ({ stock: 3, reserved_stock: 2 }));
      await assert.rejects(model.updateForAccount(2, 9, { stock: 1 }), { status: 409 });
      assert.equal(table.update.mock.callCount(), 0);
      await model.updateForAccount(2, 9, { stock: 4 });
      assert.equal(argsOf(db.commerceEntry.create).data.quantity, 1);
      await model.updateForAccount(2, 9, { status: false });
      await model.findDuplicateSku(2, 'SKU');
      assert.equal(argsOf(table.findFirst).where.id, undefined);
      await model.findDuplicateSku(2, 'SKU', 9);
      assert.deepEqual(argsOf(table.findFirst).where.id, { not: 9 });
    },
  );
for (const name of ['artProduct', 'craftProduct', 'artistStory'])
  test(
    name + 'Model: public records reject orphan owners/foreign artists/categories',
    async () => {
      const model = models[name](),
        table = db[name];
      const valid = {
        id: 9,
        vender_id: 2,
        artist: { vender_id: 2 },
        art_category: { vender_id: 2 },
        category: { vender_id: 2 },
      };
      for (const row of [
        null,
        { ...valid, vender_id: null },
        { ...valid, artist: { vender_id: 99 } },
        ...(name === 'artistStory'
          ? []
          : [{ ...valid, art_category: { vender_id: 99 }, category: { vender_id: 99 } }]),
      ]) {
        table.findFirst = async () => row;
        assert.equal(await model.findPublished(9), null);
      }
      table.findMany = async () => [valid, { ...valid, vender_id: null }];
      assert.equal((await model.listPublished()).length, 1);
      table.findFirst = async () => valid;
      assert.equal((await model.findPublished(9)).id, 9);
    },
  );
for (const [name, tableName] of [
  ['event', 'event'],
  ['podcast', 'podcast'],
  ['opportunity', 'opportunity'],
  ['news', 'newsArticle'],
  ['homeBanner', 'banner'],
  ['homeCraft', 'craft'],
])
  test(name + 'Model: persistence and public status filters contract', async () => {
    const model = models[name](),
      table = db[tableName];
    await model.countForAdmin();
    await model.listForAdmin(2);
    assert.equal(argsOf(table.findMany).skip, 10);
    await model.listForAdmin(2, 5);
    assert.equal(argsOf(table.findMany).skip, 5);
    await model.findById(9);
    assert.equal(argsOf(table.findUniqueOrThrow).where.id, 9);
    await model.create({ title: 'Fixture' });
    await model.update(9, { active: false });
    assert.deepEqual(argsOf(table.update), { where: { id: 9 }, data: { active: false } });
    await model.delete(9);
    assert.equal(argsOf(table.delete).where.id, 9);
    await model.listPublished();
    assert.equal(argsOf(table.findMany).where.active, true);
    if (!name.startsWith('home')) {
      await model.findPublished('fixture');
      assert.deepEqual(argsOf(table.findFirst).where, { active: true, slug: 'fixture' });
    }
  });
for (const [name, tableName] of [
  ['enquiry', 'enquiry'],
  ['application', 'opportunityApplication'],
  ['submission', 'opportunitySubmission'],
])
  test(
    name + 'Model: inbox paging/private data stays behind admin model boundary',
    async () => {
      const model = models[name](),
        table = db[tableName];
      await model.create({ reference: 'FIXTURE', email: 'private@example.test' });
      await model.countForAdmin();
      await model.listForAdmin(2);
      assert.equal(argsOf(table.findMany).skip, 10);
      await model.listForAdmin(3, 5);
      assert.equal(argsOf(table.findMany).skip, 10);
      if (name !== 'submission') {
        await model.changeStatus(9, 'APPROVED');
        assert.equal(argsOf(table.update).data.status, 'APPROVED');
      }
      if (name === 'application') {
        await model.findById(9);
        assert.equal(argsOf(table.findUniqueOrThrow).where.id, 9);
      }
    },
  );
test('applicationModel: inbox includes the opportunity title; tab counts keep search but ignore status', async () => {
  const model = models.application();
  const table = db.opportunityApplication;
  await model.listForAdmin(1, 10, { status: 'PENDING', q: 'mural' });
  const list = argsOf(table.findMany);
  assert.deepEqual(list.include, { opportunity: { select: { title: true } } });
  assert.equal(list.where.status, 'PENDING');
  assert.ok(list.where.OR.some((rule) => rule.opportunity?.title.contains === 'mural'));
  table.groupBy = mock.fn(async () => [{ status: 'PENDING', _count: { _all: 2 } }]);
  assert.deepEqual(await model.statusCounts({ status: 'APPROVED', q: 'mural' }), { PENDING: 2 });
  assert.equal(argsOf(table.groupBy).where.status, undefined);
});
test('submissionModel: inbox search limits rows to matching ids; tab counts ignore status', async () => {
  const model = models.submission();
  const table = db.opportunitySubmission;
  db.$queryRaw = mock.fn(async () => [{ id: 4 }]);
  await model.listForAdmin(1, 10, { status: 'PENDING', q: 'mural' });
  assert.deepEqual(argsOf(table.findMany).where, { status: 'PENDING', id: { in: [4] } });
  table.groupBy = mock.fn(async () => [{ status: 'PENDING', _count: { _all: 2 } }]);
  assert.deepEqual(await model.statusCounts({ status: 'APPROVED' }), { PENDING: 2 });
  assert.deepEqual(argsOf(table.groupBy).where, {});
});
test('submissionModel: approve publishes once, removes contact fields, rejects expired, rejection unpublishes', async () => {
  const model = models.submission();
  db.opportunitySubmission.findUniqueOrThrow = async () => ({
    payload: {
      deadline: '2099-12-31',
      title: 'Public opportunity',
      email: 'private',
      phone: 'private',
      website: 'private',
      contact: 'private',
      consent: true,
    },
  });
  db.opportunity.findUnique = async () => null;
  await model.review(9, 'APPROVED');
  const data = argsOf(db.opportunity.create).data;
  for (const field of ['email', 'phone', 'website', 'contact', 'consent'])
    assert.equal(data[field], undefined);
  assert.equal(data.slug, 'submission-9');
  db.opportunity.findUnique = async () => ({ id: 3 });
  await model.review(9, 'APPROVED');
  assert.equal(argsOf(db.opportunity.update).data.active, true);
  await model.review(9, 'REJECTED');
  assert.equal(argsOf(db.opportunity.update).data.active, false);
  db.opportunity.findUnique = async () => null;
  await model.review(9, 'PENDING');
  db.opportunitySubmission.findUniqueOrThrow = async () => ({
    payload: { deadline: '2000-01-01' },
  });
  await assert.rejects(model.review(9, 'APPROVED'), { status: 422 });
});
test('page/dashboard/example/media models: complete readable queries and real image inventory', async () => {
  const page = models.page();
  await page.listSections();
  await page.findSection('hero');
  await page.saveSection('hero', 'Hero', { title: 'Welcome' });
  assert.equal(argsOf(db.siteSection.upsert).update.content.title, 'Welcome');
  const dashboard = await models.dashboard().countsForAccount(2);
  assert.equal(dashboard.products, 0);
  assert.equal(argsOf(db.artProduct.count).where.vender_id, 2);
  await models.my().listUsers('Alice', 2);
  assert.equal(argsOf(db.user.findMany).select.password, undefined);
  assert.equal(argsOf(db.user.findMany).skip, 10);
  await models.my().countUsers('Alice');
  const media = await models.media().listImages();
  assert.ok(media.length > 0);
  assert.ok(media.every((row) => !row.url.includes('private-uploads')));
});
test('settings/delivery models: defaults, per-vendor rates and encrypted credentials roundtrip', async () => {
  db.commerceSettings.findUnique = async () => null;
  const settings = models.commerceSettings();
  assert.equal((await settings.get()).delivery.allIndia, false);
  let saved;
  db.commerceSettings.upsert = async (args) => {
    saved = args.create;
    return saved;
  };
  await settings.save(1, {
    pricing: { ...defaultPricing, vendorOverrides: { 2: { commissionPercent: 12 } } },
    delivery: { ...defaultDelivery, allIndia: true },
    gateways: {
      razorpay: {
        enabled: true,
        environment: 'sandbox',
        sandbox: { credentials: { keyId: 'public', keySecret: 'private' } },
      },
    },
  });
  assert.equal(decryptSecrets(saved.gateways.razorpay.sandbox.secrets).keySecret, 'private');
  assert.ok(!JSON.stringify(settings.safe(saved)).includes('private'));
  db.commerceSettings.findUnique = async () => saved;
  assert.equal((await models.delivery().check('110001')).serviceable, true);
  await settings.save(1, {
    gateways: {
      razorpay: {
        enabled: true,
        environment: 'sandbox',
        sandbox: { credentials: { keySecret: '' } },
      },
    },
  });
  assert.equal(decryptSecrets(saved.gateways.razorpay.sandbox.secrets).keySecret, 'private');
  await settings.save(1, {
    gateways: {
      razorpay: {
        enabled: false,
        environment: 'sandbox',
        sandbox: { removeCredentials: true },
      },
    },
  });
  assert.deepEqual(decryptSecrets(saved.gateways.razorpay.sandbox.secrets), {});
});
for (const input of [
  { pricing: { ...defaultPricing, commissionPercent: 101 } },
  { pricing: { ...defaultPricing, taxScope: 'invalid' } },
  { pricing: { ...defaultPricing, enteredIncludesGst: 'true' } },
  { pricing: { ...defaultPricing, vendorOverrides: { bad: {} } } },
  { delivery: { ...defaultDelivery, reservationMinutes: 4 } },
  { delivery: { ...defaultDelivery, allIndia: 'yes' } },
  { delivery: { ...defaultDelivery, pincodes: [{ pincode: '000000', enabled: true }] } },
  { gateways: { bad: { enabled: true, environment: 'sandbox' } } },
  { gateways: { razorpay: { enabled: 'true', environment: 'sandbox' } } },
  {
    gateways: {
      razorpay: {
        enabled: true,
        environment: 'sandbox',
        sandbox: { credentials: { keySecret: 123 } },
      },
    },
  },
])
  test('settingsModel rejects malformed config ' + JSON.stringify(input), async () => {
    db.commerceSettings.findUnique = async () => null;
    await assert.rejects(models.commerceSettings().save(1, input), { status: 422 });
    assert.equal(db.commerceSettings.upsert.mock.callCount(), 0);
  });

function financialFixture() {
  const product = {
    id: 9,
    vender_id: 2,
    product_name: 'Painting',
    status: true,
    art_category: { status: true, vender_id: 2 },
    category: { status: true, vender_id: 2 },
    artist: null,
    stock: 3,
    reserved_stock: 1,
    price: '4000',
    sku: 'FIXTURE',
    image_one: '/fixture.jpg',
  };
  const item = {
    id: 4,
    product_id: 9,
    product_type: 'painting',
    vendor_id: 2,
    quantity: 1,
    entered_price: '4000',
    selling_price: '4472',
    commission: '400',
    commission_gst: '72',
    vendor_payable: '4000',
    pricing: {},
    status: 'CONFIRMED',
  };
  const order = {
    id: 11,
    user_id: 7,
    order_id: 'ORDER',
    inventory_state: 'RESERVED',
    payment_status: 'PENDING',
    order_status: 'PENDING_PAYMENT',
    total_amount: '4522',
    shipping_charge: '50',
    items: [item],
    expires_at: new Date(Date.now() - 1000),
    user: { email: 'buyer@example.test' },
  };
  const attempt = {
    id: 5,
    order_id: 11,
    reference: 'PAY',
    gateway: 'razorpay',
    environment: 'sandbox',
    status: 'READY',
    amount: '4522',
    credentials_snapshot: encryptSecrets({ keySecret: 'secret' }),
  };
  db.artProduct.findUnique = async () => product;
  db.craftProduct.findUnique = async () => product;
  db.commerceSettings.findUnique = async () => ({
    pricing: {
      ...defaultPricing,
      commissionPercent: 10,
      productGstPercent: 12,
      commissionGstPercent: 18,
    },
    delivery: { ...defaultDelivery, allIndia: true, shipping: '50' },
  });
  db.order.findFirst = async () => order;
  db.order.findUnique = async () => null;
  db.order.findUniqueOrThrow = async () => order;
  db.paymentAttempt.findFirst = async () => null;
  db.paymentAttempt.findUniqueOrThrow = mock.fn(async () => attempt);
  db.paymentAttempt.findUnique = async () => attempt;
  db.paymentAttempt.update = mock.fn(async (args) => ({ ...attempt, ...args.data }));
  db.commerceEntry.findFirst = async () => null;
  db.commerceEntry.findUnique = async () => null;
  return { product, item, order, attempt };
}
const successPayment = {
  status: 'SUCCESS',
  paymentId: 'PAYMENT',
  amount: '4522',
  currency: 'INR',
  method: 'upi',
  bankReference: 'BANK',
};
test('orderModel: quote uses actual vendor pricing and crafts/paintings without exposing margins', async () => {
  financialFixture();
  const model = models.order();
  for (const key of ['p-9', 'c-9']) {
    const result = await model.quote(cartItems([{ id: key, qty: 1 }]), '110001');
    assert.equal(result.total, 452200);
    assert.equal(result.items[0].vendorId, undefined);
    assert.equal(result.items[0].pricing, undefined);
  }
});
for (const mutation of [
  null,
  { status: false },
  { art_category: { status: false } },
  { vender_id: null },
  { art_category: { status: true, vender_id: 99 } },
  { artist: { status: false, vender_id: 2 } },
  { artist: { status: true, vender_id: 99 } },
  { stock: 1, reserved_stock: 1 },
])
  test(
    'orderModel: quote rejects unpublished/orphan/foreign/sold-out product ' +
      JSON.stringify(mutation),
    async () => {
      const { product } = financialFixture();
      db.artProduct.findUnique = async () =>
        mutation === null ? null : { ...product, ...mutation };
      await assert.rejects(
        models.order().quote(cartItems([{ id: 'p-9', qty: 1 }]), '110001'),
        { status: 409 },
      );
    },
  );
test('orderModel: missing delivery config, zero price and amount overflow never permit checkout', async () => {
  const { product } = financialFixture();
  db.commerceSettings.findUnique = async () => null;
  await assert.rejects(models.order().quote(cartItems([{ id: 'p-9', qty: 1 }]), '110001'), {
    status: 422,
  });
  db.commerceSettings.findUnique = async () => ({
    pricing: defaultPricing,
    delivery: { ...defaultDelivery, allIndia: true },
  });
  product.price = '0';
  await assert.rejects(models.order().quote(cartItems([{ id: 'p-9', qty: 1 }]), '110001'), {
    status: 422,
  });
  product.price = '9999999999.99';
  await assert.rejects(models.order().quote(cartItems([{ id: 'p-9', qty: 2 }]), '110001'), {
    status: 422,
  });
});
test('orderModel: stale quote cannot reserve; valid order snapshots then idempotent payload matches', async () => {
  financialFixture();
  const model = models.order(),
    cart = cartItems([{ id: 'p-9', qty: 1 }]),
    address = { pincode: '110001' };
  const quote = await model.quote(cart, '110001');
  await assert.rejects(model.place(7, cart, address, 'KEY', 'stale'), { status: 409 });
  assert.equal(db.order.create.mock.callCount(), 0);
  db.order.create = mock.fn(async (args) => ({
    id: 11,
    ...args.data,
    items: args.data.items.create,
  }));
  const order = await model.place(7, cart, address, 'KEY', quote.quoteHash);
  assert.equal(Number(order.total), 4522);
  assert.equal(argsOf(db.artProduct.update).data.reserved_stock.increment, 1);
  const hash = createHash('sha256').update(JSON.stringify({ cart, address })).digest('hex');
  db.order.findUnique = async () => ({ id: 11, items: [], request_hash: hash });
  assert.equal((await model.place(7, cart, address, 'KEY', quote.quoteHash)).id, 11);
  db.order.findUnique = async () => ({ id: 11, items: [], request_hash: 'different' });
  await assert.rejects(model.place(7, cart, address, 'KEY', quote.quoteHash), { status: 409 });
});
test('orderModel: customer history/detail/cancel and paid/missing/hold inconsistencies', async () => {
  const { order } = financialFixture();
  const model = models.order();
  db.order.findMany = async () => [order];
  assert.equal((await model.listCustomer(7, 1)).rows.length, 1);
  assert.equal((await model.customerDetail(7, 11)).number, 'ORDER');
  await model.cancel(7, 11);
  assert.equal(argsOf(db.artProduct.updateMany).data.reserved_stock.decrement, 1);
  order.payment_status = 'SUCCESS';
  await assert.rejects(model.cancel(7, 11), { status: 409 });
  order.payment_status = 'PENDING';
  db.artProduct.updateMany = async () => ({ count: 0 });
  await assert.rejects(model.cancel(7, 11), { status: 409 });
  db.order.findFirst = async () => null;
  await assert.rejects(model.cancel(7, 11), { status: 404 });
  await assert.rejects(model.customerDetail(7, 11), { status: 404 });
});
test('paymentModel: attempt begin/reuse, absent/paid/expired restrictions and retry hold', async () => {
  const { order, attempt, product } = financialFixture(),
    model = models.payment();
  db.paymentAttempt.create = mock.fn(async (args) => ({ id: 5, ...args.data }));
  await model.begin(7, 11, 'razorpay', 'sandbox', {});
  assert.equal(argsOf(db.paymentAttempt.create).data.amount, '4522');
  db.paymentAttempt.findFirst = async () => attempt;
  assert.equal((await model.begin(7, 11, 'payu', 'sandbox', {})).existing, true);
  db.paymentAttempt.findFirst = async () => null;
  order.inventory_state = 'RELEASED';
  await model.begin(7, 11, 'payu', 'sandbox', {});
  assert.equal(argsOf(db.artProduct.update).data.reserved_stock.increment, 1);
  product.stock = product.reserved_stock;
  await assert.rejects(model.begin(7, 11, 'payu', 'sandbox', {}), { status: 409 });
  for (const status of ['CANCELLED', 'EXPIRED']) {
    order.order_status = status;
    await assert.rejects(model.begin(7, 11, 'payu', 'sandbox', {}), { status: 409 });
  }
  order.order_status = 'CONFIRMED';
  order.payment_status = 'SUCCESS';
  await assert.rejects(model.begin(7, 11, 'payu', 'sandbox', {}), { status: 409 });
  db.order.findFirst = async () => null;
  await assert.rejects(model.begin(7, 11, 'payu', 'sandbox', {}), { status: 404 });
});
test('paymentModel: late READY/error cannot downgrade paid attempt; recovery link has strict guards', async () => {
  const { attempt } = financialFixture(),
    model = models.payment();
  await model.ready(5, { providerOrderId: 'ORDER', checkout: { kind: 'razorpay' } });
  assert.deepEqual(argsOf(db.paymentAttempt.updateMany).where.status.in, [
    'CREATING',
    'ERROR',
  ]);
  await model.error(5, 'Timeout');
  assert.deepEqual(argsOf(db.paymentAttempt.updateMany).where.status, { not: 'SUCCESS' });
  await model.find('PAY');
  assert.equal(argsOf(db.paymentAttempt.findUniqueOrThrow).where.reference, 'PAY');
  await assert.rejects(model.attachProviderOrder('PAY', 'ORDER', 1), { status: 409 });
  attempt.status = 'ERROR';
  await model.attachProviderOrder('PAY', 'ORDER', 1);
  assert.equal(argsOf(db.paymentAttempt.update).data.provider_order_id, 'ORDER');
  await model.pending();
  await model.expiryCandidates();
});
for (const mode of [
  'success',
  'late-success',
  'duplicate-success',
  'overpayment',
  'cancelled',
  'no-stock',
  'failed',
  'pending',
  'older-failed',
  'already-paid',
])
  test(
    'paymentModel: state machine ' + mode + ' keeps stock/accounting coherent',
    async () => {
      const { order, attempt, product } = financialFixture(),
        model = models.payment();
      let result = { ...successPayment };
      if (mode === 'late-success') order.inventory_state = 'RELEASED';
      if (mode === 'duplicate-success') order.inventory_state = 'COMMITTED';
      if (mode === 'overpayment') db.paymentAttempt.findFirst = async () => ({ id: 99 });
      if (mode === 'cancelled') order.order_status = 'CANCELLED';
      if (mode === 'no-stock') {
        order.inventory_state = 'RELEASED';
        product.stock = 0;
      }
      if (['failed', 'pending', 'older-failed', 'already-paid'].includes(mode))
        result = {
          status: mode === 'pending' ? 'PENDING' : 'FAILED',
          amount: '4522',
          method: '',
          bankReference: '',
        };
      if (mode === 'older-failed') db.paymentAttempt.count = async () => 1;
      if (mode === 'already-paid') attempt.status = 'SUCCESS';
      const saved = await model.recordVerified('PAY', result, 1);
      if (['success', 'late-success'].includes(mode)) {
        assert.equal(saved.status, 'SUCCESS');
        assert.equal(argsOf(db.artProduct.update).data.stock.decrement, 1);
        assert.equal(argsOf(db.order.update).data.inventory_state, 'COMMITTED');
      }
      if (['cancelled', 'no-stock', 'overpayment'].includes(mode))
        assert.equal(saved.review, true);
      if (['duplicate-success', 'pending', 'older-failed', 'already-paid'].includes(mode))
        assert.equal(db.artProduct.update.mock.callCount(), 0);
      if (mode === 'failed')
        assert.equal(argsOf(db.order.update).data.payment_status, 'FAILED');
    },
  );
for (const bad of [{ amount: '1' }, { currency: 'USD' }, { paymentId: '' }])
  test(
    'paymentModel: invalid verified ' + JSON.stringify(bad) + ' cannot reach stock update',
    async () => {
      financialFixture();
      await assert.rejects(
        models.payment().recordVerified('PAY', { ...successPayment, ...bad }),
        { status: 409 },
      );
      assert.equal(db.artProduct.update.mock.callCount(), 0);
    },
  );
test('paymentModel: only unpaid expired reserved orders release holds', async () => {
  const { order } = financialFixture(),
    model = models.payment();
  await model.expire(11);
  assert.equal(argsOf(db.order.update).data.order_status, 'EXPIRED');
  for (const change of [
    { payment_status: 'SUCCESS' },
    { inventory_state: 'COMMITTED' },
    { expires_at: null },
    { expires_at: new Date(Date.now() + 60000) },
  ]) {
    Object.assign(
      order,
      {
        payment_status: 'PENDING',
        inventory_state: 'RESERVED',
        expires_at: new Date(Date.now() - 1000),
      },
      change,
    );
    db.order.update.mock.resetCalls();
    await model.expire(11);
    assert.equal(db.order.update.mock.callCount(), 0);
  }
});
test('commerceAdminModel: all read methods scope vendors, report balances and newest history', async () => {
  const { order, item, attempt } = financialFixture(),
    model = models.commerceAdmin(),
    range = reportRange({ period: 'month' });
  order.items = [item];
  order.payments = [attempt];
  db.order.findMany = mock.fn(async () => [order]);
  db.paymentAttempt.findMany = async () => [
    { ...attempt, order: { ...order, items: [item] } },
  ];
  db.$queryRaw = mock.fn(async (query) =>
    String(query.strings || query.sql || '').includes('AS day')
      ? [
          {
            day: '2026-12-04',
            orders: 1n,
            units: 1n,
            gross: 4472,
            entered: 4000,
            commission: 400,
            commissionGst: 72,
            payable: 4000,
          },
        ]
      : [{ amount: '4000' }],
  );
  for (const id of [1, 2]) {
    const list = await model.orders({ id }, range, 1, 99, 'CONFIRMED');
    assert.equal(list.rows.length, 1);
    assert.equal(argsOf(db.order.findMany).where.items?.some.vendor_id, id === 1 ? 99 : 2);
    await model.payments({ id }, range, 1);
    await model.history({ id }, range, 1);
    const report = await model.reports({ id }, range);
    assert.equal(report.lifetime.outstanding, 4000);
  }
  await model.vendors();
  db.$queryRaw = async () => [
    {
      id: 9,
      type: 'painting',
      vendorId: 2,
      title: 'Painting',
      price: '4000',
      stock: 3,
      reserved: 1,
    },
  ];
  const inventory = await model.inventory({ id: 2 }, 1, 99);
  assert.equal(inventory.rows[0].available, 2);
  assert.equal(inventory.rows[0].pricing.selling, 447200);
});
test('commerceAdminModel: stock key retries cannot reuse another actor/payload; reservations protected', async () => {
  const { product } = financialFixture(),
    model = models.commerceAdmin();
  await model.adjustStock({ id: 2 }, 'painting', 9, 5, 'Restock', 'KEY');
  assert.equal(argsOf(db.commerceEntry.create).data.quantity, 2);
  await assert.rejects(model.adjustStock({ id: 3 }, 'painting', 9, 5, 'Forged', 'KEY'), {
    status: 404,
  });
  await assert.rejects(
    model.adjustStock({ id: 2 }, 'painting', 9, 0, 'Below reserved', 'NEW'),
    { status: 409 },
  );
  db.commerceEntry.findUnique = async () => ({
    product_type: 'painting',
    product_id: 9,
    actor_id: 2,
    details: { after: 5 },
  });
  assert.equal(
    (await model.adjustStock({ id: 2 }, 'painting', 9, 5, 'Retry', 'KEY')).id,
    product.id,
  );
  await assert.rejects(model.adjustStock({ id: 2 }, 'painting', 9, 6, 'Changed', 'KEY'), {
    status: 409,
  });
});
test('commerceAdminModel: payout guards invalid balance/reference and supports idempotent retry', async () => {
  financialFixture();
  const model = models.commerceAdmin();
  db.$queryRaw = async () => [{ amount: '4000' }];
  db.admin.findUnique = async () => ({ id: 2 });
  await model.payout(1, 2, '1000', 'BANK', 'UPI', '');
  assert.equal(argsOf(db.commerceEntry.create).data.kind, 'VENDOR_PAYOUT');
  await assert.rejects(model.payout(1, 2, '0', 'ZERO', 'UPI', ''), { status: 422 });
  await assert.rejects(model.payout(1, 2, '4001', 'BIG', 'UPI', ''), { status: 409 });
  db.commerceEntry.findUnique = async () => ({ account_id: 2, amount: '1000' });
  await model.payout(1, 2, '1000', 'BANK', 'UPI', '');
  await assert.rejects(model.payout(1, 3, '1000', 'BANK', 'UPI', ''), { status: 409 });
  db.admin.findUnique = async () => null;
  await assert.rejects(model.payout(1, 2, '1000', 'NONE', 'UPI', ''), { status: 404 });
});
test('commerceAdminModel: fulfillment checks payment, ownership and every aggregate shipment status', async () => {
  const { order, item } = financialFixture(),
    model = models.commerceAdmin();
  db.orderItem.findUniqueOrThrow = async () => ({ ...item, order });
  await assert.rejects(model.fulfill({ id: 3 }, 4, 'SHIPPED', {}), { status: 404 });
  await assert.rejects(model.fulfill({ id: 2 }, 4, 'SHIPPED', {}), { status: 409 });
  order.payment_status = 'SUCCESS';
  order.inventory_state = 'COMMITTED';
  order.order_status = 'CONFIRMED';
  for (const [states, expected] of [
    [['DELIVERED'], 'DELIVERED'],
    [['SHIPPED'], 'SHIPPED'],
    [['DELIVERED', 'CONFIRMED'], 'PARTIALLY_DELIVERED'],
    [['SHIPPED', 'CONFIRMED'], 'PARTIALLY_SHIPPED'],
    [['PROCESSING'], 'PROCESSING'],
  ]) {
    db.orderItem.findMany = async () => states.map((status) => ({ status }));
    await model.fulfill({ id: 2 }, 4, 'SHIPPED', { number: 'TRACK' });
    assert.equal(argsOf(db.order.update).data.order_status, expected);
  }
  await model.fulfill({ id: 2 }, 4, 'CONFIRMED', null);
  await assert.rejects(model.fulfill({ id: 2 }, 4, 'DELIVERED', {}), { status: 409 });
});
test('order/payment models: mixed product locks and customer payment history whitelist', async () => {
  const { order, item, attempt } = financialFixture();
  const craftItem = { ...item, id: 6, product_type: 'craft' };
  order.items = [craftItem, item];
  order.payments = [
    { ...attempt, credentials_snapshot: 'DO_NOT_EXPOSE', payment_method: 'upi' },
  ];
  db.order.findMany = async () => [order];
  const customer = (await models.order().listCustomer(7, 1)).rows[0];
  assert.equal(customer.payments[0].method, 'upi');
  assert.equal(customer.payments[0].credentials_snapshot, undefined);
  await models.payment().recordVerified('PAY', successPayment);
  assert.equal(db.artProduct.update.mock.callCount(), 1);
  assert.equal(db.craftProduct.update.mock.callCount(), 1);
  const { lockedProduct } = await import('../../models/orderModel.js');
  await assert.rejects(lockedProduct(db, 'unknown', 9), { status: 422 });
  const { checkDelivery } = await import('../../models/deliveryModel.js');
  assert.equal(
    checkDelivery('110001', {
      ...defaultDelivery,
      pincodes: [
        { pincode: '110001', enabled: true, shipping: '75', city: 'Delhi', state: 'Delhi' },
      ],
    }).shippingPaise,
    7500,
  );
  assert.equal(
    checkDelivery('110002', {
      ...defaultDelivery,
      pincodes: [{ pincode: '110001', enabled: false }],
    }).serviceable,
    false,
  );
});

test('models: release/retry of mixed products sorts lock order consistently', async () => {
  const { order, item } = financialFixture();
  order.items = [{ ...item, id: 6, product_type: 'craft' }, item];
  await models.order().cancel(7, 11);
  assert.equal(db.craftProduct.updateMany.mock.callCount(), 1);
  assert.equal(db.artProduct.updateMany.mock.callCount(), 1);
  order.inventory_state = 'RELEASED';
  await models.payment().begin(7, 11, 'payu', 'sandbox', {});
  assert.equal(db.craftProduct.update.mock.callCount(), 1);
  assert.equal(db.artProduct.update.mock.callCount(), 1);
});


test('enquiryModel: filtered status totals use group counts without status restriction', async () => {
  db.enquiry.groupBy = mock.fn(async () => [{ status:'NEW', _count:{_all:2} }]);
  assert.deepEqual(await models.enquiry().statusCounts({ status:'RESOLVED',q:'buyer' }), {NEW:2});
  const args=db.enquiry.groupBy.mock.calls[0].arguments[0]; assert.equal(args.where.status,undefined); assert.ok(args.where.OR.length);
  await models.enquiry().statusCounts();
});
