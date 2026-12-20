import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';
import {
  createJinkyBlenderStyledAssetExecutor,
  validateJinkyBlenderStyledAssetInputs,
} from '../server/services/jinky-blender-render-preset-adapter.ts';

const projectId = '11111111-1111-4111-8111-111111111111';
const jobId = '22222222-2222-4222-8222-222222222222';
const assetId = '33333333-3333-4333-8333-333333333333';

const inputs = {
  projectId,
  primitive: 'cube' as const,
  mode: 'both' as const,
  modifier: 'bevel' as const,
  material: 'brushed_steel' as const,
  cameraAngle: 'iso' as const,
  resolution: 512 as const,
};

const asset = (name: string, mediaFamily: string) => ({
  assetId,
  version: 1,
  name,
  mediaFamily,
  sizeBytes: 8192,
  sha256: 'b'.repeat(64),
  storagePath: 'C:/private/storage/styled',
  licensing: { status: 'unverified', warning: 'Review Blender add-on terms.' },
});

const node = (value: unknown) =>
  ({
    id: 'blender-styled-asset',
    capabilityId: 'blender',
    operation: 'create-styled-asset',
    purpose: 'Create a bounded Blender styled asset.',
    dependsOn: [],
    inputAssets: [],
    outputFormats: ['png', 'glb'],
    inputs: value,
  }) as JinkyTaskPlanNode;

test('ships fixed Blender styled asset script and excludes arbitrary execution', async () => {
  const { readFile } = await import('node:fs/promises');
  const script = await readFile(
    new URL('../server/services/scripts/jinky_blender_styled_asset.py', import.meta.url),
    'utf8',
  );
  assert.match(script, /primitive_ico_sphere_add/);
  assert.match(script, /primitive_plane_add/);
  assert.match(script, /BEVEL/);
  assert.match(script, /SUBSURF/);
  assert.match(script, /WIREFRAME/);
  assert.match(script, /BLENDER_WORKBENCH/);
  assert.match(script, /export_scene\.gltf/);
  assert.doesNotMatch(script, /os\.system|subprocess|eval\(|exec\(/);
});

test('validates exact styled asset allowlists and rejects extra keys or invalid options', () => {
  assert.deepEqual(validateJinkyBlenderStyledAssetInputs(inputs), inputs);
  assert.throws(
    () => validateJinkyBlenderStyledAssetInputs({ ...inputs, script: 'import os' }),
    /only projectId, primitive, mode, modifier, material, cameraAngle and resolution/,
  );
  assert.throws(
    () => validateJinkyBlenderStyledAssetInputs({ ...inputs, projectId: '../bad' }),
    /project ID/,
  );
  assert.throws(
    () => validateJinkyBlenderStyledAssetInputs({ ...inputs, primitive: 'monkey' }),
    /primitive/,
  );
  assert.throws(
    () => validateJinkyBlenderStyledAssetInputs({ ...inputs, modifier: 'boolean' }),
    /modifier/,
  );
  assert.throws(
    () => validateJinkyBlenderStyledAssetInputs({ ...inputs, material: 'custom_shader' }),
    /material/,
  );
  assert.throws(
    () => validateJinkyBlenderStyledAssetInputs({ ...inputs, cameraAngle: 'orbit' }),
    /camera angle/,
  );
  assert.throws(
    () => validateJinkyBlenderStyledAssetInputs({ ...inputs, resolution: 4096 }),
    /resolution/,
  );
});

test('runs bounded styled asset preset and returns redacted public asset metadata', async () => {
  const calls: unknown[][] = [];
  const executor = createJinkyBlenderStyledAssetExecutor(async (...args) => {
    calls.push(args);
    return {
      jobId,
      assets: [
        asset('cube_bevel_brushed_steel.png', 'image'),
        asset('cube_bevel_brushed_steel.glb', 'other'),
      ] as any,
    };
  });
  const progress: string[] = [];
  const controller = new AbortController();
  const result = (await executor(node(inputs), {
    dependencyResults: new Map(),
    onProgress: msg => progress.push(msg),
    signal: controller.signal,
  })) as any;

  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], projectId);
  assert.deepEqual(calls[0][1], {
    primitive: 'cube',
    mode: 'both',
    modifier: 'bevel',
    material: 'brushed_steel',
    cameraAngle: 'iso',
    resolution: 512,
  });
  assert.ok(calls[0][2] instanceof AbortSignal);
  assert.equal(result.jobId, jobId);
  assert.equal(result.assets.length, 2);
  assert.equal(JSON.stringify(result).includes('storagePath'), false);
  assert.equal(JSON.stringify(result).includes('C:/private/storage'), false);
  assert.equal(result.assets[0].licensing.status, 'unverified');
  assert.match(result.message, /Rights remain Unverified/);
  assert.equal(progress.length, 2);
});

test('rejects mismatched filenames, duplicate outputs and pre-dispatch cancellation', async () => {
  const wrongName = createJinkyBlenderStyledAssetExecutor(async () => ({
    jobId,
    assets: [asset('cube.png', 'image'), asset('cube_bevel_brushed_steel.glb', 'other')] as any,
  }));
  await assert.rejects(
    wrongName(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }),
    /invalid or unexpected/,
  );

  const dupName = createJinkyBlenderStyledAssetExecutor(async () => ({
    jobId,
    assets: [
      asset('cube_bevel_brushed_steel.png', 'image'),
      asset('cube_bevel_brushed_steel.png', 'image'),
    ] as any,
  }));
  await assert.rejects(
    dupName(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }),
    /invalid or unexpected/,
  );

  const cancelled = createJinkyBlenderStyledAssetExecutor(async () => {
    throw new Error('must not dispatch');
  });
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    cancelled(node(inputs), {
      dependencyResults: new Map(),
      onProgress: () => undefined,
      signal: controller.signal,
    }),
    /cancelled before dispatch/,
  );
});
