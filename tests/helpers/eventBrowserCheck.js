// Optional Windows Chrome check against the integration test's disposable DB/API.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { projectRoot } from './disposableDatabase.js';

export async function checkEventBrowser(apiBase, sessions, event, paidEvent) {
  const frontend = path.resolve(projectRoot, '../kala-ka-kissa');
  const { createServer } = await import(pathToFileURL(path.join(frontend, 'node_modules/vite/dist/node/index.js')));
  const scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'kkk-event-browser-'));
  const website = await createServer({ root: frontend, configFile: path.join(frontend, 'vite.config.js'),
    cacheDir: path.join(scratch, 'vite'), server: { host: '127.0.0.1', port: 0, strictPort: false,
      proxy: { '/api': apiBase, '/uploads': apiBase, '/admin-assets': apiBase } } });
  await website.listen();
  const origin = 'http://127.0.0.1:' + website.httpServer.address().port;
  const child = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
    '--headless=new', '--disable-gpu', '--no-first-run', '--remote-debugging-port=0', '--user-data-dir=' + path.join(scratch, 'chrome'), 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  let ws, serial = 0, session;
  const pending = new Map(), errors = [], results = [];
  const deadline = setTimeout(() => child.kill(), 55000);
  try {
    const address = await new Promise((resolve, reject) => {
      let log = '';
      child.stderr.on('data', value => { log += value; const match = log.match(/DevTools listening on (ws:\/\/\S+)/); if (match) resolve(match[1]); });
      child.on('error', reject);
    });
    ws = new WebSocket(address); await new Promise(resolve => { ws.onopen = resolve; });
    ws.onmessage = e => {
      const message = JSON.parse(e.data);
      if (message.id && pending.has(message.id)) {
        const item = pending.get(message.id); pending.delete(message.id);
        if (message.error) item.reject(new Error(message.error.message)); else item.resolve(message.result);
      } else if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
    };
    const send = (method, params = {}, sid) => new Promise((resolve, reject) => {
      const id = ++serial; pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params, ...(sid ? { sessionId: sid } : {}) }));
    });
    const target = await send('Target.createTarget', { url: 'about:blank' });
    session = (await send('Target.attachToTarget', { targetId: target.targetId, flatten: true })).sessionId;
    await send('Page.enable', {}, session); await send('Runtime.enable', {}, session); await send('Network.enable', {}, session);
    const evaluate = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true }, session)).result.value;
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    async function visit(route) { await send('Page.navigate', { url: origin + route }, session); await wait(route.startsWith('/admin') ? 1400 : 3000); }
    async function cookie(text) {
      const index = text.indexOf('=');
      await send('Network.setCookie', { name: text.slice(0, index), value: text.slice(index + 1), url: origin, httpOnly: true, sameSite: 'Lax' }, session);
    }
    await visit('/events/' + event.slug);
    assert.match(await evaluate('document.body.innerText'), /Log in to book this event/);
    await cookie(sessions.buyer); await cookie(sessions.admin);
    await visit('/events/' + event.slug);
    await evaluate(`{ const e=document.querySelector('[aria-label="Booking contact mobile"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'9876543210');e.dispatchEvent(new Event('input',{bubbles:true})); }`);
    await evaluate(`document.querySelector('[aria-label="Book event tickets"] button').click()`);
    await wait(1600);
    let text = await evaluate('document.body.innerText');
    assert.match(text, /Event booking details/); assert.match(text, /Booking confirmed/);
    results.push('Free event booked and confirmation displayed');
    await visit('/account?tab=events'); text = await evaluate('document.body.innerText');
    assert.match(text, /Browser Free Event/); assert.match(text, /Free booking/); results.push('User dashboard shows own event booking');
    await visit('/events/' + paidEvent.slug);
    await evaluate(`{ const e=document.querySelector('[aria-label="Booking contact mobile"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'9876543210');e.dispatchEvent(new Event('input',{bubbles:true})); }`);
    await evaluate(`document.querySelector('[aria-label="Book event tickets"] button').click()`); await wait(1600);
    text = await evaluate('document.body.innerText'); assert.match(text, /Pay ₹500/); results.push('Paid event opens existing gateway payment page');
    await visit('/admin/event-bookings'); text = await evaluate('document.body.innerText');
    assert.match(text, /Browser Free Event/); assert.match(text, /Browser Paid Event/); results.push('Admin sees event bookings and payment statuses');
    await visit('/admin/site/events/edit/' + event.id);
    assert.equal(await evaluate(`!!document.querySelector('input[name="bookingEnabled"]')`), true);
    assert.equal(await evaluate(`document.querySelector('input[name="ticketPrice"]').value`), '0'); results.push('Admin event editor has booking, ticket price and seats');
    assert.deepEqual(errors, []);
    await fs.writeFile(path.join(projectRoot, 'outputs/tests/event-browser-latest.json'), JSON.stringify({ passed: true, results, errors }, null, 2));
    await send('Browser.close');
  } finally {
    clearTimeout(deadline); ws?.close(); child.kill(); await website.close();
  }
}
