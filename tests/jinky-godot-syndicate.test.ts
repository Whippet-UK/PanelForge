import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  EXPECTED_SYNDICATE_GLBS,
  buildSyndicateGodotFiles,
  runSyndicatePipeline,
  sanitizeSyndicatePipelineOptions,
} from '../server/services/jinky-godot-syndicate.ts';

test('sanitizeSyndicatePipelineOptions normalizes fields and defaults safely', () => {
  const opts = sanitizeSyndicatePipelineOptions({
    title: '  Cartel\n"Empire"  ',
    renderer: 'gl_compatibility',
    difficulty: 'kingpin_heat',
    toneBias: 'satirical',
    openMode: 'play',
    runBlender: false,
    openInVscode: true,
  });
  assert.equal(opts.title, 'CartelEmpire');
  assert.equal(opts.renderer, 'gl_compatibility');
  assert.equal(opts.difficulty, 'kingpin_heat');
  assert.equal(opts.toneBias, 'satirical');
  assert.equal(opts.openMode, 'play');
  assert.equal(opts.runBlender, false);
  assert.equal(opts.openInVscode, true);

  const defaults = sanitizeSyndicatePipelineOptions({});
  assert.equal(defaults.title, 'Couch to Cartel');
  assert.equal(defaults.renderer, 'forward_plus');
  assert.equal(defaults.difficulty, 'cartel_standard');
  assert.equal(defaults.toneBias, 'dynamic');
  assert.equal(defaults.runBlender, true);
});

test('buildSyndicateGodotFiles generates typed Godot 4.8 resources, autoloads, post-import hook, and valid world seed', async () => {
  const opts = sanitizeSyndicatePipelineOptions({
    title: 'Couch to Cartel',
    renderer: 'forward_plus',
    difficulty: 'street_rookie',
    toneBias: 'dynamic',
  });
  const files = buildSyndicateGodotFiles(opts);

  assert.ok(files['project.godot'].includes('config_version=5'));
  assert.ok(files['project.godot'].includes('EventBus="*res://scripts/autoload/EventBus.gd"'));
  assert.ok(files['project.godot'].includes('SimulationManager="*res://scripts/autoload/SimulationManager.gd"'));
  assert.ok(files['project.godot'].includes('SaveManager="*res://scripts/autoload/SaveManager.gd"'));

  for (const requiredFile of [
    'scripts/resources/ItemData.gd',
    'scripts/resources/BatchData.gd',
    'scripts/resources/CountryData.gd',
    'scripts/resources/PropertyData.gd',
    'scripts/resources/RecruitData.gd',
    'scripts/pipeline/diorama_post_import.gd',
    'scripts/diorama/diorama_controller.gd',
    'scripts/ui/main_controller.gd',
    'scenes/main/Main.tscn',
  ]) {
    assert.ok(files[requiredFile]?.length > 50, `Expected non-empty file: ${requiredFile}`);
  }

  assert.ok(files['scripts/pipeline/diorama_post_import.gd'].includes('extends EditorScenePostImport'));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('HOLDING_CELL'));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('CRITICAL_SUCCESS'));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('NARROW_ESCAPE'));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('MAX_TACTICAL_CALLS_PER_BATTLE: int = 2'));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('func buy_transit_asset('));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('func unlock_boss_perk('));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('func allocate_recruit_stat('));
  assert.ok(files['scripts/diorama/diorama_controller.gd'].includes('prop_vehicle_van.glb'));
  assert.ok(files['scripts/autoload/SaveManager.gd'].includes('user://couch_to_cartel_save.json'));
  assert.ok(files['scripts/autoload/SaveManager.gd'].includes('NOTIFICATION_WM_CLOSE_REQUEST'));
  assert.ok(files['scripts/autoload/SaveManager.gd'].includes('func save_snapshot('));
  assert.ok(files['scripts/autoload/SaveManager.gd'].includes('func load_snapshot('));
  assert.ok(files['scripts/autoload/SaveManager.gd'].includes('func auto_load_on_start('));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('func execute_debug_command('));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('debug_god_mode'));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('debug_one_hit_kill'));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('story_flags'));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('quest_step'));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('func debug_warp_to_property('));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('func hire_random_recruit('));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('func buy_local_batch('));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('func refine_batch('));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('func cut_batch('));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('func pay_rival_tribute('));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('func unassign_recruit('));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('func dismiss_recruit('));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('func _tick_police_raids('));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('func _check_quest_progression('));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('empire_outcome'));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('DILEMMA_POOL'));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('active_choice'));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('func trigger_random_dilemma('));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('func resolve_active_choice('));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('"event":'));
  assert.ok(files['scripts/diorama/diorama_controller.gd'].includes('set_meta("is_crew", true)'));
  assert.ok(files['scripts/diorama/diorama_controller.gd'].includes('has_meta("is_crew")'));
  assert.ok(files['scripts/ui/main_controller.gd'].includes('_choice_box'));
  assert.ok(files['scripts/ui/main_controller.gd'].includes('_endgame_box'));
  assert.ok(files['scripts/ui/main_controller.gd'].includes('Keep Playing'));
  assert.ok(files['scripts/resources/RecruitData.gd'].includes('MILESTONE_PERKS'));
  assert.ok(files['scripts/resources/RecruitData.gd'].includes('func unlock_next_milestone_perk('));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('func has_active_street_medic('));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('func bribe_police('));
  assert.ok(files['scripts/ui/main_controller.gd'].includes('Bribe Cops in %s'));
  assert.ok(files['scenes/main/Main.tscn'].includes('name="ClearLogBtn"'));
  assert.ok(files['scenes/main/Main.tscn'].includes('name="SfxBtn"'));
  assert.ok(files['scripts/ui/main_controller.gd'].includes('func _on_clear_log_pressed('));
  assert.ok(files['scripts/ui/main_controller.gd'].includes('func _on_sfx_toggle_pressed('));
  assert.ok(files['scripts/audio/sfx_player.gd'].includes('AudioStreamGenerator'));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('stray_peacock'));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('POLICE RAID'));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('COUNTER-RAID'));
  assert.ok(files['scripts/ui/main_controller.gd'].includes('dismiss_recruit'));
  assert.ok(files['scripts/ui/main_controller.gd'].includes('unassign_recruit'));
  assert.ok(files['scripts/ui/main_controller.gd'].includes('Send -> %s'));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('STORY_FLAG_DESCRIPTIONS'));
  assert.ok(files['scripts/autoload/SimulationManager.gd'].includes('BOSS_PERK_DESCRIPTIONS'));
  assert.ok(files['scripts/ui/debug_menu.gd']?.length > 500);
  assert.ok(files['scripts/ui/debug_menu.gd'].includes('tooltip_text'));
  assert.ok(files['scripts/ui/main_controller.gd'].includes('tooltip_text'));
  assert.ok(files['scripts/ui/main_controller.gd'].includes('hire_random_recruit'));
  assert.ok(files['scripts/ui/main_controller.gd'].includes('buy_local_batch'));
  assert.ok(files['scripts/ui/main_controller.gd'].includes('refine_batch'));
  assert.ok(files['scripts/ui/main_controller.gd'].includes('pay_rival_tribute'));
  assert.ok(files['scripts/ui/main_controller.gd'].includes('HOLDING CELL:'));
  assert.ok(files['scripts/ui/main_controller.gd'].includes('Active Crew Runs in Transit:'));
  assert.ok(files['scenes/main/Main.tscn'].includes('parent="HUD/Root/RightPanel/Margin/VBox/Tabs/Smuggle/VBox"'));
  assert.ok(files['scenes/main/Main.tscn'].includes('tooltip_text ='));
  assert.ok(files['scripts/ui/main_controller.gd'].includes('KEY_F12'));
  assert.ok(files['scripts/ui/main_controller.gd'].includes('auto_load_on_start'));
  assert.ok(files['scenes/main/Main.tscn'].includes('name="DebugBtn"'));
  assert.ok(files['scripts/ui/main_controller.gd'].includes('buy_and_equip_item'));
  assert.ok(files['scripts/ui/main_controller.gd'].includes('_refresh_smuggle'));
  assert.ok(files['scripts/ui/main_controller.gd'].includes('country.risk_rating'));
  assert.ok(files['scripts/ui/main_controller.gd'].includes('country.can_access('));
  assert.ok(!files['scripts/ui/main_controller.gd'].includes('country.base_risk'));
  assert.ok(files['scripts/ui/main_controller.gd'].includes('RivalList'));
  assert.ok(files['scenes/main/Main.tscn'].includes('name="RoutesList"'));
  assert.ok(files['scenes/main/Main.tscn'].includes('name="RivalList"'));
  assert.ok(files['scenes/main/Main.tscn'].includes('ssao_enabled = true'));
  assert.ok(files['scenes/main/Main.tscn'].includes('name="FillLight"'));
  assert.ok(files['scenes/main/Main.tscn'].includes('name="DirtyCard"'));
  assert.ok(files['scenes/main/Main.tscn'].includes('name="HeatCard"'));
  assert.ok(files['scenes/main/Main.tscn'].includes('name="CrewPortraitBar"'));
  assert.ok(files['scenes/main/Main.tscn'].includes('name="ToggleLogBtn"'));
  assert.ok(files['scenes/main/Main.tscn'].includes('clip_contents = true'));
  assert.ok(files['scripts/diorama/diorama_controller.gd'].includes('PracticalGlow'));
  assert.ok(files['scripts/diorama/diorama_controller.gd'].includes('AmbientMotes'));
  assert.ok(files['scripts/diorama/diorama_controller.gd'].includes('Heli_Rotor'));
  assert.ok(files['scripts/ui/main_controller.gd'].includes('load_svg_from_string'));
  assert.ok(files['scripts/ui/main_controller.gd'].includes('SCROLL_MODE_DISABLED'));
  assert.ok(files['scripts/ui/main_controller.gd'].includes('StageCallout') || files['scripts/ui/main_controller.gd'].includes('stage_callout'));
  assert.ok(files['README.md'].includes('Couch to Cartel'));

  const blenderScript = await fs.readFile(path.join(process.cwd(), 'server', 'services', 'scripts', 'jinky_blender_syndicate_diorama.py'), 'utf8');
  assert.ok(blenderScript.includes('make_wood_planks_tex'));
  assert.ok(blenderScript.includes('T5_Heli_Rotor'));
  assert.ok(blenderScript.includes('CrewPawn_Shades'));

  const seed = JSON.parse(files['data/seed/world_seed.json']) as {
    countries: Array<{ id: string }>;
    properties: Array<{ id: string }>;
    items: Array<{ id: string }>;
    recruits: Array<{ id: string; tone_personality: string }>;
    market_events: Array<{ id: string }>;
    rivals: Array<{ id: string }>;
  };
  assert.equal(seed.countries.length, 3);
  assert.equal(seed.properties.length, 5);
  assert.equal(seed.items.length, 8);
  assert.equal(seed.recruits.length, 2);
  assert.equal(seed.market_events.length, 6);
  assert.equal(seed.rivals.length, 4);
  assert.notEqual(seed.recruits[0].tone_personality, seed.recruits[1].tone_personality);
  assert.equal(EXPECTED_SYNDICATE_GLBS.length, 11);
  assert.ok(EXPECTED_SYNDICATE_GLBS.includes('dioramas/tier4_distribution_warehouse.glb'));
  assert.ok(EXPECTED_SYNDICATE_GLBS.includes('dioramas/tier5_fortified_hillside_mansion.glb'));
  assert.ok(EXPECTED_SYNDICATE_GLBS.includes('props/prop_vehicle_van.glb'));
});

test('runSyndicatePipeline writes complete Godot 4.8 project layout into target directory', async () => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-syndicate-test-'));
  try {
    const result = await runSyndicatePipeline(
      'test-project-id',
      {
        title: 'Test Syndicate',
        runBlender: false,
        runGodotImport: false,
        openMode: 'none',
        openInVscode: false,
      },
      tempDir,
    );
    assert.equal(result.ok, true);
    assert.ok(result.generatedFiles.length >= 16);
    const savedGodot = await fs.readFile(path.join(tempDir, 'project.godot'), 'utf8');
    assert.ok(savedGodot.includes('config/name="Test Syndicate"'));
    const dioramaDirStat = await fs.stat(path.join(tempDir, 'assets', 'models', 'dioramas'));
    assert.equal(dioramaDirStat.isDirectory(), true);
    const propsDirStat = await fs.stat(path.join(tempDir, 'assets', 'models', 'props'));
    assert.equal(propsDirStat.isDirectory(), true);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});
