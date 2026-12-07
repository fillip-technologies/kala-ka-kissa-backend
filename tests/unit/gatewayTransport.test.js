import test from 'node:test';
import assert from 'node:assert/strict';
import { gatewayRequest, required, basic } from '../../payments/http.js';
test('gateway HTTP: 500/non-JSON/oversized response and timeout never become success', async () => {
  const original = globalThis.fetch;
  try {
    for (const [response, pattern] of [
      [new Response('{}', { status: 500 }), /500/],
      [new Response('<html>error</html>'), /valid response/],
      [new Response('x'.repeat(1500001)), /large/],
    ]) {
      globalThis.fetch = async () => response;
      await assert.rejects(gatewayRequest('https://provider.test'), pattern);
    }
    globalThis.fetch = async (url, options) => {
      assert.ok(options.signal instanceof AbortSignal);
      assert.equal(options.redirect, 'error');
      throw new DOMException('Timed out', 'TimeoutError');
    };
    await assert.rejects(gatewayRequest('https://provider.test'), { name: 'TimeoutError' });
    globalThis.fetch = async () => new Response('plain text');
    assert.equal(await gatewayRequest('https://provider.test', {}, 'text'), 'plain text');
  } finally {
    globalThis.fetch = original;
  }
  assert.throws(() => required({ key: ' ' }, ['key']), { status: 422 });
  assert.equal(basic('id', 'secret'), 'Basic ' + Buffer.from('id:secret').toString('base64'));
});
