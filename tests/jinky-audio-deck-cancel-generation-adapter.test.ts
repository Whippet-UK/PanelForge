import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';
import { createJinkyAudioDeckCancelGenerationExecutor, validateAudioDeckCancelGenerationInputs } from '../server/services/jinky-audio-deck-cancel-generation-adapter.ts';
import { getAudioDeckSpeechAdapter } from '../server/services/audiodeck-engine-adapters.ts';
const projectId = '11111111-1111-4111-8111-111111111111';
const jobId = '22222222-2222-4222-8222-222222222222';
const inputs = { projectId, jobId };
const status = { id: jobId, state: 'cancelled', createdAt: '2026-12-19T00:00:00.000Z', finishedAt: '2026-12-19T00:01:00.000Z', totalChunks: 3, completedChunks: 1 };
const node = (value: unknown) => ({ id: 'cancel-generation', capabilityId: 'audio-deck-control', operation: 'cancel-generation', purpose: 'Cancel one approved AudioDeck generation job.', dependsOn: [], inputAssets: [], outputFormats: ['job-status'], inputs: value }) as JinkyTaskPlanNode;
test('validates exact project and job UUIDs with no extra inputs', () => {
  assert.deepEqual(validateAudioDeckCancelGenerationInputs(inputs), inputs);
  assert.throws(() => validateAudioDeckCancelGenerationInputs({ ...inputs, text: 'private' }), /unsupported fields/);
  assert.throws(() => validateAudioDeckCancelGenerationInputs({ projectId: '../project', jobId }), /project ID/);
  assert.throws(() => validateAudioDeckCancelGenerationInputs({ projectId, jobId: '../job' }), /generation-job ID/);
});
test('requires loopback HTTP and sends one body-free cancellation POST', async () => {
  assert.throws(() => createJinkyAudioDeckCancelGenerationExecutor('https://127.0.0.1:3000'), /loopback/);
  assert.throws(() => createJinkyAudioDeckCancelGenerationExecutor('http://example.com'), /loopback/);
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const executor = createJinkyAudioDeckCancelGenerationExecutor('http://127.0.0.1:3000', async (input, init) => {
    calls.push({ url: String(input), init });
    return new Response(JSON.stringify({ jobStatus: status, projectUpdatedAt: '2026-12-19T00:01:00.000Z', cancelled: true }), { status: 200 });
  });
  const progress: string[] = [];
  const result = await executor(node(inputs), { dependencyResults: new Map(), onProgress: message => progress.push(message) }) as any;
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `http://127.0.0.1:3000/api/unified-audio-deck/projects/${projectId}/jobs/${jobId}/cancel`);
  assert.equal(calls[0].init?.method, 'POST');
  assert.equal(calls[0].init?.body, undefined);
  assert.ok(calls[0].init?.signal instanceof AbortSignal);
  assert.deepEqual(result.jobStatus, status);
  assert.equal(result.cancelled, true);
  assert.equal(progress.length, 2);
});
test('rejects leaked generation inputs, mismatched jobs and oversized responses', async () => {
  const leaked = createJinkyAudioDeckCancelGenerationExecutor('http://127.0.0.1:3000', async () => new Response(JSON.stringify({ jobStatus: { ...status, generationInput: { text: 'private' } }, projectUpdatedAt: '2026-12-19T00:01:00.000Z', cancelled: true }), { status: 200 }));
  await assert.rejects(leaked(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }));
  const mismatch = createJinkyAudioDeckCancelGenerationExecutor('http://127.0.0.1:3000', async () => new Response(JSON.stringify({ jobStatus: { ...status, id: projectId }, projectUpdatedAt: '2026-12-19T00:01:00.000Z', cancelled: true }), { status: 200 }));
  await assert.rejects(mismatch(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }), /did not match/);
  const large = createJinkyAudioDeckCancelGenerationExecutor('http://127.0.0.1:3000', async () => new Response(' '.repeat(16 * 1024 + 1), { status: 200 }));
  await assert.rejects(large(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }), /larger than the task response limit/);
});
test('propagates an abort signal into the Kokoro sidecar fetch', async () => {
  const adapter = getAudioDeckSpeechAdapter('kokoro-onnx-cpu');
  const originalFetch = globalThis.fetch;
  const controller = new AbortController();
  let receivedSignal: AbortSignal | undefined;
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
    receivedSignal = init?.signal as AbortSignal | undefined;
    receivedSignal?.addEventListener('abort', () => reject(new Error('sidecar request aborted')), { once: true });
  })) as typeof fetch;
  try {
    const pending = adapter.synthesize({ text: 'A short test.', voice: 'bf_emma', language: 'en-gb' }, { signal: controller.signal });
    controller.abort();
    await assert.rejects(pending, /sidecar request aborted/);
    assert.equal(receivedSignal?.aborted, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
test('rejects pre-dispatch cancellation', async () => {
  const executor = createJinkyAudioDeckCancelGenerationExecutor('http://127.0.0.1:3000', async () => { throw new Error('must not dispatch'); });
  const controller = new AbortController(); controller.abort();
  await assert.rejects(executor(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined, signal: controller.signal }), /cancelled before dispatch/);
});
