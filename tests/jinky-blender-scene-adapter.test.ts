import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createJinkyBlenderSceneExecutor,
  validateJinkyBlenderSceneInputs,
} from '../server/services/jinky-blender-scene-adapter.ts';
import { createJinkyBlenderSceneTaskPlan } from '../server/services/jinky-studio-task-plans.ts';
import { planCreativeRequest } from '../server/services/jinky-creative-capabilities.ts';
import { proposeJinkyAllInOneDag, validateJinkyTaskPlan } from '../server/services/jinky-task-orchestrator.ts';

const PROJECT_ID = '11111111-2222-4333-8444-555555555555';
const JOB_ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const ASSET_PNG = '22222222-3333-4444-8555-666666666666';
const ASSET_GLB = '33333333-4444-4555-8666-777777777777';

test('validateJinkyBlenderSceneInputs validates bounded transforms, enums and rejects unsafe inputs', () => {
  const valid = validateJinkyBlenderSceneInputs({
    projectId: PROJECT_ID,
    objects: [
      { primitive: 'cube', material: 'brushed_steel', modifier: 'bevel', location: [0, 0, 0] },
      { primitive: 'sphere', material: 'amber_gold', location: [2.5, 0, 0.5], scale: [0.6, 0.6, 0.6] },
    ],
  });
  assert.equal(valid.mode, 'both');
  assert.equal(valid.lightingPreset, 'studio');
  assert.equal(valid.cameraAngle, 'iso');
  assert.equal(valid.resolution, 512);
  assert.equal(valid.groundPlane, true);
  assert.equal(valid.objects.length, 2);

  assert.throws(() => validateJinkyBlenderSceneInputs({ projectId: 'not-uuid', objects: [{ primitive: 'cube' }] }), /project ID/);
  assert.throws(() => validateJinkyBlenderSceneInputs({ projectId: PROJECT_ID, objects: [] }), /1 and 8/);
  assert.throws(() => validateJinkyBlenderSceneInputs({
    projectId: PROJECT_ID,
    objects: Array.from({ length: 9 }, () => ({ primitive: 'cube' })),
  }), /1 and 8/);
  assert.throws(() => validateJinkyBlenderSceneInputs({
    projectId: PROJECT_ID,
    objects: [{ primitive: 'cube', location: [99, 0, 0] }],
  }), /location/);
  assert.throws(() => validateJinkyBlenderSceneInputs({
    projectId: PROJECT_ID,
    objects: [{ primitive: 'cube', scale: [0, 1, 1] }],
  }), /scale/);
  assert.throws(() => validateJinkyBlenderSceneInputs({
    projectId: PROJECT_ID,
    objects: [{ primitive: 'cube', script: 'import os' }],
  }), /unsupported fields/);
  assert.throws(() => validateJinkyBlenderSceneInputs({
    projectId: PROJECT_ID,
    lightingPreset: 'neon',
    objects: [{ primitive: 'cube' }],
  }), /lighting preset/);
});

test('createJinkyBlenderSceneExecutor registers validated scene outputs and rejects malformed metadata', async () => {
  const executor = createJinkyBlenderSceneExecutor(async () => ({
    jobId: JOB_ID,
    assets: [
      { assetId: ASSET_PNG, version: 1, name: 'scene.png', mediaFamily: 'image', sizeBytes: 1024, sha256: 'a'.repeat(64) },
      { assetId: ASSET_GLB, version: 1, name: 'scene.glb', mediaFamily: 'other', sizeBytes: 2048, sha256: 'b'.repeat(64) },
    ],
  }));

  const progress: string[] = [];
  const result = await executor(
    {
      id: 'sc1',
      capabilityId: 'blender',
      operation: 'create-scene-preset',
      purpose: 'Compose diorama',
      dependsOn: [],
      inputAssets: [],
      outputFormats: ['glb', 'png'],
      inputs: {
        projectId: PROJECT_ID,
        mode: 'both',
        lightingPreset: 'dramatic',
        objects: [{ primitive: 'torus', material: 'crimson_carbon' }, { primitive: 'icosphere', material: 'emerald_glass', location: [2, 0, 0] }],
      },
    },
    { dependencyResults: new Map(), onProgress: msg => progress.push(msg) },
  ) as Record<string, any>;

  assert.equal(result.jobId, JOB_ID);
  assert.equal(result.objectCount, 2);
  assert.equal(result.assets.length, 2);
  assert.equal(result.assets[0].licensing.status, 'unverified');
  assert.ok(progress.length >= 2);

  const badExecutor = createJinkyBlenderSceneExecutor(async () => ({
    jobId: JOB_ID,
    assets: [
      { assetId: ASSET_PNG, version: 1, name: 'evil.py', mediaFamily: 'other', sizeBytes: 10, sha256: 'a'.repeat(64) },
    ],
  }));
  await assert.rejects(
    () => badExecutor(
      { id: 'sc2', capabilityId: 'blender', operation: 'create-scene-preset', purpose: 'Bad', dependsOn: [], inputAssets: [], outputFormats: ['png'], inputs: { projectId: PROJECT_ID, mode: '2d_sprite', objects: [{ primitive: 'cube' }] } },
      { dependencyResults: new Map(), onProgress: () => {} },
    ),
    /invalid or unexpected scene asset metadata/,
  );
});

test('Blender scene task-plan builder, capability routing and DAG rule validate cleanly', () => {
  const plan = createJinkyBlenderSceneTaskPlan({
    projectId: PROJECT_ID,
    lightingPreset: 'soft',
    objects: [{ primitive: 'cylinder', material: 'cobalt_satin' }, { primitive: 'cone', material: 'amber_gold', location: [0, 0, 1.5] }],
  });
  assert.equal(validateJinkyTaskPlan(plan).ok, true);

  assert.deepEqual(planCreativeRequest('Compose a Blender scene with dramatic lighting').map(r => r.id), ['blender']);

  const dag = proposeJinkyAllInOneDag(
    'Compose a Blender scene with studio lighting',
    [{ capabilityId: 'blender', operation: 'create-scene-preset' }],
  );
  assert.equal(dag.ok, true);
  assert.equal(dag.allExecutorsRegistered, true);
  assert.deepEqual(dag.preview?.executionOrder, ['blender-scene']);
});
