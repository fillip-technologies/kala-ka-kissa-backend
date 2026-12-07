import test from 'node:test';
import assert from 'node:assert/strict';
import { networkProfiles, networkTransport } from '../helpers/networkProfiles.js';

for (const [name, profile] of Object.entries(networkProfiles)) {
  test(
    'network ' + name + ': bidirectional bytes and declared latency/throughput are accounted',
    async () => {
      let elapsed = 0,
        uploaded = '';
      const transport = networkTransport(
        async (url, options) => {
          uploaded = await new Response(options.body).text();
          return new Response('reply', { headers: { 'set-cookie': 'fixture-cookie' } });
        },
        profile,
        {
          sleep: async (ms) => {
            elapsed += ms;
          },
          now: () => elapsed,
        },
      );
      const response = await transport.fetch('http://localhost/test', {
        method: 'POST',
        body: 'request',
      });
      assert.equal(uploaded, 'request');
      assert.equal(await response.text(), 'reply');
      assert.equal(response.headers.get('set-cookie'), 'fixture-cookie');
      assert.equal(transport.metrics.uploadedBytes, 7);
      assert.equal(transport.metrics.downloadedBytes, 5);
      assert.equal(
        elapsed,
        2 * profile.latencyMs +
          7000 / profile.uploadBytesPerSecond +
          5000 / profile.downloadBytesPerSecond,
      );
    },
  );
}
test('network: response loss happens after provider/server operation and only once', async () => {
  let commits = 0;
  const transport = networkTransport(
    async () => {
      commits++;
      return Response.json({ saved: true });
    },
    networkProfiles.slow,
    { sleep: async () => {} },
  );
  transport.dropNextResponse('/orders');
  await assert.rejects(
    transport.fetch('http://localhost/orders', { method: 'POST' }),
    /AFTER server committed/,
  );
  assert.equal(commits, 1);
  assert.equal(transport.metrics.droppedResponses, 1);
  assert.equal(
    (await transport.fetch('http://localhost/orders', { method: 'POST' })).status,
    200,
  );
});
test('network: abort before send creates no server write', async () => {
  let writes = 0;
  const abort = new AbortController();
  abort.abort();
  const transport = networkTransport(async () => {
    writes++;
  }, networkProfiles.slow);
  await assert.rejects(
    transport.fetch('http://localhost/orders', { method: 'POST', signal: abort.signal }),
    { name: 'AbortError' },
  );
  assert.equal(writes, 0);
});
test('network: abort during latency prevents send, transport failure is reported', async () => {
  let writes = 0;
  const abort = new AbortController();
  const transport = networkTransport(
    async () => {
      writes++;
    },
    networkProfiles.slow,
    { sleep: async () => abort.abort() },
  );
  await assert.rejects(transport.fetch('http://localhost/test', { signal: abort.signal }), {
    name: 'AbortError',
  });
  assert.equal(writes, 0);
  const offline = networkTransport(
    async () => {
      throw new TypeError('Offline');
    },
    networkProfiles.fast,
    { sleep: async () => {} },
  );
  await assert.rejects(offline.fetch('http://localhost/test'), /Offline/);
  assert.equal(offline.metrics.failures, 1);
});
