// Full journey in business order. Real HTTP, password hashing, cookies and MySQL.
// Payment provider responses are fixtures ONLY in this process; no live charge is sent.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import express from 'express';
import cookieParser from 'cookie-parser';
import { disposableDatabase, projectRoot } from '../helpers/disposableDatabase.js';
import { networkProfiles, networkTransport } from '../helpers/networkProfiles.js';

const profileName = process.env.TEST_NETWORK_PROFILE || '';
if (profileName && !Object.hasOwn(networkProfiles, profileName))
  throw new Error('Unknown network test profile');

const sandbox = await disposableDatabase('roles');
Object.assign(process.env, sandbox.env); // Must happen BEFORE loading db/routes.
let db;
let server;
const nativeFetch = globalThis.fetch;
const transport = profileName
  ? networkTransport(nativeFetch, networkProfiles[profileName])
  : null;
const clientFetch = transport ? transport.fetch.bind(transport) : nativeFetch;
const steps = [];
const expectedStepCount = 24;
let journeyCompleted = false;
async function step(title, action) {
  const number = String(steps.length + 1).padStart(2, '0');
  try {
    await action();
    steps.push({ number, title, status: 'PASS' });
    console.log('[' + number + '] PASS ' + title);
  } catch (error) {
    steps.push({ number, title, status: 'FAIL' });
    console.error('[' + number + '] FAIL ' + title);
    throw error;
  }
}
const session = {},
  state = {};
const password = 'TestOnlyPassword123!';
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aLaEAAAAASUVORK5CYII=',
  'base64',
);
function form(values, imageNames = []) {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, String(value));
  for (const name of imageNames)
    data.set(name, new Blob([png], { type: 'image/png' }), 'test.png');
  return data;
}
try {
  ({ db } = await import('../../config/db.js'));
  const { default: api } = await import('../../routes/api.js');
  const { default: admin } = await import('../../routes/admin.js');
  const { default: callbacks } = await import('../../routes/paymentCallbackRoutes.js');
  const { originGuard } = await import('../../middleware/auth.js');
  const { adminError } = await import('../../middleware/adminError.js');
  const { defaultPricing } = await import('../../utils/commercePricing.js');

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
  app.use(adminError);
  server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  async function request(
    url,
    { role, method = 'GET', body, expected = 200, key, origin } = {},
  ) {
    const multipart = body instanceof FormData;
    const response = await clientFetch(base + url, {
      method,
      headers: {
        Origin: origin || process.env.APP_ORIGIN || 'http://localhost:5173',
        ...(role ? { Cookie: session[role] || '' } : {}),
        ...(!multipart ? { 'Content-Type': 'application/json' } : {}),
        ...(key ? { 'Idempotency-Key': key } : {}),
      },
      ...(body ? { body: multipart ? body : JSON.stringify(body) } : {}),
    });
    const data = await response.json();
    assert.equal(response.status, expected, method + ' ' + url + ': ' + JSON.stringify(data));
    return { data, cookie: response.headers.get('set-cookie')?.split(';')[0] };
  }
  async function login(role, url, body) {
    const result = await request(url, { method: 'POST', body });
    assert.ok(result.cookie);
    session[role] = result.cookie;
    return result.data;
  }
  const vendorEnv = {
    ...sandbox.env,
    VENDOR_USERNAME: 'flow-vendor-a',
    VENDOR_EMAIL: 'vendor-a@example.test',
    VENDOR_PASSWORD: password,
  };

  await step('Admin: seed fixture superadmin and verify real login/cookie', async () => {
    await db.admin.create({
      data: {
        id: 1,
        username: 'flow-superadmin',
        email: 'admin@example.test',
        password: await bcrypt.hash(password, 4),
      },
    });
    assert.equal(
      (await login('admin', '/admin/login', { username: 'flow-superadmin', password })).account
        .role,
      'superadmin',
    );
    assert.equal((await request('/admin/me', { role: 'admin' })).data.account.id, 1);
    await request('/admin/me', { expected: 401 });
  });
  await step(
    'Vendor registration: CLI rejects short password without creating account',
    async () => {
      const child = spawnSync(
        process.execPath,
        ['database/create_vendor.js'],
        {
          cwd: projectRoot,
          env: { ...vendorEnv, VENDOR_PASSWORD: 'short' },
          encoding: 'utf8',
        },
      );
      assert.equal(child.status, 1);
      assert.equal(await db.admin.count(), 1);
    },
  );
  await step(
    'Vendor registration: actual CLI creates two hashed accounts; repeat is idempotent',
    async () => {
      execFileSync(process.execPath, ['database/create_vendor.js'], {
        cwd: projectRoot,
        env: vendorEnv,
        stdio: 'pipe',
      });
      execFileSync(process.execPath, ['database/create_vendor.js'], {
        cwd: projectRoot,
        env: vendorEnv,
        stdio: 'pipe',
      });
      execFileSync(process.execPath, ['database/create_vendor.js'], {
        cwd: projectRoot,
        env: {
          ...vendorEnv,
          VENDOR_USERNAME: 'flow-vendor-b',
          VENDOR_EMAIL: 'vendor-b@example.test',
        },
        stdio: 'pipe',
      });
      state.vendor = await db.admin.findUniqueOrThrow({
        where: { username: 'flow-vendor-a' },
      });
      assert.ok(await bcrypt.compare(password, state.vendor.password));
      assert.notEqual(state.vendor.password, password);
      assert.equal(await db.admin.count(), 3);
    },
  );
  await step(
    'Vendor: wrong password is 401; both vendors get scoped admin login',
    async () => {
      await request('/admin/login', {
        method: 'POST',
        body: { username: 'flow-vendor-a', password: 'wrong' },
        expected: 401,
      });
      assert.equal(
        (await login('vendor', '/admin/login', { username: 'flow-vendor-a', password }))
          .account.role,
        'vendor',
      );
      await login('otherVendor', '/admin/login', { username: 'flow-vendor-b', password });
      await request('/admin/commerce/settings', { role: 'vendor', expected: 403 });
    },
  );
  await step(
    'Customer: buyer registration auto-approves; duplicate email is 409',
    async () => {
      const body = {
        name: 'Flow Buyer',
        email: 'buyer@example.test',
        password,
        role: 'buyer',
        agree: true,
      };
      assert.equal(
        (await request('/auth/signup', { method: 'POST', body, expected: 201 })).data.user
          .status,
        'APPROVED',
      );
      await request('/auth/signup', { method: 'POST', body, expected: 409 });
      await request('/auth/signup', {
        method: 'POST',
        body: { ...body, email: 'other-buyer@example.test' },
        expected: 201,
      });
    },
  );
  await step(
    'Customer: invalid login rejected; real session and safe profile returned',
    async () => {
      await request('/auth/login', {
        method: 'POST',
        body: { email: 'buyer@example.test', password: 'wrong' },
        expected: 401,
      });
      await login('buyer', '/auth/login', { email: 'buyer@example.test', password });
      await login('otherBuyer', '/auth/login', {
        email: 'other-buyer@example.test',
        password,
      });
      const me = (await request('/auth/me', { role: 'buyer' })).data.user;
      assert.equal(me.password, undefined);
      assert.equal(me.role, 'buyer');
    },
  );
  await step(
    'Artist/customer registration: pending blocks login until superadmin approval',
    async () => {
      state.artistUser = (
        await request('/auth/signup', {
          method: 'POST',
          body: {
            name: 'Flow Artist',
            email: 'artist@example.test',
            password,
            role: 'artist',
            agree: true,
          },
          expected: 201,
        })
      ).data.user;
      await request('/auth/login', {
        method: 'POST',
        body: { email: 'artist@example.test', password },
        expected: 403,
      });
      await request('/admin/users/' + state.artistUser.id + '/status', {
        role: 'vendor',
        method: 'POST',
        body: { status: 'APPROVED' },
        expected: 403,
      });
      await request('/admin/users/' + state.artistUser.id + '/status', {
        role: 'admin',
        method: 'POST',
        body: { status: 'APPROVED' },
      });
      await login('artist', '/auth/login', { email: 'artist@example.test', password });
    },
  );
  await step('Vendor: create one artist profile with actual multipart uploads', async () => {
    const profile = {
      status: '1',
      artist_name: 'Flow Artist Profile',
      state_name: 'Delhi',
      district_name: 'Delhi',
      artist_quotes: 'Art for everyone',
      artist_sub_quotes: 'Original artwork',
      work_experience: 'Five years',
      work_country: 'India',
      work_type: 'Painting',
      artForm: 'Acrylic',
      region: 'North',
      works: '10',
      years: '5',
      commissions: '1',
      details_status: '1',
      bio: 'Fixture artist biography',
      achievements: '[]',
      socials: '{}',
    };
    await request('/admin/artist_profiles/create', {
      role: 'vendor',
      method: 'POST',
      body: form(profile, ['portrait', 'cover']),
      expected: 201,
    });
    state.profile = (await request('/admin/artist_profiles', { role: 'vendor' })).data.rows[0];
    await request('/admin/artist_profiles/create', { role: 'vendor', expected: 409 });
  });
  await step(
    'Vendor/admin: own artist preselection and all-artist admin dropdown',
    async () => {
      const own = (await request('/admin/art_products/create', { role: 'vendor' })).data;
      assert.equal(own.artistSelection.locked, true);
      assert.equal(own.artistSelection.id, state.profile.id);
      assert.equal(own.options.artist.length, 1);
      const all = (await request('/admin/art_products/create', { role: 'admin' })).data;
      assert.ok(all.options.artist.some((row) => row.id === state.profile.id));
      assert.equal(
        (await request('/admin/artist_profiles', { role: 'otherVendor' })).data.total,
        0,
      );
    },
  );
  await step(
    'Vendor: create category and painting; forged artist selection rejected',
    async () => {
      await request('/admin/art_category/create', {
        role: 'vendor',
        method: 'POST',
        body: form({ category_name: 'Flow Acrylic', status: '1' }),
        expected: 201,
      });
      state.category = (await request('/admin/art_category', { role: 'vendor' })).data.rows[0];
      const painting = {
        product_name: 'Flow Painting',
        art_category_id: state.category.id,
        artist_id: state.profile.id,
        status: '1',
        style: 'Acrylic',
        size: '20x30',
        year: '2026',
        framming: 'No',
        authenticity: 'Original',
        about: 'Flow-only fixture painting',
        stock: '2',
        sku: 'FLOW-PAINTING',
        price: '4000',
        featured: '0',
        additional_information: '{}',
      };
      await request('/admin/art_products/create', {
        role: 'vendor',
        method: 'POST',
        body: form({ ...painting, artist_id: '2147483646' }),
        expected: 403,
      });
      await request('/admin/art_products/create', {
        role: 'vendor',
        method: 'POST',
        body: form(painting, ['image_one', 'image_two', 'image_three']),
        expected: 201,
      });
      state.product = (await request('/admin/art_products', { role: 'vendor' })).data.rows[0];
      assert.equal(state.product.status, false, 'Vendor products must start pending admin approval');
      await request('/admin/art_products/' + state.product.id + '/status', {
        role: 'vendor',
        method: 'POST',
        body: { status: '1' },
        expected: 403,
      });
      await request('/admin/art_products/' + state.product.id + '/status', {
        role: 'admin',
        method: 'POST',
        body: { status: '1' },
      });
      await request('/admin/art_products/' + state.product.id + '/edit', {
        role: 'otherVendor',
        expected: 404,
      });
    },
  );
  await step(
    'Admin: configure pricing, pincode shipping and fixture sandbox gateway',
    async () => {
      await request('/admin/commerce/settings', {
        role: 'admin',
        method: 'PUT',
        body: {
          pricing: {
            ...defaultPricing,
            commissionPercent: 10,
            productGstPercent: 12,
            commissionGstPercent: 18,
            vendorOverrides: {},
          },
          delivery: {
            allIndia: false,
            pincodes: [{ pincode: '110001', shipping: '50', enabled: true }],
            shipping: '50',
            shippingGstPercent: 12,
            reservationMinutes: 30,
          },
          gateways: {
            razorpay: {
              enabled: true,
              environment: 'sandbox',
              sandbox: {
                credentials: {
                  keyId: 'fixture-key',
                  keySecret: 'fixture-private-key',
                  webhookSecret: 'fixture-webhook',
                },
              },
            },
          },
        },
      });
      const settings = (await request('/admin/commerce/settings', { role: 'admin' })).data;
      assert.ok(!JSON.stringify(settings).includes('fixture-private-key'));
      const catalog = (await request('/paintings')).data.data;
      assert.equal(catalog[0].price, 4472);
    },
  );
  await step(
    'Vendor: own inventory is visible; other vendor has no inventory/access',
    async () => {
      const inventory = (await request('/admin/commerce/inventory', { role: 'vendor' })).data;
      assert.equal(inventory.rows[0].available, 2);
      assert.equal(
        (
          await request('/admin/commerce/inventory?vendor=' + state.vendor.id, {
            role: 'otherVendor',
          })
        ).data.total,
        0,
      );
      await request('/admin/commerce/inventory/painting/' + state.product.id, {
        role: 'otherVendor',
        method: 'POST',
        body: { stock: 20, reason: 'Forged adjustment', key: randomUUID() },
        expected: 404,
      });
    },
  );
  const items = [{ id: 'p-' + state.product.id, qty: 1, price: 1 }];
  const address = {
    full_name: 'Flow Buyer',
    mobile: '9999999999',
    address_line1: 'Flow test road 10',
    city: 'Delhi',
    state: 'Delhi',
    pincode: '110001',
  };
  await step(
    'Customer: delivery availability and authoritative quote are checked first',
    async () => {
      assert.equal((await request('/delivery/pincodes/110001')).data.serviceable, true);
      assert.equal((await request('/delivery/pincodes/110002')).data.serviceable, false);
      state.quote = (
        await request('/checkout/quote', {
          method: 'POST',
          body: { items, pincode: '110001' },
        })
      ).data;
      assert.equal(state.quote.total, 452200);
      assert.equal(state.quote.shipping, 5000);
    },
  );
  await step(
    'Customer: place order then retry same key; reservation happens only once',
    async () => {
      const body = { items, address, quoteHash: state.quote.quoteHash };
      const key = randomUUID();
      await request('/orders', { method: 'POST', body, key, expected: 401 });
      // Lose a response AFTER a real server write, then retry the identical key/payload.
      if (transport) {
        transport.dropNextResponse('/api/orders');
        await assert.rejects(
          request('/orders', { role: 'buyer', method: 'POST', body, key, expected: 201 }),
          /AFTER server committed/,
        );
      }
      state.order = (
        await request('/orders', { role: 'buyer', method: 'POST', body, key, expected: 201 })
      ).data.order;
      assert.equal(
        (await request('/orders', { role: 'buyer', method: 'POST', body, key, expected: 201 }))
          .data.order.id,
        state.order.id,
      );
      assert.equal(
        (await db.artProduct.findUniqueOrThrow({ where: { id: state.product.id } }))
          .reserved_stock,
        1,
      );
    },
  );
  await step(
    'History: buyer/vendor see own order; other buyer/vendor cannot see it',
    async () => {
      assert.equal((await request('/orders', { role: 'buyer' })).data.total, 1);
      await request('/orders/' + state.order.id, { role: 'otherBuyer', expected: 404 });
      assert.equal(
        (await request('/admin/commerce/orders', { role: 'vendor' })).data.total,
        1,
      );
      assert.equal(
        (
          await request('/admin/commerce/orders?vendor=' + state.vendor.id, {
            role: 'otherVendor',
          })
        ).data.total,
        0,
      );
      await request('/admin/commerce/inventory/painting/' + state.product.id, {
        role: 'vendor',
        method: 'POST',
        body: { stock: 0, reason: 'Below reserved', key: randomUUID() },
        expected: 409,
      });
    },
  );

  const gatewayOrders = new Map();
  let gatewayStatus = 'pending';
  globalThis.fetch = async (url, options) => {
    assert.ok(
      String(url).startsWith('https://api.razorpay.com/v1/orders'),
      'Test refuses every unhandled external request',
    );
    if (options?.method === 'POST') {
      const value = JSON.parse(options.body);
      const id = 'order_' + randomUUID();
      gatewayOrders.set(id, value);
      return Response.json({ id, ...value });
    }
    const id = String(url).split('/')[5],
      value = gatewayOrders.get(id);
    assert.ok(value);
    if (String(url).endsWith('/payments'))
      return Response.json({
        items:
          gatewayStatus === 'pending'
            ? []
            : [
                {
                  id: 'pay_' + id,
                  order_id: id,
                  status: gatewayStatus,
                  amount: value.amount,
                  currency: 'INR',
                  method: 'upi',
                  acquirer_data: { rrn: 'FIXTURE-BANK-REFERENCE' },
                },
              ],
      });
    return Response.json({ id, ...value });
  };
  await step(
    'Payment: real HTTP create uses fixture provider, pending verification does not sell stock',
    async () => {
      if (transport) {
        transport.dropNextResponse('/payment');
        await assert.rejects(
          request('/orders/' + state.order.id + '/payment', {
            role: 'buyer',
            method: 'POST',
            body: { gateway: 'razorpay' },
          }),
          /AFTER server committed/,
        );
      }
      state.payment = (
        await request('/orders/' + state.order.id + '/payment', {
          role: 'buyer',
          method: 'POST',
          body: { gateway: 'razorpay' },
        })
      ).data;
      assert.equal(
        gatewayOrders.size,
        1,
        'Lost create response must not create a second provider payment order',
      );
      assert.equal(
        (
          await request('/payments/' + state.payment.reference + '/verify', {
            role: 'buyer',
            method: 'POST',
            body: {},
          })
        ).data.status,
        'PENDING',
      );
      assert.equal(
        (await db.artProduct.findUniqueOrThrow({ where: { id: state.product.id } })).stock,
        2,
      );
    },
  );
  await step('Payment: another buyer/vendor cannot verify the payment', async () => {
    await request('/payments/' + state.payment.reference + '/verify', {
      role: 'otherBuyer',
      method: 'POST',
      body: {},
      expected: 404,
    });
    await request('/admin/commerce/payments/' + state.payment.reference + '/verify', {
      role: 'otherVendor',
      method: 'POST',
      body: {},
      expected: 404,
    });
  });
  await step(
    'Payment: captured verification commits stock once; duplicate verification is idempotent',
    async () => {
      gatewayStatus = 'captured';
      for (let i = 0; i < 2; i++)
        assert.equal(
          (
            await request('/payments/' + state.payment.reference + '/verify', {
              role: 'buyer',
              method: 'POST',
              body: {},
            })
          ).data.status,
          'SUCCESS',
        );
      const product = await db.artProduct.findUniqueOrThrow({
        where: { id: state.product.id },
      });
      assert.equal(product.stock, 1);
      assert.equal(product.reserved_stock, 0);
      assert.equal(
        await db.commerceEntry.count({ where: { kind: 'SALE', order_id: state.order.id } }),
        1,
      );
    },
  );
  await step(
    'Customer/vendor/admin: payment history shows method/reference and scoped amount',
    async () => {
      const customer = (await request('/orders/' + state.order.id, { role: 'buyer' })).data
        .order;
      assert.equal(customer.payments[0].method, 'upi');
      assert.equal(customer.payments[0].bankReference, 'FIXTURE-BANK-REFERENCE');
      const vendor = (
        await request('/admin/commerce/payments?period=month', { role: 'vendor' })
      ).data.rows[0];
      assert.equal(Number(vendor.amount), 4472);
      const adminPayment = (
        await request('/admin/commerce/payments?period=month', { role: 'admin' })
      ).data.rows[0];
      assert.equal(Number(adminPayment.amount), 4522);
      assert.equal(adminPayment.credentials_snapshot, undefined);
    },
  );
  await step(
    'Vendor: own item ships/delivers; foreign vendor update is rejected',
    async () => {
      const order = (await request('/admin/commerce/orders', { role: 'vendor' })).data.rows[0];
      const itemId = order.items[0].id;
      await request('/admin/commerce/items/' + itemId + '/fulfill', {
        role: 'otherVendor',
        method: 'POST',
        body: { status: 'SHIPPED' },
        expected: 404,
      });
      await request('/admin/commerce/items/' + itemId + '/fulfill', {
        role: 'vendor',
        method: 'POST',
        body: { status: 'SHIPPED', courier: 'Test courier', trackingNumber: 'TRACK123' },
      });
      await request('/admin/commerce/items/' + itemId + '/fulfill', {
        role: 'vendor',
        method: 'POST',
        body: { status: 'DELIVERED', courier: 'Test courier', trackingNumber: 'TRACK123' },
      });
      assert.equal(
        (await request('/orders/' + state.order.id, { role: 'buyer' })).data.order.status,
        'DELIVERED',
      );
    },
  );
  await step(
    'Reports: today/week/15 days/month/custom use saved commission and vendor net',
    async () => {
      const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
      for (const period of ['today', 'week', '15days', 'month', 'custom']) {
        const report = (
          await request(
            '/admin/commerce/reports?period=' +
              period +
              (period === 'custom' ? '&from=' + today + '&to=' + today : ''),
            { role: 'vendor' },
          )
        ).data;
        assert.equal(report.totals.commission, 400);
        assert.equal(report.totals.commissionGst, 72);
        assert.equal(report.totals.payable, 4000);
      }
      assert.equal(
        (
          await request('/admin/commerce/reports?period=month&vendor=' + state.vendor.id, {
            role: 'otherVendor',
          })
        ).data.totals.gross,
        0,
      );
    },
  );
  await step(
    'Admin: payout reference records once; vendor sees outstanding and audit history',
    async () => {
      const payout = {
        vendorId: state.vendor.id,
        amount: '1000',
        reference: 'FIXTURE-NEFT-1',
        method: 'NEFT',
        note: 'Fixture record only',
      };
      await request('/admin/commerce/payouts', {
        role: 'vendor',
        method: 'POST',
        body: payout,
        expected: 403,
      });
      for (let i = 0; i < 2; i++)
        await request('/admin/commerce/payouts', {
          role: 'admin',
          method: 'POST',
          body: payout,
        });
      assert.equal(
        (await request('/admin/commerce/reports?period=month', { role: 'vendor' })).data
          .lifetime.outstanding,
        3000,
      );
      assert.ok(
        (
          await request('/admin/commerce/history?period=month', { role: 'vendor' })
        ).data.rows.some((row) => row.kind === 'VENDOR_PAYOUT'),
      );
    },
  );
  await step(
    'Customer: unpaid second order can cancel/release; paid order cannot cancel as unpaid',
    async () => {
      const quote = (
        await request('/checkout/quote', {
          method: 'POST',
          body: { items, pincode: '110001' },
        })
      ).data;
      const next = (
        await request('/orders', {
          role: 'buyer',
          method: 'POST',
          body: { items, address, quoteHash: quote.quoteHash },
          key: randomUUID(),
          expected: 201,
        })
      ).data.order;
      await request('/orders/' + next.id + '/cancel', {
        role: 'buyer',
        method: 'POST',
        body: {},
      });
      assert.equal(
        (await db.artProduct.findUniqueOrThrow({ where: { id: state.product.id } }))
          .reserved_stock,
        0,
      );
      await request('/orders/' + state.order.id + '/cancel', {
        role: 'buyer',
        method: 'POST',
        body: {},
        expected: 409,
      });
    },
  );
  await step(
    'Security/logout: untrusted origin blocked; rejected user session revoked; all roles log out',
    async () => {
      await request('/enquiries', {
        method: 'POST',
        body: {},
        origin: 'https://untrusted.example',
        expected: 403,
      });
      await request('/admin/users/' + state.artistUser.id + '/status', {
        role: 'admin',
        method: 'POST',
        body: { status: 'REJECTED' },
      });
      await request('/auth/me', { role: 'artist', expected: 401 });
      for (const role of ['buyer', 'vendor', 'admin']) {
        const prefix = role === 'buyer' ? '/auth' : '/admin';
        await request(prefix + '/logout', { role, method: 'POST', body: {} });
        session[role] = '';
        await request(prefix + '/me', { role, expected: 401 });
      }
    },
  );
  assert.equal(
    steps.length,
    expectedStepCount,
    'Every registered-user journey step must execute',
  );
  if (transport) {
    assert.equal(
      transport.metrics.droppedResponses,
      2,
      'Order and payment responses must both be lost and retried',
    );
    assert.equal(
      transport.metrics.failures,
      2,
      'Only the two injected connection losses are expected',
    );
    assert.ok(transport.metrics.uploadedBytes > 0 && transport.metrics.downloadedBytes > 0);
  }
  journeyCompleted = true;
} finally {
  globalThis.fetch = nativeFetch;
  if (server) await new Promise((resolve) => server.close(resolve));
  // Remove only UUID filenames recorded by this disposable database, never existing media.
  try {
    const profiles = db
      ? await db.artistProfile.findMany({ select: { portrait: true, cover: true } })
      : [];
    const products = db
      ? await db.artProduct.findMany({
          select: { image_one: true, image_two: true, image_three: true },
        })
      : [];
    for (const value of [...profiles, ...products].flatMap((row) => Object.values(row))) {
      if (
        typeof value === 'string' &&
        /^\/uploads\/[a-f0-9-]{36}\.(png|jpg|webp)$/.test(value)
      )
        await fs
          .unlink(path.join(projectRoot, 'uploads', path.basename(value)))
          .catch(() => {});
    }
  } finally {
    if (db) await db.$disconnect();
    await sandbox.close();
    const directory = path.join(projectRoot, 'outputs/tests');
    await fs.mkdir(directory, { recursive: true });
    await fs.writeFile(
      path.join(
        directory,
        profileName ? 'roles-network-' + profileName + '-latest.json' : 'roles-latest.json',
      ),
      JSON.stringify(
        {
          completedAt: new Date().toISOString(),
          network: transport
            ? {
                profile: profileName,
                settings: networkProfiles[profileName],
                metrics: transport.metrics,
                scope:
                  'client/API link simulation; actual local HTTP, not browser or public-internet benchmark',
              }
            : null,
          disposableDatabase: sandbox.name,
          expectedStepCount,
          passed:
            journeyCompleted &&
            steps.length === expectedStepCount &&
            steps.every((step) => step.status === 'PASS'),
          steps,
        },
        null,
        2,
      ) + '\n',
    );
  }
}
