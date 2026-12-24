import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  buildQuickRunGodotFiles,
  deriveQuickRunId,
  detectGodotRootNodeType,
  isLikely3dNodeType,
  runGdscriptQuickRun,
} from '../server/services/jinky-godot-quickrun.ts';

test('detectGodotRootNodeType skips comments and annotations and falls back to Node2D', () => {
  assert.equal(detectGodotRootNodeType('# extends Spatial\nextends CharacterBody3D\nfunc _ready(): pass'), 'CharacterBody3D');
  assert.equal(detectGodotRootNodeType('@tool\nclass_name MyHud\nextends Control\n'), 'Control');
  assert.equal(detectGodotRootNodeType('func _ready():\n\tprint("hi")'), 'Node2D');
  assert.equal(detectGodotRootNodeType('extends "res://base.gd"'), 'Node2D');
  assert.equal(isLikely3dNodeType('CharacterBody3D'), true);
  assert.equal(isLikely3dNodeType('Node2D'), false);
});

test('deriveQuickRunId sanitizes slugs and keeps explicit safe IDs', () => {
  assert.equal(deriveQuickRunId('My Cool Demo!', 'extends Node2D', 'custom-id_1'), 'custom-id_1');
  const generated = deriveQuickRunId('Hello / World: 3D', 'extends Node3D', '../escape');
  assert.match(generated, /^hello-world-3d-[0-9a-f]{8}$/);
});

test('buildQuickRunGodotFiles creates project.godot with Input Maps and matching Main.tscn', () => {
  const code = 'extends CharacterBody3D\n\nfunc _physics_process(_delta: float) -> void:\n\tpass\n';
  const built = buildQuickRunGodotFiles(code, { title: 'Test "Rover"\nGame' });

  assert.equal(built.rootNodeType, 'CharacterBody3D');
  assert.equal(built.renderer, 'forward_plus');
  assert.ok(built.files['project.godot'].includes('config_version=5'));
  assert.ok(built.files['project.godot'].includes('config/name="Test RoverGame"'));
  assert.ok(built.files['project.godot'].includes('move_left='));
  assert.ok(built.files['project.godot'].includes('move_up='));
  assert.ok(built.files['project.godot'].includes('dash='));
  assert.ok(built.files['Main.tscn'].includes('[node name="Main" type="CharacterBody3D"]'));
  assert.ok(built.files['main.gd'].includes('extends CharacterBody3D'));
});

test('runGdscriptQuickRun writes project files cleanly inside target directory', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-quickrun-test-'));
  try {
    const res = await runGdscriptQuickRun(
      {
        title: 'Quick Bounce',
        code: 'extends Node2D\n\nfunc _ready() -> void:\n\tpass',
        autoPlay: false,
        skipCheck: true,
      },
      dir,
    );
    assert.equal(res.ok, true);
    assert.equal(res.rootNodeType, 'Node2D');
    assert.equal(res.generatedFiles.length, 3);
    const tscn = await fs.readFile(path.join(dir, 'Main.tscn'), 'utf8');
    assert.ok(tscn.includes('type="Node2D"'));
    const gd = await fs.readFile(path.join(dir, 'main.gd'), 'utf8');
    assert.ok(gd.endsWith('\n'));
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
