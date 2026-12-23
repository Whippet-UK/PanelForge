import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { registerCreativeAssetFile } from '../server/services/creative-asset-services.ts';
import {
  createJinkyGifStoryInterpolateExecutor,
  validateGifStoryInterpolateInputs,
} from '../server/services/jinky-gif-story-interpolate-adapter.ts';
import { createJinkyGifStoryInterpolateTaskPlan } from '../server/services/jinky-studio-task-plans.ts';
import { proposeJinkyAllInOneDag } from '../server/services/jinky-task-orchestrator.ts';

const execFileAsync = promisify(execFile);

test('validateGifStoryInterpolateInputs enforces multiplier, format, targetFps and unknown-key bounds', () => {
  assert.deepEqual(validateGifStoryInterpolateInputs(undefined), { multiplier: 2, format: 'mp4' });
  assert.deepEqual(validateGifStoryInterpolateInputs({ multiplier: 4, format: 'gif', targetFps: 48 }), {
    multiplier: 4,
    format: 'gif',
    targetFps: 48,
  });
  assert.throws(() => validateGifStoryInterpolateInputs({ multiplier: 3 }), /2 or 4/);
  assert.throws(() => validateGifStoryInterpolateInputs({ format: 'avi' }), /mp4, gif or webp/);
  assert.throws(() => validateGifStoryInterpolateInputs({ targetFps: 120 }), /12 and 60/);
  assert.throws(() => validateGifStoryInterpolateInputs({ extra: true }), /accepts only/);
});

test('createJinkyGifStoryInterpolateTaskPlan and DAG orchestrator route RIFE interpolation ahead of animation export', () => {
  const plan = createJinkyGifStoryInterpolateTaskPlan({
    inputAsset: { assetId: '12345678-1234-4234-8234-1234567890ab', version: 1 },
    multiplier: 4,
    format: 'mp4',
  });
  assert.equal(plan.nodes[0].capabilityId, 'gif-story');
  assert.equal(plan.nodes[0].operation, 'interpolate');
  assert.equal(plan.nodes[0].inputs.multiplier, 4);
  assert.equal(plan.nodes[0].inputAssets.length, 1);

  const dag = proposeJinkyAllInOneDag(
    'Use GIF Story to RIFE interpolate the animation 4x as mp4',
    [{ capabilityId: 'gif-story', operation: 'interpolate' }],
  );
  assert.equal(dag.ok, true);
  assert.equal(dag.allExecutorsRegistered, true);
  assert.deepEqual(dag.preview?.executionOrder, ['gif-interpolate']);
  assert.equal(dag.nodeReadiness[0]?.capabilityId, 'gif-story');
  assert.equal(dag.nodeReadiness[0]?.operation, 'interpolate');
});

test('createJinkyGifStoryInterpolateExecutor runs real FFmpeg 2x optical-flow interpolation, registers derived lineage, preserves source, and strips local paths', async () => {
  const executor = createJinkyGifStoryInterpolateExecutor();
  await assert.rejects(
    () => executor(
      { id: 'i0', capabilityId: 'gif-story', operation: 'interpolate', purpose: 'Test', dependsOn: [], inputAssets: [], outputFormats: ['mp4'], inputs: {} },
      { dependencyResults: new Map(), onProgress: () => {} },
    ),
    /exactly one pinned/,
  );

  let hasFfmpeg = false;
  try {
    await execFileAsync('ffmpeg', ['-version'], { timeout: 3000 });
    hasFfmpeg = true;
  } catch {
    hasFfmpeg = false;
  }
  if (!hasFfmpeg) return;

  const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'pf-rife-test-'));
  const outDir = path.join(tmpDir, 'out');
  const prevRegistry = process.env.PANELFORGE_CREATIVE_ASSET_REGISTRY;
  process.env.PANELFORGE_CREATIVE_ASSET_REGISTRY = path.join(tmpDir, 'registry.json');
  try {
    const srcMp4 = path.join(tmpDir, 'source.mp4');
    await execFileAsync('ffmpeg', [
      '-y', '-f', 'lavfi', '-i', 'testsrc=duration=0.4:size=160x120:rate=12',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', srcMp4,
    ]);
    const origSize = (await fs.promises.stat(srcMp4)).size;

    const sourceAsset = await registerCreativeAssetFile(srcMp4, tmpDir, {
      name: 'Test Clip',
      mediaFamily: 'video',
      origin: 'generated',
      source: { studio: 'gif-story', operation: 'animation' },
      licensing: { status: 'non-commercial-only', warning: 'Test restriction' },
      originalFileName: 'source.mp4',
    });

    const realExecutor = createJinkyGifStoryInterpolateExecutor({ outputDir: outDir });
    const progress: string[] = [];
    const output = (await realExecutor(
      {
        id: 'interp-1',
        capabilityId: 'gif-story',
        operation: 'interpolate',
        purpose: 'Interpolate 2x',
        dependsOn: [],
        inputAssets: [{ assetId: sourceAsset.assetId, version: sourceAsset.version }],
        outputFormats: ['mp4'],
        inputs: { multiplier: 2, format: 'mp4' },
      },
      { dependencyResults: new Map(), onProgress: (msg) => progress.push(msg) },
    )) as Record<string, unknown>;

    assert.equal(output.multiplier, 2);
    assert.equal(output.engineUsed, 'ffmpeg-minterpolate');
    assert.equal(output.format, 'mp4');
    assert.equal(output.targetFps, 24);
    assert.equal(typeof output.assetId, 'string');
    assert.notEqual(output.assetId, sourceAsset.assetId);
    assert.equal(JSON.stringify(output).includes(tmpDir), false, 'Must not leak local filesystem paths');
    assert.equal((await fs.promises.stat(srcMp4)).size, origSize, 'Source file must remain untouched');
    assert.ok(progress.length >= 2);
  } finally {
    if (prevRegistry === undefined) delete process.env.PANELFORGE_CREATIVE_ASSET_REGISTRY;
    else process.env.PANELFORGE_CREATIVE_ASSET_REGISTRY = prevRegistry;
    await fs.promises.rm(tmpDir, { recursive: true, force: true });
  }
});
