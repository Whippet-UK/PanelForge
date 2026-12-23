import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';
import {
  createJinkyCreativeAssetVerifyExecutor,
  validateJinkyCreativeAssetVerifyInputs,
} from '../server/services/jinky-creative-asset-verify-adapter.ts';

const node = (inputs: unknown) => ({
  id: 'asset-verify',
  capabilityId: 'creative-asset-read',
  operation: 'verify-asset',
  purpose: 'Verify SHA-256 integrity of a shared asset version.',
  dependsOn: [],
  inputAssets: [],
  outputFormats: ['verification'],
  inputs,
}) as JinkyTaskPlanNode;

const digest = 'a'.repeat(64);
const otherDigest = 'b'.repeat(64);

test('validates strict assetId and version inputs', () => {
  assert.deepEqual(validateJinkyCreativeAssetVerifyInputs({ assetId: 'hero-banner_1', version: 2 }), {
    assetId: 'hero-banner_1',
    version: 2,
  });
  assert.throws(() => validateJinkyCreativeAssetVerifyInputs({ assetId: '../escape', version: 1 }), /valid assetId/);
  assert.throws(() => validateJinkyCreativeAssetVerifyInputs({ assetId: 'hero', version: 0 }), /positive integer/);
  assert.throws(() => validateJinkyCreativeAssetVerifyInputs({ assetId: 'hero', version: 1, extra: true }), /does not accept input field/);
});

test('enforces loopback origin, returns safe verified digest, and strips unexpected fields', async () => {
  assert.throws(() => createJinkyCreativeAssetVerifyExecutor('https://127.0.0.1:3000'), /loopback/);
  assert.throws(() => createJinkyCreativeAssetVerifyExecutor('http://example.com'), /loopback/);

  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const executor = createJinkyCreativeAssetVerifyExecutor('http://127.0.0.1:3000', async (input, init) => {
    calls.push({ url: String(input), init });
    return new Response(JSON.stringify({
      valid: true,
      assetId: 'hero-banner',
      version: 3,
      expectedSha256: digest,
      actualSha256: digest,
      storagePath: 'C:/private/assets/hero.png',
    }), { status: 200 });
  });

  const progress: string[] = [];
  const result = await executor(node({ assetId: 'hero-banner', version: 3 }), {
    dependencyResults: new Map(),
    onProgress: (message) => progress.push(message),
  }) as any;

  assert.equal(calls[0].url, 'http://127.0.0.1:3000/api/creative-assets/hero-banner/3/verify');
  assert.equal(calls[0].init?.method, 'GET');
  assert.equal(calls[0].init?.cache, 'no-store');
  assert.equal(result.verification.valid, true);
  assert.equal(result.verification.expectedSha256, digest);
  assert.equal(result.verification.actualSha256, digest);
  assert.equal(JSON.stringify(result).includes('storagePath'), false);
  assert.equal(JSON.stringify(result).includes('C:/private'), false);
  assert.equal(progress.length, 2);
});

test('reports hash mismatch and missing assets cleanly and rejects inconsistent valid responses', async () => {
  const mismatch = createJinkyCreativeAssetVerifyExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({
      valid: false,
      assetId: 'hero-banner',
      version: 2,
      expectedSha256: digest,
      actualSha256: otherDigest,
    }), { status: 409 }));
  const mismatchResult = await mismatch(node({ assetId: 'hero-banner', version: 2 }), {
    dependencyResults: new Map(),
    onProgress: () => undefined,
  }) as any;
  assert.equal(mismatchResult.verification.valid, false);
  assert.match(mismatchResult.verification.reason, /failed SHA-256/i);

  const inconsistent = createJinkyCreativeAssetVerifyExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({
      valid: true,
      expectedSha256: digest,
      actualSha256: otherDigest,
    }), { status: 200 }));
  await assert.rejects(
    inconsistent(node({ assetId: 'hero-banner', version: 2 }), { dependencyResults: new Map(), onProgress: () => undefined }),
    /inconsistent SHA-256/,
  );

  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    mismatch(node({ assetId: 'hero-banner', version: 2 }), { dependencyResults: new Map(), onProgress: () => undefined, signal: controller.signal }),
    /cancelled before dispatch/i,
  );
});
