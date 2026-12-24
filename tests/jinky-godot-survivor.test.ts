import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  buildSurvivorGodotFiles,
  buildSurvivorSprites,
  runSurvivorPipeline,
  sanitizeSurvivorOptions,
} from '../server/services/jinky-godot-survivor.ts';

test('buildSurvivorSprites generates valid RGBA PNG files with exact dimensions', () => {
  const sprites = buildSurvivorSprites();
  assert.equal(Object.keys(sprites).length, 8);
  const pngSig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  for (const [name, buf] of Object.entries(sprites)) {
    assert.ok(buf.subarray(0, 8).equals(pngSig), `${name} has valid PNG signature`);
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    const colorType = buf[25];
    assert.equal(colorType, 6, `${name} is RGBA`);
    if (name === 'floor_tile.png') {
      assert.equal(width, 64);
      assert.equal(height, 64);
    } else if (name.includes('hero') || name.includes('enemy')) {
      assert.equal(width, 32);
      assert.equal(height, 32);
    } else {
      assert.equal(width, 16);
      assert.equal(height, 16);
    }
  }
});

test('buildSurvivorGodotFiles generates Godot 4.8 project with pixel filtering, Input Map, and level-up loop', () => {
  const opts = sanitizeSurvivorOptions({ title: 'Nightfall Survivor', difficulty: 'intense' });
  const files = buildSurvivorGodotFiles(opts);

  assert.ok(files['project.godot'].includes('config_version=5'));
  assert.ok(files['project.godot'].includes('default_texture_filter=0'));
  assert.ok(files['project.godot'].includes('move_left='));
  assert.ok(files['project.godot'].includes('move_up='));

  assert.ok(files['main.gd'].includes('BASE_SPAWN_INTERVAL := 0.72'));
  assert.ok(files['main.gd'].includes('Multi-Shot'));
  assert.ok(files['main.gd'].includes('Lantern Orbit'));
  assert.ok(files['main.gd'].includes('res://assets/hero.png'));
  assert.ok(files['main.gd'].includes('RenderingServer.set_default_clear_color'));
  assert.ok(files['main.gd'].includes('func _load_sprite('));
  assert.ok(files['main.gd'].includes('var pool: Array = upgrade_pool.duplicate()'));
  assert.ok(files['main.gd'].includes('var p: Dictionary = projectiles[i]'));
  assert.ok(files['main.gd'].includes('var e: Dictionary = enemies[i]'));
  assert.ok(files['main.gd'].includes('clampf('));
  assert.ok(files['main.gd'].includes('maxf('));
  assert.ok(files['main.gd'].includes('minf('));
  assert.ok(files['main.gd'].includes('roundf('));
  assert.ok(files['main.gd'].includes('floorf('));
  assert.ok(files['main.gd'].includes('floori('));
  assert.ok(!files['main.gd'].includes('var pool := upgrade_pool.duplicate()'));
  assert.ok(!files['main.gd'].includes('int(elapsed_time) / 60'));
  assert.ok(!files['main.gd'].includes('pow(e['));
  assert.ok(files['Main.tscn'].includes('res://main.gd'));
});

test('runSurvivorPipeline creates sprites and Godot files inside target directory', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-survivor-test-'));
  try {
    const result = await runSurvivorPipeline(
      'test-project',
      { title: 'My Survivor', runGodotImport: false, openMode: 'none' },
      dir,
    );
    assert.equal(result.ok, true);
    assert.equal(result.spriteFiles.length, 8);
    assert.equal(result.generatedFiles.length, 4);
    const heroStat = await fs.stat(path.join(dir, 'assets', 'hero.png'));
    assert.ok(heroStat.size > 50);
    const godotCfg = await fs.readFile(path.join(dir, 'project.godot'), 'utf8');
    assert.ok(godotCfg.includes('config/name="My Survivor"'));
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
