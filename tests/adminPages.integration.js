// Real API + browser regression for the blank Users page and its KYC actions.
// All writes use an owned disposable database and a temporary upload directory.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import { disposableDatabase, projectRoot } from './helpers/disposableDatabase.js';
import { pageBrowser } from './helpers/pageBrowser.js';

const sandbox = await disposableDatabase('adminpages');
Object.assign(process.env, sandbox.env);
const { db } = await import('../config/db.js');
const { default: adminRoutes } = await import('../routes/admin.js');
const { default: apiRoutes } = await import('../routes/api.js');
const { originGuard } = await import('../middleware/auth.js');
const { adminError } = await import('../middleware/adminError.js');
const workflow = (await import('../models/creatorWorkflowModel.js')).default();
const { defaultPricing, COMMISSION_CATEGORY_DEFAULTS } = await import('../utils/commercePricing.js');
const frontend = path.resolve(projectRoot, '../kala-ka-kissa');
const scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'kkk-admin-regression-'));
async function removeScratch() {
  if (path.dirname(path.resolve(scratch)) !== path.resolve(os.tmpdir()) || !path.basename(scratch).startsWith('kkk-admin-regression-')) {
    throw new Error('Refusing to remove an unexpected test directory');
  }
  await fs.rm(scratch, { recursive: true, force: true });
}
let server, website, browser, passed = false;
const checks = [];
async function check(name, action) { await action(); checks.push(name); console.log('PASS ' + name); }
try {
  await fs.writeFile(path.join(scratch, 'document.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aLaEAAAAASUVORK5CYII=', 'base64'));
  await db.admin.createMany({ data: [
    { id: 1, username: 'test-admin', email: 'admin@pages.test', password: 'unused' },
    { id: 2, username: 'test-artist', email: 'artist@pages.test', password: 'unused' },
  ] });
  await db.user.create({ data: { id: 1, name: 'Test Artist', email: 'artist@pages.test', password: 'unused', role: 'artist', status: 'PENDING' } });
  await workflow.ensurePendingVendorKyc(2, { linkedUserId: 1, username: 'test-artist', email: 'artist@pages.test', roleRequested: 'artist' });
  await workflow.submitVendorKyc(2, { fullName: 'Test Artist', companyName: 'Test Studio', phone: '9876543210', aadharNumber: '123456789012', panNumber: 'ABCDE1234F', address: 'Test Studio, Patna', aadharImage: '/uploads/document.png', panImage: '/uploads/document.png' });
  const app = express();
  app.use(express.json(), cookieParser(), originGuard);
  app.use('/uploads', express.static(scratch));
  app.use('/admin-assets', express.static(path.join(projectRoot, 'public')));
  app.use('/api/admin', adminRoutes); app.use('/api', apiRoutes); app.use(adminError);
  server = await new Promise(resolve => { const value = app.listen(0, '127.0.0.1', () => resolve(value)); });
  const apiOrigin = 'http://127.0.0.1:' + server.address().port;
  const { createServer } = await import(pathToFileURL(path.join(frontend, 'node_modules/vite/dist/node/index.js')));
  website = await createServer({ root: frontend, configFile: path.join(frontend, 'vite.config.js'), cacheDir: path.join(scratch, 'vite'),
    server: { host: '127.0.0.1', port: 0, strictPort: false, proxy: { '/api': apiOrigin, '/uploads': apiOrigin, '/admin-assets': apiOrigin } } });
  await website.listen();
  const origin = 'http://127.0.0.1:' + website.httpServer.address().port;
  process.env.APP_ORIGIN = origin; process.env.ADMIN_ORIGIN = origin;
  const token = (kind, id) => jwt.sign({ sub: String(id), kind, version: 0 }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: 1800 });
  const adminCookie = 'kkk_admin=' + token('admin', 1);
  async function request(route, method = 'GET', body, cookie = adminCookie) {
    const response = await fetch(apiOrigin + '/api' + route, { method,
      headers: { Origin: origin, Cookie: cookie, 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}) });
    const data = await response.json();
    assert.equal(response.status, 200, route + ': ' + JSON.stringify(data)); return data;
  }
  browser = await pageBrowser();
  await browser.cookie(origin, 'kkk_admin', token('admin', 1));
  const bodyContains = value => 'document.body.innerText.includes(' + JSON.stringify(value) + ')';
  await check('Users/KYC page renders, all three tabs work, and pending documents load', async () => {
    await browser.visit(origin + '/admin/users', bodyContains('Users & KYC Verification'));
    await browser.waitFor(bodyContains('Test Studio'));
    await browser.click('All Registered Users');
    await browser.waitFor(bodyContains('View KYC & Documents'));
    await browser.click('View KYC & Documents');
    await browser.waitFor('document.querySelector("[role=dialog]") && [...document.querySelectorAll("[role=dialog] img")].every(img => img.complete && img.naturalWidth > 0)');
    assert.equal(await browser.evaluate('document.querySelectorAll("[role=dialog] img").length'), 2);
    await browser.click('Close');
    await browser.click('Profile Switches');
    await browser.waitFor(bodyContains('No profile switch requests'));
    await browser.click('Vendor & Artist KYC');
  });
  await check('Approve KYC button uses the correct route and unlocks linked vendor panel', async () => {
    await browser.click('View KYC & Documents');
    await browser.click('Approve KYC');
    await browser.waitFor(bodyContains('Vendor KYC approved and panel access activated'));
    assert.equal((await workflow.getVendorKyc(2)).status, 'APPROVED');
    assert.equal((await db.user.findUnique({ where: { id: 1 } })).status, 'APPROVED');
    const me = await request('/admin/me', 'GET', undefined, 'kkk_admin=' + token('admin', 2));
    assert.equal(me.account.kycStatus, 'APPROVED');
    await browser.click('All Registered Users');
    await browser.waitFor(bodyContains('KYC: APPROVED'));
    await browser.click('View KYC & Documents');
    await browser.waitFor(bodyContains('Current KYC status:'));
    assert.equal(await browser.evaluate('document.querySelectorAll("[role=dialog] img").length'), 2);
    await browser.click('Close');
  });
  await check('User status dropdown syncs submitted KYC without a missing endpoint', async () => {
    await browser.evaluate(`{ const e=document.querySelector('select[aria-label="Status for Test Artist"]'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'REJECTED'); e.dispatchEvent(new Event('change',{bubbles:true})); }`);
    await browser.waitFor(bodyContains('User status updated and KYC verification synced'));
    assert.equal((await workflow.getVendorKyc(2)).status, 'REJECTED');
  });
  await check('Six dynamic commission rates persist and service previews omit delivery', async () => {
    const settings = await request('/admin/commerce/settings');
    const pricing = { ...defaultPricing, commissionPercent: 10, productGstPercent: 5, enteredIncludesGst: false, taxScope: 'product_and_commission', categoryCommissions: COMMISSION_CATEGORY_DEFAULTS };
    await request('/admin/commerce/settings', 'PUT', { pricing, delivery: { ...settings.delivery, shipping: '100.00' } });
    for (const [category, percent] of Object.entries(COMMISSION_CATEGORY_DEFAULTS)) {
      const result = await request('/admin/commerce/preview', 'POST', { price: '1000', category });
      assert.equal(result.commission, percent * 1000);
      assert.equal(result.shipping, ['artistBooking', 'paidWorkshop', 'brandCollaboration'].includes(category) ? 0 : 10000);
    }
    await browser.visit(origin + '/admin/commerce/settings', bodyContains('Category & service commission rates'));
    await browser.evaluate(`{ const label=[...document.querySelectorAll('label')].find(e=>e.textContent.includes('Original painting sale %')); const input=label.querySelector('input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'12'); input.dispatchEvent(new Event('input',{bubbles:true})); }`);
    await browser.click('Save commerce settings');
    await browser.waitFor(bodyContains('Commerce settings saved'));
    const preview = await request('/admin/commerce/preview', 'POST', { price: '1000', category: 'originalPainting' });
    assert.equal(preview.commission, 12000); assert.equal(preview.selling, 117600);
  });
  await check('Profile switch approval uses the correct user id route and syncs vendor KYC', async () => {
    const buyer = await db.user.create({ data: { id: 2, name: 'Switch Test', email: 'switch@pages.test', password: 'unused', role: 'buyer', status: 'APPROVED' } });
    await db.admin.create({ data: { id: 3, username: 'switch-test', email: buyer.email, password: 'unused' } });
    await workflow.submitRoleRequest(buyer, 'artist', 'Test artist profile switch', { linkedAdminId: 3, adminUsername: 'switch-test', fullName: buyer.name });
    await browser.visit(origin + '/admin/users', bodyContains('Users & KYC Verification'));
    await browser.click('Profile Switches');
    await browser.waitFor(bodyContains('Approve Switch'));
    await browser.click('Approve Switch');
    await browser.waitFor(bodyContains('Profile switch approved and account role updated'));
    assert.equal((await db.user.findUnique({ where: { id: 2 } })).role, 'artist');
    assert.equal((await workflow.getVendorKyc(3)).status, 'APPROVED');
  });
  await check('KYC rejection button saves its review through the registered vendor route', async () => {
    await workflow.submitVendorKyc(2, {});
    await browser.visit(origin + '/admin/users', bodyContains('Test Studio'));
    await browser.click('View KYC & Documents');
    await browser.click('Reject KYC');
    await browser.waitFor(bodyContains('Vendor KYC verification rejected'));
    assert.equal((await workflow.getVendorKyc(2)).status, 'REJECTED');
  });
  await check('Unexpected page render errors display a reload option', async () => {
    await browser.visit(origin + '/admin/users', bodyContains('Users & KYC Verification'));
    await browser.evaluate(`window.fetch = async () => new Response(JSON.stringify({rows:null}), {headers:{'Content-Type':'application/json'}})`);
    await browser.click('All Registered Users');
    // Change filter to force the actual Users render through a malformed-response failure.
    await browser.evaluate(`{const e=document.querySelector('label select'); e.value='APPROVED'; e.dispatchEvent(new Event('change',{bubbles:true}));}`);
    await browser.waitFor(bodyContains('This page could not load'));
    assert.ok(await browser.evaluate(`[...document.querySelectorAll('button')].some(e=>e.textContent==='Reload page')`));
  });
  passed = true;
} finally {
  await browser?.close(); await website?.close();
  if (server) await new Promise(resolve => server.close(resolve));
  await db.$disconnect(); await sandbox.close();
  await removeScratch();
  await fs.mkdir(path.join(projectRoot, 'outputs/tests'), { recursive: true });
  await fs.writeFile(path.join(projectRoot, 'outputs/tests/admin-pages-latest.json'), JSON.stringify({ passed, checks }, null, 2));
}
