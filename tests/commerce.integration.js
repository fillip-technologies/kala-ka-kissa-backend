// Real MySQL + HTTP tests use a NEW disposable database. Existing project data is never edited.
import 'dotenv/config';
import assert from 'node:assert/strict';
import mysql from 'mysql2/promise';
import { execFileSync } from 'node:child_process';
import { randomUUID, createHmac } from 'node:crypto';
import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';

const originalUrl = new URL(process.env.DATABASE_URL);
assert.ok(
  ['localhost', '127.0.0.1'].includes(originalUrl.hostname),
  'Commerce integration tests require local MySQL',
);
const database = 'kkk_commerce_test_' + Date.now();
assert.match(database, /^kkk_commerce_test_\d+$/);
const connection = await mysql.createConnection({
  host: originalUrl.hostname,
  port: Number(originalUrl.port || 3306),
  user: decodeURIComponent(originalUrl.username),
  password: decodeURIComponent(originalUrl.password),
});
let db, server;
const nativeFetch = globalThis.fetch;
try {
  await connection.query('CREATE DATABASE `' + database + '` CHARACTER SET utf8mb4');
  const testUrl = new URL(originalUrl);
  testUrl.pathname = '/' + database;
  process.env.DATABASE_URL = testUrl.href;
  execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], {
    env: process.env,
    stdio: 'pipe',
  });
  ({ db } = await import('../config/db.js'));
  const { default: api } = await import('../routes/api.js');
  const { default: admin } = await import('../routes/admin.js');
  const { default: callbacks } = await import('../routes/paymentCallbackRoutes.js');
  const { originGuard } = await import('../middleware/auth.js');
  const { default: orderModel } = await import('../models/orderModel.js');
  const { default: paymentModel } = await import('../models/paymentModel.js');
  const { default: commerceAdminModel } = await import('../models/commerceAdminModel.js');
  const { default: settingsModel } = await import('../models/commerceSettingsModel.js');
  const { defaultPricing } = await import('../utils/commercePricing.js');
  const { cartItems, shippingAddress } = await import('../utils/orderInput.js');
  const { verifyPayment } = await import('../payments/service.js');
  const orders = orderModel(),
    payments = paymentModel(),
    administration = commerceAdminModel(),
    settings = settingsModel();
  const app = express();
  app.use(
    express.json({
      verify: (req, res, bytes) => {
        req.rawBody = bytes;
      },
    }),
    cookieParser(),
  );
  app.use('/api/payments/callback', callbacks);
  app.use(originGuard);
  app.use('/api/admin', admin);
  app.use('/api', api);
  app.use((error, req, res, next) => {
    void next;
    res.status(error.status || 500).json({ message: error.message });
  });
  server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  function cookie(kind, id) {
    return (
      'kkk_' +
      kind +
      '=' +
      jwt.sign({ sub: String(id), kind, version: 0 }, process.env.JWT_SECRET, {
        expiresIn: '10m',
      })
    );
  }
  async function request(path, method = 'GET', body, session = cookie('admin', 1), key) {
    const response = await nativeFetch(base + path, {
      method,
      headers: {
        Origin: process.env.APP_ORIGIN || 'http://localhost:5173',
        Cookie: session,
        'Content-Type': 'application/json',
        ...(key ? { 'Idempotency-Key': key } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, data: await response.json() };
  }
  await db.admin.createMany({
    data: [1, 2, 3].map((id) => ({
      id,
      username: 'test' + id,
      email: id + '@example.test',
      password: 'not-used',
    })),
  });
  await db.user.createMany({
    data: [1, 2, 3].map((id) => ({
      id,
      name: 'Buyer ' + id,
      email: id + '@buyer.test',
      password: 'not-used',
      status: 'APPROVED',
      role: 'buyer',
    })),
  });
  const category = await db.artCategory.create({
    data: { vender_id: 2, category_name: 'Test paintings' },
  });
  const product = await db.artProduct.create({
    data: {
      vender_id: 2,
      product_name: 'Commerce test painting',
      art_category_id: category.id,
      style: 'Test',
      size: '10x10',
      year: '2026',
      framming: 'yes',
      authenticity: 'original',
      about: 'Test description',
      image_one: '/test.jpg',
      image_two: '/test.jpg',
      image_three: '/test.jpg',
      stock: 1,
      sku: 'TEST',
      price: '4000',
      additional_information: {},
    },
  });
  await settings.save(1, {
    pricing: {
      ...defaultPricing,
      commissionPercent: 10,
      productGstPercent: 12,
      commissionGstPercent: 18,
      vendorOverrides: {},
    },
    delivery: {
      allIndia: true,
      shipping: '50',
      shippingGstPercent: 12,
      pincodes: [],
      reservationMinutes: 30,
    },
    gateways: {
      razorpay: {
        enabled: true,
        environment: 'sandbox',
        sandbox: {
          credentials: {
            keyId: 'test-key',
            keySecret: 'secret-never-return',
            webhookSecret: 'test-webhook',
          },
        },
      },
    },
  });
  const address = shippingAddress({
    full_name: 'Test buyer',
    mobile: '9999999999',
    address_line1: 'Example test road',
    city: 'Delhi',
    state: 'Delhi',
    pincode: '110001',
  });
  const cart = cartItems([{ id: 'p-' + product.id, qty: 1, price: 1 }]);
  const quote = await orders.quote(cart, address.pincode);
  assert.equal(quote.total, 452200);
  const publicProduct = await request('/paintings');
  assert.equal(publicProduct.data.data[0].price, 4472);
  assert.equal(
    (
      await request(
        '/orders',
        'POST',
        { items: [{ id: 'p-' + product.id, qty: 1 }], address, quoteHash: quote.quoteHash },
        cookie('user', 1),
      )
    ).status,
    422,
  );
  const key = randomUUID();
  const races = await Promise.allSettled([
    orders.place(1, cart, address, key, quote.quoteHash),
    orders.place(2, cart, address, randomUUID(), quote.quoteHash),
  ]);
  assert.equal(races.filter((row) => row.status === 'fulfilled').length, 1);
  const winner = races.find((row) => row.status === 'fulfilled').value;
  const stored = await db.order.findUnique({ where: { id: winner.id } });
  const winnerKey = stored.request_key.split(':').slice(1).join(':');
  assert.equal(
    (await orders.place(stored.user_id, cart, address, winnerKey, quote.quoteHash)).id,
    winner.id,
  );
  assert.equal(
    (await db.artProduct.findUnique({ where: { id: product.id } })).reserved_stock,
    1,
  );
  assert.equal(
    (await request('/orders/' + winner.id, 'GET', null, cookie('user', 3))).status,
    404,
  );
  await assert.rejects(
    administration.adjustStock(
      { id: 2 },
      'painting',
      product.id,
      0,
      'Cannot remove reserved',
      randomUUID(),
    ),
    /reserved/,
  );
  console.log(
    'PASS concurrent last-unit checkout, idempotency, price authority, stock guard and customer isolation',
  );

  // Gateway fixture exists ONLY inside this test. Production adapters still make real HTTPS calls.
  const gatewayOrders = new Map();
  let captured = false,
    mismatch = false;
  globalThis.fetch = async (url, options) => {
    assert.ok(String(url).startsWith('https://api.razorpay.com/v1/orders'));
    if (options?.method === 'POST') {
      const body = JSON.parse(options.body);
      const id = 'order_' + randomUUID();
      gatewayOrders.set(id, body);
      return Response.json({ id, ...body });
    }
    const id = String(url).split('/')[5];
    const order = gatewayOrders.get(id);
    assert.ok(order);
    if (String(url).endsWith('/payments'))
      return Response.json({
        items: captured
          ? [
              {
                id: 'pay_' + id,
                order_id: id,
                status: 'captured',
                amount: mismatch ? 1 : order.amount,
                currency: 'INR',
                method: 'upi',
                acquirer_data: { rrn: 'BANK123' },
              },
            ]
          : [],
      });
    return Response.json({ id, ...order });
  };
  const start = await request(
    '/orders/' + winner.id + '/payment',
    'POST',
    { gateway: 'razorpay' },
    cookie('user', stored.user_id),
  );
  assert.equal(start.status, 200, JSON.stringify(start.data));
  const reference = start.data.reference;
  assert.equal((await verifyPayment(reference)).status, 'PENDING');
  assert.equal(
    (
      await request(
        '/admin/commerce/payments/' + reference + '/verify',
        'POST',
        {},
        cookie('admin', 3),
      )
    ).status,
    404,
  );
  captured = true;
  mismatch = true;
  await assert.rejects(verifyPayment(reference), /amount/);
  assert.equal(
    (await db.order.findUnique({ where: { id: winner.id } })).payment_status,
    'PENDING',
  );
  mismatch = false;
  await verifyPayment(reference);
  await verifyPayment(reference);
  const webhookBody = JSON.stringify({
    payload: { payment: { entity: { order_id: start.data.checkout.order_id } } },
  });
  const signature = createHmac('sha256', 'test-webhook').update(webhookBody).digest('hex');
  const invalidWebhook = await nativeFetch(base + '/payments/callback/webhooks/razorpay', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': 'invalid' },
    body: webhookBody,
  });
  assert.equal(invalidWebhook.status, 400);
  const validWebhook = await nativeFetch(base + '/payments/callback/webhooks/razorpay', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': signature },
    body: webhookBody,
  });
  assert.equal(validWebhook.status, 200);
  const serverCallback = await nativeFetch(base + '/payments/callback/' + reference, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  assert.equal(
    serverCallback.status,
    200,
    'server callbacks with Accept */* must receive JSON, not a browser redirect',
  );
  assert.equal((await db.artProduct.findUnique({ where: { id: product.id } })).stock, 0);
  assert.equal(
    await db.commerceEntry.count({ where: { kind: 'SALE', order_id: winner.id } }),
    1,
  );
  await payments.recordVerified(reference, {
    status: 'FAILED',
    paymentId: '',
    amount: '4522',
    currency: 'INR',
  });
  assert.equal((await payments.find(reference)).status, 'SUCCESS');
  console.log(
    'PASS frontend HTTP payment flow, pending/captured verification, amount mismatch and duplicate success protection',
  );

  const vendorOrders = await request(
    '/admin/commerce/orders?period=month',
    'GET',
    null,
    cookie('admin', 3),
  );
  assert.equal(vendorOrders.data.total, 0);
  assert.equal(
    (await request('/admin/commerce/settings', 'GET', null, cookie('admin', 2))).status,
    403,
  );
  const safe = await request('/admin/commerce/settings');
  assert.ok(!JSON.stringify(safe.data).includes('secret-never-return'));
  const report = await request(
    '/admin/commerce/reports?period=month',
    'GET',
    null,
    cookie('admin', 2),
  );
  assert.equal(report.status, 200, JSON.stringify(report));
  assert.equal(report.data.totals.payable, 4000);
  const inventory = await request(
    '/admin/commerce/inventory',
    'GET',
    null,
    cookie('admin', 2),
  );
  assert.equal(inventory.status, 200, JSON.stringify(inventory));
  assert.equal(inventory.data.rows[0].available, 0);
  assert.equal(
    (await request('/admin/commerce/payments?period=month', 'GET', null, cookie('admin', 2)))
      .status,
    200,
  );
  await administration.payout(1, 2, '1000', 'BANK-PAYOUT-1', 'NEFT', 'Recorded bank transfer');
  await administration.payout(1, 2, '1000', 'BANK-PAYOUT-1', 'NEFT', 'Duplicate reference');
  await assert.rejects(
    administration.payout(1, 2, '3001', 'BANK-PAYOUT-2', 'NEFT', ''),
    /outstanding/,
  );
  assert.equal(
    (await request('/admin/commerce/reports?period=month', 'GET', null, cookie('admin', 2)))
      .data.lifetime.outstanding,
    3000,
  );
  console.log(
    'PASS vendor order/payment/report isolation, encrypted credentials, inventory SQL and payout ledger',
  );

  await administration.adjustStock(
    { id: 2 },
    'painting',
    product.id,
    2,
    'Restock for late payment test',
    randomUUID(),
  );
  const lateQuote = await orders.quote(cart, address.pincode);
  const late = await orders.place(3, cart, address, randomUUID(), lateQuote.quoteHash);
  const lateAttempt = (
    await payments.begin(3, late.id, 'payu', 'sandbox', { merchantKey: 'test', salt: 'test' })
  ).attempt;
  await db.order.update({
    where: { id: late.id },
    data: { expires_at: new Date(Date.now() - 1000) },
  });
  await payments.expire(late.id);
  assert.equal(
    (await db.artProduct.findUnique({ where: { id: product.id } })).reserved_stock,
    0,
  );
  const success = {
    status: 'SUCCESS',
    paymentId: 'late-success',
    amount: '4522',
    currency: 'INR',
    method: 'upi',
    bankReference: 'LATE',
  };
  await payments.recordVerified(lateAttempt.reference, success);
  assert.equal(
    (await db.order.findUnique({ where: { id: late.id } })).inventory_state,
    'COMMITTED',
  );
  const cancelled = await orders.place(3, cart, address, randomUUID(), lateQuote.quoteHash);
  const cancelledAttempt = (await payments.begin(3, cancelled.id, 'payu', 'sandbox', {}))
    .attempt;
  await orders.cancel(3, cancelled.id);
  await payments.recordVerified(cancelledAttempt.reference, {
    ...success,
    paymentId: 'cancelled-success',
  });
  await payments.recordVerified(cancelledAttempt.reference, {
    ...success,
    paymentId: 'cancelled-success',
  });
  assert.equal(
    (await db.order.findUnique({ where: { id: cancelled.id } })).inventory_state,
    'REVIEW',
  );
  assert.equal((await db.artProduct.findUnique({ where: { id: product.id } })).stock, 1);
  console.log(
    'PASS expired hold release, late captured payment recovery, cancelled-payment review remains blocked',
  );

  // Exercise the exact JSON contract sent by CheckoutPage.jsx, including duplicate POST.
  const payload = {
    items: [{ id: 'p-' + product.id, qty: 1 }],
    address,
    quoteHash: lateQuote.quoteHash,
  };
  const httpKey = randomUUID();
  const placed = await request('/orders', 'POST', payload, cookie('user', 1), httpKey);
  assert.equal(placed.status, 201, JSON.stringify(placed));
  assert.equal(
    (await request('/orders', 'POST', payload, cookie('user', 1), httpKey)).data.order.id,
    placed.data.order.id,
  );
  const failed = (await payments.begin(1, placed.data.order.id, 'payu', 'sandbox', {}))
    .attempt;
  await payments.recordVerified(failed.reference, {
    status: 'FAILED',
    paymentId: '',
    amount: '4522',
    currency: 'INR',
    method: '',
    bankReference: '',
  });
  const retry = (await payments.begin(1, placed.data.order.id, 'payu', 'sandbox', {})).attempt;
  await payments.recordVerified(retry.reference, {
    status: 'PENDING',
    paymentId: '',
    amount: '4522',
    currency: 'INR',
    method: '',
    bankReference: '',
  });
  await payments.ready(retry.id, {
    providerOrderId: retry.reference,
    checkout: { kind: 'form', action: 'https://test.payu.in/_payment', fields: {} },
  });
  assert.equal((await payments.find(retry.reference)).status, 'PENDING');
  assert.ok((await payments.find(retry.reference)).checkout);
  await payments.recordVerified(failed.reference, {
    status: 'FAILED',
    paymentId: '',
    amount: '4522',
    currency: 'INR',
    method: '',
    bankReference: '',
  });
  assert.equal(
    (await db.artProduct.findUnique({ where: { id: product.id } })).reserved_stock,
    1,
    'old failure must not release new attempt hold',
  );
  await payments.recordVerified(retry.reference, { ...success, paymentId: 'retry-success' });
  await payments.ready(retry.id, {
    providerOrderId: retry.reference,
    checkout: { kind: 'form', action: 'https://test.payu.in/_payment', fields: {} },
  });
  assert.equal(
    (await payments.find(retry.reference)).status,
    'SUCCESS',
    'late create response must never overwrite captured payment',
  );
  assert.equal(
    (await db.order.findUnique({ where: { id: placed.data.order.id } })).inventory_state,
    'COMMITTED',
  );
  const item = await db.orderItem.findFirstOrThrow({
    where: { order_id: placed.data.order.id },
  });
  await assert.rejects(administration.fulfill({ id: 3 }, item.id, 'SHIPPED', {}), /not found/);
  await administration.fulfill({ id: 2 }, item.id, 'SHIPPED', {
    courier: 'Test courier',
    number: 'TRACK123',
  });
  await administration.fulfill({ id: 2 }, item.id, 'DELIVERED', {
    courier: 'Test courier',
    number: 'TRACK123',
  });
  assert.equal(
    (await db.order.findUnique({ where: { id: placed.data.order.id } })).order_status,
    'DELIVERED',
  );
  const originalSettings = await settings.get();
  await settings.save(1, {
    pricing: {
      ...originalSettings.pricing,
      vendorOverrides: { 2: { showGstToVendor: false, showCommissionToVendor: false } },
    },
  });
  const hidden = await request(
    '/admin/commerce/preview',
    'POST',
    { price: '4000', vendorId: 1 },
    cookie('admin', 2),
  );
  assert.equal(hidden.status, 200);
  assert.equal(hidden.data.cases, undefined);
  assert.equal(hidden.data.showGst, false);
  assert.equal(
    (await request('/admin/commerce/preview', 'POST', { price: '4000', vendorId: 2 })).data
      .cases.length,
    4,
  );
  console.log(
    'PASS checkout HTTP order placement, duplicate POST, failed retry, fulfillment ownership and preview switches',
  );

  const signup = await request('/auth/signup', 'POST', {
    name: 'New art lover',
    email: 'new@example.test',
    password: 'ValidPassword123!',
    role: 'buyer',
    agree: true,
  });
  assert.equal(signup.status, 201);
  assert.equal(signup.data.user.status, 'APPROVED');
  assert.equal(
    (
      await request('/auth/login', 'POST', {
        email: 'new@example.test',
        password: 'ValidPassword123!',
      })
    ).status,
    200,
  );
  console.log('PASS art lover registration needs no approval');

  // Multi-vendor financial recovery: real transactions, constraint failures and competing writes.
  const craftCategory = await db.craftCategory.create({
    data: { vender_id: 3, category_name: 'Recovery crafts' },
  });
  const craft = await db.craftProduct.create({
    data: {
      vender_id: 3,
      category_id: craftCategory.id,
      product_name: 'Recovery craft',
      Material: 'Clay',
      Size: '10 cm',
      made_in: 'Delhi',
      made_by: 'Fixture vendor',
      about: 'Integration fixture',
      image_one: '/fixture.jpg',
      image_two: '/fixture.jpg',
      image_three: '/fixture.jpg',
      stock: 2,
      sku: 'RECOVERY-CRAFT',
      price: '2000',
      additional_information: {},
    },
  });
  await administration.adjustStock(
    { id: 2 },
    'painting',
    product.id,
    2,
    'Recovery restock',
    randomUUID(),
  );
  const mixedCart = cartItems([
    { id: 'p-' + product.id, qty: 1 },
    { id: 'c-' + craft.id, qty: 1 },
  ]);
  const mixedQuote = await orders.quote(mixedCart, address.pincode);
  const mixedKey = randomUUID();
  const mixed = await orders.place(1, mixedCart, address, mixedKey, mixedQuote.quoteHash);
  await assert.rejects(
    orders.place(1, cart, address, mixedKey, lateQuote.quoteHash),
    /already used/,
  );
  const mixedStored = await db.order.findUniqueOrThrow({
    where: { id: mixed.id },
    include: { items: true },
  });
  assert.equal(mixedStored.items.length, 2);
  assert.deepEqual(mixedStored.items.map((row) => row.vendor_id).sort(), [2, 3]);
  const financialSnapshot = mixedStored.items.map((row) => [
    row.entered_price.toString(),
    row.commission.toString(),
    row.vendor_payable.toString(),
  ]);
  const configBeforeRateChange = await settings.get();
  await settings.save(1, {
    pricing: { ...configBeforeRateChange.pricing, commissionPercent: 25 },
  });
  assert.deepEqual(
    (await db.orderItem.findMany({ where: { order_id: mixed.id } })).map((row) => [
      row.entered_price.toString(),
      row.commission.toString(),
      row.vendor_payable.toString(),
    ]),
    financialSnapshot,
  );
  const mixedAttempt = (await payments.begin(1, mixed.id, 'payu', 'sandbox', {})).attempt;
  const preFailure = await db.artProduct.findUniqueOrThrow({ where: { id: product.id } });
  const blockedSale = await db.commerceEntry.create({
    data: {
      event_key: 'SALE:' + mixedStored.items[0].id,
      kind: 'TEST_ROLLBACK_SENTINEL',
      details: { testOnly: true },
    },
  });
  await assert.rejects(
    payments.recordVerified(mixedAttempt.reference, {
      ...success,
      amount: mixedStored.total_amount.toString(),
      paymentId: 'mixed-capture',
    }),
    { code: 'P2002' },
  );
  const afterFailure = await db.artProduct.findUniqueOrThrow({ where: { id: product.id } });
  assert.equal(afterFailure.stock, preFailure.stock);
  assert.equal(afterFailure.reserved_stock, preFailure.reserved_stock);
  assert.equal(
    (await payments.find(mixedAttempt.reference)).status,
    'CREATING',
    'failed SALE insert must roll back payment success',
  );
  assert.equal(
    (await db.order.findUniqueOrThrow({ where: { id: mixed.id } })).payment_status,
    'PENDING',
  );
  await db.commerceEntry.delete({ where: { id: blockedSale.id } });
  await Promise.all(
    [1, 2, 3].map(() =>
      payments.recordVerified(mixedAttempt.reference, {
        ...success,
        amount: mixedStored.total_amount.toString(),
        paymentId: 'mixed-capture',
      }),
    ),
  );
  assert.equal(
    await db.commerceEntry.count({ where: { kind: 'SALE', order_id: mixed.id } }),
    2,
  );
  assert.equal(
    (await db.craftProduct.findUniqueOrThrow({ where: { id: craft.id } })).stock,
    1,
  );
  console.log(
    'PASS multi-vendor snapshots, rate changes, real transaction rollback and concurrent captured callback replay',
  );

  // If a later line is sold out, a transaction must not retain earlier product holds.
  const firstBeforeRejected = await db.craftProduct.findUniqueOrThrow({
    where: { id: craft.id },
  });
  const oversizedCart = cartItems([
    { id: 'c-' + craft.id, qty: 1 },
    { id: 'p-' + product.id, qty: 1000 },
  ]);
  await assert.rejects(orders.place(2, oversizedCart, address, randomUUID(), 'unused'), {
    status: 409,
  });
  assert.equal(
    (await db.craftProduct.findUniqueOrThrow({ where: { id: craft.id } })).reserved_stock,
    firstBeforeRejected.reserved_stock,
  );
  // Capture after expiry when the remaining unit has already sold: review, no negative stock.
  const craftCart = cartItems([{ id: 'c-' + craft.id, qty: 1 }]);
  const craftQuote = await orders.quote(craftCart, address.pincode);
  const expired = await orders.place(
    2,
    craftCart,
    address,
    randomUUID(),
    craftQuote.quoteHash,
  );
  const uncertain = (await payments.begin(2, expired.id, 'payu', 'sandbox', {})).attempt;
  await db.order.update({
    where: { id: expired.id },
    data: { expires_at: new Date(Date.now() - 1000) },
  });
  await payments.expire(expired.id);
  const finalUnitQuote = await orders.quote(craftCart, address.pincode);
  const winnerOrder = await orders.place(
    3,
    craftCart,
    address,
    randomUUID(),
    finalUnitQuote.quoteHash,
  );
  const winnerAttempt = (await payments.begin(3, winnerOrder.id, 'payu', 'sandbox', {}))
    .attempt;
  const winnerAmount = (
    await db.order.findUniqueOrThrow({ where: { id: winnerOrder.id } })
  ).total_amount.toString();
  await payments.recordVerified(winnerAttempt.reference, {
    ...success,
    paymentId: 'final-unit-captured',
    amount: winnerAmount,
  });
  const expiredAmount = (
    await db.order.findUniqueOrThrow({ where: { id: expired.id } })
  ).total_amount.toString();
  assert.equal(
    (
      await payments.recordVerified(uncertain.reference, {
        ...success,
        paymentId: 'late-no-stock',
        amount: expiredAmount,
      })
    ).review,
    true,
  );
  assert.equal(
    (await db.craftProduct.findUniqueOrThrow({ where: { id: craft.id } })).stock,
    0,
  );
  await assert.rejects(
    administration.fulfill(
      { id: 3 },
      (await db.orderItem.findFirstOrThrow({ where: { order_id: expired.id } })).id,
      'SHIPPED',
      {},
    ),
    /review|verified/i,
  );
  console.log(
    'PASS partial-cart reservation rollback, captured payment after stock exhaustion and review dispatch block',
  );

  const payoutRace = await Promise.allSettled(
    [1, 2].map((index) =>
      administration.payout(
        1,
        3,
        '3000',
        'RACE-BANK-' + index,
        'NEFT',
        'Concurrent accounting record',
      ),
    ),
  );
  assert.equal(payoutRace.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal(payoutRace.filter((result) => result.status === 'rejected').length, 1);
  // India midnight edge: exact end boundary must fall in the following business day.
  await db.order.update({
    where: { id: winnerOrder.id },
    data: { order_date: new Date('2026-12-03T18:30:00.000Z') },
  });
  const { reportRange } = await import('../utils/commerceDates.js');
  const dec3 = await administration.orders(
    { id: 3 },
    reportRange({ period: 'custom', from: '2026-12-03', to: '2026-12-03' }),
    1,
  );
  const dec4 = await administration.orders(
    { id: 3 },
    reportRange({ period: 'custom', from: '2026-12-04', to: '2026-12-04' }),
    1,
  );
  assert.ok(!dec3.rows.some((row) => row.id === winnerOrder.id));
  assert.ok(dec4.rows.some((row) => row.id === winnerOrder.id));
  console.log(
    'PASS concurrent payout balance lock and exact India-midnight date range boundary',
  );
} finally {
  globalThis.fetch = nativeFetch;
  if (server) await new Promise((resolve) => server.close(resolve));
  if (db) await db.$disconnect();
  assert.match(database, /^kkk_commerce_test_\d+$/);
  await connection.query('DROP DATABASE IF EXISTS `' + database + '`');
  await connection.end();
  console.log('Removed disposable commerce test database only.');
}
