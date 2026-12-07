// Test-only link emulator. No OS/browser/network settings are changed.
// Latency is added to each direction; throughput is limited while transferring bytes.
export const networkProfiles = {
  fast: { latencyMs: 5, uploadBytesPerSecond: 2500000, downloadBytesPerSecond: 6250000 },
  medium: { latencyMs: 50, uploadBytesPerSecond: 125000, downloadBytesPerSecond: 500000 },
  slow: { latencyMs: 150, uploadBytesPerSecond: 16000, downloadBytesPerSecond: 64000 },
};
const pause = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

export function networkTransport(fetchImpl, profile, { sleep = pause, now = Date.now } = {}) {
  const metrics = {
    requests: 0,
    uploadedBytes: 0,
    downloadedBytes: 0,
    simulatedWaitMs: 0,
    droppedResponses: 0,
    failures: 0,
    elapsedMs: 0,
  };
  let dropRule = null;
  async function wait(ms, signal) {
    signal?.throwIfAborted();
    metrics.simulatedWaitMs += ms;
    await sleep(ms);
    signal?.throwIfAborted();
  }
  return {
    metrics,
    dropNextResponse(path, method = 'POST') {
      dropRule = { path, method };
    },
    async fetch(url, options = {}) {
      const start = now();
      metrics.requests++;
      try {
        const request = new Request(url, options);
        const bytes = new Uint8Array(await request.arrayBuffer());
        metrics.uploadedBytes += bytes.byteLength;
        await wait(profile.latencyMs, options.signal);
        let offset = 0;
        const body = bytes.length
          ? new ReadableStream({
              async pull(controller) {
                try {
                  const part = bytes.slice(offset, offset + 4096);
                  await wait(
                    (part.length / profile.uploadBytesPerSecond) * 1000,
                    options.signal,
                  );
                  controller.enqueue(part);
                  offset += part.length;
                  if (offset >= bytes.length) controller.close();
                } catch (error) {
                  controller.error(error);
                }
              },
            })
          : undefined;
        const response = await fetchImpl(url, {
          ...options,
          headers: request.headers,
          ...(body ? { body, duplex: 'half' } : { body: undefined }),
        });
        const reader = response.body?.getReader();
        const parts = [];
        await wait(profile.latencyMs, options.signal);
        if (reader)
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            await wait((value.length / profile.downloadBytesPerSecond) * 1000, options.signal);
            metrics.downloadedBytes += value.length;
            parts.push(value);
          }
        if (
          dropRule &&
          new URL(url).pathname.endsWith(dropRule.path) &&
          (options.method || 'GET') === dropRule.method
        ) {
          dropRule = null;
          metrics.droppedResponses++;
          throw new TypeError('Simulated connection lost AFTER server committed response');
        }
        return new Response(new Blob(parts), {
          status: response.status,
          statusText: response.statusText,
          headers: response.headers,
        });
      } catch (error) {
        metrics.failures++;
        throw error;
      } finally {
        metrics.elapsedMs += now() - start;
      }
    },
  };
}
