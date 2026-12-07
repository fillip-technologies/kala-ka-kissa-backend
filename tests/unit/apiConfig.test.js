import test from 'node:test';
import assert from 'node:assert/strict';
import { apiPaths, apiConfig, createApiConfig, publicApiUrl, adminApiUrl } from '../../config/apiConfig.js';

for (const [input, expected] of [
  [undefined, '/api'], ['', '/api'], ['/api/', '/api'],
  ['/service/api///', '/service/api'],
  [' https://backend.example.test/api/ ', 'https://backend.example.test/api'],
  ['http://localhost:4000/api', 'http://localhost:4000/api'],
]) {
  test('central API base derives both clients: ' + String(input), () => {
    assert.deepEqual(createApiConfig(input), { publicBaseUrl: expected, adminBaseUrl: expected + '/admin' });
  });
}
for (const value of ['//attacker.test/api', 'javascript:alert(1)', 'ftp://host/api', 'https://user:password@host/api', '/api?key=1', '/api#fragment', '/api\\path', '   ', 'not-a-url']) {
  test('central API base rejects invalid address: ' + value, () => assert.throws(() => createApiConfig(value)));
}
test('server, payment callback, browser clients and query strings share the API prefix', () => {
  assert.equal(apiPaths.admin, apiPaths.public + '/admin');
  assert.equal(apiPaths.paymentCallback, apiPaths.public + '/payments/callback');
  assert.equal(publicApiUrl('/orders'), apiConfig.publicBaseUrl + '/orders');
  assert.equal(adminApiUrl('/commerce/reports?period=month&format=csv'), apiConfig.adminBaseUrl + '/commerce/reports?period=month&format=csv');
  assert.equal(adminApiUrl('/site/applications/7/sample'), apiConfig.adminBaseUrl + '/site/applications/7/sample');
});
