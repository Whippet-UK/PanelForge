import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  buildRoverGodotFiles,
  runRoverDeliveryPipeline,
  sanitizeRoverPipelineOptions,
} from '../server/services/jinky-godot-pipeline.ts';

test('sanitizeRoverPipelineOptions clamps numeric fields and defaults safely', () => {
  const opts = sanitizeRoverPipelineOptions({
    title: '  My\nRover "Game"  ',
    renderer: 'forward_plus',
    startingTime: 999,
    bonusTime: 0,
    openInGodot: true,
  });
  assert.equal(opts.title, 'MyRover Game');
  assert.equal(opts.renderer, 'forward_plus');
  assert.equal(opts.startingTime, 300);
  assert.equal(opts.bonusTime, 1);
  assert.equal(opts.openInGodot, true);
  assert.equal(opts.openInVscode, false);
});

test('buildRoverGodotFiles creates complete Godot 4.8 project, Input Map, scenes, and GDScript', () => {
  const opts = sanitizeRoverPipelineOptions({ title: 'Rover Delivery', renderer: 'gl_compatibility' });
  const files = buildRoverGodotFiles(opts);

  assert.ok(files['project.godot'].includes('config_version=5'));
  assert.ok(files['project.godot'].includes('run/main_scene="res://Main.tscn"'));
  assert.ok(files['project.godot'].includes('move_forward='));
  assert.ok(files['project.godot'].includes('physical_keycode":87'));
  assert.ok(files['project.godot'].includes('physical_keycode":4194320'));
  assert.ok(files['project.godot'].includes('gl_compatibility'));

  assert.ok(files['player_rover.gd'].includes('extends CharacterBody3D'));
  assert.ok(files['player_rover.gd'].includes('Wheel_FL'));
  assert.ok(files['player_rover.gd'].includes('move_and_slide()'));

  assert.ok(files['game_manager.gd'].includes('extends Node3D'));
  assert.ok(files['game_manager.gd'].includes('preload("res://Package.tscn")'));

  assert.ok(files['PlayerRover.tscn'].includes('res://assets/rover.glb'));
  assert.ok(files['Package.tscn'].includes('res://assets/package.glb'));
  assert.ok(files['Main.tscn'].includes('res://assets/ground_block.glb'));
  assert.ok(files['Main.tscn'].includes('DropoffZone'));
  assert.ok(files['Main.tscn'].includes('SpawnPoints'));
});

test('runRoverDeliveryPipeline writes Godot project files cleanly into target directory', async () => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-rover-test-'));
  try {
    const result = await runRoverDeliveryPipeline(
      'test-project-id',
      {
        title: 'Test Rover',
        runBlender: false,
        runGodotImport: false,
        openInGodot: false,
        openInVscode: false,
      },
      tempDir,
    );
    assert.equal(result.ok, true);
    assert.equal(result.generatedFiles.length, 7);
    const savedGodot = await fs.readFile(path.join(tempDir, 'project.godot'), 'utf8');
    assert.ok(savedGodot.includes('config/name="Test Rover"'));
    const assetsStat = await fs.stat(path.join(tempDir, 'assets'));
    assert.equal(assetsStat.isDirectory(), true);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});
