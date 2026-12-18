import test from 'node:test';
import assert from 'node:assert/strict';
import { createJinkyCreativeAssetVerifyExecutor } from '../server/services/jinky-creative-asset-task-adapter.ts';

const assetReference = { assetId: '11111111-1111-4111-8111-111111111111', version: 1 };
const node = {
  id: 'verify', capabilityId: 'creative-asset-verification', operation: 'verify',
  purpose: 'Verify the exact dependency asset.', dependsOn: ['generate'], inputAssets: [],
  outputFormats: ['asset-reference'], inputs: {},
} as any;

test('verifies one exact dependency asset and returns integrity metadata only', async () => {
  const progress: string[] = [];
  const executor = createJinkyCreativeAssetVerifyExecutor(async (assetId, version) => ({
    record: {
      assetId, version, name: 'generated.png', sha256: 'a'.repeat(64),
      sizeBytes: 2048, mediaFamily: 'image',
    },
    filePath: 'C:/PanelForge/creative-assets/generated.png',
  } as any));
  const result = await executor(node, {
    dependencyResults: new Map([['generate', { assetReferences: [assetReference] }]]),
    onProgress: message => progress.push(message),
  });
  assert.deepEqual((result as any).assetReferences, [assetReference]);
  assert.equal((result as any).verified, true);
  assert.equal((result as any).asset.sha256, 'a'.repeat(64));
  assert.equal('filePath' in (result as any), false);
  assert.equal(progress.length, 2);
});

test('rejects missing, multiple or invalid dependency asset references', async () => {
  const executor = createJinkyCreativeAssetVerifyExecutor(async () => { throw new Error('Should not resolve an invalid reference.'); });
  await assert.rejects(executor(node, { dependencyResults: new Map(), onProgress: () => undefined }), /exactly one/);
  await assert.rejects(executor(node, {
    dependencyResults: new Map([['generate', { assetReferences: [assetReference, assetReference] }]]),
    onProgress: () => undefined,
  }), /exactly one/);
  await assert.rejects(executor(node, {
    dependencyResults: new Map([['generate', { assetReferences: [{ assetId: '../outside', version: 1 }] }]]),
    onProgress: () => undefined,
  }), /invalid exact creative asset reference/);
});

test('does not access asset storage after cancellation', async () => {
  let calls = 0;
  const executor = createJinkyCreativeAssetVerifyExecutor(async () => {
    calls += 1;
    throw new Error('Unexpected storage access.');
  });
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(executor(node, {
    signal: controller.signal,
    dependencyResults: new Map([['generate', { assetReferences: [assetReference] }]]),
    onProgress: () => undefined,
  }), /cancelled before it started/);
  assert.equal(calls, 0);
});
