import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';
import { createJinkyAudioDeckMarkScriptRowReadyExecutor, validateAudioDeckMarkScriptRowReadyInputs } from '../server/services/jinky-audio-deck-mark-script-row-ready-adapter.ts';
const projectId = '11111111-1111-4111-8111-111111111111';
const rowId = '22222222-2222-4222-8222-222222222222';
const sceneId = '33333333-3333-4333-8333-333333333333';
const inputs = { projectId, rowId };
const node = (value: unknown) => ({ id: 'mark-ready', capabilityId: 'audio-deck', operation: 'mark-script-row-ready', purpose: 'Mark a reviewed non-empty script row Ready.', dependsOn: [], inputAssets: [], outputFormats: ['script-row'], inputs: value }) as JinkyTaskPlanNode;
test('validates exact project and row UUIDs with no extra inputs', () => {
  assert.deepEqual(validateAudioDeckMarkScriptRowReadyInputs(inputs), inputs);
  assert.throws(() => validateAudioDeckMarkScriptRowReadyInputs({ ...inputs, text: 'secret' }), /unsupported fields/);
  assert.throws(() => validateAudioDeckMarkScriptRowReadyInputs({ projectId: '../project', rowId }), /project ID/);
  assert.throws(() => validateAudioDeckMarkScriptRowReadyInputs({ projectId, rowId: '../row' }), /script-row ID/);
});
test('requires loopback HTTP and posts one readiness action', async () => {
  assert.throws(() => createJinkyAudioDeckMarkScriptRowReadyExecutor('https://127.0.0.1:3000'), /loopback/);
  assert.throws(() => createJinkyAudioDeckMarkScriptRowReadyExecutor('http://example.com'), /loopback/);
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const executor = createJinkyAudioDeckMarkScriptRowReadyExecutor('http://127.0.0.1:3000', async (input, init) => {
    calls.push({ url: String(input), init });
    return new Response(JSON.stringify({ scriptRow: { id: rowId, sceneId, order: 2, status: 'ready' }, projectUpdatedAt: '2026-12-19T00:00:00.000Z' }), { status: 200 });
  });
  const progress: string[] = [];
  const result = await executor(node(inputs), { dependencyResults: new Map(), onProgress: message => progress.push(message) }) as any;
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `http://127.0.0.1:3000/api/unified-audio-deck/projects/${projectId}/script-rows/${rowId}/ready`);
  assert.equal(calls[0].init?.method, 'POST');
  assert.equal(calls[0].init?.body, undefined);
  assert.ok(calls[0].init?.signal instanceof AbortSignal);
  assert.deepEqual(result.scriptRow, { id: rowId, sceneId, order: 2, status: 'ready' });
  assert.equal(progress.length, 2);
});
test('rejects mismatched or unsafe response fields and pre-dispatch cancellation', async () => {
  const unsafe = createJinkyAudioDeckMarkScriptRowReadyExecutor('http://127.0.0.1:3000', async () => new Response(JSON.stringify({ scriptRow: { id: rowId, sceneId, order: 2, status: 'ready', text: 'private' }, projectUpdatedAt: '2026-12-19T00:00:00.000Z' }), { status: 200 }));
  await assert.rejects(unsafe(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }), /unsupported script-row readiness metadata/);
  const mismatch = createJinkyAudioDeckMarkScriptRowReadyExecutor('http://127.0.0.1:3000', async () => new Response(JSON.stringify({ scriptRow: { id: projectId, sceneId, order: 2, status: 'ready' }, projectUpdatedAt: '2026-12-19T00:00:00.000Z' }), { status: 200 }));
  await assert.rejects(mismatch(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }), /did not match/);
  const cancelled = createJinkyAudioDeckMarkScriptRowReadyExecutor('http://127.0.0.1:3000', async () => { throw new Error('must not dispatch'); });
  const controller = new AbortController(); controller.abort();
  await assert.rejects(cancelled(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined, signal: controller.signal }), /cancelled before dispatch/);
});
