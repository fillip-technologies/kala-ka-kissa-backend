// Read-only startup check: no accounts, orders or application rows are created.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { once } from 'node:events';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { apiPaths, PUBLIC_ENDPOINTS } from '../shared/apiEndpoints.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const frontend = path.resolve(root, '../kala-ka-kissa-main');
const socket = net.createServer();
socket.listen(0, '127.0.0.1'); await once(socket, 'listening');
const port = socket.address().port; await new Promise(resolve => socket.close(resolve));
const base = 'http://127.0.0.1:' + port;
const child = spawn(process.execPath, ['server.js'], {
  cwd: root, env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
});
let logs = ''; child.stdout.on('data', value => { logs += value; }); child.stderr.on('data', value => { logs += value; });
let admin, website;
const originalProxy = process.env.API_PROXY_TARGET;
try {
  const deadline = Date.now() + 20000;
  while (!logs.includes('Backend ready')) {
    if (child.exitCode !== null || Date.now() > deadline) throw new Error('API startup failed: ' + logs);
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.equal((await fetch(base + apiPaths.public + PUBLIC_ENDPOINTS.AUTH_ME)).status, 401);
  const adminHtml = await fetch(base + '/admin/login'); assert.equal(adminHtml.status, 200);
  assert.match(await adminHtml.text(), /\/admin\/assets\//);
  assert.equal((await fetch(base + '/admin-assets/defaults/painting.jpg')).status, 200);
  console.log('PASS independent API, built admin SPA and public default assets');

  process.env.API_PROXY_TARGET = base;
  const { createServer } = await import('vite');
  admin = await createServer({ root, configFile: path.join(root, 'vite.config.js'), server: { port: 0, host: '127.0.0.1', strictPort: false } });
  await admin.listen();
  const adminBase = 'http://127.0.0.1:' + admin.httpServer.address().port;
  assert.equal((await fetch(adminBase + '/admin/login')).status, 200);
  assert.equal((await fetch(adminBase + '/admin/react/main.jsx')).status, 200);
  assert.equal((await fetch(adminBase + apiPaths.public + PUBLIC_ENDPOINTS.AUTH_ME)).status, 401);
  console.log('PASS admin Vite entry and authenticated API proxy');

  const frontendVite = await import(pathToFileURL(path.join(frontend, 'node_modules/vite/dist/node/index.js')));
  website = await frontendVite.createServer({ root: frontend, configFile: path.join(frontend, 'vite.config.js'), server: { port: 0, host: '127.0.0.1', strictPort: false } });
  await website.listen();
  const publicBase = 'http://127.0.0.1:' + website.httpServer.address().port;
  assert.equal((await fetch(publicBase + '/')).status, 200);
  const authModule = await fetch(publicBase + '/src/context/AuthProvider.jsx'); assert.equal(authModule.status, 200);
  assert.match(await authModule.text(), /PUBLIC_ENDPOINTS/);
  assert.equal((await fetch(publicBase + apiPaths.public + PUBLIC_ENDPOINTS.AUTH_ME)).status, 401);
  console.log('PASS separate frontend entry, live shared constants and API proxy');
} finally {
  if (website) await website.close(); if (admin) await admin.close();
  if (originalProxy === undefined) delete process.env.API_PROXY_TARGET; else process.env.API_PROXY_TARGET = originalProxy;
  if (child.exitCode === null) { child.kill(); await once(child, 'exit'); }
}
