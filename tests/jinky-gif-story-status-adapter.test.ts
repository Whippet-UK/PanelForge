import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';
import {
  createJinkyGifStoryStatusExecutor,
  validateJinkyGifStoryStatusInputs,
} from '../server/services/jinky-gif-story-status-adapter.ts';

const node = (inputs: unknown) => ({
  id: 'gif-story-status',
  capabilityId: 'gif-story-read',
  operation: 'gif-story-status',
  purpose: 'Inspect local GIF Story service health.',
  dependsOn: [],
  inputAssets: [],
  outputFormats: ['status'],
  inputs,
}) as JinkyTaskPlanNode;

test('accepts only an empty GIF Story status input', () => {
  assert.deepEqual(validateJinkyGifStoryStatusInputs({}), {});
  assert.throws(() => validateJinkyGifStoryStatusInputs({ path: 'C:/private' }), /does not accept inputs/);
});

test('requires loopback and returns only safe GIF Story health flags', async () => {
  assert.throws(() => createJinkyGifStoryStatusExecutor('https://127.0.0.1:3000'), /loopback/);
  assert.throws(() => createJinkyGifStoryStatusExecutor('http://example.com'), /loopback/);
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const executor = createJinkyGifStoryStatusExecutor('http://127.0.0.1:3000', async (input, init) => {
    calls.push({ url: String(input), init });
    return new Response(JSON.stringify({
      ok: true,
      comfyui_online: true,
      comfyui_ws: true,
      bridge_ok: true,
      comfyui_url: 'http://127.0.0.1:8188',
      comfyui_dir: 'C:/private/ComfyUI',
      python_bin: 'C:/private/python.exe',
      comfyui_managed_pid: 4321,
      bridge_error: 'private diagnostic',
      ai: { modelPath: 'C:/private/model.safetensors' },
    }), { status: 200 });
  });
  const progress: string[] = [];
  const result = await executor(node({}), {
    dependencyResults: new Map(),
    onProgress: message => progress.push(message),
  }) as any;
  assert.equal(calls[0].url, 'http://127.0.0.1:3000/api/gif-story/services/status');
  assert.equal(calls[0].init?.method, 'GET');
  assert.equal(calls[0].init?.cache, 'no-store');
  assert.equal(calls[0].init?.signal instanceof AbortSignal, true);
  assert.deepEqual(Object.keys(result.status).sort(), ['bridgeHealthy', 'checkedAt', 'comfyUiOnline', 'connected', 'websocketConnected'].sort());
  assert.equal(result.status.connected, true);
  assert.equal(result.status.comfyUiOnline, true);
  assert.equal(result.status.websocketConnected, true);
  assert.equal(result.status.bridgeHealthy, true);
  assert.equal(Number.isFinite(Date.parse(result.status.checkedAt)), true);
  assert.equal(JSON.stringify(result).includes('C:/private'), false);
  assert.equal(progress.length, 2);
});

test('reports unavailable local services without exposing diagnostics', async () => {
  const executor = createJinkyGifStoryStatusExecutor('http://127.0.0.1:3000', async () => new Response(JSON.stringify({
    ok: true,
    comfyui_online: false,
    comfyui_ws: false,
    bridge_ok: false,
    bridge_error: 'C:/private/runtime traceback',
  }), { status: 200 }));
  const result = await executor(node({}), { dependencyResults: new Map(), onProgress: () => undefined }) as any;
  assert.equal(result.status.comfyUiOnline, false);
  assert.equal(result.status.bridgeHealthy, false);
  assert.equal(JSON.stringify(result).includes('private'), false);
});

test('rejects malformed, oversized and failed status responses', async () => {
  const malformed = createJinkyGifStoryStatusExecutor('http://127.0.0.1:3000', async () => new Response('not-json', { status: 200 }));
  await assert.rejects(malformed(node({}), { dependencyResults: new Map(), onProgress: () => undefined }), /invalid status response/);
  const invalid = createJinkyGifStoryStatusExecutor('http://127.0.0.1:3000', async () => new Response(JSON.stringify({
    ok: true, comfyui_online: 'yes', comfyui_ws: false, bridge_ok: false,
  }), { status: 200 }));
  await assert.rejects(invalid(node({}), { dependencyResults: new Map(), onProgress: () => undefined }), /invalid metadata/);
  const large = createJinkyGifStoryStatusExecutor('http://127.0.0.1:3000', async () => new Response(' '.repeat(64 * 1024 + 1), { status: 200 }));
  await assert.rejects(large(node({}), { dependencyResults: new Map(), onProgress: () => undefined }), /larger than the inspection limit/);
  const failed = createJinkyGifStoryStatusExecutor('http://127.0.0.1:3000', async () => new Response(JSON.stringify({ error: 'offline' }), { status: 503 }));
  await assert.rejects(failed(node({}), { dependencyResults: new Map(), onProgress: () => undefined }), /offline/);
});

test('rejects pre-dispatch cancellation', async () => {
  const executor = createJinkyGifStoryStatusExecutor('http://127.0.0.1:3000', async () => { throw new Error('must not dispatch'); });
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(executor(node({}), {
    dependencyResults: new Map(), onProgress: () => undefined, signal: controller.signal,
  }), /cancelled before dispatch/);
});
