import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';
import {
  createJinkyCreativeAssetInspectExecutor,
  validateJinkyCreativeAssetInspectInputs,
} from '../server/services/jinky-creative-asset-inspect-adapter.ts';

const node = (inputs: unknown) => ({
  id: 'asset-inspect',
  capabilityId: 'creative-asset-read',
  operation: 'inspect-assets',
  purpose: 'List shared creative assets.',
  dependsOn: [],
  inputAssets: [],
  outputFormats: ['asset-reference'],
  inputs,
}) as JinkyTaskPlanNode;

test('validates bounded creative asset inspection filters and rejects unknown keys', () => {
  assert.deepEqual(validateJinkyCreativeAssetInspectInputs({}), { limit: 25 });
  assert.deepEqual(
    validateJinkyCreativeAssetInspectInputs({ mediaFamily: 'image', sourceStudio: 'image-studio', projectId: 'proj_1', search: 'logo', limit: 10 }),
    { mediaFamily: 'image', sourceStudio: 'image-studio', projectId: 'proj_1', search: 'logo', limit: 10 },
  );
  assert.throws(() => validateJinkyCreativeAssetInspectInputs({ path: 'C:/secret' }), /does not accept input field/);
  assert.throws(() => validateJinkyCreativeAssetInspectInputs({ mediaFamily: 'executable' }), /mediaFamily/);
  assert.throws(() => validateJinkyCreativeAssetInspectInputs({ limit: 500 }), /between 1 and 50/);
});

test('enforces loopback origin, forwards safe query filters, and strips storage paths', async () => {
  assert.throws(() => createJinkyCreativeAssetInspectExecutor('https://127.0.0.1:3000'), /loopback/);
  assert.throws(() => createJinkyCreativeAssetInspectExecutor('http://example.com'), /loopback/);

  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const executor = createJinkyCreativeAssetInspectExecutor('http://127.0.0.1:3000', async (input, init) => {
    calls.push({ url: String(input), init });
    return new Response(JSON.stringify({
      schemaVersion: 1,
      assets: [
        {
          assetId: 'asset-01',
          version: 2,
          name: 'Hero Banner',
          mediaFamily: 'image',
          mimeType: 'image/png',
          sizeBytes: 42123,
          originalFileName: 'hero.png',
          registeredAt: '2026-12-19T00:00:00.000Z',
          sha256: 'a'.repeat(64),
          source: { studio: 'image-studio', projectId: 'proj_1' },
          storagePath: 'C:/private/assets/hero.png',
          internalNote: 'must not leak',
        },
        {
          assetId: 'asset-02',
          version: 1,
          name: 'Secondary Banner',
          mediaFamily: 'image',
          mimeType: 'image/png',
          sizeBytes: 12000,
          originalFileName: 'hero-2.png',
          registeredAt: '2026-12-18T00:00:00.000Z',
          source: { studio: 'image-studio' },
        },
      ],
    }), { status: 200 });
  });

  const progress: string[] = [];
  const result = await executor(node({ mediaFamily: 'image', limit: 1 }), {
    dependencyResults: new Map(),
    onProgress: (message) => progress.push(message),
  }) as any;

  assert.equal(calls[0].url, 'http://127.0.0.1:3000/api/creative-assets?mediaFamily=image');
  assert.equal(calls[0].init?.method, 'GET');
  assert.equal(calls[0].init?.cache, 'no-store');
  assert.equal(result.assets.length, 1);
  assert.equal(result.totalMatched, 2);
  assert.equal(result.truncated, true);
  assert.equal(result.assets[0].assetId, 'asset-01');
  assert.equal(result.assets[0].sourceStudio, 'image-studio');
  assert.equal(result.assets[0].sourceProjectId, 'proj_1');
  assert.equal(JSON.stringify(result).includes('storagePath'), false);
  assert.equal(JSON.stringify(result).includes('C:/private'), false);
  assert.equal(JSON.stringify(result).includes('must not leak'), false);
  assert.equal(progress.length, 2);
});

test('rejects oversized responses, malformed records, and pre-dispatch cancellation', async () => {
  const oversized = createJinkyCreativeAssetInspectExecutor('http://127.0.0.1:3000', async () =>
    new Response(' '.repeat(128 * 1024 + 1), { status: 200 }));
  await assert.rejects(
    oversized(node({}), { dependencyResults: new Map(), onProgress: () => undefined }),
    /larger than the inspection limit/,
  );

  const malformed = createJinkyCreativeAssetInspectExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({ schemaVersion: 1, assets: 'bad' }), { status: 200 }));
  await assert.rejects(
    malformed(node({}), { dependencyResults: new Map(), onProgress: () => undefined }),
    /malformed asset records/,
  );

  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    malformed(node({}), { dependencyResults: new Map(), onProgress: () => undefined, signal: controller.signal }),
    /cancelled before dispatch/,
  );
});
