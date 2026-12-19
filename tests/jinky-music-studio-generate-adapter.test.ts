import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';
import { createJinkyMusicStudioGenerateExecutor, validateMusicStudioGenerateInputs } from '../server/services/jinky-music-studio-generate-adapter.ts';
const node = (inputs: unknown) => ({ id: 'music-generate', capabilityId: 'music-studio', operation: 'generate-local', purpose: 'Generate a short local MusicGen instrumental.', dependsOn: [], inputAssets: [], outputFormats: ['wav'], inputs }) as JinkyTaskPlanNode;
const id = '22222222-2222-4222-8222-222222222222';
test('validates bounded MusicGen prompt options and rejects model/path overrides', () => {
  assert.deepEqual(validateMusicStudioGenerateInputs({ prompt: 'Warm ambient piano', durationSeconds: 12 }), { prompt: 'Warm ambient piano', durationSeconds: 12 });
  assert.throws(() => validateMusicStudioGenerateInputs({ prompt: 'x', model: 'facebook/musicgen-medium' }), /accepts a prompt/);
  assert.throws(() => validateMusicStudioGenerateInputs({ prompt: 'x', output: 'C:/private.wav' }), /accepts a prompt/);
  assert.throws(() => validateMusicStudioGenerateInputs({ prompt: '', durationSeconds: 10 }), /non-empty/);
  assert.throws(() => validateMusicStudioGenerateInputs({ prompt: 'x', durationSeconds: 31 }), /between 1 and 30/);
});
test('submits only MusicGen Small to loopback and returns safe job metadata', async () => {
  assert.throws(() => createJinkyMusicStudioGenerateExecutor('https://127.0.0.1:3000'), /loopback/);
  assert.throws(() => createJinkyMusicStudioGenerateExecutor('http://example.com'), /loopback/);
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const executor = createJinkyMusicStudioGenerateExecutor('http://127.0.0.1:3000', async (input, init) => {
    calls.push({ url: String(input), init });
    return new Response(JSON.stringify({ job: { id, action: 'generate', state: 'running', createdAt: '2026-12-19T00:00:00.000Z', canCancel: true, logs: ['private'], outputFiles: [], stage: 'running', progress: 0 } }), { status: 202 });
  });
  const result = await executor(node({ prompt: 'Ambient piano', durationSeconds: 10 }), { dependencyResults: new Map(), onProgress: () => undefined }) as any;
  assert.equal(calls[0].url, 'http://127.0.0.1:3000/api/music-studio/jobs');
  assert.equal(calls[0].init?.method, 'POST');
  const sent = JSON.parse(String(calls[0].init?.body));
  assert.equal(sent.model, 'facebook/musicgen-small');
  assert.equal(sent.action, 'generate');
  assert.equal(sent.duration, 10);
  assert.equal(JSON.stringify(result).includes('private'), false);
  assert.equal(result.job.id, id);
});
test('rejects non-cancellable or unsafe worker responses and pre-dispatch abort', async () => {
  const invalid = createJinkyMusicStudioGenerateExecutor('http://127.0.0.1:3000', async () => new Response(JSON.stringify({ job: { id, action: 'ace-step', state: 'running', createdAt: '2026-12-19T00:00:00.000Z', canCancel: false } }), { status: 202 }));
  await assert.rejects(invalid(node({ prompt: 'test' }), { dependencyResults: new Map(), onProgress: () => undefined }), /cancellable local MusicGen/);
  const large = createJinkyMusicStudioGenerateExecutor('http://127.0.0.1:3000', async () => new Response(' '.repeat(16 * 1024 + 1), { status: 202 }));
  await assert.rejects(large(node({ prompt: 'test' }), { dependencyResults: new Map(), onProgress: () => undefined }), /larger than the task response limit/);
  const cancelled = createJinkyMusicStudioGenerateExecutor('http://127.0.0.1:3000', async () => { throw new Error('must not dispatch'); });
  const controller = new AbortController(); controller.abort();
  await assert.rejects(cancelled(node({ prompt: 'test' }), { dependencyResults: new Map(), onProgress: () => undefined, signal: controller.signal }), /cancelled before dispatch/);
});
