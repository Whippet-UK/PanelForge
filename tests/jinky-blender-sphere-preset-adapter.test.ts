import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';
import { createJinkyBlenderPrimitivePresetExecutor, validateJinkyBlenderPrimitivePresetInputs } from '../server/services/jinky-blender-sphere-preset-adapter.ts';
const projectId = '11111111-1111-4111-8111-111111111111';
const jobId = '22222222-2222-4222-8222-222222222222';
const assetId = '33333333-3333-4333-8333-333333333333';
const inputs = { projectId, primitive: 'sphere' as const, mode: 'both' as const };
const asset = (name: string, mediaFamily: string) => ({ assetId, version: 1, name, mediaFamily, sizeBytes: 4096, sha256: 'a'.repeat(64), storagePath: 'C:/private/storage/sphere' , licensing: { status: 'unverified', warning: 'Review Blender add-on terms.' } });
const node = (value: unknown) => ({ id: 'blender-sphere', capabilityId: 'blender', operation: 'create-primitive-preset', purpose: 'Create the fixed Blender primitive preset.', dependsOn: [], inputAssets: [], outputFormats: ['png', 'glb'], inputs: value }) as JinkyTaskPlanNode;
test('ships the fixed Blender script and excludes arbitrary command execution', async () => {
  const { readFile } = await import('node:fs/promises');
  const script = await readFile(new URL('../server/services/scripts/jinky_blender_primitive.py', import.meta.url), 'utf8');
  assert.match(script, /primitive_uv_sphere_add/);
  assert.match(script, /primitive_cube_add/);
  assert.match(script, /primitive_cylinder_add/);
  assert.match(script, /primitive_cone_add/);
  assert.match(script, /primitive_torus_add/);
  assert.match(script, /export_scene\.gltf/);
  assert.match(script, /BLENDER_WORKBENCH/);
  assert.match(script, /primitive not in \{"sphere", "cube", "cylinder", "cone", "torus"\}/);
  assert.doesNotMatch(script, /os\.system|subprocess|eval\(|exec\(/);
});
test('validates exact project UUID and enumerated preset modes only', () => {
  assert.deepEqual(validateJinkyBlenderPrimitivePresetInputs(inputs), inputs);
  assert.throws(() => validateJinkyBlenderPrimitivePresetInputs({ ...inputs, script: 'import os' }), /only projectId, primitive and mode/);
  for (const primitive of ['sphere', 'cube', 'cylinder', 'cone', 'torus']) {
    assert.equal(validateJinkyBlenderPrimitivePresetInputs({ projectId, primitive, mode: 'both' }).primitive, primitive);
  }
  assert.throws(() => validateJinkyBlenderPrimitivePresetInputs({ projectId, primitive: 'monkey', mode: 'both' }), /supported Blender primitive/);
  assert.throws(() => validateJinkyBlenderPrimitivePresetInputs({ projectId: '../project', primitive: 'sphere', mode: 'both' }), /project ID/);
  assert.throws(() => validateJinkyBlenderPrimitivePresetInputs({ projectId, primitive: 'sphere', mode: 'arbitrary' }), /supported Blender/);
});
test('runs only the selected fixed preset and returns public asset metadata without storage paths', async () => {
  const calls: unknown[][] = [];
  const executor = createJinkyBlenderPrimitivePresetExecutor(async (...args) => {
    calls.push(args);
    return { jobId, assets: [asset('sphere.png', 'image'), asset('sphere.glb', 'other')] as any };
  });
  const progress: string[] = [];
  const controller = new AbortController();
  const result = await executor(node(inputs), { dependencyResults: new Map(), onProgress: message => progress.push(message), signal: controller.signal }) as any;
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], projectId);
  assert.equal(calls[0][1], 'both');
  assert.equal(calls[0][3], 'sphere');
  assert.ok(calls[0][2] instanceof AbortSignal);
  assert.equal(result.jobId, jobId);
  assert.equal(result.assets.length, 2);
  assert.equal(JSON.stringify(result).includes('storagePath'), false);
  assert.equal(JSON.stringify(result).includes('C:/private/storage'), false);
  assert.equal(result.assets[0].licensing.status, 'unverified');
  assert.match(result.message, /Unverified|Unverified|Rights remain Unverified/);
  assert.equal(progress.length, 2);
});
test('rejects unsafe output identities, unexpected filenames and pre-dispatch cancellation', async () => {
  const invalid = createJinkyBlenderPrimitivePresetExecutor(async () => ({ jobId, assets: [asset('../secret', 'image'), asset('sphere.glb', 'other')] as any }));
  await assert.rejects(invalid(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }), /invalid or unexpected/);
  const badJob = createJinkyBlenderPrimitivePresetExecutor(async () => ({ jobId: '../job', assets: [asset('sphere.png', 'image'), asset('sphere.glb', 'other')] as any }));
  await assert.rejects(badJob(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }), /invalid or unexpected/);
  const cancelled = createJinkyBlenderPrimitivePresetExecutor(async () => { throw new Error('must not dispatch'); });
  const controller = new AbortController(); controller.abort();
  await assert.rejects(cancelled(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined, signal: controller.signal }), /cancelled before dispatch/);
});
