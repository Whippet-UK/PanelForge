import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';
import { createJinkyAudioDeckProjectOutlineExecutor, validateAudioDeckProjectOutlineInputs } from '../server/services/jinky-audio-deck-project-outline-adapter.ts';
const projectId = '11111111-1111-4111-8111-111111111111';
const sceneId = '22222222-2222-4222-8222-222222222222';
const rowId = '33333333-3333-4333-8333-333333333333';
const speakerId = '44444444-4444-4444-8444-444444444444';
const inputs = { projectId, rowOffset: 0, rowLimit: 250 };
const outline = {
  id: projectId, name: 'Test audiobook', productionType: 'audiobook', updatedAt: '2026-12-19T00:00:00.000Z',
  counts: { scenes: 1, scriptRows: 1, speakers: 1 },
  scenes: [{ id: sceneId, title: 'Chapter One', order: 0 }],
  scriptRows: [{ id: rowId, sceneId, order: 0, speakerId, status: 'ready' }],
  speakers: [{ id: speakerId, name: 'Narrator', language: 'en-GB', accent: 'Warm' }],
  scriptRowsPage: { offset: 0, limit: 250, total: 1, hasMore: false },
};
const node = (value: unknown) => ({ id: 'project-outline', capabilityId: 'audio-deck-read', operation: 'project-outline', purpose: 'Read a privacy-bounded AudioDeck project outline.', dependsOn: [], inputAssets: [], outputFormats: ['project-outline'], inputs: value }) as JinkyTaskPlanNode;
test('validates exact project ID and bounded pagination inputs', () => {
  assert.deepEqual(validateAudioDeckProjectOutlineInputs({ projectId }), { projectId, rowOffset: 0, rowLimit: 250 });
  assert.deepEqual(validateAudioDeckProjectOutlineInputs(inputs), inputs);
  assert.throws(() => validateAudioDeckProjectOutlineInputs({ ...inputs, extra: true }), /unsupported fields/);
  assert.throws(() => validateAudioDeckProjectOutlineInputs({ projectId: '../project' }), /project ID/);
  assert.throws(() => validateAudioDeckProjectOutlineInputs({ projectId, rowOffset: -1 }), /rowOffset/);
  assert.throws(() => validateAudioDeckProjectOutlineInputs({ projectId, rowLimit: 501 }), /rowLimit/);
  assert.throws(() => validateAudioDeckProjectOutlineInputs({ projectId, rowLimit: 0 }), /at least one/);
});
test('requires loopback HTTP and performs one bounded no-store GET', async () => {
  assert.throws(() => createJinkyAudioDeckProjectOutlineExecutor('https://127.0.0.1:3000'), /loopback/);
  assert.throws(() => createJinkyAudioDeckProjectOutlineExecutor('http://example.com'), /loopback/);
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const executor = createJinkyAudioDeckProjectOutlineExecutor('http://127.0.0.1:3000', async (input, init) => { calls.push({ url: String(input), init }); return new Response(JSON.stringify({ outline }), { status: 200 }); });
  const progress: string[] = [];
  const result = await executor(node(inputs), { dependencyResults: new Map(), onProgress: message => progress.push(message) }) as any;
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'http://127.0.0.1:3000/api/unified-audio-deck/projects/' + projectId + '/outline?rowOffset=0&rowLimit=250');
  assert.equal(calls[0].init?.method, 'GET');
  assert.equal(calls[0].init?.cache, 'no-store');
  assert.ok(calls[0].init?.signal instanceof AbortSignal);
  assert.deepEqual(result.outline, outline);
  assert.equal(progress.length, 2);
});
test('rejects spoken text, voice identifiers, reference assets and unknown response fields', async () => {
  const unsafe = { ...outline, scriptRows: [{ ...outline.scriptRows[0], text: 'private spoken text' }] };
  const executor = createJinkyAudioDeckProjectOutlineExecutor('http://127.0.0.1:3000', async () => new Response(JSON.stringify({ outline: unsafe }), { status: 200 }));
  await assert.rejects(executor(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }), /invalid script-row outline metadata/);
  const privateSpeaker = { ...outline, speakers: [{ ...outline.speakers[0], voiceProfileId: 'bf_emma' }] };
  const speakerExecutor = createJinkyAudioDeckProjectOutlineExecutor('http://127.0.0.1:3000', async () => new Response(JSON.stringify({ outline: privateSpeaker }), { status: 200 }));
  await assert.rejects(speakerExecutor(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }), /invalid speaker outline metadata/);
});
test('rejects inconsistent pagination, oversized responses and pre-dispatch cancellation', async () => {
  const mismatch = { ...outline, scriptRowsPage: { ...outline.scriptRowsPage, offset: 1 } };
  const mismatchExecutor = createJinkyAudioDeckProjectOutlineExecutor('http://127.0.0.1:3000', async () => new Response(JSON.stringify({ outline: mismatch }), { status: 200 }));
  await assert.rejects(mismatchExecutor(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }), /inconsistent script-row pagination/);
  const large = createJinkyAudioDeckProjectOutlineExecutor('http://127.0.0.1:3000', async () => new Response(' '.repeat(256 * 1024 + 1), { status: 200 }));
  await assert.rejects(large(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }), /larger than the task read limit/);
  const cancelled = createJinkyAudioDeckProjectOutlineExecutor('http://127.0.0.1:3000', async () => { throw new Error('must not dispatch'); });
  const controller = new AbortController(); controller.abort();
  await assert.rejects(cancelled(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined, signal: controller.signal }), /cancelled before dispatch/);
});
