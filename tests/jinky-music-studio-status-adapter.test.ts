import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';
import { createJinkyMusicStudioStatusExecutor, validateJinkyMusicStudioStatusInputs } from '../server/services/jinky-music-studio-status-adapter.ts';
const node = (inputs: unknown) => ({ id: 'music-status', capabilityId: 'music-studio-read', operation: 'inspect-status', purpose: 'Inspect local Music Studio status.', dependsOn: [], inputAssets: [], outputFormats: ['status', 'model-inventory'], inputs }) as JinkyTaskPlanNode;
const payload = {
  connected: true, apiUrl: 'http://127.0.0.1:8001', checkedAt: '2026-12-19T00:00:00.000Z',
  health: { status: 'ok', version: '1.2', modelsInitialized: true, llmInitialized: false, loadedModel: 'ace-step', loadedLmModel: null },
  inventory: { defaultModel: 'ace-step-v1', models: [{ name: 'ace-step-v1', isDefault: true, isLoaded: true, supportedTaskTypes: ['text2music'] }], lmModels: [], loadedLmModel: null, llmInitialized: false },
  inventoryError: null, localPath: 'C:/private/models', workerPath: 'C:/private/worker.py',
};
test('accepts only an empty read-only status input', () => {
  assert.deepEqual(validateJinkyMusicStudioStatusInputs({}), {});
  assert.throws(() => validateJinkyMusicStudioStatusInputs({ prompt: 'generate music' }), /does not accept inputs/);
});
test('requires loopback and returns safe health/model inventory only', async () => {
  assert.throws(() => createJinkyMusicStudioStatusExecutor('https://127.0.0.1:3000'), /loopback/);
  assert.throws(() => createJinkyMusicStudioStatusExecutor('http://example.com'), /loopback/);
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const executor = createJinkyMusicStudioStatusExecutor('http://127.0.0.1:3000', async (input, init) => {
    calls.push({ url: String(input), init });
    return new Response(JSON.stringify(payload), { status: 200 });
  });
  const progress: string[] = [];
  const controller = new AbortController();
  const result = await executor(node({}), { dependencyResults: new Map(), onProgress: message => progress.push(message), signal: controller.signal }) as any;
  assert.equal(calls[0].url, 'http://127.0.0.1:3000/api/music-studio/status');
  assert.equal(calls[0].init?.method, 'GET');
  assert.equal(calls[0].init?.cache, 'no-store');
  assert.deepEqual(result.status.inventory.models[0], { name: 'ace-step-v1', isDefault: true, isLoaded: true, supportedTaskTypes: ['text2music'] });
  assert.equal(JSON.stringify(result).includes('apiUrl'), false);
  assert.equal(JSON.stringify(result).includes('C:/private'), false);
  assert.equal(JSON.stringify(result).includes('workerPath'), false);
  assert.equal(progress.length, 2);
});
test('reports unavailable services without failing and rejects malformed inventories', async () => {
  const offline = createJinkyMusicStudioStatusExecutor('http://127.0.0.1:3000', async () => new Response(JSON.stringify({ connected: false, checkedAt: '2026-12-19T00:00:00.000Z', error: 'ACE-Step offline' }), { status: 503 }));
  const offlineResult = await offline(node({}), { dependencyResults: new Map(), onProgress: () => undefined }) as any;
  assert.equal(offlineResult.status.connected, false);
  const malformed = createJinkyMusicStudioStatusExecutor('http://127.0.0.1:3000', async () => new Response(JSON.stringify({ ...payload, inventory: { models: [{ name: 'bad', isDefault: 'yes', isLoaded: true, supportedTaskTypes: [] }] } }), { status: 200 }));
  await assert.rejects(malformed(node({}), { dependencyResults: new Map(), onProgress: () => undefined }), /malformed model inventory/);
});
test('rejects oversized responses and pre-dispatch cancellation', async () => {
  const large = createJinkyMusicStudioStatusExecutor('http://127.0.0.1:3000', async () => new Response(' '.repeat(64 * 1024 + 1), { status: 200 }));
  await assert.rejects(large(node({}), { dependencyResults: new Map(), onProgress: () => undefined }), /larger than the inspection limit/);
  const cancelled = createJinkyMusicStudioStatusExecutor('http://127.0.0.1:3000', async () => { throw new Error('must not dispatch'); });
  const controller = new AbortController(); controller.abort();
  await assert.rejects(cancelled(node({}), { dependencyResults: new Map(), onProgress: () => undefined, signal: controller.signal }), /cancelled before dispatch/);
});
