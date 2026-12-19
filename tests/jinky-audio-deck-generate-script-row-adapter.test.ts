import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';
import { createJinkyAudioDeckGenerateScriptRowExecutor, validateAudioDeckGenerateScriptRowInputs } from '../server/services/jinky-audio-deck-generate-script-row-adapter.ts';
const projectId = '11111111-1111-4111-8111-111111111111';
const rowId = '22222222-2222-4222-8222-222222222222';
const jobId = '33333333-3333-4333-8333-333333333333';
const inputs = { projectId, rowId };
const job = { id: jobId, state: 'queued', engineId: 'kokoro-onnx-cpu', engineLicenseStatus: 'unverified', engineLicenseWarning: 'Exact model and voice-pack rights have not been audited.', createdAt: '2026-12-19T00:00:00.000Z', generationInput: { text: 'private spoken text', voiceId: 'bf_emma' }, events: [{ message: 'private event' }], outputAsset: { assetId: 'private-path', version: 1 } };
const node = (value: unknown) => ({ id: 'generate-script-row', capabilityId: 'audio-deck', operation: 'generate-script-row', purpose: 'Generate one approved Ready AudioDeck row.', dependsOn: [], inputAssets: [], outputFormats: ['audio', 'job-status'], inputs: value }) as JinkyTaskPlanNode;
test('validates exact project and row UUIDs and rejects extra fields', () => {
  assert.deepEqual(validateAudioDeckGenerateScriptRowInputs(inputs), inputs);
  assert.throws(() => validateAudioDeckGenerateScriptRowInputs({ ...inputs, text: 'private' }), /only projectId and rowId/);
  assert.throws(() => validateAudioDeckGenerateScriptRowInputs({ projectId: '../project', rowId }), /Valid AudioDeck/);
});
test('requires loopback HTTP and queues one body-free local generation request', async () => {
  assert.throws(() => createJinkyAudioDeckGenerateScriptRowExecutor('https://127.0.0.1:3000'), /loopback/);
  assert.throws(() => createJinkyAudioDeckGenerateScriptRowExecutor('http://example.com'), /loopback/);
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const executor = createJinkyAudioDeckGenerateScriptRowExecutor('http://127.0.0.1:3000', async (input, init) => {
    calls.push({ url: String(input), init });
    return new Response(JSON.stringify({ job }), { status: 202 });
  });
  const progress: string[] = [];
  const result = await executor(node(inputs), { dependencyResults: new Map(), onProgress: message => progress.push(message) }) as any;
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `http://127.0.0.1:3000/api/unified-audio-deck/projects/${projectId}/script-rows/${rowId}/generate`);
  assert.equal(calls[0].init?.method, 'POST');
  assert.equal(calls[0].init?.body, undefined);
  assert.ok(calls[0].init?.signal instanceof AbortSignal);
  assert.deepEqual(result.job, { id: jobId, state: 'queued', engineId: 'kokoro-onnx-cpu', engineLicenseStatus: 'unverified', engineLicenseWarning: job.engineLicenseWarning, createdAt: job.createdAt });
  assert.equal(JSON.stringify(result).includes('private spoken text'), false);
  assert.equal(JSON.stringify(result).includes('bf_emma'), false);
  assert.equal(JSON.stringify(result).includes('private event'), false);
  assert.equal(JSON.stringify(result).includes('private-path'), false);
  assert.match(result.message, /Unverified/);
  assert.equal(progress.length, 2);
});
test('rejects unready/error responses, unsafe engine metadata and pre-dispatch cancellation', async () => {
  const notReady = createJinkyAudioDeckGenerateScriptRowExecutor('http://127.0.0.1:3000', async () => new Response(JSON.stringify({ error: 'Mark this script row Ready before generating a take.' }), { status: 409 }));
  await assert.rejects(notReady(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }), /Ready before generating/);
  const wrongEngine = createJinkyAudioDeckGenerateScriptRowExecutor('http://127.0.0.1:3000', async () => new Response(JSON.stringify({ job: { ...job, engineId: 'remote-engine' } }), { status: 202 }));
  await assert.rejects(wrongEngine(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }), /did not match/);
  const missingWarning = createJinkyAudioDeckGenerateScriptRowExecutor('http://127.0.0.1:3000', async () => new Response(JSON.stringify({ job: { ...job, engineLicenseWarning: '' } }), { status: 202 }));
  await assert.rejects(missingWarning(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }), /did not match/);
  const cancelled = createJinkyAudioDeckGenerateScriptRowExecutor('http://127.0.0.1:3000', async () => { throw new Error('must not dispatch'); });
  const controller = new AbortController(); controller.abort();
  await assert.rejects(cancelled(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined, signal: controller.signal }), /cancelled before dispatch/);
});
test('rejects oversized responses and malformed job identifiers', async () => {
  const large = createJinkyAudioDeckGenerateScriptRowExecutor('http://127.0.0.1:3000', async () => new Response(' '.repeat(32 * 1024 + 1), { status: 202 }));
  await assert.rejects(large(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }), /larger than the task response limit/);
  const invalid = createJinkyAudioDeckGenerateScriptRowExecutor('http://127.0.0.1:3000', async () => new Response(JSON.stringify({ job: { ...job, id: '../job' } }), { status: 202 }));
  await assert.rejects(invalid(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }), /did not match/);
});
