import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

// An isolated headless browser for UI regression tests; never uses the user's profile.
export async function pageBrowser() {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'kkk-ui-test-'));
  const child = spawn(process.env.TEST_CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', [
    '--headless=new', '--disable-gpu', '--no-first-run', '--remote-debugging-port=0',
    '--user-data-dir=' + directory, 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  const pending = new Map(), errors = [];
  let ws, session, serial = 0;
  const address = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Chrome startup timed out')), 15000);
    let log = '';
    child.stderr.on('data', chunk => {
      log += chunk;
      const found = log.match(/DevTools listening on (ws:\/\/\S+)/);
      if (found) { clearTimeout(timer); resolve(found[1]); }
    });
    child.on('error', error => { clearTimeout(timer); reject(error); });
  }).catch(error => { child.kill(); throw error; });
  ws = new WebSocket(address);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  ws.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { resolve, reject, timer } = pending.get(message.id);
      pending.delete(message.id); clearTimeout(timer);
      if (message.error) reject(new Error(message.error.message)); else resolve(message.result);
    } else if (message.method === 'Runtime.exceptionThrown') {
      errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
    }
  };
  const send = (method, params = {}, sid = session) => new Promise((resolve, reject) => {
    const id = ++serial;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(method + ' timed out')); }, 15000);
    pending.set(id, { resolve, reject, timer });
    ws.send(JSON.stringify({ id, method, params, ...(sid ? { sessionId: sid } : {}) }));
  });
  const target = await send('Target.createTarget', { url: 'about:blank' });
  session = (await send('Target.attachToTarget', { targetId: target.targetId, flatten: true })).sessionId;
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  const evaluate = async expression => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  };
  const waitFor = async (expression, label = expression) => {
    const end = Date.now() + 15000;
    while (Date.now() < end) {
      if (await evaluate(expression)) return;
      await new Promise(resolve => setTimeout(resolve, 150));
    }
    throw new Error('Page wait timed out: ' + label);
  };
  return {
    errors, send, evaluate, waitFor,
    async visit(url, ready) {
      await send('Page.navigate', { url });
      await waitFor('document.readyState === "complete" && document.getElementById("root")?.children.length > 0', url);
      if (ready) await waitFor(ready, url);
    },
    async cookie(origin, name, value) {
      await send('Network.setCookie', { url: origin, name, value, httpOnly: true, sameSite: 'Lax' });
    },
    async click(text) {
      const found = await evaluate(`(() => { const button = [...document.querySelectorAll('button')].find(e => e.textContent.trim().startsWith(${JSON.stringify(text)})); if (!button) return false; button.click(); return true; })()`);
      if (!found) throw new Error('Button not found: ' + text);
    },
    async close() {
      await send('Browser.close').catch(() => {});
      ws.close(); child.kill();
      for (const item of pending.values()) clearTimeout(item.timer);
      // Chrome can retain file locks briefly after exit on Windows.
      if (path.dirname(path.resolve(directory)) !== path.resolve(os.tmpdir()) || !path.basename(directory).startsWith('kkk-ui-test-')) {
        throw new Error('Refusing to remove an unexpected browser profile path');
      }
      await fs.rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    },
  };
}
