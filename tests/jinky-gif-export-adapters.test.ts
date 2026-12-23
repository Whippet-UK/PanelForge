import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createJinkyGifStoryExportExecutor,
  validateGifStoryExportInputs,
} from '../server/services/jinky-gif-story-export-adapter.ts';
import {
  createJinkyGifStoryCancelExportExecutor,
  validateGifStoryCancelExportInputs,
} from '../server/services/jinky-gif-story-cancel-adapter.ts';
import {
  createJinkyGifStoryCancelExportTaskPlan,
  createJinkyGifStoryExportTaskPlan,
} from '../server/services/jinky-studio-task-plans.ts';
import { planCreativeRequest } from '../server/services/jinky-creative-capabilities.ts';
import { proposeJinkyAllInOneDag, validateJinkyTaskPlan } from '../server/services/jinky-task-orchestrator.ts';

test('validateGifStoryExportInputs enforces safe IDs, allowed formats and bounds', () => {
  const defaults = validateGifStoryExportInputs({ projectId: 'proj_01.demo' });
  assert.equal(defaults.projectId, 'proj_01.demo');
  assert.equal(defaults.format, 'mp4');

  const explicit = validateGifStoryExportInputs({
    projectId: 'proj-2',
    format: 'whatsapp',
    width: 480,
    height: 480,
    targetSizeMb: 12,
  });
  assert.equal(explicit.format, 'whatsapp');
  assert.equal(explicit.targetSizeMb, 12);

  assert.throws(() => validateGifStoryExportInputs({}), /projectId/);
  assert.throws(() => validateGifStoryExportInputs({ projectId: '../etc/passwd' }), /safe projectId/);
  assert.throws(() => validateGifStoryExportInputs({ projectId: 'ok', format: 'exe' }), /format/);
  assert.throws(() => validateGifStoryExportInputs({ projectId: 'ok', width: 64 }), /width/);
  assert.throws(() => validateGifStoryExportInputs({ projectId: 'ok', height: 4000 }), /height/);
  assert.throws(() => validateGifStoryExportInputs({ projectId: 'ok', targetSizeMb: 0.1 }), /targetSizeMb/);
  assert.throws(() => validateGifStoryExportInputs({ projectId: 'ok', extra: true }), /accepts only/);
});

test('createJinkyGifStoryExportExecutor polls to completion, sanitizes paths, and cancels on abort', async () => {
  assert.throws(() => createJinkyGifStoryExportExecutor('https://evil.example'), /loopback/);

  // 1) Happy path with intermediate progress and path sanitization
  let pollCount = 0;
  const fakeFetch: typeof fetch = async (url, init) => {
    const u = String(url);
    if (u.endsWith('/export') && init?.method === 'POST') {
      return new Response(JSON.stringify({ id: 'job-123', status: 'queued' }), { status: 200 });
    }
    if (u.endsWith('/jobs/job-123')) {
      pollCount += 1;
      if (pollCount === 1) {
        return new Response(JSON.stringify({ id: 'job-123', status: 'rendering', progress: 45 }), { status: 200 });
      }
      return new Response(JSON.stringify({
        id: 'job-123',
        status: 'completed',
        progress: 100,
        output_url: '/storage/exports/out.mp4',
        output_path: 'C:\\secret\\out.mp4',
      }), { status: 200 });
    }
    return new Response('{}', { status: 404 });
  };

  const progressMessages: string[] = [];
  const executor = createJinkyGifStoryExportExecutor('http://127.0.0.1:3000', fakeFetch, { pollIntervalMs: 0, maxPollMs: 2000 });
  const result = await executor(
    { id: 'exp1', capabilityId: 'gif-story', operation: 'animation', purpose: 'Export MP4', dependsOn: [], inputAssets: [], outputFormats: ['mp4'], inputs: { projectId: 'proj-1', format: 'mp4' } },
    { dependencyResults: new Map(), onProgress: msg => progressMessages.push(msg) },
  ) as Record<string, any>;
  assert.equal(result.jobId, 'job-123');
  assert.equal(result.status, 'completed');
  assert.equal(result.hasOutput, true);
  assert.equal(result.outputUrl, '/storage/exports/out.mp4');
  assert.doesNotMatch(JSON.stringify(result), /secret|output_path/);
  assert.ok(progressMessages.some(m => m.includes('45%')));

  // 2) Abort triggers remote worker cancellation
  let cancelledRemote = false;
  const controller = new AbortController();
  const abortFetch: typeof fetch = async (url, init) => {
    const u = String(url);
    if (u.endsWith('/export') && init?.method === 'POST') {
      return new Response(JSON.stringify({ id: 'job-abort', status: 'queued' }), { status: 200 });
    }
    if (u.endsWith('/jobs/job-abort/cancel') && init?.method === 'POST') {
      cancelledRemote = true;
      return new Response(JSON.stringify({ ok: true, job: { status: 'cancelled' } }), { status: 200 });
    }
    controller.abort();
    return new Response(JSON.stringify({ id: 'job-abort', status: 'rendering', progress: 10 }), { status: 200 });
  };

  const abortExecutor = createJinkyGifStoryExportExecutor('http://127.0.0.1:3000', abortFetch, { pollIntervalMs: 10, maxPollMs: 2000 });
  await assert.rejects(
    () => abortExecutor(
      { id: 'exp2', capabilityId: 'gif-story', operation: 'animation', purpose: 'Export GIF', dependsOn: [], inputAssets: [], outputFormats: ['gif'], inputs: { projectId: 'proj-1', format: 'gif' } },
      { dependencyResults: new Map(), signal: controller.signal, onProgress: () => {} },
    ),
    (err: any) => err?.name === 'AbortError',
  );
  assert.equal(cancelledRemote, true);
});

test('validateGifStoryCancelExportInputs and executor handle safe cancellation', async () => {
  assert.deepEqual(validateGifStoryCancelExportInputs({ jobId: 'job-99' }), { jobId: 'job-99' });
  assert.throws(() => validateGifStoryCancelExportInputs({}), /jobId/);
  assert.throws(() => validateGifStoryCancelExportInputs({ jobId: '../bad' }), /safe jobId/);
  assert.throws(() => createJinkyGifStoryCancelExportExecutor('http://example.com'), /loopback/);

  const executor = createJinkyGifStoryCancelExportExecutor(
    'http://127.0.0.1:3000',
    async () => new Response(JSON.stringify({ ok: true, job: { status: 'cancelled' } }), { status: 200 }),
  );
  const result = await executor(
    { id: 'cancel1', capabilityId: 'gif-story-control', operation: 'cancel-export', purpose: 'Stop export', dependsOn: [], inputAssets: [], outputFormats: ['job-status'], inputs: { jobId: 'job-99' } },
    { dependencyResults: new Map(), onProgress: () => {} },
  ) as Record<string, any>;
  assert.equal(result.cancelled, true);
  assert.equal(result.status, 'cancelled');
});

test('GIF Story export & cancel task-plan builders, capability routing, and DAG rules validate cleanly', () => {
  assert.equal(validateJinkyTaskPlan(createJinkyGifStoryExportTaskPlan({ projectId: 'proj-1', format: 'whatsapp' })).ok, true);
  assert.equal(validateJinkyTaskPlan(createJinkyGifStoryCancelExportTaskPlan({ jobId: 'job-99' })).ok, true);

  assert.deepEqual(planCreativeRequest('Cancel the GIF Story export job').map(r => r.id), ['gif-story-control']);

  const dag = proposeJinkyAllInOneDag(
    'Cancel the GIF Story export job',
    [{ capabilityId: 'gif-story-control', operation: 'cancel-export' }],
  );
  assert.equal(dag.ok, true);
  assert.equal(dag.allExecutorsRegistered, true);
  assert.deepEqual(dag.preview?.executionOrder, ['gif-cancel-export']);
});
