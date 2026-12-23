import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createJinkyAudioDeckProjectIndexExecutor,
  validateAudioDeckProjectIndexInputs,
} from '../server/services/jinky-audio-deck-project-index-adapter.ts';
import { planCreativeRequest } from '../server/services/jinky-creative-capabilities.ts';
import { validateJinkyTaskPlan } from '../server/services/jinky-task-orchestrator.ts';

const projectId = '7d9b1e5c-63d1-4cc9-aeb5-2d1d4a5e1b90';
const project = {
  id: projectId, name: 'Audio book', productionType: 'audiobook',
  createdAt: '2026-12-19T00:00:00.000Z', updatedAt: '2026-12-19T00:01:00.000Z',
  counts: { scenes: 2, scriptRows: 4, speakers: 1, generationJobs: 3 },
};

test('accepts only an empty project-index input object', () => {
  assert.deepEqual(validateAudioDeckProjectIndexInputs({}), {});
  assert.throws(() => validateAudioDeckProjectIndexInputs({ projectId }), /empty object/);
  assert.throws(() => validateAudioDeckProjectIndexInputs(null), /empty object/);
});

test('only loopback HTTP origins are accepted', () => {
  assert.throws(() => createJinkyAudioDeckProjectIndexExecutor('https://127.0.0.1:3000'), /loopback/);
  assert.throws(() => createJinkyAudioDeckProjectIndexExecutor('http://example.com'), /loopback/);
});

test('returns only validated bounded project metadata', async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const executor = createJinkyAudioDeckProjectIndexExecutor('http://127.0.0.1:3000', async (input, init) => {
    calls.push({ url: String(input), init });
    return new Response(JSON.stringify({ projects: [project], unreadableProjectFiles: 0, truncated: false }), { status: 200 });
  });
  const result = await executor({
    id: 'project-index', capabilityId: 'audio-deck-read', operation: 'project-index',
    purpose: 'List safe AudioDeck project summaries.', dependsOn: [], inputAssets: [],
    outputFormats: ['project-index'], inputs: {},
  }, { dependencyResults: new Map(), onProgress: () => undefined }) as any;
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'http://127.0.0.1:3000/api/unified-audio-deck/projects/index');
  assert.equal(calls[0].init?.method, 'GET');
  assert.equal(calls[0].init?.cache, 'no-store');
  assert.ok(calls[0].init?.signal instanceof AbortSignal);
  assert.deepEqual(result.projects, [project]);
  assert.equal(result.truncated, false);
  assert.equal(JSON.stringify(result).includes('scriptText'), false);
  assert.equal(JSON.stringify(result).includes('speakerName'), false);
  assert.equal(JSON.stringify(result).includes('generationInput'), false);
  assert.equal(JSON.stringify(result).includes('outputAsset'), false);
});

test('rejects duplicate IDs, invalid counts and oversized payloads', async () => {
  const duplicate = createJinkyAudioDeckProjectIndexExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({ projects: [project, project], unreadableProjectFiles: 0, truncated: false }), { status: 200 }));
  await assert.rejects(duplicate({
    id: 'project-index', capabilityId: 'audio-deck-read', operation: 'project-index',
    purpose: 'Read index.', dependsOn: [], inputAssets: [], outputFormats: ['project-index'], inputs: {},
  }, { dependencyResults: new Map(), onProgress: () => undefined }), /invalid or duplicate/);
  const badCount = createJinkyAudioDeckProjectIndexExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({ projects: [{ ...project, counts: { ...project.counts, scenes: -1 } }], unreadableProjectFiles: 0, truncated: false }), { status: 200 }));
  await assert.rejects(badCount({
    id: 'project-index', capabilityId: 'audio-deck-read', operation: 'project-index',
    purpose: 'Read index.', dependsOn: [], inputAssets: [], outputFormats: ['project-index'], inputs: {},
  }, { dependencyResults: new Map(), onProgress: () => undefined }), /invalid or duplicate/);
  const large = createJinkyAudioDeckProjectIndexExecutor('http://127.0.0.1:3000', async () =>
    new Response(' '.repeat(64 * 1024 + 1), { status: 200 }));
  await assert.rejects(large({
    id: 'project-index', capabilityId: 'audio-deck-read', operation: 'project-index',
    purpose: 'Read index.', dependsOn: [], inputAssets: [], outputFormats: ['project-index'], inputs: {},
  }, { dependencyResults: new Map(), onProgress: () => undefined }), /read limit/);
});

test('planner exposes project discovery as read-only and needs no approval', () => {
  assert.ok(planCreativeRequest('List my AudioDeck projects').some(item => item.id === 'audio-deck-read'));
  const preview = validateJinkyTaskPlan({
    schemaVersion: 1, summary: 'List safe AudioDeck projects.',
    nodes: [{
      id: 'project-index', capabilityId: 'audio-deck-read', operation: 'project-index',
      purpose: 'Discover AudioDeck project IDs and safe counts.',
      dependsOn: [], inputAssets: [], outputFormats: ['project-index'], inputs: {},
    }],
  });
  assert.equal(preview.ok, true);
  if (preview.ok) assert.deepEqual(preview.approvalsRequired, []);
});
