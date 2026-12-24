import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  buildSurvivor3dGodotFiles,
  buildSurvivor3dTextures,
  runSurvivor3dPipeline,
  sanitizeSurvivor3dOptions,
} from '../server/services/jinky-godot-survivor-3d.ts';

test('buildSurvivor3dTextures generates valid RGBA PBR PNG maps with exact dimensions', () => {
  const textures = buildSurvivor3dTextures();
  assert.equal(Object.keys(textures).length, 6);
  const pngSig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  for (const [name, buf] of Object.entries(textures)) {
    assert.ok(buf.subarray(0, 8).equals(pngSig), `${name} has valid PNG signature`);
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    const colorType = buf[25];
    assert.equal(colorType, 6, `${name} is RGBA`);
    if (name.startsWith('cobble_')) {
      assert.equal(width, 256);
      assert.equal(height, 256);
    } else {
      assert.equal(width, 128);
      assert.equal(height, 128);
    }
  }
});

test('buildSurvivor3dGodotFiles generates Forward+ 3D game with PBR maps, boss, nova, dash, and radar', () => {
  const opts = sanitizeSurvivor3dOptions({
    title: 'Nightfall Survivor 3D',
    difficulty: 'intense',
    atmosphere: 'blood_moon',
  });
  assert.equal(opts.renderer, 'forward_plus');
  const files = buildSurvivor3dGodotFiles(opts);

  assert.ok(files['project.godot'].includes('config_version=5'));
  assert.ok(files['project.godot'].includes('Forward Plus'));
  assert.ok(files['project.godot'].includes('dash='));
  assert.ok(files['project.godot'].includes('pause='));
  assert.ok(files['project.godot'].includes('turn_left='));
  assert.ok(files['project.godot'].includes('turn_right='));
  assert.ok(files['project.godot'].includes('window/stretch/mode="canvas_items"'));
  assert.ok(files['Main.tscn'].includes('type="Node3D"'));

  const gd = files['main.gd'];
  assert.ok(gd.includes('extends Node3D'));
  assert.ok(gd.includes('BASE_SPAWN_INTERVAL: float = 0.68'));
  assert.ok(gd.includes('Blood Moon Eclipse'));
  assert.ok(gd.includes('res://assets/cobble_albedo.png'));
  assert.ok(gd.includes('res://assets/cobble_normal.png'));
  assert.ok(gd.includes('res://assets/cobble_roughness.png'));
  assert.ok(gd.includes('DREAD LORD'));
  assert.ok(gd.includes('Consecrated Nova'));
  assert.ok(gd.includes('func _draw_radar()'));
  assert.ok(gd.includes('boss_active_hp'));
  assert.ok(!gd.includes('tboss_label'));
  assert.ok(!gd.includes('tboss_bar'));
  assert.ok(!gd.includes('boss_active_index'));
  assert.ok(!gd.includes('\\t'));

  // Camera framing & orbit/zoom regressions
  const addCameraIdx = gd.indexOf('add_child(camera)');
  const firstSnapIdx = gd.indexOf('_snap_camera()');
  assert.ok(addCameraIdx > 0, 'camera must be added to scene tree');
  assert.ok(firstSnapIdx > addCameraIdx, '_snap_camera must only run after add_child(camera)');
  assert.ok(gd.includes('func _update_camera('));
  assert.ok(gd.includes('camera_yaw'));
  assert.ok(gd.includes('camera_distance'));
  assert.ok(gd.includes('MOUSE_BUTTON_WHEEL_UP'));
  assert.ok(gd.includes('MOUSE_BUTTON_RIGHT'));
  assert.ok(gd.includes('player_ring'));
  assert.ok(gd.includes('player_leg_l'));

  // 4 playable heroes
  assert.ok(gd.includes('"wizard"'));
  assert.ok(gd.includes('"robot"'));
  assert.ok(gd.includes('"knight"'));
  assert.ok(gd.includes('"rogue"'));
  assert.ok(gd.includes('func _rebuild_hero_mesh('));
  assert.ok(gd.includes('func _open_hero_select()'));

  // RPG stats, 5 gear slots & 4 rarities (1-2 / 3-5 / 6-8 / 9-15 random stat rolls)
  assert.ok(gd.includes('"Chest Armour"'));
  assert.ok(gd.includes('"Boots"'));
  assert.ok(gd.includes('"Weapon"'));
  assert.ok(gd.includes('"Gauntlets"'));
  assert.ok(gd.includes('"Leg Armour"'));
  assert.ok(gd.includes('"min_rolls": 1, "max_rolls": 2'));
  assert.ok(gd.includes('"min_rolls": 3, "max_rolls": 5'));
  assert.ok(gd.includes('"min_rolls": 6, "max_rolls": 8'));
  assert.ok(gd.includes('"min_rolls": 9, "max_rolls": 15'));
  assert.ok(gd.includes('func _spawn_chest()'));
  assert.ok(gd.includes('func _spawn_magnet_orb('));
  assert.ok(gd.includes('ARCANE MAGNET'));

  // Dash upgrades & multi-ability spells
  assert.ok(gd.includes('dash_charges_max'));
  assert.ok(gd.includes('dash_damage_base'));
  assert.ok(gd.includes('dash_distance_mult'));
  assert.ok(gd.includes('func _fire_fireball()'));
  assert.ok(gd.includes('func _fire_ice_shards()'));
  assert.ok(gd.includes('func _cast_chain_lightning()'));
  assert.ok(gd.includes('func _update_shield('));
  assert.ok(gd.includes('func _cast_meteor()'));
  assert.ok(gd.includes('func _spawn_turret()'));
  assert.ok(gd.includes('func _freeze_enemy('));

  // Emergent spellcrafting, reactions, time/space, hazards & pacts
  assert.ok(gd.includes('func _spawn_split_projectiles('));
  assert.ok(gd.includes('func _cast_gravity_well()'));
  assert.ok(gd.includes('func _cast_chrono_warp()'));
  assert.ok(gd.includes('func _cast_doom_mark()'));
  assert.ok(gd.includes('func _detonate_hazard('));
  assert.ok(gd.includes('func _check_element_reaction('));
  assert.ok(gd.includes('func _reroll_level_choices()'));
  assert.ok(gd.includes('"pact_blood"'));
  assert.ok(gd.includes('"pact_glass"'));
  assert.ok(gd.includes('"pact_greed"'));
  assert.ok(gd.includes('SUPERCONDUCT!'));
  assert.ok(gd.includes('IGNITE!'));
  assert.ok(gd.includes('MELT!'));
  assert.ok(gd.includes('ERASED!'));

  // Responsive HUD anchoring & mouse pass-through
  assert.ok(gd.includes('PRESET_FULL_RECT'));
  assert.ok(gd.includes('PRESET_TOP_RIGHT'));
  assert.ok(gd.includes('PRESET_CENTER_TOP'));
  assert.ok(gd.includes('PRESET_CENTER_BOTTOM'));
  assert.ok(gd.includes('CenterContainer.new()'));
  assert.ok(gd.includes('MOUSE_FILTER_IGNORE'));
});

test('runSurvivor3dPipeline creates PBR textures and Godot 3D files inside target directory', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-survivor3d-test-'));
  try {
    const result = await runSurvivor3dPipeline(
      'test-project',
      { title: 'Crypt 3D', atmosphere: 'fog_crypt', renderer: 'gl_compatibility', runGodotImport: false, openMode: 'none' },
      dir,
    );
    assert.equal(result.ok, true);
    assert.equal(result.textureFiles.length, 6);
    assert.equal(result.generatedFiles.length, 4);
    const cobbleStat = await fs.stat(path.join(dir, 'assets', 'cobble_normal.png'));
    assert.ok(cobbleStat.size > 1000);
    const cfg = await fs.readFile(path.join(dir, 'project.godot'), 'utf8');
    assert.ok(cfg.includes('config/name="Crypt 3D"'));
    assert.ok(cfg.includes('renderer/rendering_method="gl_compatibility"'));
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
