// Test-only helpers. Production controllers/models are not changed for mocking.
import assert from 'node:assert/strict';
import { mock } from 'node:test';

// Any accidental real database access fails immediately in unit tests.
export const unitDb = new Proxy(
  {},
  {
    get(target, name) {
      if (Object.hasOwn(target, name)) return target[name];
      throw new Error('Unit test attempted real DB access: ' + String(name));
    },
  },
);
mock.module(new URL('../../config/db.js', import.meta.url), { exports: { db: unitDb } });
process.env.JWT_SECRET = 'unit-test-only-jwt-secret-32-characters-long';
process.env.COMMERCE_SECRET_KEY = 'unit-test-only-commerce-secret-32-characters';

export function mockModel(name, model, namedExports = {}) {
  mock.module(new URL('../../models/' + name + '.js', import.meta.url), {
    exports: { default: () => model, ...namedExports },
  });
}

// A small Express response double: no server, database, files or gateway calls.
export async function invoke(handler, input = {}) {
  const headers = input.headers || {};
  const req = {
    account: { id: 2, role: 'vendor' },
    params: {},
    query: {},
    body: {},
    method: 'POST',
    ip: '127.0.0.1',
    get: (name) => headers[name.toLowerCase()],
    ...input,
  };
  const result = { status: 200, body: null, error: null, cookies: [], cleared: [] };
  const res = {
    status(code) {
      result.status = code;
      return this;
    },
    json(body) {
      result.body = body;
      return this;
    },
    send(body) {
      result.body = body;
      return this;
    },
    cookie(...args) {
      result.cookies.push(args);
      return this;
    },
    clearCookie(...args) {
      result.cleared.push(args);
      return this;
    },
    type(value) {
      result.type = value;
      return this;
    },
    attachment(value) {
      result.attachment = value;
      return this;
    },
    download(value) {
      result.download = value;
      return this;
    },
    redirect(code, location) {
      result.status = code;
      result.location = location;
      return this;
    },
  };
  await handler(req, res, (error) => {
    result.error = error;
  });
  return result;
}
export function success(result, status = 200) {
  assert.equal(result.error, null, result.error?.message);
  assert.equal(result.status, status);
  return result.body;
}
export function failure(result, status) {
  assert.ok(result.error, 'Expected controller to forward an error');
  assert.equal(result.error.status, status);
  return result.error;
}
