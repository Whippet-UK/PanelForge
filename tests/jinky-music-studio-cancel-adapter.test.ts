import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';
import { createJinkyMusicStudioCancelExecutor, validateMusicStudioCancelInputs } from '../server/services/jinky-music-studio-cancel-adapter.ts';
const id = '22222222-2222-4222-8222-222222222222';
const node = (inputs: unknown) => ({ id: 'music-cancel', capabilityId: 'music-studio-control', operation: 'cancel-generation', purpose: 'Cancel one MusicGen job.', dependsOn: [], inputAssets: [], outputFormats: ['job-status'], inputs }) as JinkyTaskPlanNode;
test('accepts only an exact Music Studio job UUID', () => {
  assert.deepEqual(validateMusicStudioCancelInputs({ jobId: id }), { jobId: id });
  assert.throws(() => validateMusicStudioCancelInputs({ jobId: '../job' }), /job UUID/);
  assert.throws(() => validateMusicStudioCancelInputs({ jobId: id, path: 'private' }), /job UUID/);
});
test('cancels only the requested local MusicGen job and strips worker details', async () => {
  assert.throws(() => createJinkyMusicStudioCancelExecutor('https://127.0.0.1:3000'), /loopback/);
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const executor = createJinkyMusicStudioCancelExecutor('http://127.0.0.1:3000', async (input, init) => {
    calls.push({ url: String(input), init });
    return new Response(JSON.stringify({ id, action: 'generate', state: 'cancelled', createdAt: '2026-12-19T00:00:00.000Z', canCancel: false, logs: ['secret prompt'], outputFiles: [] }), { status: 200 });
  });
  const result = await executor(node({ jobId: id }), { dependencyResults: new Map(), onProgress: () => undefined }) as any;
  assert.equal(calls[0].url, `http://127.0.0.1:3000/api/music-studio/jobs/${id}/cancel`);
  assert.equal(calls[0].init?.method, 'POST');
  assert.equal(JSON.stringify(result).includes('secret prompt'), false);
  assert.equal(result.job.state, 'cancelled');
});
test('does not claim cancellation when the engine returns a conflict or another job', async () => {
  const conflict = createJinkyMusicStudioCancelExecutor('http://127.0.0.1:3000', async () => new Response(JSON.stringify({ error: 'finalizing' }), { status: 409 }));
  await assert.rejects(conflict(node({ jobId: id }), { dependencyResults: new Map(), onProgress: () => undefined }), /finalizing/);
  const mismatch = createJinkyMusicStudioCancelExecutor('http://127.0.0.1:3000', async () => new Response(JSON.stringify({ id: '11111111-1111-4111-8111-111111111111', action: 'generate', state: 'cancelled', createdAt: '2026-12-19T00:00:00.000Z', canCancel: false }), { status: 200 }));
  await assert.rejects(mismatch(node({ jobId: id }), { dependencyResults: new Map(), onProgress: () => undefined }), /did not confirm cancellation/);
});
test('rejects pre-dispatch cancellation', async () => {
  const executor = createJinkyMusicStudioCancelExecutor('http://127.0.0.1:3000', async () => { throw new Error('must not dispatch'); });
  const controller = new AbortController(); controller.abort();
  await assert.rejects(executor(node({ jobId: id }), { dependencyResults: new Map(), onProgress: () => undefined, signal: controller.signal }), /cancelled before dispatch/);
});
