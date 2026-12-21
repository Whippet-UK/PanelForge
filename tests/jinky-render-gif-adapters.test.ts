import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { CreativeAssetPublicRecord } from '../src/types/creativeAssets.ts';
import {
  createJinkyRenderStudioEditExecutor,
  validateRenderStudioEditInputs,
} from '../server/services/jinky-render-studio-edit-adapter.ts';
import {
  createJinkyGifStoryStoryboardExecutor,
  validateGifStoryStoryboardInputs,
} from '../server/services/jinky-gif-story-storyboard-adapter.ts';
import {
  createJinkyGifStoryStoryboardTaskPlan,
  createJinkyRenderStudioEditTaskPlan,
} from '../server/services/jinky-studio-task-plans.ts';
import { proposeJinkyAllInOneDag, validateJinkyTaskPlan } from '../server/services/jinky-task-orchestrator.ts';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const TINY_PNG_URL = `data:image/png;base64,${TINY_PNG.toString('base64')}`;
const SOURCE_UUID = '11111111-2222-4333-8444-555555555555';

function makeFakeAsset(overrides: Partial<CreativeAssetPublicRecord> = {}): CreativeAssetPublicRecord {
  return {
    schemaVersion: 1,
    assetId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
    version: 1,
    name: 'Derived test image',
    originalFileName: 'render-studio-edit.png',
    mediaFamily: 'image',
    mimeType: 'image/png',
    extension: '.png',
    sizeBytes: TINY_PNG.length,
    sha256: '0'.repeat(64),
    origin: 'derived',
    source: { studio: 'render-studio', jobId: 'edit-node', operation: 'image-edit' },
    technical: {},
    licensing: { status: 'unverified', warning: 'Test warning.' },
    registeredAt: '2026-12-21T00:00:00.000Z',
    modifiedAt: '2026-12-21T00:00:00.000Z',
    availability: 'available',
    ...overrides,
  } as CreativeAssetPublicRecord;
}

test('validateRenderStudioEditInputs enforces bounded parameters and rejects unknown keys', () => {
  const defaults = validateRenderStudioEditInputs({ prompt: '  Sharpen lighting  ' });
  assert.equal(defaults.prompt, 'Sharpen lighting');
  assert.equal(defaults.width, 768);
  assert.equal(defaults.height, 768);
  assert.equal(defaults.steps, 12);
  assert.equal(defaults.cfg, 5);
  assert.equal(defaults.denoisingStrength, 0.55);
  assert.equal(defaults.enableHr, false);
  assert.equal(defaults.hrScale, 1.5);

  const explicit = validateRenderStudioEditInputs({
    prompt: 'Painterly sky',
    negativePrompt: 'blurry',
    width: 512,
    height: 640,
    steps: 20,
    cfg: 7.5,
    seed: 12345,
    denoisingStrength: 0.4,
    enableHr: true,
    hrScale: 1.75,
    samplerName: 'DPM++ 2M',
    scheduler: 'Karras',
  });
  assert.equal(explicit.seed, 12345);
  assert.equal(explicit.samplerName, 'DPM++ 2M');

  assert.throws(() => validateRenderStudioEditInputs({}), /prompt/);
  assert.throws(() => validateRenderStudioEditInputs({ prompt: 'ok', extra: true }), /accepts only/);
  assert.throws(() => validateRenderStudioEditInputs({ prompt: 'ok', width: 513 }), /multiple of 8/);
  assert.throws(() => validateRenderStudioEditInputs({ prompt: 'ok', denoisingStrength: 0.99 }), /denoisingStrength/);
  assert.throws(() => validateRenderStudioEditInputs({ prompt: 'ok', hrScale: 2.5 }), /hrScale/);
  assert.throws(() => validateRenderStudioEditInputs({ prompt: 'ok', steps: 41 }), /steps/);
  assert.throws(() => validateRenderStudioEditInputs({ prompt: 'ok', cfg: 25 }), /CFG/);
  assert.throws(() => validateRenderStudioEditInputs({ prompt: 'ok', seed: -1 }), /seed/);
});

test('createJinkyRenderStudioEditExecutor supports img2img with pinned parent lineage and Hires.fix mode', async () => {
  assert.throws(() => createJinkyRenderStudioEditExecutor('https://example.com'), /loopback/);

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pf-edit-test-'));
  const sourcePath = path.join(tempDir, 'src.png');
  await fs.writeFile(sourcePath, TINY_PNG);

  try {
    let capturedBody: Record<string, any> | undefined;
    let capturedMeta: Record<string, any> | undefined;

    const fakeFetch: typeof fetch = async (_url, init) => {
      capturedBody = JSON.parse(String(init?.body || '{}'));
      return new Response(JSON.stringify({ images: [TINY_PNG_URL], imageDataUrl: TINY_PNG_URL, seed: 77 }), { status: 200 });
    };
    const fakeRegister = async (_bytes: Buffer, details: Record<string, unknown>) => {
      capturedMeta = details;
      return makeFakeAsset({ parent: details.parent as CreativeAssetPublicRecord['parent'] });
    };
    const fakeResolve = async () => ({
      filePath: sourcePath,
      record: makeFakeAsset({ assetId: SOURCE_UUID, version: 2, origin: 'generated' }),
    });

    const executor = createJinkyRenderStudioEditExecutor('http://127.0.0.1:3000', fakeFetch, fakeRegister as any, fakeResolve as any);
    const messages: string[] = [];

    // Requires source image when enableHr is false
    await assert.rejects(
      () => executor(
        { id: 'n0', capabilityId: 'render-studio', operation: 'image-edit', purpose: 'edit', dependsOn: [], inputAssets: [], outputFormats: ['png'], inputs: { prompt: 'edit me' } },
        { dependencyResults: new Map(), onProgress: () => {} },
      ),
      /requires an exact-version source image/,
    );

    // img2img flow with exact-version source image
    const editResult = await executor(
      {
        id: 'n1',
        capabilityId: 'render-studio',
        operation: 'image-edit',
        purpose: 'img2img edit',
        dependsOn: [],
        inputAssets: [{ assetId: SOURCE_UUID, version: 2 }],
        outputFormats: ['png'],
        inputs: { prompt: 'Add golden sunlight', denoisingStrength: 0.45, enableHr: true },
      },
      { dependencyResults: new Map(), onProgress: msg => messages.push(msg) },
    ) as Record<string, any>;
    assert.equal(editResult.mode, 'img2img');
    assert.equal(editResult.seed, 77);
    assert.equal(capturedBody?.enableHr, false);
    assert.equal(capturedBody?.initImageDataUrl, TINY_PNG_URL);
    assert.equal(capturedMeta?.origin, 'derived');
    assert.deepEqual(capturedMeta?.parent, { assetId: SOURCE_UUID, version: 2 });
    assert.equal(capturedMeta?.licensing?.status, 'unverified');
    assert.ok(messages.length >= 2);

    // Hires.fix flow without source image
    const hrResult = await executor(
      {
        id: 'n2',
        capabilityId: 'render-studio',
        operation: 'image-edit',
        purpose: 'Hires.fix render',
        dependsOn: [],
        inputAssets: [],
        outputFormats: ['png'],
        inputs: { prompt: 'Detailed lighthouse', enableHr: true, hrScale: 1.5 },
      },
      { dependencyResults: new Map(), onProgress: msg => messages.push(msg) },
    ) as Record<string, any>;
    assert.equal(hrResult.mode, 'hires-fix');
    assert.equal(capturedBody?.enableHr, true);
    assert.equal(capturedBody?.initImageDataUrl, undefined);
    assert.equal(capturedMeta?.origin, 'generated');
    assert.equal(capturedMeta?.parent, undefined);

    // Rejects non-image source asset
    const audioExecutor = createJinkyRenderStudioEditExecutor(
      'http://127.0.0.1:3000',
      fakeFetch,
      fakeRegister as any,
      (async () => ({ filePath: sourcePath, record: makeFakeAsset({ mediaFamily: 'audio' }) })) as any,
    );
    await assert.rejects(
      () => audioExecutor(
        { id: 'n3', capabilityId: 'render-studio', operation: 'image-edit', purpose: 'bad', dependsOn: [], inputAssets: [{ assetId: SOURCE_UUID, version: 1 }], outputFormats: ['png'], inputs: { prompt: 'test' } },
        { dependencyResults: new Map(), onProgress: () => {} },
      ),
      /only image assets/,
    );
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});

test('validateGifStoryStoryboardInputs enforces safe defaults and bounds', () => {
  const defaults = validateGifStoryStoryboardInputs({ script: '  Scene 1: Dawn  ' });
  assert.equal(defaults.script, 'Scene 1: Dawn');
  assert.equal(defaults.generateFrames, false);
  assert.equal(defaults.width, 512);
  assert.equal(defaults.height, 512);
  assert.equal(defaults.seed, 424242);

  assert.throws(() => validateGifStoryStoryboardInputs({}), /script/);
  assert.throws(() => validateGifStoryStoryboardInputs({ script: 'ok', extra: 1 }), /accepts only/);
  assert.throws(() => validateGifStoryStoryboardInputs({ script: 'ok', generateFrames: 'yes' }), /boolean/);
  assert.throws(() => validateGifStoryStoryboardInputs({ script: 'ok', width: 300 }), /multiple of 64/);
  assert.throws(() => validateGifStoryStoryboardInputs({ script: 'ok', height: 832 }), /256 and 768/);
});

test('createJinkyGifStoryStoryboardExecutor strips source_path and handles spec-only and frame-generation modes', async () => {
  assert.throws(() => createJinkyGifStoryStoryboardExecutor('http://evil.example:3000'), /loopback/);

  const calls: Record<string, any>[] = [];
  const fakeFetch: typeof fetch = async (_url, init) => {
    calls.push(JSON.parse(String(init?.body || '{}')));
    return new Response(JSON.stringify({
      panels: [
        {
          id: 'p1',
          title: 'Opening',
          prompt: 'Lighthouse at dusk',
          media_type: 'image',
          source_path: 'C:\\secret\\local\\frame.png',
          source_url: calls.length === 2 ? '/storage/panels/p1.png' : '',
        },
      ],
    }), { status: 200 });
  };

  const executor = createJinkyGifStoryStoryboardExecutor('http://127.0.0.1:3000', fakeFetch);
  const specResult = await executor(
    { id: 'sb1', capabilityId: 'gif-story', operation: 'storyboard', purpose: 'Split script', dependsOn: [], inputAssets: [], outputFormats: ['png'], inputs: { script: 'Lighthouse scene' } },
    { dependencyResults: new Map(), onProgress: () => {} },
  ) as Record<string, any>;
  assert.equal(calls[0].generate_frames, false);
  assert.equal(calls[0].comfy_settings, undefined);
  assert.equal(specResult.panelCount, 1);
  assert.equal(specResult.generateFrames, false);
  assert.equal(specResult.panels[0].hasRenderedFrame, false);
  assert.doesNotMatch(JSON.stringify(specResult), /source_path|secret/);

  const frameResult = await executor(
    { id: 'sb2', capabilityId: 'gif-story', operation: 'storyboard', purpose: 'Render panels', dependsOn: [], inputAssets: [], outputFormats: ['png'], inputs: { script: 'Lighthouse scene', generateFrames: true, width: 512, height: 512 } },
    { dependencyResults: new Map(), onProgress: () => {} },
  ) as Record<string, any>;
  assert.equal(calls[1].generate_frames, true);
  assert.deepEqual(calls[1].comfy_settings, { video_engine: 'none', pre_purge_vram: false });
  assert.equal(frameResult.panels[0].hasRenderedFrame, true);
  assert.doesNotMatch(JSON.stringify(frameResult), /source_path|secret/);
});

test('new Render Studio edit and GIF Story storyboard task-plan builders and DAG rules validate cleanly', () => {
  const editPlan = createJinkyRenderStudioEditTaskPlan({
    prompt: 'Refine lighting on lighthouse',
    sourceAsset: { assetId: SOURCE_UUID, version: 1 },
    denoisingStrength: 0.4,
  });
  assert.equal(validateJinkyTaskPlan(editPlan).ok, true);

  const hrPlan = createJinkyRenderStudioEditTaskPlan({ prompt: 'High-res lighthouse', enableHr: true, hrScale: 1.5 });
  assert.equal(validateJinkyTaskPlan(hrPlan).ok, true);

  const sbPlan = createJinkyGifStoryStoryboardTaskPlan({ script: 'Act 1: Lighthouse\nAct 2: Storm' });
  assert.equal(validateJinkyTaskPlan(sbPlan).ok, true);

  const dag = proposeJinkyAllInOneDag(
    'Build a storyboard in GIF Story and then hires upscale an image in Render Studio',
    [
      { capabilityId: 'gif-story', operation: 'storyboard' },
      { capabilityId: 'render-studio', operation: 'image-edit' },
    ],
  );
  assert.equal(dag.ok, true);
  assert.equal(dag.allExecutorsRegistered, true);
  assert.deepEqual(dag.preview?.executionOrder, ['gif-storyboard', 'render-edit']);
});
