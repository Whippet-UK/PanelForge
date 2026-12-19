import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createJinkyAudioDeckProjectSummaryExecutor,
  validateAudioDeckProjectSummaryInputs,
} from '../server/services/jinky-audio-deck-project-summary-adapter.ts';
import { planCreativeRequest } from '../server/services/jinky-creative-capabilities.ts';
import { validateJinkyTaskPlan, type JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';

const projectId = '7d9b1e5c-63d1-4cc9-aeb5-2d1d4a5e1b90';
const node = (inputs: Record<string, unknown>) => ({
  id: 'project-summary',
  capabilityId: 'audio-deck-read',
  operation: 'project-summary',
  purpose: 'Read a bounded AudioDeck project summary.',
  dependsOn: [],
  inputAssets: [],
  outputFormats: ['project-summary'],
  inputs,
}) as JinkyTaskPlanNode;

const project = {
  id: projectId,
  schemaVersion: 1,
  name: 'Launch Narration',
  productionType: 'narration',
  createdAt: '2026-12-19T00:00:00.000Z',
  updatedAt: '2026-12-19T00:10:00.000Z',
  scenes: [{ id: 'scene-1', title: 'Opening', order: 0 }],
  scriptRows: [{ id: 'row-1', text: 'PRIVATE SCRIPT TEXT', sceneId: 'scene-1', order: 0, status: 'ready' }],
  speakers: [{ id: 'speaker-1', name: 'Private Speaker Name' }],
  assets: [{ assetId: 'asset-private', version: 1, storagePath: 'private/path.wav' }],
  generationJobs: [
    { id: 'job-1', state: 'completed' },
    { id: 'job-2', state: 'failed' },
    { id: 'job-3', state: 'queued' },
  ],
  timeline: { tracks: [{ id: 'track-1', clips: [{ id: 'clip-1' }, { id: 'clip-2' }] }] },
};

test('validates one exact AudioDeck project ID and rejects paths or extra fields', () => {
  assert.deepEqual(validateAudioDeckProjectSummaryInputs({ projectId }), { projectId });
  assert.throws(() => validateAudioDeckProjectSummaryInputs({ projectId: '../project.json' }), /valid AudioDeck project ID/);
  assert.throws(() => validateAudioDeckProjectSummaryInputs({ projectId, path: 'anything' }), /unsupported fields/);
});

test('only loopback HTTP origins are accepted', () => {
  assert.throws(() => createJinkyAudioDeckProjectSummaryExecutor('https://127.0.0.1:3000'), /loopback/);
  assert.throws(() => createJinkyAudioDeckProjectSummaryExecutor('http://example.com'), /loopback/);
});

test('reads project metadata and counts without exposing script, speaker or asset details', async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const progress: string[] = [];
  const fakeFetch: typeof fetch = async (input, init) => {
    calls.push({ url: String(input), init });
    return new Response(JSON.stringify({ project }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  const executor = createJinkyAudioDeckProjectSummaryExecutor('http://127.0.0.1:3000', fakeFetch);
  const result = await executor(node({ projectId }), {
    dependencyResults: new Map(),
    onProgress: message => progress.push(message),
  }) as any;

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `http://127.0.0.1:3000/api/unified-audio-deck/projects/${projectId}`);
  assert.equal(calls[0].init?.method, 'GET');
  assert.equal((calls[0].init?.headers as Record<string, string>).Accept, 'application/json');
  assert.equal(calls[0].init?.cache, 'no-store');
  assert.ok(calls[0].init?.signal instanceof AbortSignal);
  assert.deepEqual(result.project.counts, {
    scenes: 1, scriptRows: 1, speakers: 1, generationJobs: 3,
    assets: 1, timelineTracks: 1, timelineClips: 2,
  });
  assert.deepEqual(result.project.generationJobStates, {
    queued: 1, preparing: 0, running: 0, completed: 1, failed: 1, cancelled: 0,
  });
  assert.equal(result.project.name, 'Launch Narration');
  assert.equal(JSON.stringify(result).includes('PRIVATE SCRIPT TEXT'), false);
  assert.equal(JSON.stringify(result).includes('Private Speaker Name'), false);
  assert.equal(JSON.stringify(result).includes('private/path.wav'), false);
  assert.equal(JSON.stringify(result).includes('asset-private'), false);
  assert.equal(progress.length, 2);
});

test('refuses a project identity or schema that does not match the requested project', async () => {
  const wrongId = createJinkyAudioDeckProjectSummaryExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({ project: { ...project, id: '8d9b1e5c-63d1-4cc9-aeb5-2d1d4a5e1b90' } }), { status: 200 }));
  await assert.rejects(wrongId(node({ projectId }), { dependencyResults: new Map(), onProgress: () => undefined }), /did not match/);
  const wrongSchema = createJinkyAudioDeckProjectSummaryExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({ project: { ...project, schemaVersion: 2 } }), { status: 200 }));
  await assert.rejects(wrongSchema(node({ projectId }), { dependencyResults: new Map(), onProgress: () => undefined }), /did not match/);
});

test('reports missing projects and rejects oversized responses', async () => {
  const missing = createJinkyAudioDeckProjectSummaryExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({ error: 'AudioDeck project was not found.' }), { status: 404 }));
  await assert.rejects(missing(node({ projectId }), { dependencyResults: new Map(), onProgress: () => undefined }), /not found/);
  const oversized = createJinkyAudioDeckProjectSummaryExecutor('http://127.0.0.1:3000', async () =>
    new Response(' '.repeat(2 * 1024 * 1024 + 1), { status: 200 }));
  await assert.rejects(oversized(node({ projectId }), { dependencyResults: new Map(), onProgress: () => undefined }), /larger than the task read limit/);
});

test('refuses malformed project collections and unknown job states', async () => {
  const malformed = createJinkyAudioDeckProjectSummaryExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({ project: { ...project, generationJobs: [{ id: 'job-x', state: 'mystery' }] } }), { status: 200 }));
  await assert.rejects(malformed(node({ projectId }), { dependencyResults: new Map(), onProgress: () => undefined }), /invalid generation-job status/);
});

test('does not dispatch a summary request after cancellation', async () => {
  const controller = new AbortController();
  controller.abort();
  let calls = 0;
  const executor = createJinkyAudioDeckProjectSummaryExecutor('http://127.0.0.1:3000', async () => {
    calls += 1;
    return new Response(JSON.stringify({ project }), { status: 200 });
  });
  await assert.rejects(executor(node({ projectId }), {
    signal: controller.signal,
    dependencyResults: new Map(),
    onProgress: () => undefined,
  }), /cancelled before dispatch/);
  assert.equal(calls, 0);
});

test('planner discovers the summary capability as read-only and requires no approval ticket', () => {
  assert.ok(planCreativeRequest('Summarize my AudioDeck project progress').some(item => item.id === 'audio-deck-read'));
  const preview = validateJinkyTaskPlan({
    schemaVersion: 1,
    summary: 'Read the AudioDeck project summary.',
    nodes: [{
      id: 'project-summary',
      capabilityId: 'audio-deck-read',
      operation: 'project-summary',
      purpose: 'Read project metadata and production counts.',
      dependsOn: [],
      inputAssets: [],
      outputFormats: ['project-summary'],
      inputs: { projectId },
    }],
  });
  assert.equal(preview.ok, true);
  if (preview.ok) assert.deepEqual(preview.approvalsRequired, []);
});
