import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';
import {
  createJinkyRenderStudioStatusExecutor,
  validateJinkyRenderStudioStatusInputs,
} from '../server/services/jinky-render-studio-status-adapter.ts';

const node = (inputs: unknown) => ({
  id: 'render-status',
  capabilityId: 'render-studio-read',
  operation: 'inspect-status',
  purpose: 'Inspect local Jinkymark Render Studio status.',
  dependsOn: [],
  inputAssets: [],
  outputFormats: ['status', 'model-inventory'],
  inputs,
}) as JinkyTaskPlanNode;

const validPayload = {
  connected: true,
  checkedAt: '2026-12-19T00:00:00.000Z',
  activeModel: 'RealVisXL_V4.0_Lightning.safetensors',
  models: ['RealVisXL_V4.0_Lightning.safetensors', 'RealVisXL_V4.0_Lightning.safetensors'],
  samplers: ['DPM++ SDE Karras', 'Euler a'],
  loras: ['detail_tweaker'],
  baseUrl: 'http://127.0.0.1:7860',
  localPath: 'C:/private/forge-webui/models',
};

test('accepts only an empty read-only Render Studio status input', () => {
  assert.deepEqual(validateJinkyRenderStudioStatusInputs({}), {});
  assert.throws(() => validateJinkyRenderStudioStatusInputs({ prompt: 'draw a logo' }), /does not accept inputs/);
});

test('requires loopback origin and returns safe health/model inventory only', async () => {
  assert.throws(() => createJinkyRenderStudioStatusExecutor('https://127.0.0.1:3000'), /loopback/);
  assert.throws(() => createJinkyRenderStudioStatusExecutor('http://example.com'), /loopback/);
  assert.throws(() => createJinkyRenderStudioStatusExecutor('http://user:pass@127.0.0.1:3000'), /loopback/);

  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const executor = createJinkyRenderStudioStatusExecutor('http://127.0.0.1:3000', async (input, init) => {
    calls.push({ url: String(input), init });
    return new Response(JSON.stringify(validPayload), { status: 200 });
  });

  const progress: string[] = [];
  const controller = new AbortController();
  const result = await executor(node({}), {
    dependencyResults: new Map(),
    onProgress: (message) => progress.push(message),
    signal: controller.signal,
  }) as any;

  assert.equal(calls[0].url, 'http://127.0.0.1:3000/api/local-sd/status');
  assert.equal(calls[0].init?.method, 'GET');
  assert.equal(calls[0].init?.cache, 'no-store');
  assert.equal(result.status.connected, true);
  assert.equal(result.status.activeModel, 'RealVisXL_V4.0_Lightning.safetensors');
  assert.deepEqual(result.status.models, ['RealVisXL_V4.0_Lightning.safetensors']);
  assert.deepEqual(result.status.samplers, ['DPM++ SDE Karras', 'Euler a']);
  assert.deepEqual(result.status.loras, ['detail_tweaker']);
  assert.equal(JSON.stringify(result).includes('baseUrl'), false);
  assert.equal(JSON.stringify(result).includes('C:/private'), false);
  assert.equal(JSON.stringify(result).includes('7860'), false);
  assert.match(result.message, /licence/i);
  assert.equal(progress.length, 2);
});

test('reports offline Forge gracefully and rejects malformed payloads', async () => {
  const offline = createJinkyRenderStudioStatusExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({
      connected: false,
      checkedAt: '2026-12-19T00:00:00.000Z',
      error: 'Local SD WebUI Forge service is unavailable.',
    }), { status: 503 }));
  const offlineResult = await offline(node({}), {
    dependencyResults: new Map(),
    onProgress: () => undefined,
  }) as any;
  assert.equal(offlineResult.status.connected, false);
  assert.equal(offlineResult.status.error, 'Local SD WebUI Forge service is unavailable.');

  const malformed = createJinkyRenderStudioStatusExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({ ...validPayload, models: [123] }), { status: 200 }));
  await assert.rejects(
    malformed(node({}), { dependencyResults: new Map(), onProgress: () => undefined }),
    /malformed models metadata/,
  );

  const inconsistent = createJinkyRenderStudioStatusExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify(validPayload), { status: 503 }));
  await assert.rejects(
    inconsistent(node({}), { dependencyResults: new Map(), onProgress: () => undefined }),
    /inconsistent connected status/,
  );
});

test('rejects oversized responses and pre-dispatch cancellation', async () => {
  const oversized = createJinkyRenderStudioStatusExecutor('http://127.0.0.1:3000', async () =>
    new Response(' '.repeat(64 * 1024 + 1), { status: 200 }));
  await assert.rejects(
    oversized(node({}), { dependencyResults: new Map(), onProgress: () => undefined }),
    /larger than the inspection limit/,
  );

  const cancelled = createJinkyRenderStudioStatusExecutor('http://127.0.0.1:3000', async () => {
    throw new Error('must not dispatch');
  });
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    cancelled(node({}), { dependencyResults: new Map(), onProgress: () => undefined, signal: controller.signal }),
    /cancelled before dispatch/,
  );
});
