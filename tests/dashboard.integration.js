// Real dashboard authorization, date filtering, serials, pagination and browser links.
// Writes occur exclusively in an owned disposable MySQL database.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import { disposableDatabase, projectRoot } from './helpers/disposableDatabase.js';
import { pageBrowser } from './helpers/pageBrowser.js';
import { reportRange } from '../utils/commerceDates.js';

const sandbox = await disposableDatabase('dashboard');
Object.assign(process.env, sandbox.env);
const { db } = await import('../config/db.js');
const { default: adminRoutes } = await import('../routes/admin.js');
const { adminError } = await import('../middleware/adminError.js');
const workflow = (await import('../models/creatorWorkflowModel.js')).default();
const { start, from: today } = reportRange({ period: 'today' });
const date = new Date(start.getTime() + 3600000);
const yesterday = new Date(start.getTime() - 1000);
const steps = [];
let server, website, browser, passed = false;
const scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'kkk-dashboard-'));
async function step(name, action) { await action(); steps.push(name); console.log('PASS ' + name); }
async function cleanupScratch() {
  assert.equal(path.dirname(path.resolve(scratch)), path.resolve(os.tmpdir()));
  assert.ok(path.basename(scratch).startsWith('kkk-dashboard-'));
  await fs.rm(scratch, { recursive: true, force: true });
}
try {
  await db.admin.createMany({ data: [
    { id: 1, username: 'admin', email: 'admin@dashboard.test', password: 'unused', createdAt: date },
    { id: 2, username: 'own-vendor', email: 'own@dashboard.test', password: 'unused', createdAt: date },
    { id: 3, username: 'other-vendor', email: 'other@dashboard.test', password: 'unused', createdAt: date },
  ] });
  await db.user.createMany({ data: [
    { id: 1, name: 'Customer', email: 'customer@dashboard.test', password: 'unused', role: 'buyer', status: 'APPROVED' },
    { id: 2, name: 'Own Artist', email: 'own@dashboard.test', password: 'unused', role: 'artist', status: 'APPROVED' },
    { id: 3, name: 'Other Person', email: 'other@dashboard.test', password: 'unused', role: 'buyer', status: 'APPROVED' },
  ] });
  await db.artistProfile.create({ data: { id: 1, vender_id: 2, artist_name: 'Own Artist', state_name: 'Bihar', district_name: 'Patna', artist_quotes: '', artist_sub_quotes: '', work_experience: '1 year', work_country: 'India', work_type: 'Music' } });
  await workflow.ensurePendingVendorKyc(2, { linkedUserId: 2, username: 'own-vendor', email: 'own@dashboard.test' });
  await workflow.submitVendorKyc(2, { fullName: 'Own Artist', companyName: 'Own Studio' });
  await workflow.reviewVendorKyc(2, 'APPROVED', 1);
  await workflow.ensurePendingVendorKyc(3, { linkedUserId: 3, username: 'other-vendor', email: 'other@dashboard.test' });
  await workflow.submitVendorKyc(3, { fullName: 'Other Person', aadharNumber: '123456789012', companyName: 'Private Studio' });
  await workflow.submitRoleRequest({ id: 3, role: 'buyer', name: 'Other Person', email: 'other@dashboard.test' }, 'artist', 'Please review profile switch.');
  await workflow.submitCreatorContent({ id: 2, name: 'Own Artist', email: 'own@dashboard.test', role: 'artist' }, 'event', 'Own workshop submission', {});
  const type = await db.requestType.create({ data: { code: 'general', name: 'General request', kind: 'OTHER', description: '' } });
  for (let id = 1; id <= 22; id++) await db.userRequest.create({ data: {
    id, reference: id === 1 ? 'KKK-REQ-59f5a7a6-a61c-422d-89b5-a77dbedfd0fb' : `KKK-REQ-${String(id).padStart(4, '0')}`,
    userId: id === 2 ? 2 : 1, typeId: type.id, typeSnapshot: { name: type.name, kind: 'OTHER' },
    title: id === 1 ? 'Assigned artist request' : id === 2 ? 'Own request' : 'Private request ' + id,
    message: 'Test request detail', categoryKind: 'other', artistId: id === 1 ? 1 : null, payload: {}, reviews: [], requestHash: 'test',
    createdAt: id === 22 ? yesterday : date,
  } });
  const order = await db.order.create({ data: { user_id: 1, order_id: 'KKK-ORD-0001', order_date: date,
    payment_status: 'SUCCESS', order_status: 'CONFIRMED', inventory_state: 'COMMITTED', subtotal: '330', total_amount: '330',
    items: { create: [2, 3].map(vendorId => ({ vendor_id: vendorId, product_type: 'art', product_id: vendorId,
      title: vendorId === 2 ? 'Own sold artwork' : 'Foreign sold artwork', sku: 'test', image: '', quantity: 1,
      entered_price: vendorId === 2 ? '100' : '200', selling_price: vendorId === 2 ? '110' : '220', commission: '10', commission_gst: '0', vendor_payable: '100', pricing: {}, status: 'CONFIRMED' })) },
  } });
  for (const [vendorId, number, paid] of [[2, 'KKK-ORD-0002', false], [3, 'KKK-ORD-0003', true]]) {
    await db.order.create({ data: { user_id: 1, order_id: number, order_date: yesterday, subtotal: '110', total_amount: '110',
      payment_status: paid ? 'SUCCESS' : 'PENDING', order_status: paid ? 'CONFIRMED' : 'PENDING_PAYMENT', inventory_state: paid ? 'COMMITTED' : 'RESERVED',
      items: { create: { vendor_id: vendorId, product_type: 'art', product_id: vendorId, title: 'Older queue fixture', sku: 'old', image: '', quantity: 1,
        entered_price: '100', selling_price: '110', commission: '10', commission_gst: '0', vendor_payable: '100', pricing: {}, status: paid ? 'CONFIRMED' : 'PENDING_PAYMENT' } },
    } });
  }
  await db.enquiry.create({ data: { reference: 'KKK-ENQ-0001', name: 'Enquiry Person', email: 'enquiry@dashboard.test', role: 'buyer', topic: 'Artwork enquiry', message: 'Test enquiry', consent: true, createdAt: date } });
  const app = express(); app.use(express.json(), cookieParser()); app.use('/api/admin', adminRoutes); app.use(adminError);
  server = await new Promise(resolve => { const instance = app.listen(0, '127.0.0.1', () => resolve(instance)); });
  const apiOrigin = 'http://127.0.0.1:' + server.address().port;
  const token = id => jwt.sign({ sub: String(id), kind: 'admin', version: 0 }, process.env.JWT_SECRET, { expiresIn: 900 });
  async function get(query = '', id = 1, expected = 200, route = '/') {
    const response = await fetch(apiOrigin + '/api/admin' + route + query, { headers: { Cookie: 'kkk_admin=' + token(id) } });
    const body = await response.json(); assert.equal(response.status, expected, JSON.stringify(body)); return body;
  }
  const query = '?period=custom&from=' + today + '&to=' + today;
  await step('Superadmin aggregates all sources with inclusive India dates and pending totals', async () => {
    const data = await get(query);
    assert.equal(data.periodCounts.order, 1); assert.equal(data.periodCounts.request, 21);
    assert.equal(data.periodCounts.vendor, 2); assert.equal(data.periodCounts.kyc, 2);
    assert.equal(data.periodCounts.profile, 1); assert.equal(data.periodCounts.content, 1); assert.equal(data.periodCounts.enquiry, 1);
    assert.equal(data.pending.requests, 22); assert.equal(data.pending.kyc, 1); assert.equal(data.pending.fulfillment, 2); assert.equal(data.pending.unpaidOrders, 1);
    assert.equal(data.activity.total, 29);
    assert.ok(!JSON.stringify(data).includes('123456789012'));
  });
  await step('Tied-date merged pagination has no duplicates or missing activities', async () => {
    const found = []; let cursor;
    do {
      const page = await get(query + (cursor ? '&cursor=' + cursor : ''));
      found.push(...page.activity.rows); cursor = page.activity.nextCursor;
    } while (cursor);
    assert.equal(found.length, 29); assert.equal(new Set(found.map(item => item.key)).size, 29);
    assert.ok(found.every((item, index) => !index || Date.parse(found[index - 1].date) >= Date.parse(item.date)));
    assert.equal(found.find(item => item.title === 'Assigned artist request').reference, 'KKK-REQ-0001');
  });
  await step('Vendor sees own order lines, own/assigned requests and own account updates only', async () => {
    const data = await get(query + '&vendor=3&userId=1', 2);
    assert.equal(data.scope, 'vendor'); assert.equal(data.periodCounts.request, 2);
    assert.equal(data.periodCounts.vendor, 1); assert.equal(data.periodCounts.kyc, 1);
    assert.equal(data.periodCounts.profile, 0); assert.equal(data.periodCounts.enquiry, 0);
    const text = JSON.stringify(data);
    assert.ok(!text.includes('Private Studio')); assert.ok(!text.includes('Private request'));
    assert.ok(!text.includes('Foreign sold artwork')); assert.ok(!text.includes('Other Person'));
    assert.equal(data.activity.rows.find(item => item.kind === 'order').amount, '110.00');
    assert.equal(data.ownKyc.status, 'APPROVED');
    assert.equal(data.pending.requests, 2);
    await get(query + '&type=invalid', 1, 422); await get(query + '&cursor=garbage', 1, 422);
    await get(query, 3, 403); // Pending KYC still cannot enter the operational vendor panel.
  });
  await step('Legacy request response uses a short stable serial without rewriting audit reference', async () => {
    const result = await get('', 1, 200, '/requests/1');
    assert.equal(result.row.displayReference, 'KKK-REQ-0001');
    assert.match(result.row.reference, /59f5a7a6/);
  });
  await step('Pending order queues include older records and enforce vendor item ownership', async () => {
    const unpaid = await get('?queue=unpaid', 2, 200, '/commerce/orders');
    assert.equal(unpaid.total, 1); assert.equal(unpaid.rows[0].number, 'KKK-ORD-0002');
    const fulfill = await get('?queue=fulfillment', 2, 200, '/commerce/orders');
    assert.equal(fulfill.total, 1); assert.equal(fulfill.rows[0].items.length, 1);
    assert.ok(fulfill.rows[0].items.every(item => item.vendor_id === 2));
    const allFulfill = await get('?queue=fulfillment', 1, 200, '/commerce/orders');
    assert.equal(allFulfill.total, 2);
    await get('?queue=invalid', 2, 422, '/commerce/orders');
    const selected = await get(query + '&order=' + order.id, 2, 200, '/commerce/orders');
    assert.equal(selected.total, 1); assert.equal(selected.rows[0].items.length, 1);
  });
  const frontend = path.resolve(projectRoot, '../kala-ka-kissa');
  const { createServer } = await import(pathToFileURL(path.join(frontend, 'node_modules/vite/dist/node/index.js')));
  website = await createServer({ root: frontend, configFile: path.join(frontend, 'vite.config.js'), cacheDir: path.join(scratch, 'vite'),
    server: { host: '127.0.0.1', port: 0, strictPort: false, proxy: { '/api': apiOrigin } } });
  await website.listen();
  const origin = 'http://127.0.0.1:' + website.httpServer.address().port;
  browser = await pageBrowser(); await browser.cookie(origin, 'kkk_admin', token(1));
  const contains = text => `document.body.innerText.includes(${JSON.stringify(text)})`;
  await step('Dashboard renders grouped dates and filters activity without errors', async () => {
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false });
    await browser.visit(origin + '/admin', contains('Superadmin dashboard'));
    await browser.waitFor('document.querySelectorAll(".dashboard-table tbody tr").length > 1');
    assert.ok(await browser.evaluate(contains('Needs attention')));
    assert.ok(await browser.evaluate(contains('KKK-REQ-')));
    await browser.evaluate(`{const e=[...document.querySelectorAll('label')].find(e=>e.textContent.startsWith('Period')).querySelector('select'); e.value='custom';e.dispatchEvent(new Event('change',{bubbles:true}));}`);
    await browser.waitFor(contains('29 activities'));
    await browser.click('Next');
    await browser.waitFor(contains('Page 2'));
    await browser.click('Previous');
    await browser.waitFor(contains('Page 1'));
    await db.enquiry.create({ data: { reference: 'KKK-ENQ-0002', name: 'Refresh Customer', email: 'refresh@dashboard.test', role: 'buyer',
      topic: 'New refresh enquiry', message: 'New activity after the dashboard loaded', consent: true } });
    await browser.click('Refresh');
    await browser.waitFor(contains('New refresh enquiry'));
    await browser.evaluate(`{const e=[...document.querySelectorAll('label')].find(e=>e.textContent.startsWith('Activity type')).querySelector('select'); e.value='order';e.dispatchEvent(new Event('change',{bubbles:true}));}`);
    await browser.waitFor('document.querySelectorAll(".dashboard-reference").length === 1');
    assert.ok(await browser.evaluate(contains('KKK-ORD-0001')));
    const capture = await browser.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
    await fs.mkdir(path.join(projectRoot, 'outputs/tests'), { recursive: true });
    await fs.writeFile(path.join(projectRoot, 'outputs/tests/dashboard-superadmin.png'), Buffer.from(capture.data, 'base64'));
    await browser.evaluate(`document.querySelector('a[href*="order=${order.id}"]').click()`);
    await browser.waitFor(contains('Orders & history'));
    await browser.waitFor(contains('Own sold artwork'));
  });
  await step('Request and KYC links open the matching detail with readable serials', async () => {
    await browser.visit(origin + '/admin/requests?requestId=1&status=ALL', contains('Assigned artist request'));
    await browser.waitFor(contains('Test request detail'));
    assert.ok(await browser.evaluate(contains('KKK-REQ-0001')));
    assert.ok(!(await browser.evaluate(contains('59f5a7a6'))));
    await browser.visit(origin + '/admin/users?tab=kyc&adminId=3', '!!document.querySelector("[role=dialog]")');
    assert.ok(await browser.evaluate(contains('Private Studio')));
  });
  await step('Vendor dashboard renders its limited activity on desktop and mobile', async () => {
    await browser.cookie(origin, 'kkk_admin', token(2));
    await browser.visit(origin + '/admin', contains('Vendor dashboard'));
    await browser.waitFor(contains('Own sold artwork'));
    assert.ok(!(await browser.evaluate(contains('Foreign sold artwork'))));
    assert.ok(!(await browser.evaluate(contains('Private request'))));
    assert.ok(await browser.evaluate(contains('KKK-KYC-0002')));
    const capture = await browser.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
    await fs.writeFile(path.join(projectRoot, 'outputs/tests/dashboard-vendor.png'), Buffer.from(capture.data, 'base64'));
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    assert.ok(await browser.evaluate('document.documentElement.scrollWidth <= innerWidth + 2'));
    assert.deepEqual(browser.errors, []);
  });
  passed = true;
} finally {
  await browser?.close(); await website?.close();
  if (server) await new Promise(resolve => server.close(resolve));
  await db.$disconnect(); await sandbox.close(); await cleanupScratch();
  await fs.mkdir(path.join(projectRoot, 'outputs/tests'), { recursive: true });
  await fs.writeFile(path.join(projectRoot, 'outputs/tests/dashboard-latest.json'), JSON.stringify({ passed, steps }, null, 2));
}
