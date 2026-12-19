import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';
import {
  createJinkyGifStoryRunStatusExecutor,
  validateJinkyGifStoryRunStatusInputs,
} from '../server/services/jinky-gif-story-run-status-adapter.ts';

const node = (inputs: unknown) => ({
  id: 'gif-story-run-status',
  capabilityId: 'gif-story-read',
  operation: 'gif-story-run-status',
  purpose: 'Inspect local GIF Story generation progress.',
  dependsOn: [],
  inputAssets: [],
  outputFormats: ['status'],
  inputs,
}) as JinkyTaskPlanNode;

const fixture = (overrides: Record<string, unknown> = {}) => ({
  ok: true,
  active: true,
  cancelling: false,
  stage: 'animate',
  stageLabel: 'Generating frames',
  stages: { still: 'done', animate: 'active', encode: 'pending' },
  step: 12,
  steps: 30,
  startedAt: 1760000000000,
  finishedAt: null,
  queueRemaining: 1,
  prompt: 'private prompt',
  logs: [{ text: 'private log' }],
  workflow: { json: { privatePath: 'C:/private/workflow.json' } },
  comfyui_url: 'http://127.0.0.1:8188',
  ...overrides,
});

test('accepts only an empty GIF Story run-status input', () => {
  assert.deepEqual(validateJinkyGifStoryRunStatusInputs({}), {});
  assert.throws(() => validateJinkyGifStoryRunStatusInputs({ prompt: 'private' }), /does not accept inputs/);
});

test('requires loopback and returns only safe bounded run progress', async () => {
  assert.throws(() => createJinkyGifStoryRunStatusExecutor('https://127.0.0.1:3000'), /loopback/);
  assert.throws(() => createJinkyGifStoryRunStatusExecutor('http://example.com'), /loopback/);
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const executor = createJinkyGifStoryRunStatusExecutor('http://127.0.0.1:3000', async (input, init) => {
    calls.push({ url: String(input), init });
    return new Response(JSON.stringify(fixture()), { status: 200 });
  });
  const progress: string[] = [];
  const result = await executor(node({}), { dependencyResults: new Map(), onProgress: message => progress.push(message) }) as any;
  assert.equal(calls[0].url, 'http://127.0.0.1:3000/api/gif-story/live/run-status');
  assert.equal(calls[0].init?.method, 'GET');
  assert.equal(calls[0].init?.cache, 'no-store');
  assert.equal(calls[0].init?.signal instanceof AbortSignal, true);
  assert.deepEqual(Object.keys(result.status).sort(), [
    'active', 'cancelling', 'stage', 'stageLabel', 'stages', 'step', 'steps',
    'startedAt', 'finishedAt', 'queueRemaining', 'checkedAt',
  ].sort());
  assert.equal(result.status.active, true);
  assert.equal(result.status.stage, 'animate');
  assert.equal(result.status.step, 12);
  assert.equal(result.status.steps, 30);
  assert.equal(JSON.stringify(result).includes('private'), false);
  assert.equal(JSON.stringify(result).includes('127.0.0.1:8188'), false);
  assert.equal(progress.length, 2);
});

test('reports an idle run without treating it as an error', async () => {
  const executor = createJinkyGifStoryRunStatusExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify(fixture({
      active: false, cancelling: false, stage: '', stageLabel: '',
      stages: { still: 'done', animate: 'done', encode: 'done' },
      step: 0, steps: 0, startedAt: null, finishedAt: 1760000005000, queueRemaining: 0,
    })), { status: 200 }));
  const result = await executor(node({}), { dependencyResults: new Map(), onProgress: () => undefined }) as any;
  assert.equal(result.status.active, false);
  assert.equal(result.status.finishedAt, 1760000005000);
});

test('rejects malformed, oversized and failed run-status responses', async () => {
  const malformed = createJinkyGifStoryRunStatusExecutor('http://127.0.0.1:3000', async () => new Response('not-json'));
  await assert.rejects(malformed(node({}), { dependencyResults: new Map(), onProgress: () => undefined }), /invalid run-status response/);
  const invalid = createJinkyGifStoryRunStatusExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify(fixture({ stages: { still: 'unknown', animate: 'active', encode: 'pending' } }))));
  await assert.rejects(invalid(node({}), { dependencyResults: new Map(), onProgress: () => undefined }), /invalid metadata/);
  const large = createJinkyGifStoryRunStatusExecutor('http://127.0.0.1:3000', async () => new Response(' '.repeat(16 * 1024 + 1)));
  await assert.rejects(large(node({}), { dependencyResults: new Map(), onProgress: () => undefined }), /larger than the inspection limit/);
  const failed = createJinkyGifStoryRunStatusExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({ error: 'offline' }), { status: 503 }));
  await assert.rejects(failed(node({}), { dependencyResults: new Map(), onProgress: () => undefined }), /offline/);
});

test('rejects pre-dispatch cancellation', async () => {
  const executor = createJinkyGifStoryRunStatusExecutor('http://127.0.0.1:3000', async () => { throw new Error('must not dispatch'); });
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(executor(node({}), {
    dependencyResults: new Map(), onProgress: () => undefined, signal: controller.signal,
  }), /cancelled before dispatch/);
});
