import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createJinkyAudioDeckCreateProjectExecutor,
  validateAudioDeckCreateProjectInputs,
} from '../server/services/jinky-audio-deck-task-adapter.ts';
import { validateJinkyTaskPlan, type JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';

const node = (inputs: Record<string, unknown>) => ({
  id: 'create-project',
  capabilityId: 'audio-deck',
  operation: 'create-project',
  purpose: 'Create an approved AudioDeck project.',
  dependsOn: [],
  inputAssets: [],
  outputFormats: ['project'],
  inputs,
}) as JinkyTaskPlanNode;

const project = {
  id: '7d9b1e5c-63d1-4cc9-aeb5-2d1d4a5e1b90',
  schemaVersion: 1,
  name: 'Launch Narration',
  productionType: 'narration',
  createdAt: '2026-12-19T00:00:00.000Z',
  updatedAt: '2026-12-19T00:00:00.000Z',
};

test('validates AudioDeck project inputs and rejects extra or unsupported values', () => {
  assert.deepEqual(validateAudioDeckCreateProjectInputs({ name: '  Launch Narration  ', productionType: 'narration' }), {
    name: 'Launch Narration',
    productionType: 'narration',
  });
  assert.throws(() => validateAudioDeckCreateProjectInputs({ name: 'x', productionType: 'narration', overwrite: true }), /unsupported fields/);
  assert.throws(() => validateAudioDeckCreateProjectInputs({ name: '  ', productionType: 'narration' }), /project name/);
  assert.throws(() => validateAudioDeckCreateProjectInputs({ name: 'x'.repeat(121), productionType: 'narration' }), /project name/);
  assert.throws(() => validateAudioDeckCreateProjectInputs({ name: 'x', productionType: 'video' }), /production type/);
});

test('only loopback HTTP origins are accepted', () => {
  assert.throws(() => createJinkyAudioDeckCreateProjectExecutor('https://127.0.0.1:3000'), /loopback/);
  assert.throws(() => createJinkyAudioDeckCreateProjectExecutor('http://example.com'), /loopback/);
});

test('creates only the approved empty AudioDeck project through the existing local API', async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fakeFetch: typeof fetch = async (input, init) => {
    calls.push({ url: String(input), init });
    return new Response(JSON.stringify({ project }), { status: 201, headers: { 'Content-Type': 'application/json' } });
  };
  const progress: string[] = [];
  const executor = createJinkyAudioDeckCreateProjectExecutor('http://127.0.0.1:3000', fakeFetch);
  const result = await executor(node({ name: 'Launch Narration', productionType: 'narration' }), {
    dependencyResults: new Map(),
    onProgress: message => progress.push(message),
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'http://127.0.0.1:3000/api/unified-audio-deck/projects');
  assert.equal(calls[0].init?.method, 'POST');
  assert.ok(calls[0].init?.signal instanceof AbortSignal);
  assert.deepEqual(JSON.parse(String(calls[0].init?.body)), { name: 'Launch Narration', productionType: 'narration' });
  assert.deepEqual((result as any).project, {
    id: project.id,
    schemaVersion: 1,
    name: project.name,
    productionType: project.productionType,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  });
  assert.equal(progress.length, 2);
});

test('forwards cancellation and refuses to dispatch an already-cancelled task', async () => {
  const controller = new AbortController();
  controller.abort();
  let calls = 0;
  const executor = createJinkyAudioDeckCreateProjectExecutor('http://127.0.0.1:3000', async () => {
    calls += 1;
    return new Response(JSON.stringify({ project }), { status: 201 });
  });
  await assert.rejects(
    executor(node({ name: 'Launch Narration', productionType: 'narration' }), {
      signal: controller.signal,
      dependencyResults: new Map(),
      onProgress: () => undefined,
    }),
    /cancelled before dispatch/,
  );
  assert.equal(calls, 0);
});

test('reports API errors and rejects mismatched project metadata', async () => {
  const failed = createJinkyAudioDeckCreateProjectExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({ error: 'Project storage unavailable.' }), { status: 503 }));
  await assert.rejects(
    failed(node({ name: 'Launch Narration', productionType: 'narration' }), { dependencyResults: new Map(), onProgress: () => undefined }),
    /Project storage unavailable/,
  );
  const mismatched = createJinkyAudioDeckCreateProjectExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({ project: { ...project, name: 'Different project' } }), { status: 201 }));
  await assert.rejects(
    mismatched(node({ name: 'Launch Narration', productionType: 'narration' }), { dependencyResults: new Map(), onProgress: () => undefined }),
    /did not match the approved request/,
  );
});

test('task planner exposes project creation as a user-review operation', () => {
  const preview = validateJinkyTaskPlan({
    schemaVersion: 1,
    summary: 'Create a new AudioDeck narration project.',
    nodes: [{
      id: 'create-project',
      capabilityId: 'audio-deck',
      operation: 'create-project',
      purpose: 'Create an empty narration project.',
      dependsOn: [],
      inputAssets: [],
      outputFormats: ['project'],
      inputs: { name: 'Launch Narration', productionType: 'narration' },
    }],
  });
  assert.equal(preview.ok, true);
  if (preview.ok) {
    assert.deepEqual(preview.approvalsRequired, [{
      nodeId: 'create-project',
      capabilityId: 'audio-deck',
      permission: 'user-review',
    }]);
  }
});
