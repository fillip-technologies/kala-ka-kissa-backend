import test, { mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';

const origin = 'https://backend.example.test/api/admin';
mock.module(new URL('../../../kala-ka-kissa/src/admin/shared/apiEndpoints.js', import.meta.url), {
  exports: {
    ADMIN_ENDPOINTS: { LOGIN: '/login', ME: '/me' },
    adminApiUrl: (path) => origin + path,
    resolveAssetUrls: (value) => value,
  },
});

const { api } = await import('../../../kala-ka-kissa/src/admin/api.js');
const nativeFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = nativeFetch;
  delete globalThis.window;
});

test('independent admin client sends cookies and JSON to shared host', async () => {
  const fetchMock = mock.fn(async () => Response.json({ ok: true }));
  globalThis.fetch = fetchMock;
  await api('/login', 'POST', { username: 'fixture' });
  const [url, options] = fetchMock.mock.calls[0].arguments;
  assert.equal(url, origin + '/login');
  assert.equal(options.credentials, 'include');
  assert.equal(JSON.parse(options.body).username, 'fixture');
});

test('admin multipart does not set Content-Type; invalid JSON/network errors propagate', async () => {
  const fetchMock = mock.fn(async () => Response.json({ ok: true }));
  globalThis.fetch = fetchMock;
  const form = new FormData();
  form.set('name', 'Fixture');
  await api('/media', 'POST', form);
  assert.equal(fetchMock.mock.calls[0].arguments[1].body, form);
  assert.equal(fetchMock.mock.calls[0].arguments[1].headers, undefined);
  fetchMock.mock.mockImplementationOnce(async () => new Response('bad gateway', { status: 502 }));
  await assert.rejects(api('/me'), /JSON/);
  fetchMock.mock.mockImplementationOnce(async () => {
    throw new Error('Offline');
  });
  await assert.rejects(api('/me'), /Offline/);
});

test('admin 401 respects current login/me endpoint constants', async () => {
  const redirect = mock.fn();
  globalThis.window = { location: { replace: redirect } };
  globalThis.fetch = async () => Response.json({ message: 'Authentication required' }, { status: 401 });
  await assert.rejects(api('/commerce/orders'), { status: 401 });
  await assert.rejects(api('/login'), { status: 401 });
  await assert.rejects(api('/me'), { status: 401 });
  assert.equal(redirect.mock.callCount(), 1);
});
