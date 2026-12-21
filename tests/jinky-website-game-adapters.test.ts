import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { buildStoredZipBuffer, isSafeZipEntryPath } from '../server/services/jinky-stored-zip.ts';
import {
  createJinkyWebsiteBuilderExecutor,
  validateJinkyWebsiteBuilderInputs,
} from '../server/services/jinky-website-builder-adapter.ts';
import {
  createJinkyGameBuilderExecutor,
  validateJinkyGameBuilderInputs,
} from '../server/services/jinky-game-starter-adapter.ts';
import {
  createJinkyGameBuilderTaskPlan,
  createJinkyWebsiteBuilderTaskPlan,
} from '../server/services/jinky-studio-task-plans.ts';
import { validateJinkyTaskPlan } from '../server/services/jinky-task-orchestrator.ts';
import type { CreativeAssetPublicRecord } from '../src/types/creativeAssets.ts';

function fakeAssetRecord(originalFileName: string, name: string, sizeBytes: number): CreativeAssetPublicRecord {
  return {
    assetId: '11111111-1111-4111-8111-111111111111',
    version: 1,
    schemaVersion: 1,
    name,
    originalFileName,
    mediaFamily: 'other',
    mimeType: 'application/zip',
    extension: '.zip',
    sizeBytes,
    sha256: 'a'.repeat(64),
    createdAt: new Date().toISOString(),
    registeredAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString(),
    source: { studio: 'test' },
    origin: 'generated',
    licensing: { status: 'unverified' },
  } as unknown as CreativeAssetPublicRecord;
}

test('buildStoredZipBuffer produces valid classic ZIP framing and rejects traversal paths', () => {
  assert.equal(isSafeZipEntryPath('index.html'), true);
  assert.equal(isSafeZipEntryPath('assets/hero.png'), true);
  assert.equal(isSafeZipEntryPath('../secret.txt'), false);
  assert.equal(isSafeZipEntryPath('/etc/passwd'), false);
  assert.equal(isSafeZipEntryPath('C:/windows/win.ini'), false);

  const zip = buildStoredZipBuffer([
    { name: 'index.html', data: Buffer.from('<h1>Hi</h1>', 'utf8') },
    { name: 'styles.css', data: Buffer.from('body{margin:0}', 'utf8') },
  ]);
  // Local file header signature PK\x03\x04
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  // End of central directory signature PK\x05\x06 at tail (no comment)
  assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50);
  assert.equal(zip.readUInt16LE(zip.length - 12), 2);
  assert.throws(() => buildStoredZipBuffer([{ name: '../bad.txt', data: Buffer.from('x') }]));
});

test('website-builder executor validates inputs, builds static site ZIP, and matches task plan validator', async () => {
  assert.throws(() => validateJinkyWebsiteBuilderInputs({ title: '' }));
  assert.throws(() => validateJinkyWebsiteBuilderInputs({ title: 'Test', extra: true }));

  const plan = createJinkyWebsiteBuilderTaskPlan({
    title: 'Whippet Studio',
    tagline: 'Clean creative showcase',
    theme: 'midnight',
    layout: 'cards',
  });
  const validated = validateJinkyTaskPlan(plan);
  assert.equal(validated.ok, true);

  let capturedSize = 0;
  let capturedEntries = false;
  const executor = createJinkyWebsiteBuilderExecutor(async (filePath, allowedRoot, details) => {
    const stat = await fs.stat(filePath);
    capturedSize = stat.size;
    assert.ok(filePath.startsWith(allowedRoot));
    const buf = await fs.readFile(filePath);
    capturedEntries = buf.includes(Buffer.from('index.html')) && buf.includes(Buffer.from('styles.css'));
    return fakeAssetRecord(details.originalFileName || 'site.zip', details.name || 'site', stat.size);
  });

  const progress: string[] = [];
  const result = await executor(plan.nodes[0], {
    dependencyResults: new Map(),
    onProgress: msg => progress.push(msg),
  }) as { fileCount: number; files: string[]; assets: unknown[]; bundledMediaCount: number };

  assert.ok(capturedSize > 100);
  assert.equal(capturedEntries, true);
  assert.equal(result.fileCount, 2);
  assert.deepEqual(result.files, ['index.html', 'styles.css']);
  assert.equal(result.bundledMediaCount, 0);
  assert.equal(result.assets.length, 1);
  assert.ok(progress.length >= 2);
});

test('game-builder executor validates inputs, builds brick-breaker ZIP with pinned media, and matches task plan validator', async () => {
  assert.throws(() => validateJinkyGameBuilderInputs({ template: 'invalid-template' }));
  assert.throws(() => validateJinkyGameBuilderInputs({ speedScale: 5 }));

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pf-game-test-'));
  const imgPath = path.join(tempDir, 'paddle.png');
  await fs.writeFile(imgPath, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));

  try {
    const plan = createJinkyGameBuilderTaskPlan({
      template: 'brick-breaker',
      title: 'Neon Bricks',
      palette: 'crimson',
      difficulty: 'hard',
      speedScale: 1.25,
      objectiveCount: 16,
      inputAssets: [{ assetId: '22222222-2222-4222-8222-222222222222', version: 2 }],
    });
    const validated = validateJinkyTaskPlan(plan);
    assert.equal(validated.ok, true);

    const executor = createJinkyGameBuilderExecutor(
      async (filePath, _allowedRoot, details) => {
        const buf = await fs.readFile(filePath);
        assert.ok(buf.includes(Buffer.from('game.js')));
        assert.ok(buf.includes(Buffer.from('assets/player.png')));
        assert.equal(details.parent?.assetId, '22222222-2222-4222-8222-222222222222');
        assert.equal(details.parent?.version, 2);
        return fakeAssetRecord(details.originalFileName || 'game.zip', details.name || 'game', buf.length);
      },
      async (assetId, version) => ({
        filePath: imgPath,
        record: {
          ...fakeAssetRecord('paddle.png', 'Paddle sprite', 8),
          assetId,
          version,
          mediaFamily: 'image',
          mimeType: 'image/png',
          extension: '.png',
        },
      }),
    );

    const result = await executor(plan.nodes[0], {
      dependencyResults: new Map(),
      onProgress: () => undefined,
    }) as { template: string; fileCount: number; bundledMediaCount: number; files: string[] };

    assert.equal(result.template, 'brick-breaker');
    assert.equal(result.bundledMediaCount, 1);
    assert.ok(result.files.includes('index.html'));
    assert.ok(result.files.includes('game.js'));
    assert.ok(result.files.includes('assets/player.png'));
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
});
