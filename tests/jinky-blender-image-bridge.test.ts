import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  decodeImageDataUrl,
  resolveBlenderJobFilePath,
  sanitizeBlenderStem,
  sendImageStudioAssetToBlender,
  validateImageToBlenderOptions,
} from '../server/services/jinky-blender-image-bridge.ts';

// 1x1 valid transparent PNG
const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test('sanitizeBlenderStem strips extensions and unsafe characters', () => {
  assert.equal(sanitizeBlenderStem('my knight! v1.png'), 'my_knight_v1');
  assert.equal(sanitizeBlenderStem('../../../evil.glb'), 'evil');
  assert.equal(sanitizeBlenderStem(''), 'image_studio_asset');
});

test('decodeImageDataUrl validates magic bytes and rejects bogus payloads', () => {
  const decoded = decodeImageDataUrl(TINY_PNG_DATA_URL);
  assert.equal(decoded.mime, 'image/png');
  assert.equal(decoded.ext, '.png');
  assert.ok(decoded.buffer.length > 0);

  assert.throws(() => decodeImageDataUrl('data:image/png;base64,bm90LWEtcG5n'), /valid PNG/i);
  assert.throws(() => decodeImageDataUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='), /PNG, JPEG, or WebP/i);
});

test('validateImageToBlenderOptions enforces bounded values and forces .blend on sculpt_reference', () => {
  const opts = validateImageToBlenderOptions({
    imageDataUrl: TINY_PNG_DATA_URL,
    name: 'Hero Concept',
    mode: 'sculpt_reference',
    heightMeters: 2.1,
    saveBlend: false,
  });
  assert.equal(opts.mode, 'sculpt_reference');
  assert.equal(opts.stem, 'Hero_Concept');
  assert.equal(opts.heightMeters, 2.1);
  assert.equal(opts.saveBlend, true);

  assert.throws(
    () => validateImageToBlenderOptions({ imageDataUrl: TINY_PNG_DATA_URL, mode: 'magic_auto_rig' as any }),
    /Unsupported Blender import mode/i,
  );
  assert.throws(
    () => validateImageToBlenderOptions({ imageDataUrl: TINY_PNG_DATA_URL, heightMeters: 50 }),
    /Height must be between/i,
  );
});

test('resolveBlenderJobFilePath blocks path traversal and disallowed extensions', () => {
  const id = '11111111-2222-4333-8444-555555555555';
  const ok = resolveBlenderJobFilePath(id, 'hero.glb');
  assert.ok(ok.endsWith(path.join(id, 'hero.glb')));

  assert.throws(() => resolveBlenderJobFilePath('../bad', 'hero.glb'), /Invalid Blender job ID/i);
  assert.throws(() => resolveBlenderJobFilePath(id, '../../secret.glb'), /Invalid Blender artifact filename/i);
  assert.throws(() => resolveBlenderJobFilePath(id, 'script.py'), /Invalid Blender artifact filename/i);
});

test('sendImageStudioAssetToBlender stages image honestly when Blender is unavailable', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pf-blender-img-'));
  try {
    const result = await sendImageStudioAssetToBlender(
      {
        imageDataUrl: TINY_PNG_DATA_URL,
        name: 'knight_front',
        mode: 'reference_plane',
        heightMeters: 1.8,
      },
      {
        jobsRoot: tmpDir,
        resolveBlender: async () => ({ ok: false, reason: 'BLENDER_PATH not set' }),
      },
    );
    assert.equal(result.ok, true);
    assert.equal(result.blenderAvailable, false);
    assert.equal(result.blenderExecuted, false);
    assert.equal(result.glbFilename, undefined);
    assert.equal(result.pngFilename, 'knight_front.png');
    const saved = await fs.stat(path.join(tmpDir, result.jobId, 'knight_front.png'));
    assert.ok(saved.isFile() && saved.size > 0);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
