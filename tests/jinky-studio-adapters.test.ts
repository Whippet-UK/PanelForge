import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectComfyUi, resolveComfyUiBaseUrl, StudioAdapterError } from '../server/services/jinky-studio-adapters.ts';

const response = (payload: unknown, status = 200) => new Response(JSON.stringify(payload), { status });

test('normalizes the configured ComfyUI origin and rejects unsafe URL forms', () => {
  assert.equal(resolveComfyUiBaseUrl('http://127.0.0.1:8188/'), 'http://127.0.0.1:8188');
  assert.throws(() => resolveComfyUiBaseUrl('file:///tmp/comfy'), StudioAdapterError);
  assert.throws(() => resolveComfyUiBaseUrl('http://user:pass@localhost:8188'), StudioAdapterError);
  assert.throws(() => resolveComfyUiBaseUrl('http://localhost:8188/private/path'), StudioAdapterError);
});

test('inspects status and checkpoint models without performing writes', async () => {
  const urls: string[] = [];
  const progress: string[] = [];
  const result = await inspectComfyUi({
    baseUrl: 'http://127.0.0.1:8188',
    fetchImpl: async (url) => {
      urls.push(String(url));
      return urls.length === 1
        ? response({ devices: [{ name: 'Test GPU', vram_total: 8 * 1024 ** 3, vram_free: 3 * 1024 ** 3 }] })
        : response({ CheckpointLoaderSimple: { input: { required: { ckpt_name: [['zeta.safetensors', 'alpha.safetensors']] } } } });
    },
    onProgress: event => progress.push(event.stage),
  });
  assert.equal(result.available, true);
  assert.deepEqual(result.checkpoints, ['alpha.safetensors', 'zeta.safetensors']);
  assert.equal(result.gpu?.vramTotalMb, 8192);
  assert.deepEqual(progress, ['connecting', 'reading-models', 'complete']);
  assert.deepEqual(urls, [
    'http://127.0.0.1:8188/system_stats',
    'http://127.0.0.1:8188/object_info/CheckpointLoaderSimple',
  ]);
});

test('surfaces upstream HTTP failures with a stable error code', async () => {
  await assert.rejects(
    inspectComfyUi({ fetchImpl: async () => response({}, 503) }),
    (error: unknown) => error instanceof StudioAdapterError && error.code === 'upstream-error' && error.status === 503,
  );
});

test('rejects malformed checkpoint catalogues', async () => {
  let calls = 0;
  await assert.rejects(
    inspectComfyUi({ fetchImpl: async () => ++calls === 1 ? response({ devices: [] }) : response({ CheckpointLoaderSimple: { input: { required: { ckpt_name: ['not-an-array'] } } } }) }),
    (error: unknown) => error instanceof StudioAdapterError && error.code === 'invalid-response',
  );
});

test('honours cancellation before making a service request', async () => {
  const controller = new AbortController();
  controller.abort();
  let calls = 0;
  await assert.rejects(
    inspectComfyUi({ signal: controller.signal, fetchImpl: async () => { calls += 1; return response({}); } }),
    (error: unknown) => error instanceof StudioAdapterError && error.code === 'cancelled',
  );
  assert.equal(calls, 0);
});

test('maps an expired request deadline to a timeout error', async () => {
  await assert.rejects(
    inspectComfyUi({
      timeoutMs: 250,
      fetchImpl: async (_url, init) => {
        const signal = init?.signal;
        if (!signal) throw new Error('Expected an abort signal.');
        return await new Promise<Response>((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason), { once: true });
        });
      },
    }),
    (error: unknown) => error instanceof StudioAdapterError && error.code === 'timeout',
  );
});

test('cancels an in-flight upstream request when the caller aborts', async () => {
  const controller = new AbortController();
  let markStarted!: () => void;
  const started = new Promise<void>(resolve => { markStarted = resolve; });
  const pending = inspectComfyUi({
    signal: controller.signal,
    fetchImpl: async (_url, init) => {
      const signal = init?.signal;
      if (!signal) throw new Error('Expected an abort signal.');
      markStarted();
      return await new Promise<Response>((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      });
    },
  });
  await started;
  controller.abort();
  await assert.rejects(
    pending,
    (error: unknown) => error instanceof StudioAdapterError && error.code === 'cancelled',
  );
});
