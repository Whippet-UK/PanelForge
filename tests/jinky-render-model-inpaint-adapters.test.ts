import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { CreativeAssetPublicRecord } from '../src/types/creativeAssets.ts';
import {
  createJinkyRenderStudioSetModelExecutor,
  validateRenderStudioSetModelInputs,
} from '../server/services/jinky-render-studio-model-adapter.ts';
import {
  createJinkyRenderStudioInpaintExecutor,
  validateRenderStudioInpaintInputs,
} from '../server/services/jinky-render-studio-inpaint-adapter.ts';
import {
  createJinkyRenderStudioInpaintTaskPlan,
  createJinkyRenderStudioSetModelTaskPlan,
} from '../server/services/jinky-studio-task-plans.ts';
import { proposeJinkyAllInOneDag, validateJinkyTaskPlan } from '../server/services/jinky-task-orchestrator.ts';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const TINY_PNG_URL = `data:image/png;base64,${TINY_PNG.toString('base64')}`;
const SOURCE_UUID = '11111111-2222-4333-8444-555555555555';
const MASK_UUID = '66666666-7777-4888-8999-000000000000';

function fakeAsset(overrides: Partial<CreativeAssetPublicRecord> = {}): CreativeAssetPublicRecord {
  return {
    schemaVersion: 1,
    assetId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
    version: 1,
    name: 'Test image',
    originalFileName: 'render-studio-inpaint.png',
    mediaFamily: 'image',
    mimeType: 'image/png',
    extension: '.png',
    sizeBytes: TINY_PNG.length,
    sha256: '0'.repeat(64),
    origin: 'derived',
    source: { studio: 'render-studio', jobId: 'node', operation: 'inpaint' },
    technical: {},
    licensing: { status: 'unverified', warning: 'Test warning.' },
    registeredAt: '2026-12-21T00:00:00.000Z',
    modifiedAt: '2026-12-21T00:00:00.000Z',
    availability: 'available',
    ...overrides,
  } as CreativeAssetPublicRecord;
}

test('validateRenderStudioSetModelInputs and executor switch checkpoints safely on loopback', async () => {
  assert.deepEqual(validateRenderStudioSetModelInputs({ model: '  juggernautXL.safetensors  ' }), {
    model: 'juggernautXL.safetensors',
  });
  assert.throws(() => validateRenderStudioSetModelInputs({}), /model/);
  assert.throws(() => validateRenderStudioSetModelInputs({ model: 'bad\nname' }), /safe checkpoint/);
  assert.throws(() => validateRenderStudioSetModelInputs({ model: 'ok', extra: true }), /accepts only/);
  assert.throws(() => createJinkyRenderStudioSetModelExecutor('https://evil.example'), /loopback/);

  let sentBody: Record<string, any> | undefined;
  const executor = createJinkyRenderStudioSetModelExecutor('http://127.0.0.1:3000', async (_url, init) => {
    sentBody = JSON.parse(String(init?.body || '{}'));
    return new Response(JSON.stringify({ ok: true, activeModel: sentBody?.model }), { status: 200 });
  });
  const result = await executor(
    { id: 'm1', capabilityId: 'render-studio', operation: 'set-model', purpose: 'Switch model', dependsOn: [], inputAssets: [], outputFormats: ['status'], inputs: { model: 'juggernautXL.safetensors' } },
    { dependencyResults: new Map(), onProgress: () => {} },
  ) as Record<string, any>;
  assert.equal(sentBody?.model, 'juggernautXL.safetensors');
  assert.equal(result.activeModel, 'juggernautXL.safetensors');
});

test('validateRenderStudioInpaintInputs and executor enforce dual pinned assets and PNG mask validation', async () => {
  assert.throws(() => validateRenderStudioInpaintInputs({}), /prompt/);
  assert.throws(() => validateRenderStudioInpaintInputs({ prompt: 'ok', maskBlur: 40 }), /maskBlur/);
  assert.throws(() => validateRenderStudioInpaintInputs({ prompt: 'ok', inpaintingFill: 5 }), /inpaintingFill/);
  assert.throws(() => createJinkyRenderStudioInpaintExecutor('http://remote.host:3000'), /loopback/);

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pf-inpaint-test-'));
  const srcPath = path.join(tempDir, 'src.png');
  const maskPath = path.join(tempDir, 'mask.png');
  const badMaskPath = path.join(tempDir, 'bad.txt');
  await fs.writeFile(srcPath, TINY_PNG);
  await fs.writeFile(maskPath, TINY_PNG);
  await fs.writeFile(badMaskPath, Buffer.from('not-a-png'));

  try {
    let sentBody: Record<string, any> | undefined;
    let savedMeta: Record<string, any> | undefined;
    const executor = createJinkyRenderStudioInpaintExecutor(
      'http://127.0.0.1:3000',
      async (_url, init) => {
        sentBody = JSON.parse(String(init?.body || '{}'));
        return new Response(JSON.stringify({ images: [TINY_PNG_URL], imageDataUrl: TINY_PNG_URL, seed: 91 }), { status: 200 });
      },
      (async (_bytes: Buffer, details: Record<string, unknown>) => {
        savedMeta = details;
        return fakeAsset({ parent: details.parent as CreativeAssetPublicRecord['parent'] });
      }) as any,
      (async (assetId: string) => ({
        filePath: assetId === SOURCE_UUID ? srcPath : maskPath,
        record: fakeAsset({ assetId, version: 1, origin: 'generated' }),
      })) as any,
    );

    // Requires both assets
    await assert.rejects(
      () => executor(
        { id: 'i0', capabilityId: 'render-studio', operation: 'inpaint', purpose: 'bad', dependsOn: [], inputAssets: [{ assetId: SOURCE_UUID, version: 1 }], outputFormats: ['png'], inputs: { prompt: 'fix sky' } },
        { dependencyResults: new Map(), onProgress: () => {} },
      ),
      /exactly two pinned input assets/,
    );

    const okResult = await executor(
      {
        id: 'i1',
        capabilityId: 'render-studio',
        operation: 'inpaint',
        purpose: 'inpaint',
        dependsOn: [],
        inputAssets: [{ assetId: SOURCE_UUID, version: 1 }, { assetId: MASK_UUID, version: 1 }],
        outputFormats: ['png'],
        inputs: { prompt: 'Replace sky with aurora', denoisingStrength: 0.7, maskBlur: 8, inpaintingFill: 2 },
      },
      { dependencyResults: new Map(), onProgress: () => {} },
    ) as Record<string, any>;
    assert.equal(okResult.seed, 91);
    assert.equal(sentBody?.initImageDataUrl, TINY_PNG_URL);
    assert.equal(sentBody?.maskDataUrl, TINY_PNG_URL);
    assert.equal(sentBody?.maskBlur, 8);
    assert.equal(sentBody?.inpaintingFill, 2);
    assert.deepEqual(savedMeta?.parent, { assetId: SOURCE_UUID, version: 1 });
    assert.equal(savedMeta?.licensing?.status, 'unverified');

    // Rejects non-PNG mask bytes
    const badMaskExec = createJinkyRenderStudioInpaintExecutor(
      'http://127.0.0.1:3000',
      async () => new Response('{}'),
      (async () => fakeAsset()) as any,
      (async (assetId: string) => ({
        filePath: assetId === SOURCE_UUID ? srcPath : badMaskPath,
        record: fakeAsset({ assetId, version: 1 }),
      })) as any,
    );
    await assert.rejects(
      () => badMaskExec(
        { id: 'i2', capabilityId: 'render-studio', operation: 'inpaint', purpose: 'bad mask', dependsOn: [], inputAssets: [{ assetId: SOURCE_UUID, version: 1 }, { assetId: MASK_UUID, version: 1 }], outputFormats: ['png'], inputs: { prompt: 'test' } },
        { dependencyResults: new Map(), onProgress: () => {} },
      ),
      /valid PNG file/,
    );
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});

test('Render Studio set-model and inpaint task-plan builders and DAG rules validate cleanly', () => {
  assert.equal(validateJinkyTaskPlan(createJinkyRenderStudioSetModelTaskPlan({ model: 'model.safetensors' })).ok, true);
  assert.equal(validateJinkyTaskPlan(createJinkyRenderStudioInpaintTaskPlan({
    prompt: 'Replace background',
    sourceAsset: { assetId: SOURCE_UUID, version: 1 },
    maskAsset: { assetId: MASK_UUID, version: 1 },
  })).ok, true);

  const dag = proposeJinkyAllInOneDag(
    'Switch checkpoint in Render Studio and then inpaint an image in Render Studio',
    [
      { capabilityId: 'render-studio', operation: 'set-model' },
      { capabilityId: 'render-studio', operation: 'inpaint' },
    ],
  );
  assert.equal(dag.ok, true);
  assert.equal(dag.allExecutorsRegistered, true);
  assert.deepEqual(dag.preview?.executionOrder, ['render-set-model', 'render-inpaint']);
});
