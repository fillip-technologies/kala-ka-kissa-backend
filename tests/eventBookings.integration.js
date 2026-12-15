// Real isolated MySQL + HTTP. Gateway network responses are fixtures, never real money.
import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import bcrypt from 'bcryptjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { disposableDatabase, projectRoot } from './helpers/disposableDatabase.js';

const sandbox = await disposableDatabase('eventbookings');
Object.assign(process.env, sandbox.env);
const { db } = await import('../config/db.js');
const api = (await import('../routes/api.js')).default;
const admin = (await import('../routes/admin.js')).default;
const { originGuard } = await import('../middleware/auth.js');
const { adminError } = await import('../middleware/adminError.js');
const settings = (await import('../models/commerceSettingsModel.js')).default();
const payments = (await import('../models/paymentModel.js')).default();
const nativeFetch = globalThis.fetch;
const sessions = {}, uploads = [], steps = [];
const providers = new Map();
let server, base;
async function step(name, action) { await action(); steps.push(name); console.log('PASS ' + name); }
async function request(route, { role, method = 'GET', body, key, status = 200 } = {}) {
  const multipart = body instanceof FormData;
  const response = await nativeFetch(base + route, { method,
    headers: { Origin: 'http://localhost:5173', ...(role ? { Cookie: sessions[role] } : {}),
      ...(!multipart ? { 'Content-Type': 'application/json' } : {}), ...(key ? { 'Idempotency-Key': key } : {}) },
    ...(body ? { body: multipart ? body : JSON.stringify(body) } : {}),
  });
  const data = await response.json();
  assert.equal(response.status, status, method + ' ' + route + ': ' + JSON.stringify(data));
  return { ...data, cookie: response.headers.get('set-cookie')?.split(';')[0] };
}
const bookingBody = (price = '500') => ({ quantity: 1, mobile: '9876543210', ticketPrice: price });
const book = (event, role = 'buyer', extras = {}) => request(`/api/events/${event.id}/bookings`, {
  role, method: 'POST', body: bookingBody(String(event.ticketPrice)), key: randomUUID(), status: 201, ...extras,
});
async function makeEvent(name, price, stock = 2, date = '2099-01-01') {
  const form = new FormData();
  for (const [key, value] of Object.entries({ title: name, slug: name.toLowerCase().replaceAll(' ', '-'), type: 'workshop',
    description: 'Booking integration fixture', startDate: date, time: '10 AM', venue: 'Art Studio', city: 'Patna',
    price: 'Display only', cta: 'register', active: 'true', bookingEnabled: 'true', ticketPrice: String(price), stock: String(stock) })) form.set(key, value);
  form.set('cover', new File([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jC1sAAAAASUVORK5CYII=', 'base64')], 'event.png', { type: 'image/png' }));
  const result = await request('/api/admin/site/events/edit/new', { role: 'admin', method: 'POST', body: form });
  uploads.push(result.row.cover);
  return result.row;
}
let passed = false;
try {
  const app = express(); app.use(express.json(), cookieParser(), originGuard);
  app.use('/uploads', express.static(path.join(projectRoot, 'uploads')));
  app.use('/admin-assets', express.static(path.join(projectRoot, 'public')));
  app.use('/api/admin', admin); app.use('/api', api); app.use(adminError);
  server = await new Promise(resolve => { const instance = app.listen(0, '127.0.0.1', () => resolve(instance)); });
  base = 'http://127.0.0.1:' + server.address().port;
  globalThis.fetch = async (url, options = {}) => {
    if (!String(url).startsWith('https://api.razorpay.com/v1/orders')) return nativeFetch(url, options);
    if (options.method === 'POST') {
      const body = JSON.parse(options.body), id = 'order_evt_' + providers.size;
      providers.set(id, { ...body, id, state: 'authorized' });
      return Response.json({ id, amount: body.amount, currency: 'INR' });
    }
    const id = String(url).split('/')[5], provider = providers.get(id);
    assert.ok(provider, 'Unknown provider fixture');
    return Response.json(String(url).endsWith('/payments')
      ? { items: [{ id: 'pay_' + id, order_id: id, amount: provider.amount, currency: 'INR', status: provider.state, method: 'upi' }] }
      : provider);
  };
  let free, paid, order, firstPayment;
  await step('01 real admin login, buyer signup/login and second customer', async () => {
    const password = 'EventFixturePassword123!';
    await db.admin.create({ data: { id: 1, username: 'events-admin', email: 'admin@events.test', password: await bcrypt.hash(password, 4) } });
    await db.admin.create({ data: { id: 2, username: 'events-vendor', email: 'vendor@events.test', password: await bcrypt.hash(password, 4) } });
    for (const role of ['admin', 'vendor']) sessions[role] = (await request('/api/admin/login', { method: 'POST', body: { username: 'events-' + role, password } })).cookie;
    for (const role of ['buyer', 'other']) {
      await request('/api/auth/signup', { method: 'POST', status: 201, body: { name: 'Event ' + role, email: role + '@events.test', password, confirmPassword: password, role: 'buyer', agree: true } });
      sessions[role] = (await request('/api/auth/login', { method: 'POST', body: { email: role + '@events.test', password } })).cookie;
    }
    await settings.save(1, { gateways: { razorpay: { enabled: true, environment: 'sandbox', sandbox: { credentials: { keyId: 'test-key', keySecret: 'test-secret' } } } } });
  });
  await step('02 admin creates free/paid events; public price and seat availability match', async () => {
    free = await makeEvent('Free Art Workshop', '0', 1); paid = await makeEvent('Paid Art Workshop', '500', 2);
    const result = await request('/api/events/' + paid.slug);
    assert.equal(result.data.price, '₹500'); assert.equal(result.data.availableSeats, 2);
    await request(`/api/events/${paid.id}/bookings`, { method: 'POST', body: bookingBody(), key: randomUUID(), status: 401 });
    await request('/api/admin/event-bookings', { role: 'vendor', status: 403 });
  });
  await step('03 concurrent last free seat confirms once; identical retry returns same booking', async () => {
    const body = bookingBody('0'), key = randomUUID();
    const responses = await Promise.all(['buyer', 'other'].map(role => nativeFetch(base + `/api/events/${free.id}/bookings`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173', Cookie: sessions[role], 'Idempotency-Key': role === 'buyer' ? key : randomUUID() }, body: JSON.stringify(body),
    })));
    assert.deepEqual(responses.map(r => r.status).sort(), [201, 409]);
    const winner = responses[0].status === 201 ? 'buyer' : 'other';
    const winnerOrder = (await responses[winner === 'buyer' ? 0 : 1].json()).order;
    assert.equal(winnerOrder.status, 'CONFIRMED'); assert.equal(winnerOrder.paymentStatus, 'SUCCESS');
    if (winner === 'buyer') assert.equal((await book(free, 'buyer', { key })).order.id, winnerOrder.id);
    const seats = await db.event.findUnique({ where: { id: free.id } }); assert.equal(seats.stock, 0); assert.equal(seats.reserved_stock, 0);
    await request('/api/orders/' + winnerOrder.id + '/payment', { role: winner, method: 'POST', body: { gateway: 'razorpay' }, status: 409 });
  });
  await step('04 paid booking reserves seats; rejects changed price and reused payload key', async () => {
    await book(paid, 'buyer', { body: bookingBody('1'), status: 409 });
    const key = randomUUID(); order = (await book(paid, 'buyer', { key })).order;
    assert.equal(order.total, '500'); assert.equal(order.status, 'PENDING_PAYMENT');
    assert.equal((await book(paid, 'buyer', { key })).order.id, order.id);
    await book(paid, 'buyer', { key, body: { ...bookingBody(), quantity: 2 }, status: 409 });
    await request('/api/orders/' + order.id, { role: 'other', status: 404 });
    const event = await db.event.findUnique({ where: { id: paid.id } }); assert.equal(event.reserved_stock, 1);
  });
  await step('05 payment pending then verified success commits seats exactly once', async () => {
    firstPayment = await request('/api/orders/' + order.id + '/payment', { role: 'buyer', method: 'POST', body: { gateway: 'razorpay' } });
    const verify = () => request('/api/payments/' + firstPayment.reference + '/verify', { role: 'buyer', method: 'POST', body: {} });
    assert.equal((await verify()).status, 'PENDING');
    providers.get(firstPayment.checkout.order_id).state = 'captured';
    assert.equal((await verify()).status, 'SUCCESS'); await verify();
    const event = await db.event.findUnique({ where: { id: paid.id } }); assert.equal(event.stock, 1); assert.equal(event.reserved_stock, 0);
    const saved = (await request('/api/orders/' + order.id, { role: 'buyer' })).order; assert.equal(saved.status, 'CONFIRMED');
    assert.equal(saved.items[0].event.venue, 'Art Studio'); assert.equal(saved.payments[0].status, 'SUCCESS');
    await request('/api/orders/' + order.id + '/cancel', { role: 'buyer', method: 'POST', status: 409 });
  });
  await step('06 failed payment releases seats; retry uses same order and can confirm', async () => {
    const next = (await book(paid)).order;
    const payment = await request('/api/orders/' + next.id + '/payment', { role: 'buyer', method: 'POST', body: { gateway: 'razorpay' } });
    providers.get(payment.checkout.order_id).state = 'failed';
    await request('/api/payments/' + payment.reference + '/verify', { role: 'buyer', method: 'POST', body: {} });
    assert.equal((await db.event.findUnique({ where: { id: paid.id } })).reserved_stock, 0);
    const retry = await request('/api/orders/' + next.id + '/payment', { role: 'buyer', method: 'POST', body: { gateway: 'razorpay' } });
    providers.get(retry.checkout.order_id).state = 'captured';
    await request('/api/payments/' + retry.reference + '/verify', { role: 'buyer', method: 'POST', body: {} });
    assert.equal((await db.event.findUnique({ where: { id: paid.id } })).stock, 0);
  });
  await step('07 expired/cancelled booking releases seats; late paid cancellation requires review', async () => {
    const event = await makeEvent('Expiry Event', '200', 1);
    const expired = (await book(event)).order;
    await db.order.update({ where: { id: expired.id }, data: { expires_at: new Date(0) } }); await payments.expire(expired.id);
    assert.equal((await db.event.findUnique({ where: { id: event.id } })).reserved_stock, 0);
    const cancelled = (await book(event)).order;
    const payment = await request('/api/orders/' + cancelled.id + '/payment', { role: 'buyer', method: 'POST', body: { gateway: 'razorpay' } });
    await request('/api/orders/' + cancelled.id + '/cancel', { role: 'buyer', method: 'POST' });
    providers.get(payment.checkout.order_id).state = 'captured';
    const verified = await request('/api/payments/' + payment.reference + '/verify', { role: 'buyer', method: 'POST', body: {} });
    assert.equal(verified.review, true); assert.equal((await db.event.findUnique({ where: { id: event.id } })).stock, 1);
  });
  await step('08 closed/ended events reject bookings; booked events cannot be deleted', async () => {
    const ended = await makeEvent('Past Event', '500', 2, '2000-01-01'); await book(ended, 'buyer', { status: 409 });
    await request(`/api/admin/site/events/${paid.id}/delete`, { role: 'admin', method: 'POST', status: 409 });
    const event = await makeEvent('Closed Event', '100', 1);
    await db.event.update({ where: { id: event.id }, data: { bookingEnabled: false } }); await book(event, 'buyer', { status: 409 });
  });
  await step('09 user dashboard history is owner scoped; admin sees bookings and payments', async () => {
    const mine = await request('/api/event-bookings', { role: 'buyer' }); assert.ok(mine.total >= 4);
    const user = await db.user.findUnique({ where: { email: 'buyer@events.test' } });
    for (const row of mine.rows) assert.equal((await db.order.findUnique({ where: { id: row.id } })).user_id, user.id);
    const all = await request('/api/admin/event-bookings?status=CONFIRMED&eventId=' + paid.id, { role: 'admin' });
    assert.equal(all.total, 2); assert.ok(all.rows.every(row => row.customer.email === 'buyer@events.test'));
  });
  if (process.env.EVENT_BROWSER_CHECK === '1') await step('10 real browser event booking, payment page, user dashboard and admin', async () => {
    const event = await makeEvent('Browser Free Event', '0', 2);
    const paidEvent = await makeEvent('Browser Paid Event', '500', 2);
    const { checkEventBrowser } = await import('./helpers/eventBrowserCheck.js');
    await checkEventBrowser(base, sessions, event, paidEvent);
  });
  passed = true;
} finally {
  globalThis.fetch = nativeFetch;
  if (server) await new Promise(resolve => server.close(resolve));
  await db.$disconnect();
  for (const upload of uploads) if (/^\/uploads\/[\da-f-]+\.png$/.test(upload)) await fs.rm(path.join(projectRoot, upload.slice(1)), { force: true });
  await sandbox.close();
  await fs.mkdir(path.join(projectRoot, 'outputs/tests'), { recursive: true });
  await fs.writeFile(path.join(projectRoot, 'outputs/tests/event-bookings-latest.json'), JSON.stringify({ passed, steps, gateway: 'fixture only' }, null, 2));
}
