import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  isExternalToolId,
  matchExternalToolCommand,
  parsePosixPsOutput,
  parseWindowsTasklistCsv,
  processNameMatchesTool,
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

test('parseWindowsTasklistCsv and processNameMatchesTool match allowlisted executables accurately', () => {
  const rows = parseWindowsTasklistCsv([
    '"Godot_v4.8-stable_win64.exe","4120","Console","1","180,000 K"',
    '"Godot_v4.8-stable_win64_console.exe","4121","Console","1","12,000 K"',
    '"Pixelorama.exe","5200","Console","1","90,000 K"',
    '"Code.exe","7000","Console","1","220,000 K"',
    '"notepad.exe","8000","Console","1","8,000 K"',
  ].join('\r\n'));

  assert.equal(rows.length, 5);
  assert.equal(processNameMatchesTool('godot', rows[0].name), true);
  assert.equal(processNameMatchesTool('godot', rows[1].name), false);
  assert.equal(processNameMatchesTool('pixelorama', rows[2].name), true);
  assert.equal(processNameMatchesTool('vscode', rows[3].name), true);
  assert.equal(processNameMatchesTool('krita', rows[4].name), false);
});

test('parsePosixPsOutput parses pid and command name', () => {
  const rows = parsePosixPsOutput('  123 blender\n 456 /usr/bin/krita\n');
  assert.deepEqual(rows, [
    { pid: 123, name: 'blender' },
    { pid: 456, name: 'krita' },
  ]);
});

test('matchExternalToolCommand matches short explicit lifecycle commands and ignores coding prompts', () => {
  assert.deepEqual(matchExternalToolCommand('open godot'), { action: 'open', toolId: 'godot' });
  assert.deepEqual(matchExternalToolCommand('Jinky, please switch to Pixelorama!'), { action: 'switch', toolId: 'pixelorama' });
  assert.deepEqual(matchExternalToolCommand('close krita'), { action: 'close', toolId: 'krita', force: false });
  assert.deepEqual(matchExternalToolCommand('force close blender'), { action: 'close', toolId: 'blender', force: true });
  assert.deepEqual(matchExternalToolCommand('close all tools'), { action: 'close-all' });
  assert.deepEqual(matchExternalToolCommand('/tools'), { action: 'status' });
  assert.deepEqual(matchExternalToolCommand('which tools are running?'), { action: 'status' });
  assert.deepEqual(matchExternalToolCommand('open vs code'), { action: 'open', toolId: 'vscode' });

  // Normal coding prompts must still go to the LLM.
  assert.equal(matchExternalToolCommand('Write a Godot 4.8 GDScript player movement script'), null);
  assert.equal(matchExternalToolCommand('Build a simple web app to open and close modals'), null);
  assert.equal(matchExternalToolCommand('open notepad'), null);
  assert.equal(matchExternalToolCommand('close chrome'), null);
});
