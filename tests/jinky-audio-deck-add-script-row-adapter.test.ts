import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';
import {
  createJinkyAudioDeckAddScriptRowExecutor,
  validateAudioDeckAddScriptRowInputs,
} from '../server/services/jinky-audio-deck-add-script-row-adapter.ts';

const projectId = '11111111-1111-4111-8111-111111111111';
const sceneId = '22222222-2222-4222-8222-222222222222';
const speakerId = '33333333-3333-4333-8333-333333333333';
const rowId = '44444444-4444-4444-8444-444444444444';
const inputs = { projectId, sceneId, text: 'Opening narration.', speakerId };
const node = (value: unknown) => ({
  id: 'add-script-row', capabilityId: 'audio-deck', operation: 'add-script-row',
  purpose: 'Add one draft script row to the selected AudioDeck scene.', dependsOn: [], inputAssets: [],
  outputFormats: ['script-row'], inputs: value,
}) as JinkyTaskPlanNode;

test('validates exact project/scene IDs, bounded script text and optional speaker only', () => {
  assert.deepEqual(validateAudioDeckAddScriptRowInputs(inputs), inputs);
  assert.deepEqual(validateAudioDeckAddScriptRowInputs({ projectId, sceneId, text: '  Keep exact line breaks.\\nNext line.  ' }),
    { projectId, sceneId, text: '  Keep exact line breaks.\\nNext line.  ' });
  assert.throws(() => validateAudioDeckAddScriptRowInputs({ ...inputs, extra: true }), /unsupported fields/);
  assert.throws(() => validateAudioDeckAddScriptRowInputs({ ...inputs, projectId: '../project' }), /project ID/);
  assert.throws(() => validateAudioDeckAddScriptRowInputs({ ...inputs, sceneId: 'missing' }), /scene ID/);
  assert.throws(() => validateAudioDeckAddScriptRowInputs({ ...inputs, text: '  ' }), /Script text/);
  assert.throws(() => validateAudioDeckAddScriptRowInputs({ ...inputs, text: 'x'.repeat(100001) }), /100,000/);
  assert.throws(() => validateAudioDeckAddScriptRowInputs({ ...inputs, speakerId: '../speaker' }), /speaker ID/);
});

test('requires a loopback HTTP origin', () => {
  assert.throws(() => createJinkyAudioDeckAddScriptRowExecutor('https://127.0.0.1:3000'), /loopback/);
  assert.throws(() => createJinkyAudioDeckAddScriptRowExecutor('http://example.com'), /loopback/);
});

test('posts one approved draft row and accepts metadata only in the response', async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const progress: string[] = [];
  const executor = createJinkyAudioDeckAddScriptRowExecutor('http://127.0.0.1:3000', async (input, init) => {
    calls.push({ url: String(input), init });
    return new Response(JSON.stringify({
      scriptRow: { id: rowId, sceneId, order: 0, status: 'draft' },
      projectUpdatedAt: '2026-12-19T00:00:00.000Z',
    }), { status: 201 });
  });
  const result = await executor(node(inputs), { dependencyResults: new Map(), onProgress: message => progress.push(message) }) as any;
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `http://127.0.0.1:3000/api/unified-audio-deck/projects/${projectId}/script-rows`);
  assert.equal(calls[0].init?.method, 'POST');
  assert.deepEqual(JSON.parse(String(calls[0].init?.body)), { sceneId, text: inputs.text, speakerId });
  assert.ok(calls[0].init?.signal instanceof AbortSignal);
  assert.deepEqual(result.scriptRow, { id: rowId, sceneId, order: 0, status: 'draft' });
  assert.equal(progress.length, 2);
});

test('rejects unsafe, mismatched, extra and oversized response data', async () => {
  const bad = createJinkyAudioDeckAddScriptRowExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({ scriptRow: { id: rowId, sceneId, order: 0, status: 'ready', text: inputs.text }, projectUpdatedAt: '2026-12-19T00:00:00.000Z' }), { status: 201 }));
  await assert.rejects(bad(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }), /unsupported script-row metadata|did not match/);
  const oversized = createJinkyAudioDeckAddScriptRowExecutor('http://127.0.0.1:3000', async () =>
    new Response('x'.repeat(16 * 1024 + 1), { status: 201 }));
  await assert.rejects(oversized(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }), /larger than/);
  const cancelled = createJinkyAudioDeckAddScriptRowExecutor('http://127.0.0.1:3000', async () => { throw new Error('must not dispatch'); });
  const controller = new AbortController(); controller.abort();
  await assert.rejects(cancelled(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined, signal: controller.signal }), /cancelled before dispatch/);
});
