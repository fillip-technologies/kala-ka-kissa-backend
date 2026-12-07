import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PUBLIC_ENDPOINTS, ADMIN_ENDPOINTS, CALLBACK_ENDPOINTS, ADMIN_RESOURCES, endpoint, resourceEndpoint, apiPaths, defaultApiBase } from '../../shared/apiEndpoints.js';
import '../helpers/controllerTest.js'; // Block any unexpected DB call while inspecting routers.

test('all 152 registered route methods resolve to the one endpoint contract', async () => {
  const inventory = JSON.parse(fs.readFileSync(new URL('../../shared/route-inventory.json', import.meta.url), 'utf8'));
  const dictionaries = { PUBLIC_ENDPOINTS, ADMIN_ENDPOINTS, CALLBACK_ENDPOINTS };
  for (const [file, rows] of Object.entries(Object.groupBy(inventory, row => row.file))) {
    const { default: router } = await import('../../routes/' + file);
    for (const row of rows) {
      assert.ok(router.stack.some(layer => layer.route?.path === dictionaries[row.namespace][row.key] && layer.route.methods[row.method.toLowerCase()]), file + ':' + row.key);
    }
  }
  assert.equal(inventory.length, 152);
});

test('changing one login constant updates the actual Express route registration', async () => {
  const original = PUBLIC_ENDPOINTS.AUTH_LOGIN;
  try {
    PUBLIC_ENDPOINTS.AUTH_LOGIN = '/auth/company-signin';
    const { default: router } = await import('../../routes/authRoutes.js?renamed-contract');
    assert.ok(router.stack.some(layer => layer.route?.path === PUBLIC_ENDPOINTS.AUTH_LOGIN && layer.route.methods.post));
    assert.ok(!router.stack.some(layer => layer.route?.path === original));
  } finally { PUBLIC_ENDPOINTS.AUTH_LOGIN = original; }
});

test('parameter encoding, missing params and unknown resources fail before any request', () => {
  assert.equal(endpoint(PUBLIC_ENDPOINTS.ORDERS_BY_ID, { id: 'x/y ?' }), '/orders/x%2Fy%20%3F');
  assert.throws(() => endpoint(undefined), /Unknown/);
  for (const id of [undefined, null, '']) assert.throws(() => endpoint(PUBLIC_ENDPOINTS.ORDERS_BY_ID, { id }), /Missing/);
  for (const group of ['catalog', 'content', 'site', 'inbox']) {
    for (const [resource, actions] of Object.entries(ADMIN_RESOURCES[group])) {
      for (const [action, template] of Object.entries(actions)) {
        assert.equal(resourceEndpoint(group, resource, action, { id: 7 }), endpoint(template, { id: 7 }));
      }
    }
  }
  assert.throws(() => resourceEndpoint('__proto__', 'bad'), /Unknown/);
  assert.throws(() => resourceEndpoint('catalog', '__proto__'), /Unknown/);
  assert.throws(() => resourceEndpoint('catalog', 'art_products', 'bad'), /Unknown/);
  assert.equal(apiPaths.admin, apiPaths.public + '/admin');
});


test('direct and same-origin browser addresses derive from the same host/prefix config', () => {
  assert.equal(defaultApiBase({ apiMode:'same-origin', apiPrefix:'/v2', backendOrigin:'https://api.example.test' }), '/v2');
  assert.equal(defaultApiBase({ apiMode:'direct', apiPrefix:'/v2', backendOrigin:'https://api.example.test/' }), 'https://api.example.test/v2');
  assert.throws(() => defaultApiBase({ apiMode:'invalid' }), /Choose/);
});
