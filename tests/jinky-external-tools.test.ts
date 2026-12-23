import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  isExternalToolId,
  resolveExternalToolPath,
  resolvePhaserLibraryStatus,
} from '../server/services/jinky-external-tools.ts';

async function withTempDir<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-ext-tools-'));
  try {
    return await fn(dir);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

test('isExternalToolId accepts only allowlisted creative tool IDs', () => {
  assert.equal(isExternalToolId('blender'), true);
  assert.equal(isExternalToolId('godot'), true);
  assert.equal(isExternalToolId('pixelorama'), true);
  assert.equal(isExternalToolId('krita'), true);
  assert.equal(isExternalToolId('vscode'), true);
  assert.equal(isExternalToolId('cmd'), false);
  assert.equal(isExternalToolId('powershell'), false);
  assert.equal(isExternalToolId(''), false);
  assert.equal(isExternalToolId(null), false);
});

test('resolveExternalToolPath rejects relative GODOT_PATH', async () => {
  const prev = process.env.GODOT_PATH;
  process.env.GODOT_PATH = 'Tools/Godot';
  try {
    const res = await resolveExternalToolPath('godot');
    assert.equal(res.ok, false);
    if (!res.ok) assert.match(res.reason, /absolute/i);
  } finally {
    if (prev === undefined) delete process.env.GODOT_PATH;
    else process.env.GODOT_PATH = prev;
  }
});

test('resolveExternalToolPath finds GUI Godot executable in directory and skips _console', async () => {
  await withTempDir(async (dir) => {
    const consoleExe = path.join(dir, 'Godot_v4.8-stable_win64_console.exe');
    const guiExe = path.join(dir, 'Godot_v4.8-stable_win64.exe');
    await fs.writeFile(consoleExe, '');
    await fs.writeFile(guiExe, '');
    const prev = process.env.GODOT_PATH;
    process.env.GODOT_PATH = dir;
    try {
      const res = await resolveExternalToolPath('godot');
      assert.equal(res.ok, true);
      if (res.ok) {
        assert.equal(res.executablePath, guiExe);
        assert.equal(res.source, 'env-dir');
      }
    } finally {
      if (prev === undefined) delete process.env.GODOT_PATH;
      else process.env.GODOT_PATH = prev;
    }
  });
});

test('resolvePhaserLibraryStatus detects phaser.min.js under public/vendor/phaser/', async () => {
  await withTempDir(async (repoRoot) => {
    const prev = process.env.PHASER_JS_PATH;
    delete process.env.PHASER_JS_PATH;
    try {
      const empty = await resolvePhaserLibraryStatus(repoRoot);
      assert.equal(empty.available, false);

      const vendorDir = path.join(repoRoot, 'public', 'vendor', 'phaser');
      await fs.mkdir(vendorDir, { recursive: true });
      const phaserPath = path.join(vendorDir, 'phaser.min.js');
      await fs.writeFile(phaserPath, '/* phaser stub */');

      const found = await resolvePhaserLibraryStatus(repoRoot);
      assert.equal(found.available, true);
      assert.equal(found.fileName, 'phaser.min.js');
      assert.equal(found.publicUrl, '/vendor/phaser/phaser.min.js');
      assert.equal(found.source, 'public-vendor');
    } finally {
      if (prev === undefined) delete process.env.PHASER_JS_PATH;
      else process.env.PHASER_JS_PATH = prev;
    }
  });
});

test('resolvePhaserLibraryStatus rejects relative PHASER_JS_PATH', async () => {
  const prev = process.env.PHASER_JS_PATH;
  process.env.PHASER_JS_PATH = 'vendor/phaser.min.js';
  try {
    const res = await resolvePhaserLibraryStatus();
    assert.equal(res.available, false);
    assert.match(res.reason, /absolute/i);
  } finally {
    if (prev === undefined) delete process.env.PHASER_JS_PATH;
    else process.env.PHASER_JS_PATH = prev;
  }
});
