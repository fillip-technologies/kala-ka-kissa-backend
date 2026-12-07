// Local MySQL integration test. Creates uniquely named fixtures and removes only its own rows/files.
// Run: npm run test:api. Never uses or changes an existing user's password/content.
import 'dotenv/config';
import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import api from '../routes/api.js';
import admin from '../routes/admin.js';
import { originGuard } from '../middleware/auth.js';
import { db } from '../config/db.js';
import { artistProfileFields } from '../config/catalogFields.js';
import { checkExplicitModules } from './explicitModules.integration.js';
import bcrypt from 'bcryptjs';
const marker = 'integration-' + randomUUID(),
  email = `${marker}@example.test`,
  files = [],
  ids = {};
// Use npm run test:api. Its wrapper provides a NEW test DB and fixture superadmin.
// Direct execution against the app database is intentionally refused.
const testDatabaseName = new URL(process.env.DATABASE_URL).pathname.slice(1);
assert.match(
  testDatabaseName,
  /^kkk_test_content_\d+_[a-f0-9]{8}$/,
  'Run npm run test:api; do not target application data',
);
const app = express();
app.use(express.json(), cookieParser(), originGuard);
app.use('/api/admin', admin);
app.use('/api', api);
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  return res.status(error.status || 500).json({ message: error.message });
});
const server = await new Promise((resolve) => {
  const server = app.listen(0, '127.0.0.1', () => resolve(server));
});
const base = `http://127.0.0.1:${server.address().port}/api`;
const adminCookie =
  'kkk_admin=' +
  jwt.sign(
    {
      sub: '1',
      kind: 'admin',
      version: 0,
    },
    process.env.JWT_SECRET,
    {
      algorithm: 'HS256',
      expiresIn: '5m',
    },
  );
async function request(
  endpoint,
  {
    body,
    cookie,
    method = 'GET',
    origin = process.env.APP_ORIGIN || 'http://localhost:5173',
  } = {},
) {
  const response = await fetch(base + endpoint, {
    method,
    headers: {
      Origin: origin,
      ...(cookie
        ? {
            Cookie: cookie,
          }
        : {}),
      ...(body && !(body instanceof FormData)
        ? {
            'Content-Type': 'application/json',
          }
        : {}),
    },
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  });
  return {
    status: response.status,
    body: await response.json(),
    cookie: response.headers.get('set-cookie'),
  };
}
function status(result, expected) {
  assert.equal(result.status, expected, JSON.stringify(result.body));
  return result.body;
}
try {
  assert.ok(
    await db.admin.findUnique({
      where: {
        id: 1,
      },
    }),
    'Seed the superadmin before this test',
  );
  status(await request('/admin/site/events'), 401);
  const vendor = await db.admin.create({
    data: {
      username: marker,
      email,
      password: await bcrypt.hash('LocalAdminTest123!', 12),
    },
  });
  ids.vendor = vendor.id;
  status(
    await request('/admin/login', {
      method: 'POST',
      body: { username: marker, password: 'wrong-password' },
    }),
    401,
  );
  const adminLogin = await request('/admin/login', {
    method: 'POST',
    body: { username: marker, password: 'LocalAdminTest123!' },
  });
  status(adminLogin, 200);
  assert.equal(adminLogin.body.account.role, 'vendor');
  assert.ok(!Object.hasOwn(adminLogin.body.account, 'password'));
  const actualAdminCookie = adminLogin.cookie.split(';')[0];
  assert.equal(
    status(await request('/admin/me', { cookie: actualAdminCookie }), 200).account.id,
    vendor.id,
  );
  status(await request('/admin/logout', { method: 'POST', cookie: actualAdminCookie }), 200);
  console.log('PASS real admin login, cookie identity and logout');
  const vendorCookie =
    'kkk_admin=' +
    jwt.sign(
      {
        sub: String(vendor.id),
        kind: 'admin',
        version: 0,
      },
      process.env.JWT_SECRET,
      {
        algorithm: 'HS256',
        expiresIn: '5m',
      },
    );
  status(
    await request('/admin/site/events', {
      cookie: vendorCookie,
    }),
    403,
  );
  status(
    await request('/enquiries', {
      method: 'POST',
      origin: 'https://untrusted.example',
      body: {},
    }),
    403,
  );
  status(
    await request('/enquiries', {
      method: 'POST',
      body: {
        name: 'a',
        email,
      },
    }),
    422,
  );
  console.log('PASS authentication, superadmin permissions, origin and field validation');
  const eventForm = new FormData();
  const event = {
    title: marker,
    slug: marker,
    type: 'exhibition',
    description: 'Integration test only',
    startDate: '2099-01-01',
    endDate: '',
    time: '10 AM',
    venue: 'Test venue',
    city: 'Jaipur',
    price: 'Free',
    status: '',
    cta: 'enquire',
    registerUrl: '',
    active: 'false',
    sortOrder: '0',
  };
  Object.entries(event).forEach(([key, value]) => eventForm.set(key, value));
  const image = await fs.readFile(new URL('../public/defaults/painting.jpg', import.meta.url));
  // Ownership regression: concurrent profile creation, locked selection and
  // superadmin access are tested through the real registered HTTP routes.
  function profileForm() {
    const form = new FormData();
    form.set('status', '1');
    for (const [name, , type] of artistProfileFields) {
      if (type === 'image')
        form.set(name, new Blob([image], { type: 'image/jpeg' }), 'profile.jpg');
      else
        form.set(
          name,
          type === 'boolean' || type === 'integer'
            ? '1'
            : type === 'json'
              ? '{}'
              : type === 'array'
                ? '[]'
                : name === 'artist_name'
                  ? marker + ' Artist'
                  : 'Local test profile',
        );
    }
    return form;
  }
  const attempts = await Promise.all(
    [1, 2].map(() =>
      request('/admin/artist_profiles/create', {
        method: 'POST',
        cookie: vendorCookie,
        body: profileForm(),
      }),
    ),
  );
  assert.deepEqual(attempts.map((result) => result.status).sort(), [201, 409]);
  const ownList = status(
    await request('/admin/artist_profiles', { cookie: vendorCookie }),
    200,
  );
  assert.equal(ownList.rows.length, 1);
  assert.equal(ownList.canCreate, false);
  const own = ownList.rows[0];
  ids.profile = own.id;
  files.push(own.portrait, own.cover);
  status(await request('/admin/artist_profiles/create', { cookie: vendorCookie }), 409);
  const vendorForm = status(
    await request('/admin/craft_products/create', { cookie: vendorCookie }),
    200,
  );
  assert.equal(vendorForm.artistSelection.id, own.id);
  assert.equal(vendorForm.artistSelection.locked, true);
  assert.deepEqual(
    vendorForm.options.artist.map((row) => row.id),
    [own.id],
  );
  const superForm = status(
    await request('/admin/craft_products/create', { cookie: adminCookie }),
    200,
  );
  assert.ok(superForm.options.artist.some((row) => row.id === own.id));
  const superList = status(
    await request('/admin/artist_profiles', { cookie: adminCookie }),
    200,
  );
  assert.ok(superList.total >= ownList.total);
  const category = await db.craftCategory.create({
    data: { vender_id: vendor.id, category_name: marker, status: true },
  });
  ids.category = category.id;
  const forged = new FormData();
  forged.set('status', '1');
  forged.set('product_name', marker);
  forged.set('category_id', String(category.id));
  forged.set('artist_id', '2147483646');
  status(
    await request('/admin/craft_products/create', {
      method: 'POST',
      cookie: vendorCookie,
      body: forged,
    }),
    403,
  );
  status(
    await request(`/admin/artist_profiles/${own.id}/status`, {
      method: 'POST',
      cookie: vendorCookie,
      body: { status: '0' },
    }),
    200,
  );
  status(await request('/admin/artist_profiles/create', { cookie: vendorCookie }), 409);
  const page = status(await request('/admin/pages/about', { cookie: adminCookie }), 200);
  assert.ok(page.sections.length);
  status(await request('/admin/pages/about', { cookie: vendorCookie }), 403);
  const media = status(await request('/admin/media', { cookie: adminCookie }), 200);
  assert.ok(media.images.some((row) => row.name === 'painting.jpg'));
  console.log(
    'PASS one profile under concurrency, locked own artist, superadmin artists, forged IDs and page/media access',
  );
  eventForm.set(
    'cover',
    new Blob([image], {
      type: 'image/jpeg',
    }),
    'cover.jpg',
  );
  const created = status(
    await request('/admin/site/events/edit/new', {
      method: 'POST',
      cookie: adminCookie,
      body: eventForm,
    }),
    200,
  );
  ids.event = created.row.id;
  files.push(created.row.cover);
  status(await request('/events/' + marker), 404);
  status(
    await request(`/admin/site/events/${ids.event}/toggle`, {
      method: 'POST',
      cookie: adminCookie,
      body: {},
    }),
    200,
  );
  const detail = status(await request('/events/' + marker), 200).data;
  assert.equal(detail.title, marker);
  assert.equal(detail.endDate, null);
  assert.equal(detail.active, undefined);
  eventForm.set('title', marker + ' edited');
  eventForm.delete('cover');
  eventForm.set('active', 'true');
  status(
    await request(`/admin/site/events/edit/${ids.event}`, {
      method: 'POST',
      cookie: adminCookie,
      body: eventForm,
    }),
    200,
  );
  assert.equal(status(await request('/events/' + marker), 200).data.title, marker + ' edited');
  console.log(
    'PASS image upload, create/edit, draft visibility, publication and event detail',
  );
  const section = status(
    await request('/admin/site/sections', {
      cookie: adminCookie,
    }),
    200,
  ).rows.find((row) => row.key === 'navigation');
  status(
    await request('/admin/site/sections/navigation', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        content: section.content,
      },
    }),
    200,
  );
  const malicious = structuredClone(section.content);
  malicious.cta.to = 'javascript:alert(1)';
  status(
    await request('/admin/site/sections/navigation', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        content: malicious,
      },
    }),
    422,
  );
  console.log('PASS existing navigation JSON saves and unsafe link rejection');
  const enquiry = status(
    await request('/enquiries', {
      method: 'POST',
      body: {
        name: 'Integration test',
        email,
        phone: '',
        role: 'Artist',
        topic: 'Collaboration',
        message: 'This is a local integration test enquiry.',
        consent: true,
      },
    }),
    201,
  );
  assert.ok(enquiry.reference);
  assert.equal(
    await db.enquiry.count({
      where: {
        reference: enquiry.reference,
      },
    }),
    1,
  );
  console.log('PASS enquiry persistence and real reference');
  const submission = {
    title: marker,
    type: 'open-call',
    disciplines: JSON.stringify(['visual']),
    description: 'An integration-only call for a small local test exhibition.',
    organiser: 'Test organiser',
    eligibility: 'Adult test artists',
    reward: 'Test reward',
    deadline: '2099-01-01',
    mode: 'Online',
    location: 'Online',
    dates: '',
    applyVia: 'kkk',
    applyLink: '',
    contact: 'Test contact',
    email,
    phone: '',
    website: '',
    consent: 'true',
  };
  const submitForm = new FormData();
  Object.entries(submission).forEach(([key, value]) => submitForm.set(key, value));
  const submitted = status(
    await request('/opportunity-submissions', {
      method: 'POST',
      body: submitForm,
    }),
    201,
  );
  const stored = await db.opportunitySubmission.findUniqueOrThrow({
    where: {
      reference: submitted.reference,
    },
  });
  ids.submission = stored.id;
  assert.equal(stored.status, 'PENDING');
  const publishedSlug = `submission-${stored.id}`;
  status(await request('/opportunities/' + publishedSlug), 404);
  status(
    await request(`/admin/site/inbox/submissions/${stored.id}/review`, {
      method: 'POST',
      cookie: adminCookie,
      body: {
        status: 'APPROVED',
      },
    }),
    200,
  );
  status(
    await request(`/admin/site/inbox/submissions/${stored.id}/review`, {
      method: 'POST',
      cookie: adminCookie,
      body: {
        status: 'APPROVED',
      },
    }),
    200,
  );
  const opportunity = status(await request('/opportunities/' + publishedSlug), 200).data;
  ids.opportunity = Number(opportunity.id);
  assert.equal(opportunity.email, undefined);
  assert.equal(opportunity.contact, undefined);
  assert.equal(
    await db.opportunity.count({
      where: {
        slug: publishedSlug,
      },
    }),
    1,
  );
  console.log('PASS pending submission, approval, privacy and duplicate approval');
  const application = new FormData();
  Object.entries({
    name: 'Test applicant',
    email,
    phone: '',
    city: 'Jaipur',
    discipline: 'visual',
    portfolio: 'https://example.test/portfolio',
    note: 'This is a test application for validation.',
    consent: 'true',
  }).forEach(([key, value]) => application.set(key, value));
  application.set(
    'sample',
    new Blob([image], {
      type: 'image/jpeg',
    }),
    'sample.jpg',
  );
  const applied = status(
    await request(`/opportunities/${publishedSlug}/applications`, {
      method: 'POST',
      body: application,
    }),
    201,
  );
  const saved = await db.opportunityApplication.findUniqueOrThrow({
    where: {
      reference: applied.reference,
    },
  });
  ids.application = saved.id;
  files.push('private:' + saved.sample);
  const privateResponse = await fetch(`${base}/admin/site/applications/${saved.id}/sample`);
  assert.equal(privateResponse.status, 401);
  const downloaded = await fetch(`${base}/admin/site/applications/${saved.id}/sample`, {
    headers: {
      Cookie: adminCookie,
    },
  });
  assert.equal(downloaded.status, 200);
  assert.equal((await downloaded.arrayBuffer()).byteLength, image.length);
  await db.opportunity.update({
    where: {
      id: ids.opportunity,
    },
    data: {
      deadline: '2000-01-01',
    },
  });
  status(
    await request(`/opportunities/${publishedSlug}/applications`, {
      method: 'POST',
      body: application,
    }),
    422,
  );
  console.log(
    'PASS application upload, private sample download and closed-deadline rejection',
  );
  const registered = status(
    await request('/auth/signup', {
      method: 'POST',
      body: {
        name: 'Test account',
        email,
        password: 'LocalTest12345!',
        role: 'artist',
        agree: true,
      },
    }),
    201,
  );
  ids.user = registered.user.id;
  const credentials = {
    email,
    password: 'LocalTest12345!',
  };
  status(
    await request('/auth/login', {
      method: 'POST',
      body: credentials,
    }),
    403,
  );
  status(
    await request(`/admin/users/${ids.user}/status`, {
      method: 'POST',
      cookie: adminCookie,
      body: {
        status: 'APPROVED',
      },
    }),
    200,
  );
  const login = await request('/auth/login', {
    method: 'POST',
    body: credentials,
  });
  status(login, 200);
  assert.ok(login.cookie?.includes('HttpOnly'));
  const cookie = login.cookie.split(';')[0];
  status(
    await request('/auth/me', {
      cookie,
    }),
    200,
  );
  status(
    await request(`/admin/users/${ids.user}/status`, {
      method: 'POST',
      cookie: adminCookie,
      body: {
        status: 'REJECTED',
      },
    }),
    200,
  );
  status(
    await request('/auth/me', {
      cookie,
    }),
    401,
  );
  console.log('PASS signup, approval, cookie login and session revocation');
  status(await request('/admin/mytestroute'), 401);
  status(await request('/admin/mytestroute', { cookie: vendorCookie }), 403);
  const example = status(
    await request(`/admin/mytestroute?q=${encodeURIComponent(email)}`, {
      cookie: adminCookie,
    }),
    200,
  );
  assert.equal(example.data.length, 1);
  assert.equal(example.data[0].id, ids.user);
  assert.deepEqual(Object.keys(example.data[0]).sort(), [
    'email',
    'id',
    'name',
    'role',
    'status',
  ]);
  status(await request('/admin/mytestroute?page=bad', { cookie: adminCookie }), 422);
  console.log(
    'PASS supplied example endpoint, search, pagination validation and private-field exclusion',
  );
  await checkExplicitModules({
    request,
    status,
    adminCookie,
    vendorCookie,
    vendorId: ids.vendor,
    profileId: ids.profile,
    image,
    marker,
  });
} finally {
  if (ids.application)
    await db.opportunityApplication.deleteMany({
      where: {
        id: ids.application,
      },
    });
  if (ids.opportunity)
    await db.opportunity.deleteMany({
      where: {
        id: ids.opportunity,
      },
    });
  if (ids.submission)
    await db.opportunitySubmission.deleteMany({
      where: {
        id: ids.submission,
      },
    });
  if (ids.event)
    await db.event.deleteMany({
      where: {
        id: ids.event,
      },
    });
  await db.enquiry.deleteMany({
    where: {
      email,
    },
  });
  if (ids.user)
    await db.user.deleteMany({
      where: {
        id: ids.user,
        email,
      },
    });
  if (ids.category)
    await db.craftCategory.deleteMany({ where: { id: ids.category, vender_id: ids.vendor } });
  if (ids.vendor)
    await db.commerceEntry.deleteMany({
      where: { account_id: ids.vendor, kind: { in: ['STOCK_OPENING', 'STOCK_ADJUSTED'] } },
    });
  if (ids.vendor) await db.artistProfile.deleteMany({ where: { vender_id: ids.vendor } });
  if (ids.vendor)
    await db.admin.deleteMany({
      where: {
        id: ids.vendor,
        username: marker,
      },
    });
  for (const file of files) {
    const privateFile = file.startsWith('private:');
    const dir = fileURLToPath(
      new URL(privateFile ? '../private-uploads/' : '../uploads/', import.meta.url),
    );
    await fs
      .unlink(path.join(dir, path.basename(privateFile ? file.slice(8) : file)))
      .catch(() => {});
  }
  await new Promise((resolve) => server.close(resolve));
  await db.$disconnect();
  console.log("Removed only this run's test fixtures.");
}
