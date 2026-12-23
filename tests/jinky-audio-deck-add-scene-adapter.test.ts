import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createJinkyAudioDeckAddSceneExecutor,
  validateAudioDeckAddSceneInputs,
} from '../server/services/jinky-audio-deck-add-scene-adapter.ts';
import { planCreativeRequest } from '../server/services/jinky-creative-capabilities.ts';
import { validateJinkyTaskPlan, type JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';

const projectId = '7d9b1e5c-63d1-4cc9-aeb5-2d1d4a5e1b90';
const sceneId = '9d9b1e5c-63d1-4cc9-aeb5-2d1d4a5e1b90';
const inputs = { projectId, title: 'Opening scene', notes: 'Establish the setting.' };
const node = (value: Record<string, unknown>) => ({
  id: 'add-scene', capabilityId: 'audio-deck', operation: 'add-scene',
  purpose: 'Add one scene to the selected AudioDeck project.', dependsOn: [], inputAssets: [],
  outputFormats: ['scene'], inputs: value,
}) as JinkyTaskPlanNode;
const created = {
  scene: { id: sceneId, title: inputs.title, order: 0, notes: inputs.notes },
  projectUpdatedAt: '2026-12-19T00:00:00.000Z',
};

test('validates a bounded project UUID, scene title and optional notes only', () => {
  assert.deepEqual(validateAudioDeckAddSceneInputs(inputs), inputs);
  assert.deepEqual(validateAudioDeckAddSceneInputs({ projectId, title: '  Opening  ' }), { projectId, title: 'Opening' });
  assert.throws(() => validateAudioDeckAddSceneInputs({ projectId: '../project.json', title: 'Opening' }), /valid AudioDeck project ID/);
  assert.throws(() => validateAudioDeckAddSceneInputs({ projectId, title: ' ' }), /Scene title/);
  assert.throws(() => validateAudioDeckAddSceneInputs({ ...inputs, extra: true }), /unsupported fields/);
  assert.throws(() => validateAudioDeckAddSceneInputs({ ...inputs, notes: 'x'.repeat(1001) }), /1,000 characters/);
});

test('requires a local loopback HTTP origin', () => {
  assert.throws(() => createJinkyAudioDeckAddSceneExecutor('https://127.0.0.1:3000'), /loopback/);
  assert.throws(() => createJinkyAudioDeckAddSceneExecutor('http://example.com'), /loopback/);
});

test('posts one approved scene and validates the bounded response', async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const progress: string[] = [];
  const executor = createJinkyAudioDeckAddSceneExecutor('http://127.0.0.1:3000', async (input, init) => {
    calls.push({ url: String(input), init });
    return new Response(JSON.stringify(created), { status: 201 });
  });
  const result = await executor(node(inputs), { dependencyResults: new Map(), onProgress: message => progress.push(message) }) as any;
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `http://127.0.0.1:3000/api/unified-audio-deck/projects/${projectId}/scenes`);
  assert.equal(calls[0].init?.method, 'POST');
  assert.deepEqual(JSON.parse(String(calls[0].init?.body)), { title: inputs.title, notes: inputs.notes });
  assert.ok(calls[0].init?.signal instanceof AbortSignal);
  assert.equal(result.scene.id, sceneId);
  assert.equal(result.scene.order, 0);
  assert.equal(result.projectUpdatedAt, created.projectUpdatedAt);
  assert.equal(progress.length, 2);
});

test('rejects mismatched, unsafe and oversized response metadata', async () => {
  const mismatch = createJinkyAudioDeckAddSceneExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({ ...created, scene: { ...created.scene, title: 'Other scene' } }), { status: 201 }));
  await assert.rejects(mismatch(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }), /did not match/);
  const extra = createJinkyAudioDeckAddSceneExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({ ...created, project: { scriptRows: ['private'] } }), { status: 201 }));
  await assert.rejects(extra(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }), /unsupported scene metadata/);
  const oversized = createJinkyAudioDeckAddSceneExecutor('http://127.0.0.1:3000', async () =>
    new Response(' '.repeat(32 * 1024 + 1), { status: 201 }));
  await assert.rejects(oversized(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }), /response limit/);
});

test('does not dispatch after cancellation and requires explicit user-review approval', async () => {
  const controller = new AbortController();
  controller.abort();
  let calls = 0;
  const executor = createJinkyAudioDeckAddSceneExecutor('http://127.0.0.1:3000', async () => {
    calls += 1;
    return new Response(JSON.stringify(created), { status: 201 });
  });
  await assert.rejects(executor(node(inputs), { signal: controller.signal, dependencyResults: new Map(), onProgress: () => undefined }), /cancelled before dispatch/);
  assert.equal(calls, 0);
  assert.ok(planCreativeRequest('Add a scene to my AudioDeck project').some(item => item.id === 'audio-deck'));
  const preview = validateJinkyTaskPlan({
    schemaVersion: 1, summary: 'Add one AudioDeck scene.',
    nodes: [{ ...node(inputs), id: 'add-scene' }],
  });
  assert.equal(preview.ok, true);
  if (preview.ok) assert.deepEqual(preview.approvalsRequired, [
    { nodeId: 'add-scene', capabilityId: 'audio-deck', permission: 'user-review' },
  ]);
});
