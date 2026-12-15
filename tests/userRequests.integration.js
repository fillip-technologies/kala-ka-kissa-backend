// New DB + real HTTP/cookies/Prisma. Never writes to the configured application DB.
import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import bcrypt from 'bcryptjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { disposableDatabase, projectRoot } from './helpers/disposableDatabase.js';

const sandbox = await disposableDatabase('requests');
Object.assign(process.env, sandbox.env);
const { db } = await import('../config/db.js');
const { default: api } = await import('../routes/api.js');
const { default: admin } = await import('../routes/admin.js');
const { originGuard } = await import('../middleware/auth.js');
const { adminError } = await import('../middleware/adminError.js');
const {
  apiPaths,
  PUBLIC_ENDPOINTS: P,
  ADMIN_ENDPOINTS: A,
  endpoint,
} = await import('../shared/apiEndpoints.js');
const app = express();
app.use(express.json(), cookieParser(), originGuard);
app.use(apiPaths.admin, admin);
app.use(apiPaths.public, api);
app.use(adminError);
let server;
const uploads = [],
  steps = [],
  sessions = {};
async function step(name, action) {
  await action();
  steps.push(name);
  console.log('PASS ' + name);
}
let passed = false;
try {
  await fs.mkdir(path.join(projectRoot, 'uploads'), { recursive: true });
  server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  async function request(route, { role, method = 'GET', body, key, status = 200 } = {}) {
    const multipart = body instanceof FormData;
    const response = await fetch(base + route, {
      method,
      headers: {
        Origin: process.env.APP_ORIGIN || 'http://localhost:5173',
        ...(role ? { Cookie: sessions[role] } : {}),
        ...(!multipart ? { 'Content-Type': 'application/json' } : {}),
        ...(key ? { 'Idempotency-Key': key } : {}),
      },
      ...(body ? { body: multipart ? body : JSON.stringify(body) } : {}),
    });
    const data = await response.json();
    assert.equal(response.status, status, method + ' ' + route + ': ' + JSON.stringify(data));
    return { ...data, cookie: response.headers.get('set-cookie')?.split(';')[0] };
  }
  const publicRoute = (route) => apiPaths.public + route,
    adminRoute = (route) => apiPaths.admin + route;
  const password = 'RequestFixturePassword123!';
  let types, painting, craft, artist, sale, first, other, booking;
  await step('01 real admin/vendor login; buyer registrations auto-approve', async () => {
    const hash = await bcrypt.hash(password, 12);
    await db.admin.create({
      data: { id: 1, username: 'admin', email: 'admin@request.test', password: hash },
    });
    await db.admin.create({
      data: { id: 2, username: 'vendor', email: 'vendor@request.test', password: hash },
    });
    for (const role of ['admin', 'vendor'])
      sessions[role] = (
        await request(adminRoute(A.LOGIN), {
          method: 'POST',
          body: { username: role, password },
        })
      ).cookie;
    for (const role of ['buyer', 'other']) {
      const data = await request(publicRoute(P.AUTH_SIGNUP), {
        method: 'POST',
        body: {
          name: 'Test ' + role,
          email: role + '@request.test',
          password,
          confirmPassword: password,
          role: 'buyer',
          agree: true,
        },
        status: 201,
      });
      assert.equal(data.user.status, 'APPROVED');
      sessions[role] = (
        await request(publicRoute(P.AUTH_LOGIN), {
          method: 'POST',
          body: { email: role + '@request.test', password },
        })
      ).cookie;
    }
  });
  await step(
    '02 default types, dynamic custom type and superadmin-only management',
    async () => {
      types = (await request(publicRoute(P.REQUEST_TYPES))).data;
      assert.equal(types.length, 4);
      await request(adminRoute(A.REQUEST_TYPES), { role: 'vendor', status: 403 });
      await request(adminRoute(A.REQUEST_TYPES), { role: 'buyer', status: 401 });
      const body = {
        code: 'custom-brand',
        name: 'Custom brand proposal',
        kind: 'COLLABORATION',
        description: 'Fixture type',
        active: true,
      };
      const created = await request(adminRoute(A.REQUEST_TYPES), {
        role: 'admin',
        method: 'POST',
        body,
        status: 201,
      });
      other = created.row;
      await request(adminRoute(A.REQUEST_TYPES), {
        role: 'admin',
        method: 'POST',
        body,
        status: 409,
      });
    },
  );
  await step('03 active painting/craft categories and bookable artist options', async () => {
    painting = await db.artCategory.create({
      data: { vender_id: 1, category_name: 'Painting category' },
    });
    craft = await db.craftCategory.create({
      data: { vender_id: 1, category_name: 'Craft category' },
    });
    artist = await db.artistProfile.create({
      data: {
        vender_id: 2,
        artist_name: 'Craft Artist',
        state_name: 'Delhi',
        district_name: 'Delhi',
        artist_quotes: '',
        artist_sub_quotes: '',
        work_experience: '',
        work_country: 'India',
        work_type: 'craft',
        status: true,
      },
    });
    const options = await request(publicRoute(P.REQUEST_OPTIONS), { role: 'buyer' });
    assert.equal(options.artists[0].id, artist.id);
    assert.equal(
      (await request(adminRoute(A.REQUEST_OPTIONS), { role: 'admin' })).categories.craft[0].id,
      craft.id,
    );
    await request(publicRoute(P.REQUEST_OPTIONS), { status: 401 });
  });
  await step(
    '04 upload signatures, authenticated files and cleanup on partial failure',
    async () => {
      const png = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aLaEAAAAASUVORK5CYII=',
        'base64',
      );
      const form = new FormData();
      form.append('images', new Blob([png], { type: 'image/png' }), 'fixture.png');
      const data = await request(publicRoute(P.REQUEST_IMAGES), {
        role: 'buyer',
        method: 'POST',
        body: form,
        status: 201,
      });
      uploads.push(...data.images);
      const beforeBadUpload = await fs.readdir(path.join(projectRoot, 'uploads'));
    const malicious = new FormData();
      malicious.append(
        'images',
        new Blob(['<svg>bad</svg>'], { type: 'image/jpeg' }),
        'fake.jpg',
      );
      await request(publicRoute(P.REQUEST_IMAGES), {
        role: 'buyer',
        method: 'POST',
        body: malicious,
        status: 400,
      });
      const afterBadUpload = await fs.readdir(path.join(projectRoot, 'uploads'));
    assert.deepEqual(afterBadUpload.sort(), beforeBadUpload.sort(), 'Partial upload must leave no new file');
    sale = {
        typeId: types.find((t) => t.kind === 'SELL').id,
        title: 'Sell my painting',
        message: 'Please review my original painting.',
        consent: true,
        categoryKind: 'painting',
        categoryId: painting.id,
        price: '4000',
        quantity: 1,
        condition: 'NEW',
        images: data.images,
      };
    },
  );
  await step(
    '05 per-request pending state, forged approval ignored and same-key concurrency deduplicated',
    async () => {
      await request(publicRoute(P.REQUESTS), { method: 'POST', body: sale, status: 401 });
      const key = randomUUID();
      const results = await Promise.all(
        [201, 200].map(() =>
          fetch(base + publicRoute(P.REQUESTS), {
            method: 'POST',
            headers: {
              Origin: 'http://localhost:5173',
              Cookie: sessions.buyer,
              'Content-Type': 'application/json',
              'Idempotency-Key': key,
            },
            body: JSON.stringify({ ...sale, userId: 999, status: 'APPROVED' }),
          }),
        ),
      );
      assert.deepEqual(results.map((r) => r.status).sort(), [200, 201]);
      first = (await results[0].json()).row;
      assert.equal(first.status, 'PENDING');
      assert.equal(first.version, 0);
      assert.deepEqual(first.reviews, []);
      assert.equal(first.requestHash, undefined);
      assert.equal(await db.userRequest.count(), 1);
      await request(publicRoute(P.REQUESTS), {
        role: 'buyer',
        method: 'POST',
        key,
        body: { ...sale, price: '5000' },
        status: 409,
      });
    },
  );
  await step(
    '06 owner isolation, vendor review blocked and no forged customer approval',
    async () => {
      const own = endpoint(P.REQUEST_BY_ID, { id: first.id });
      await request(publicRoute(own), { role: 'other', status: 404 });
      assert.equal(
        (await request(publicRoute(P.REQUESTS) + '?userId=' + first.userId, { role: 'other' }))
          .total,
        0,
      );
      await request(adminRoute(A.REQUESTS), { role: 'vendor', status: 403 });
      await request(adminRoute(endpoint(A.REQUEST_REVIEW, { id: first.id })), {
        role: 'buyer',
        method: 'POST',
        body: { status: 'APPROVED', version: 0 },
        status: 401,
      });
      // New router must never block existing vendor commerce endpoints.
      await request(adminRoute(A.COMMERCE_ORDERS), { role: 'vendor' });
    },
  );
  await step(
    '07 one decision wins concurrent approve/reject; no second audit or final-state edit',
    async () => {
      const route = adminRoute(endpoint(A.REQUEST_REVIEW, { id: first.id }));
      const results = await Promise.all(
        ['APPROVED', 'REJECTED'].map((status) =>
          fetch(base + route, {
            method: 'POST',
            headers: {
              Origin: 'http://localhost:5173',
              Cookie: sessions.admin,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ status, version: 0, note: 'Individual review completed' }),
          }),
        ),
      );
      assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
      const saved = await db.userRequest.findUniqueOrThrow({ where: { id: first.id } });
      assert.equal(saved.reviews.length, 1);
      assert.equal(saved.version, 1);
      await request(route, {
        role: 'admin',
        method: 'POST',
        body: { status: 'APPROVED', version: 1 },
        status: 409,
      });
      await request(publicRoute(endpoint(P.REQUEST_CANCEL, { id: first.id })), {
        role: 'buyer',
        method: 'POST',
        body: { version: 1 },
        status: 409,
      });
    },
  );
  await step(
    '08 another sale and second-hand craft each require a fresh independent review',
    async () => {
      const again = (
        await request(publicRoute(P.REQUESTS), {
          role: 'buyer',
          method: 'POST',
          body: sale,
          status: 201,
        })
      ).row;
      assert.notEqual(again.id, first.id);
      assert.equal(again.status, 'PENDING');
      const second = {
        ...sale,
        typeId: types.find((t) => t.kind === 'SECOND_HAND').id,
        categoryKind: 'craft',
        categoryId: craft.id,
        condition: 'USED_GOOD',
        ownershipNote: 'Purchased from the original artist in 2020.',
      };
      await request(publicRoute(P.REQUESTS), {
        role: 'buyer',
        method: 'POST',
        body: { ...second, ownershipNote: '' },
        status: 422,
      });
      const saved = (
        await request(publicRoute(P.REQUESTS), {
          role: 'buyer',
          method: 'POST',
          body: second,
          status: 201,
        })
      ).row;
      await request(adminRoute(endpoint(A.REQUEST_REVIEW, { id: saved.id })), {
        role: 'admin',
        method: 'POST',
        body: { status: 'APPROVED', version: 0, note: 'Second-hand artwork accepted' },
      });
      assert.equal(
        (await db.user.findUniqueOrThrow({ where: { id: first.userId } })).role,
        'buyer',
      );
      assert.equal(await db.admin.count(), 2);
    },
  );
  await step(
    '09 artist/craft-artist booking stores target/date and rechecks availability at approval',
    async () => {
      const body = {
        ...sale,
        typeId: types.find((t) => t.kind === 'BOOK_ARTIST').id,
        artistId: artist.id,
        scheduledDate: '2099-01-01',
        location: 'Delhi',
        duration: '2 hours',
      };
      await request(publicRoute(P.REQUESTS), {
        role: 'buyer',
        method: 'POST',
        body: { ...body, scheduledDate: '2000-01-01' },
        status: 422,
      });
      booking = (
        await request(publicRoute(P.REQUESTS), {
          role: 'buyer',
          method: 'POST',
          body,
          status: 201,
        })
      ).row;
      await db.artistProfile.update({ where: { id: artist.id }, data: { status: false } });
      await request(adminRoute(endpoint(A.REQUEST_REVIEW, { id: booking.id })), {
        role: 'admin',
        method: 'POST',
        body: { status: 'APPROVED', version: 0 },
        status: 409,
      });
      await db.artistProfile.update({ where: { id: artist.id }, data: { status: true } });
      await request(adminRoute(endpoint(A.REQUEST_REVIEW, { id: booking.id })), {
        role: 'admin',
        method: 'POST',
        body: { status: 'APPROVED', version: 0 },
      });
    },
  );
  await step(
    '10 custom brand collaboration, type rename snapshot and permanent used behavior',
    async () => {
      const body = {
        typeId: other.id,
        title: 'Brand collaboration',
        message: 'A request for a new brand collaboration.',
        consent: true,
        categoryKind: 'other',
        brandName: 'Fixture Brand',
        proposal: 'Collaborate on a new collection.',
        website: 'https://brand.example.test',
      };
      const saved = (
        await request(publicRoute(P.REQUESTS), {
          role: 'buyer',
          method: 'POST',
          body,
          status: 201,
        })
      ).row;
      await request(adminRoute(endpoint(A.REQUEST_TYPE_BY_ID, { id: other.id })), {
        role: 'admin',
        method: 'PUT',
        body: { ...other, name: 'Renamed custom brand' },
      });
      assert.equal(
        (
          await request(publicRoute(endpoint(P.REQUEST_BY_ID, { id: saved.id })), {
            role: 'buyer',
          })
        ).row.typeSnapshot.name,
        'Custom brand proposal',
      );
      await request(adminRoute(endpoint(A.REQUEST_TYPE_BY_ID, { id: other.id })), {
        role: 'admin',
        method: 'PUT',
        body: { ...other, kind: 'SELL' },
        status: 409,
      });
      await request(adminRoute(endpoint(A.REQUEST_REVIEW, { id: saved.id })), {
        role: 'admin',
        method: 'POST',
        body: { status: 'REJECTED', note: 'short', version: 0 },
        status: 422,
      });
      await request(adminRoute(endpoint(A.REQUEST_REVIEW, { id: saved.id })), {
        role: 'admin',
        method: 'POST',
        body: {
          status: 'REJECTED',
          note: 'Please provide additional campaign details.',
          version: 0,
        },
      });
    },
  );
  await step(
    '11 disabled types block new submissions, pending owner cancellation is audited',
    async () => {
      await request(adminRoute(endpoint(A.REQUEST_TYPE_BY_ID, { id: other.id })), {
        role: 'admin',
        method: 'PUT',
        body: { ...other, active: false },
      });
      assert.ok(
        !(await request(publicRoute(P.REQUEST_TYPES))).data.some((t) => t.id === other.id),
      );
      await request(publicRoute(P.REQUESTS), {
        role: 'buyer',
        method: 'POST',
        body: {
          typeId: other.id,
          title: 'Brand request',
          message: 'A collaboration proposal.',
          consent: true,
          categoryKind: 'other',
          brandName: 'Brand',
          proposal: 'A collaboration proposal.',
        },
        status: 409,
      });
      const row = (
        await request(publicRoute(P.REQUESTS), {
          role: 'buyer',
          method: 'POST',
          body: sale,
          status: 201,
        })
      ).row;
      await request(publicRoute(endpoint(P.REQUEST_CANCEL, { id: row.id })), {
        role: 'other',
        method: 'POST',
        body: { version: 0 },
        status: 404,
      });
      const cancelled = await request(
        publicRoute(endpoint(P.REQUEST_CANCEL, { id: row.id })),
        { role: 'buyer', method: 'POST', body: { version: 0 } },
      );
      assert.equal(cancelled.row.status, 'CANCELLED');
      assert.equal(cancelled.row.reviews[0].actorKind, 'user');
    },
  );
  await step(
    '12 type/date/category/status filters, invalid filters and private history',
    async () => {
      const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
      const query = new URLSearchParams({
        categoryKind: 'craft',
        categoryId: String(craft.id),
        status: 'APPROVED',
        from: today,
        to: today,
      });
      const filtered = await request(adminRoute(A.REQUESTS) + '?' + query, { role: 'admin' });
      assert.equal(filtered.total, 1);
      assert.ok(filtered.rows[0].user.email);
      const byType = await request(adminRoute(A.REQUESTS) + '?typeId=' + other.id, {
        role: 'admin',
      });
      assert.equal(byType.total, 1);
      await request(adminRoute(A.REQUESTS) + '?categoryId=1', { role: 'admin', status: 422 });
      await request(adminRoute(A.REQUESTS) + '?from=2026-12-15&to=2026-12-14', {
        role: 'admin',
        status: 422,
      });
      const own = await request(publicRoute(P.REQUESTS), { role: 'buyer' });
      assert.ok(own.rows.every((row) => row.userId === first.userId));
      assert.equal(own.rows[0].requestHash, undefined);
    },
  );
  assert.equal(steps.length, 12);
  passed = true;
} finally {
  if (server) await new Promise((resolve) => server.close(resolve));
  for (const url of uploads)
    if (/^\/uploads\/[a-f0-9-]{36}\.(png|jpg|webp)$/.test(url))
      await fs.unlink(path.join(projectRoot, 'uploads', path.basename(url))).catch(() => {});
  await db.$disconnect();
  await sandbox.close();
  await fs.mkdir(path.join(projectRoot, 'outputs/tests'), { recursive: true });
  await fs.writeFile(
    path.join(projectRoot, 'outputs/tests/user-requests-latest.json'),
    JSON.stringify({ completedAt: new Date().toISOString(), passed, steps }, null, 2) + '\n',
  );
}
