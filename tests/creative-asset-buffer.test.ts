import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { registerCreativeAssetBuffer, resolveCreativeAssetFile } from '../server/services/creative-asset-services.ts';

const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

test('registers generated PNG bytes as a versioned shared asset with SHA-256 integrity', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-creative-assets-'));
  const previous = process.env.PANELFORGE_CREATIVE_ASSETS_DIR;
  process.env.PANELFORGE_CREATIVE_ASSETS_DIR = root;
  try {
    const bytes = Buffer.concat([pngHeader, Buffer.from('test-png-payload')]);
    const asset = await registerCreativeAssetBuffer(bytes, {
      name: 'Jinky generated still',
      mediaFamily: 'image',
      source: { studio: 'image-studio', operation: 'generate' },
      origin: 'generated',
      originalFileName: 'comfy-output.png',
      technical: { width: 1024, height: 1024 },
    });
    assert.equal(asset.version, 1);
    assert.equal(asset.mimeType, 'image/png');
    assert.equal(asset.source.studio, 'image-studio');
    assert.equal(asset.origin, 'generated');
    assert.equal(asset.sha256.length, 64);
    const resolved = await resolveCreativeAssetFile(asset.assetId, asset.version);
    assert.deepEqual(await fs.readFile(resolved.filePath), bytes);
    assert.equal(resolved.record.sha256, asset.sha256);
  } finally {
    if (previous === undefined) delete process.env.PANELFORGE_CREATIVE_ASSETS_DIR;
    else process.env.PANELFORGE_CREATIVE_ASSETS_DIR = previous;
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('rejects non-PNG, empty and unsupported generated asset buffers', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-creative-assets-invalid-'));
  const previous = process.env.PANELFORGE_CREATIVE_ASSETS_DIR;
  process.env.PANELFORGE_CREATIVE_ASSETS_DIR = root;
  const details = { mediaFamily: 'image' as const, source: { studio: 'image-studio' }, origin: 'generated' as const };
  try {
    await assert.rejects(registerCreativeAssetBuffer(Buffer.from('not a png'), details), /PNG signature/);
    await assert.rejects(registerCreativeAssetBuffer(Buffer.alloc(0), details), /non-empty/);
    await assert.rejects(registerCreativeAssetBuffer(Buffer.concat([pngHeader, Buffer.from('x')]), { ...details, origin: 'imported' as any }), /generated image assets only/);
  } finally {
    if (previous === undefined) delete process.env.PANELFORGE_CREATIVE_ASSETS_DIR;
    else process.env.PANELFORGE_CREATIVE_ASSETS_DIR = previous;
    await fs.rm(root, { recursive: true, force: true });
  }
});
