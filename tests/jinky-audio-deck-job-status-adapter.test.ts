import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createJinkyAudioDeckJobStatusExecutor,
  validateAudioDeckJobStatusInputs,
} from '../server/services/jinky-audio-deck-job-status-adapter.ts';
import { planCreativeRequest } from '../server/services/jinky-creative-capabilities.ts';
import { validateJinkyTaskPlan, type JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';

const projectId = '7d9b1e5c-63d1-4cc9-aeb5-2d1d4a5e1b90';
const jobId = '8d9b1e5c-63d1-4cc9-aeb5-2d1d4a5e1b90';
const node = (inputs: Record<string, unknown>) => ({
  id: 'job-status',
  capabilityId: 'audio-deck-read',
  operation: 'job-status',
  purpose: 'Read safe AudioDeck generation-job progress.',
  dependsOn: [],
  inputAssets: [],
  outputFormats: ['job-status'],
  inputs,
}) as JinkyTaskPlanNode;

const jobStatus = {
  id: jobId,
  state: 'running',
  createdAt: '2026-12-19T00:00:00.000Z',
  startedAt: '2026-12-19T00:00:01.000Z',
  totalChunks: 4,
  completedChunks: 2,
};

test('validates exact project and job UUIDs and rejects extra fields', () => {
  assert.deepEqual(validateAudioDeckJobStatusInputs({ projectId, jobId }), { projectId, jobId });
  assert.throws(() => validateAudioDeckJobStatusInputs({ projectId: '../project.json', jobId }), /Valid AudioDeck project and job IDs/);
  assert.throws(() => validateAudioDeckJobStatusInputs({ projectId, jobId, path: 'anything' }), /only projectId and jobId/);
});

test('only loopback HTTP origins are accepted', () => {
  assert.throws(() => createJinkyAudioDeckJobStatusExecutor('https://127.0.0.1:3000'), /loopback/);
  assert.throws(() => createJinkyAudioDeckJobStatusExecutor('http://example.com'), /loopback/);
});

test('reads safe job progress metadata without generation input, events, errors or asset references', async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const progress: string[] = [];
  const fakeFetch: typeof fetch = async (input, init) => {
    calls.push({ url: String(input), init });
    return new Response(JSON.stringify({ jobStatus }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  const executor = createJinkyAudioDeckJobStatusExecutor('http://127.0.0.1:3000', fakeFetch);
  const result = await executor(node({ projectId, jobId }), {
    dependencyResults: new Map(),
    onProgress: message => progress.push(message),
  }) as any;

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `http://127.0.0.1:3000/api/unified-audio-deck/projects/${projectId}/jobs/${jobId}/summary`);
  assert.equal(calls[0].init?.method, 'GET');
  assert.equal(calls[0].init?.cache, 'no-store');
  assert.ok(calls[0].init?.signal instanceof AbortSignal);
  assert.deepEqual(result.job, jobStatus);
  assert.equal(JSON.stringify(result).includes('generationInput'), false);
  assert.equal(JSON.stringify(result).includes('speakerName'), false);
  assert.equal(JSON.stringify(result).includes('outputAsset'), false);
  assert.equal(JSON.stringify(result).includes('events'), false);
  assert.equal(progress.length, 2);
});

test('rejects mismatched job IDs, unknown states and inconsistent chunk counts', async () => {
  const mismatch = createJinkyAudioDeckJobStatusExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({ jobStatus: { ...jobStatus, id: projectId } }), { status: 200 }));
  await assert.rejects(mismatch(node({ projectId, jobId }), { dependencyResults: new Map(), onProgress: () => undefined }), /did not match/);
  const unknown = createJinkyAudioDeckJobStatusExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({ jobStatus: { ...jobStatus, state: 'mystery' } }), { status: 200 }));
  await assert.rejects(unknown(node({ projectId, jobId }), { dependencyResults: new Map(), onProgress: () => undefined }), /did not match/);
  const mismatchCount = createJinkyAudioDeckJobStatusExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({ jobStatus: { ...jobStatus, totalChunks: 1, completedChunks: 2 } }), { status: 200 }));
  await assert.rejects(mismatchCount(node({ projectId, jobId }), { dependencyResults: new Map(), onProgress: () => undefined }), /inconsistent/);
});

test('rejects oversized response bodies and missing jobs', async () => {
  const oversized = createJinkyAudioDeckJobStatusExecutor('http://127.0.0.1:3000', async () =>
    new Response(' '.repeat(64 * 1024 + 1), { status: 200 }));
  await assert.rejects(oversized(node({ projectId, jobId }), { dependencyResults: new Map(), onProgress: () => undefined }), /larger than the task read limit/);
  const missing = createJinkyAudioDeckJobStatusExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({ error: 'AudioDeck generation job was not found.' }), { status: 404 }));
  await assert.rejects(missing(node({ projectId, jobId }), { dependencyResults: new Map(), onProgress: () => undefined }), /not found/);
});

test('does not dispatch a status request after cancellation', async () => {
  const controller = new AbortController();
  controller.abort();
  let calls = 0;
  const executor = createJinkyAudioDeckJobStatusExecutor('http://127.0.0.1:3000', async () => {
    calls += 1;
    return new Response(JSON.stringify({ jobStatus }), { status: 200 });
  });
  await assert.rejects(executor(node({ projectId, jobId }), {
    signal: controller.signal,
    dependencyResults: new Map(),
    onProgress: () => undefined,
  }), /cancelled before dispatch/);
  assert.equal(calls, 0);
});

test('planner discovers job status as read-only and requires no approval ticket', () => {
  assert.ok(planCreativeRequest('Check the status of my AudioDeck generation job').some(item => item.id === 'audio-deck-read'));
  const preview = validateJinkyTaskPlan({
    schemaVersion: 1,
    summary: 'Read AudioDeck job progress.',
    nodes: [{
      id: 'job-status',
      capabilityId: 'audio-deck-read',
      operation: 'job-status',
      purpose: 'Read safe generation-job progress.',
      dependsOn: [],
      inputAssets: [],
      outputFormats: ['job-status'],
      inputs: { projectId, jobId },
    }],
  });
  assert.equal(preview.ok, true);
  if (preview.ok) assert.deepEqual(preview.approvalsRequired, []);
});
