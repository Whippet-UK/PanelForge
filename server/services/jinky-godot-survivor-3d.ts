import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { getJinkyProjectWorkspaceRoot } from './jinky-project-services.ts';
import { resolveExternalToolPath } from './jinky-external-tools.ts';
import type { GodotRendererMode, PipelineStepLog } from './jinky-godot-pipeline.ts';
import { encodeRgbaPng, type SurvivorDifficulty } from './jinky-godot-survivor.ts';

const execFileAsync = promisify(execFile);
const SURVIVOR_3D_SUBDIR = 'godot-nightfall-survivor-3d';

export type Survivor3dAtmosphere = 'moonlit' | 'blood_moon' | 'fog_crypt';

export interface Survivor3dPipelineOptions {
  title?: string;
  renderer?: GodotRendererMode;
  difficulty?: SurvivorDifficulty;
  atmosphere?: Survivor3dAtmosphere;
  runGodotImport?: boolean;
  openMode?: 'none' | 'editor' | 'play';
  openInVscode?: boolean;
}

export interface Survivor3dPipelineResult {
  ok: boolean;
  projectDir: string;
  assetsDir: string;
  textureFiles: string[];
  generatedFiles: string[];
  godotImportExecuted: boolean;
  openedMode: 'none' | 'editor' | 'play';
  openedVscode: boolean;
  steps: PipelineStepLog[];
  summary: string;
}

export function sanitizeSurvivor3dOptions(raw: unknown): Required<Survivor3dPipelineOptions> {
  const input =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const rawTitle =
    typeof input.title === 'string' ? input.title.trim().replace(/[\r\n"]/g, '') : '';
  const title = (rawTitle || 'Nightfall Survivor 3D').slice(0, 80);
  const renderer: GodotRendererMode =
    input.renderer === 'gl_compatibility' ? 'gl_compatibility' : 'forward_plus';
  const difficulty: SurvivorDifficulty =
    input.difficulty === 'chill' || input.difficulty === 'intense' ? input.difficulty : 'normal';
  const atmosphere: Survivor3dAtmosphere =
    input.atmosphere === 'blood_moon' || input.atmosphere === 'fog_crypt'
      ? input.atmosphere
      : 'moonlit';
  const openMode: 'none' | 'editor' | 'play' =
    input.openMode === 'editor' || input.openMode === 'play' ? input.openMode : 'none';
  return {
    title,
    renderer,
    difficulty,
    atmosphere,
    runGodotImport: input.runGodotImport !== false,
    openMode,
    openInVscode: input.openInVscode === true,
  };
}

// --- Zero-dependency procedural PBR texture generator (albedo + normal + roughness) ---

function hash2D(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function tileableValueNoise(x: number, y: number, period: number, seed: number): number {
  const fx = ((x % period) + period) % period;
  const fy = ((y % period) + period) % period;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;
  const tx = fx - x0;
  const ty = fy - y0;
  const ux = tx * tx * (3 - 2 * tx);
  const uy = ty * ty * (3 - 2 * ty);
  const a = hash2D(x0, y0, seed);
  const b = hash2D(x1, y0, seed);
  const c = hash2D(x0, y1, seed);
  const d = hash2D(x1, y1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbmTileable(u: number, v: number, basePeriod: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let oct = 0; oct < 4; oct++) {
    sum += tileableValueNoise(u * basePeriod * freq, v * basePeriod * freq, basePeriod * freq, seed + oct * 31) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function normalFromHeight(heights: Float32Array, width: number, height: number, strength: number): Buffer {
  const pixels = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const ym = (y - 1 + height) % height;
    const yp = (y + 1) % height;
    for (let x = 0; x < width; x++) {
      const xm = (x - 1 + width) % width;
      const xp = (x + 1) % width;
      const dx = (heights[y * width + xp] - heights[y * width + xm]) * strength;
      const dy = (heights[yp * width + x] - heights[ym * width + x]) * strength;
      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1.0;
      nx /= len;
      ny /= len;
      nz /= len;
      const idx = (y * width + x) * 4;
      pixels[idx] = clampByte((nx * 0.5 + 0.5) * 255);
      pixels[idx + 1] = clampByte((ny * 0.5 + 0.5) * 255);
      pixels[idx + 2] = clampByte((nz * 0.5 + 0.5) * 255);
      pixels[idx + 3] = 255;
    }
  }
  return encodeRgbaPng(width, height, pixels);
}

function buildCobblePbrMaps(): {
  albedo: Buffer;
  normal: Buffer;
  roughness: Buffer;
} {
  const size = 256;
  const rows = 4;
  const cols = 4;
  const cellH = size / rows;
  const cellW = size / cols;
  const heights = new Float32Array(size * size);
  const albedo = new Uint8Array(size * size * 4);
  const roughness = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / cellH);
    const localY = (y % cellH) / cellH;
    const offset = row % 2 === 1 ? cellW * 0.5 : 0;
    for (let x = 0; x < size; x++) {
      const shiftedX = (x + offset) % size;
      const col = Math.floor(shiftedX / cellW);
      const localX = (shiftedX % cellW) / cellW;

      const u = x / size;
      const v = y / size;
      const nFine = fbmTileable(u, v, 16, 7);
      const nMacro = fbmTileable(u, v, 4, 43);
      const nPuddle = fbmTileable(u, v, 2, 91);

      const jitter = (hash2D(col, row, 19) - 0.5) * 0.14;
      const edgeX = Math.min(localX, 1 - localX);
      const edgeY = Math.min(localY, 1 - localY);
      const edge = Math.min(edgeX, edgeY);
      const seamWidth = 0.055 + (nFine - 0.5) * 0.025;
      const bevelWidth = 0.14;

      let h = 0.25 + nFine * 0.12;
      let isMortar = false;
      if (edge <= seamWidth) {
        isMortar = true;
        h = 0.08 + nFine * 0.06;
      } else if (edge < bevelWidth) {
        const t = (edge - seamWidth) / (bevelWidth - seamWidth);
        const smooth = t * t * (3 - 2 * t);
        h = 0.15 + smooth * 0.65 + (nFine - 0.5) * 0.08;
      } else {
        h = 0.8 + (nFine - 0.5) * 0.12 + (nMacro - 0.5) * 0.06;
      }

      heights[y * size + x] = h;

      const stoneTone = 48 + jitter * 58 + (nMacro - 0.5) * 18 + (nFine - 0.5) * 14;
      const damp = nPuddle > 0.63 ? Math.min(1, (nPuddle - 0.63) / 0.18) : 0;
      const moss = isMortar && nMacro > 0.52 ? Math.min(1, (nMacro - 0.52) / 0.25) : 0;

      let r = isMortar ? 24 : stoneTone;
      let g = isMortar ? 28 : stoneTone + 5;
      let b = isMortar ? 36 : stoneTone + 15;

      // Subtle mossy crevices
      r = r * (1 - moss * 0.45) + 28 * (moss * 0.45);
      g = g * (1 - moss * 0.45) + 52 * (moss * 0.45);
      b = b * (1 - moss * 0.45) + 34 * (moss * 0.45);

      // Wet darkened stone patches
      const wetDark = 1 - damp * 0.32;
      const idx = (y * size + x) * 4;
      albedo[idx] = clampByte(r * wetDark);
      albedo[idx + 1] = clampByte(g * wetDark);
      albedo[idx + 2] = clampByte(b * wetDark);
      albedo[idx + 3] = 255;

      // Roughness: puddles glossy (~0.24), dry stone matte (~0.76)
      const baseRough = isMortar ? 0.9 : 0.72 + (nFine - 0.5) * 0.14;
      const roughVal = baseRough * (1 - damp * 0.68) + 0.18 * (damp * 0.68);
      const rb = clampByte(roughVal * 255);
      roughness[idx] = rb;
      roughness[idx + 1] = rb;
      roughness[idx + 2] = rb;
      roughness[idx + 3] = 255;
    }
  }

  return {
    albedo: encodeRgbaPng(size, size, albedo),
    normal: normalFromHeight(heights, size, size, 3.8),
    roughness: encodeRgbaPng(size, size, roughness),
  };
}

function buildStoneWallPbrMaps(): { albedo: Buffer; normal: Buffer } {
  const size = 128;
  const rows = 4;
  const cols = 2;
  const cellH = size / rows;
  const cellW = size / cols;
  const heights = new Float32Array(size * size);
  const albedo = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / cellH);
    const localY = (y % cellH) / cellH;
    const offset = row % 2 === 1 ? cellW * 0.5 : 0;
    for (let x = 0; x < size; x++) {
      const shiftedX = (x + offset) % size;
      const col = Math.floor(shiftedX / cellW);
      const localX = (shiftedX % cellW) / cellW;
      const u = x / size;
      const v = y / size;
      const n = fbmTileable(u, v, 8, 131);
      const blockTint = (hash2D(col, row, 211) - 0.5) * 18;
      const edge = Math.min(localX, 1 - localX, localY * 1.15, (1 - localY) * 1.15);
      const seam = 0.06;
      const h = edge <= seam ? 0.12 : edge < 0.13 ? 0.25 + ((edge - seam) / 0.07) * 0.65 : 0.85 + (n - 0.5) * 0.14;
      heights[y * size + x] = h;

      const base = (edge <= seam ? 26 : 70 + blockTint) + (n - 0.5) * 18;
      const idx = (y * size + x) * 4;
      albedo[idx] = clampByte(base);
      albedo[idx + 1] = clampByte(base + 3);
      albedo[idx + 2] = clampByte(base + 11);
      albedo[idx + 3] = 255;
    }
  }

  return {
    albedo: encodeRgbaPng(size, size, albedo),
    normal: normalFromHeight(heights, size, size, 3.2),
  };
}

function buildMetalAlbedoMap(): Buffer {
  const size = 128;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const streak = fbmTileable(0.25, y / size, 16, 307);
    for (let x = 0; x < size; x++) {
      const grain = fbmTileable(x / size, y / size, 8, 401);
      const base = 66 + (streak - 0.5) * 26 + (grain - 0.5) * 16;
      const rivet =
        (x % 32 === 4 || x % 32 === 28) && (y % 64 === 6 || y % 64 === 58);
      const idx = (y * size + x) * 4;
      pixels[idx] = clampByte(rivet ? base + 34 : base);
      pixels[idx + 1] = clampByte(rivet ? base + 24 : base + 4);
      pixels[idx + 2] = clampByte(rivet ? base + 12 : base + 10);
      pixels[idx + 3] = 255;
    }
  }
  return encodeRgbaPng(size, size, pixels);
}

export function buildSurvivor3dTextures(): Record<string, Buffer> {
  const cobble = buildCobblePbrMaps();
  const wall = buildStoneWallPbrMaps();
  return {
    'cobble_albedo.png': cobble.albedo,
    'cobble_normal.png': cobble.normal,
    'cobble_roughness.png': cobble.roughness,
    'stone_wall_albedo.png': wall.albedo,
    'stone_wall_normal.png': wall.normal,
    'metal_albedo.png': buildMetalAlbedoMap(),
  };
}

function keyEventEntry(physicalKeycode: number): string {
  return `Object(InputEventKey,"resource_local_to_scene":false,"resource_name":"","device":-1,"window_id":0,"alt_pressed":false,"shift_pressed":false,"ctrl_pressed":false,"meta_pressed":false,"pressed":false,"keycode":0,"physical_keycode":${physicalKeycode},"key_label":0,"unicode":0,"location":0,"echo":false,"script":null)`;
}

function atmospherePalette(atmosphere: Survivor3dAtmosphere): {
  skyTop: string;
  skyHorizon: string;
  groundBottom: string;
  moonColor: string;
  moonEnergy: string;
  fogColor: string;
  fogDensity: string;
  ambientColor: string;
  ambientEnergy: string;
  brazierColor: string;
  clearColor: string;
  label: string;
} {
  if (atmosphere === 'blood_moon') {
    return {
      skyTop: 'Color(0.08, 0.02, 0.04, 1.0)',
      skyHorizon: 'Color(0.38, 0.09, 0.11, 1.0)',
      groundBottom: 'Color(0.05, 0.015, 0.02, 1.0)',
      moonColor: 'Color(1.0, 0.48, 0.42, 1.0)',
      moonEnergy: '1.35',
      fogColor: 'Color(0.18, 0.05, 0.07, 1.0)',
      fogDensity: '0.018',
      ambientColor: 'Color(0.32, 0.11, 0.14, 1.0)',
      ambientEnergy: '0.52',
      brazierColor: 'Color(1.0, 0.36, 0.12, 1.0)',
      clearColor: 'Color(0.07, 0.02, 0.03, 1.0)',
      label: 'Blood Moon Eclipse',
    };
  }
  if (atmosphere === 'fog_crypt') {
    return {
      skyTop: 'Color(0.03, 0.07, 0.08, 1.0)',
      skyHorizon: 'Color(0.12, 0.24, 0.23, 1.0)',
      groundBottom: 'Color(0.02, 0.04, 0.04, 1.0)',
      moonColor: 'Color(0.68, 0.96, 0.88, 1.0)',
      moonEnergy: '1.15',
      fogColor: 'Color(0.08, 0.16, 0.16, 1.0)',
      fogDensity: '0.024',
      ambientColor: 'Color(0.16, 0.28, 0.26, 1.0)',
      ambientEnergy: '0.55',
      brazierColor: 'Color(0.32, 1.0, 0.72, 1.0)',
      clearColor: 'Color(0.03, 0.07, 0.07, 1.0)',
      label: 'Foggy Crypt',
    };
  }
  return {
    skyTop: 'Color(0.02, 0.04, 0.11, 1.0)',
    skyHorizon: 'Color(0.14, 0.22, 0.38, 1.0)',
    groundBottom: 'Color(0.02, 0.03, 0.06, 1.0)',
    moonColor: 'Color(0.76, 0.86, 1.0, 1.0)',
    moonEnergy: '1.25',
    fogColor: 'Color(0.06, 0.1, 0.19, 1.0)',
    fogDensity: '0.017',
    ambientColor: 'Color(0.22, 0.3, 0.48, 1.0)',
    ambientEnergy: '0.52',
    brazierColor: 'Color(1.0, 0.56, 0.18, 1.0)',
    clearColor: 'Color(0.03, 0.04, 0.09, 1.0)',
    label: 'Moonlit Courtyard',
  };
}

export function buildSurvivor3dGodotFiles(
  opts: Required<Survivor3dPipelineOptions>,
): Record<string, string> {
  const featureLabel = opts.renderer === 'forward_plus' ? 'Forward Plus' : 'GL Compatibility';
  const renderingMethodLine =
    opts.renderer === 'forward_plus'
      ? ''
      : 'renderer/rendering_method="gl_compatibility"\nrenderer/rendering_method.mobile="gl_compatibility"\n';

  const spawnInterval =
    opts.difficulty === 'chill' ? 1.4 : opts.difficulty === 'intense' ? 0.68 : 1.0;
  const enemySpeedScale =
    opts.difficulty === 'chill' ? 0.86 : opts.difficulty === 'intense' ? 1.2 : 1.0;
  const pal = atmospherePalette(opts.atmosphere);

  const projectGodot = `; Engine configuration file generated by PanelForge Jinky.
config_version=5

[application]

config/name="${opts.title}"
run/main_scene="res://Main.tscn"
config/features=PackedStringArray("4.8", "${featureLabel}")

[display]

window/size/viewport_width=1280
window/size/viewport_height=720
window/stretch/mode="canvas_items"
window/stretch/aspect="expand"

[input]

move_left={
"deadzone": 0.5,
"events": [${keyEventEntry(65)}, ${keyEventEntry(4194319)}]
}
move_right={
"deadzone": 0.5,
"events": [${keyEventEntry(68)}, ${keyEventEntry(4194321)}]
}
move_up={
"deadzone": 0.5,
"events": [${keyEventEntry(87)}, ${keyEventEntry(4194320)}]
}
move_down={
"deadzone": 0.5,
"events": [${keyEventEntry(83)}, ${keyEventEntry(4194322)}]
}
turn_left={
"deadzone": 0.5,
"events": [${keyEventEntry(81)}]
}
turn_right={
"deadzone": 0.5,
"events": [${keyEventEntry(69)}]
}
dash={
"deadzone": 0.5,
"events": [${keyEventEntry(32)}, ${keyEventEntry(4194325)}]
}
pause={
"deadzone": 0.5,
"events": [${keyEventEntry(4194305)}, ${keyEventEntry(80)}]
}

[rendering]

anti_aliasing/quality/msaa_3d=2
${renderingMethodLine}`;

  const mainTscn = `[gd_scene load_steps=2 format=3]

[ext_resource type="Script" path="res://main.gd" id="1_main"]

[node name="Main" type="Node3D"]
script = ExtResource("1_main")
`;

  const mainGd = `extends Node3D

# ${opts.title} — 3D PBR Gothic Horde Survivor (Godot 4.8)
# Atmosphere: ${pal.label}
# Controls: WASD / Arrows to move · Q/E or Right-Drag to rotate camera · Scroll to zoom · Space / Shift to Arcane Dash · 1/2/3 to upgrade · Esc / P to pause.

const BASE_SPAWN_INTERVAL: float = ${spawnInterval.toFixed(2)}
const ENEMY_SPEED_SCALE: float = ${enemySpeedScale.toFixed(2)}
const MAX_ENEMIES: int = 110
const ARENA_HALF: float = 38.0
const CAMERA_DIST_DEFAULT: float = 14.5
const CAMERA_DIST_MIN: float = 8.5
const CAMERA_DIST_MAX: float = 24.0
const CAMERA_LOOK_HEIGHT: float = 1.0

# Loaded procedural PBR textures
var tex_cobble_albedo: Texture2D
var tex_cobble_normal: Texture2D
var tex_cobble_rough: Texture2D
var tex_wall_albedo: Texture2D
var tex_wall_normal: Texture2D
var tex_metal_albedo: Texture2D

# Shared materials & meshes (keeps draw overhead low with big hordes)
var mat_bolt: StandardMaterial3D
var mat_orb: StandardMaterial3D
var mat_gem: StandardMaterial3D
var mat_gem_big: StandardMaterial3D
var mat_heart: StandardMaterial3D
var mat_nova: StandardMaterial3D
var mat_spark_gold: StandardMaterial3D
var mat_spark_red: StandardMaterial3D
var mat_spark_cyan: StandardMaterial3D
var mat_bat_body: StandardMaterial3D
var mat_bat_wing: StandardMaterial3D
var mat_brute_armor: StandardMaterial3D
var mat_brute_horn: StandardMaterial3D
var mat_wraith_cloak: StandardMaterial3D
var mat_boss_armor: StandardMaterial3D
var mat_boss_glow: StandardMaterial3D
var mat_eye_yellow: StandardMaterial3D
var mat_eye_rose: StandardMaterial3D
var mat_hit_flash: StandardMaterial3D
var mat_stone: StandardMaterial3D
var mat_metal: StandardMaterial3D
var mat_flame: StandardMaterial3D

var mesh_bolt: CylinderMesh
var mesh_orb: BoxMesh
var mesh_gem: PrismMesh
var mesh_heart: SphereMesh
var mesh_spark: BoxMesh
var mesh_nova_ring: TorusMesh

# World & player nodes
var world_entities: Node3D
var fx_layer: Node3D
var player: Node3D
var player_body: Node3D
var player_cape: MeshInstance3D
var player_leg_l: MeshInstance3D
var player_leg_r: MeshInstance3D
var player_ring: MeshInstance3D
var player_lantern: OmniLight3D
var camera: Camera3D
var camera_base_pos: Vector3 = Vector3(0.0, 13.34, 14.5)
var camera_yaw: float = 0.0
var camera_distance: float = CAMERA_DIST_DEFAULT
var camera_dragging: bool = false
var dust_particles: CPUParticles3D
var brazier_lights: Array[Dictionary] = []
var nova_ring_node: MeshInstance3D
var nova_ring_life: float = 0.0
var level_pillar_node: MeshInstance3D
var level_pillar_life: float = 0.0

# HUD nodes
var hud_layer: CanvasLayer
var hud_root: Control
var hp_bar: ProgressBar
var dash_bar: ProgressBar
var xp_bar: ProgressBar
var stats_label: Label
var timer_label: Label
var weapon_label: Label
var controls_hint_label: Label
var boss_panel: PanelContainer
var boss_bar: ProgressBar
var boss_label: Label
var banner_label: Label
var banner_life: float = 0.0
var radar_control: Control
var level_panel: PanelContainer
var level_buttons: Array[Button] = []
var pause_panel: PanelContainer
var gameover_panel: PanelContainer
var gameover_label: Label

# Player state
var player_pos: Vector3 = Vector3.ZERO
var player_facing: float = 0.0
var player_hp: float = 120.0
var player_max_hp: float = 120.0
var player_speed: float = 8.4
var player_invuln: float = 0.0
var player_hit_flash: float = 0.0
var walk_phase: float = 0.0
var dash_timer: float = 0.0
var dash_cooldown: float = 0.0
var dash_cooldown_max: float = 2.4
var dash_dir: Vector3 = Vector3.FORWARD
var camera_shake: float = 0.0

# Progression state
var level: int = 1
var xp: float = 0.0
var xp_to_next: float = 10.0
var kills: int = 0
var elapsed_time: float = 0.0
var spawn_timer: float = 0.4
var fire_timer: float = 0.25
var nova_timer: float = 3.0
var next_boss_time: float = 55.0
var boss_active_hp: float = -1.0
var boss_active_max_hp: float = 1.0
var is_leveling_up: bool = false
var is_paused: bool = false
var is_game_over: bool = false
var current_choices: Array[Dictionary] = []

# Weapon / passive stats
var bolt_count: int = 1
var bolt_damage: float = 22.0
var bolt_cooldown: float = 0.56
var bolt_speed: float = 26.0
var bolt_pierce: int = 0
var orb_count: int = 1
var orb_angle: float = 0.0
var orb_radius: float = 2.65
var orb_damage: float = 24.0
var nova_level: int = 0
var nova_cooldown: float = 4.2
var nova_radius: float = 5.4
var nova_damage: float = 42.0
var magnet_radius: float = 4.8

# Entity pools
var enemies: Array[Dictionary] = []
var projectiles: Array[Dictionary] = []
var gems: Array[Dictionary] = []
var hearts: Array[Dictionary] = []
var orb_nodes: Array[Node3D] = []
var popups: Array[Dictionary] = []
var bursts: Array[Dictionary] = []
var player_tint_meshes: Array[MeshInstance3D] = []
var player_base_mats: Array[StandardMaterial3D] = []

var upgrade_pool: Array[Dictionary] = [
	{"id": "multishot", "title": "Silver Volley (+1 Bolt)", "desc": "Fire an additional auto-aimed silver lance."},
	{"id": "rapid", "title": "Quickdraw (-15% CD)", "desc": "Increase silver lance fire rate."},
	{"id": "damage", "title": "Blessed Edge (+10 DMG)", "desc": "Boost bolt, orb, and nova damage."},
	{"id": "pierce", "title": "Piercing Steel (+1 Pierce)", "desc": "Bolts tear through an extra enemy."},
	{"id": "orb", "title": "Lantern Blade (+1 Orb)", "desc": "Add a radiant spinning blade around you."},
	{"id": "nova", "title": "Consecrated Nova (+1 LVL)", "desc": "Emit an expanding golden shockwave ring."},
	{"id": "speed", "title": "Shadow Stride (+12% SPD)", "desc": "Move faster & lower Arcane Dash cooldown."},
	{"id": "vitality", "title": "Iron Resolve (+30 HP)", "desc": "Raise max HP and restore 45 HP."},
]

func _ready() -> void:
	randomize()
	RenderingServer.set_default_clear_color(${pal.clearColor})
	_load_textures()
	_build_materials()
	_build_environment()
	_build_arena()
	_build_player()
	_build_fx_helpers()
	_build_hud()
	_reset_game()

func _load_texture(res_path: String, fallback_color: Color) -> Texture2D:
	if ResourceLoader.exists(res_path):
		var loaded := load(res_path) as Texture2D
		if loaded != null:
			return loaded
	var abs_path: String = ProjectSettings.globalize_path(res_path)
	if FileAccess.file_exists(abs_path):
		var img := Image.load_from_file(abs_path)
		if img != null and not img.is_empty():
			return ImageTexture.create_from_image(img)
	var fallback := Image.create_empty(16, 16, false, Image.FORMAT_RGBA8)
	fallback.fill(fallback_color)
	return ImageTexture.create_from_image(fallback)

func _load_textures() -> void:
	tex_cobble_albedo = _load_texture("res://assets/cobble_albedo.png", Color(0.19, 0.22, 0.27))
	tex_cobble_normal = _load_texture("res://assets/cobble_normal.png", Color(0.5, 0.5, 1.0))
	tex_cobble_rough = _load_texture("res://assets/cobble_roughness.png", Color(0.75, 0.75, 0.75))
	tex_wall_albedo = _load_texture("res://assets/stone_wall_albedo.png", Color(0.28, 0.30, 0.35))
	tex_wall_normal = _load_texture("res://assets/stone_wall_normal.png", Color(0.5, 0.5, 1.0))
	tex_metal_albedo = _load_texture("res://assets/metal_albedo.png", Color(0.32, 0.34, 0.38))

func _make_emissive_mat(albedo: Color, emission: Color, energy: float, rough: float = 0.25, metal: float = 0.1) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = albedo
	m.emission_enabled = true
	m.emission = emission
	m.emission_energy_multiplier = energy
	m.roughness = rough
	m.metallic = metal
	return m

func _build_materials() -> void:
	mat_stone = StandardMaterial3D.new()
	mat_stone.albedo_texture = tex_wall_albedo
	mat_stone.normal_enabled = true
	mat_stone.normal_texture = tex_wall_normal
	mat_stone.normal_scale = 1.15
	mat_stone.roughness = 0.85
	mat_stone.uv1_scale = Vector3(1.5, 2.2, 1.5)

	mat_metal = StandardMaterial3D.new()
	mat_metal.albedo_texture = tex_metal_albedo
	mat_metal.metallic = 0.82
	mat_metal.roughness = 0.34

	mat_flame = _make_emissive_mat(Color(1.0, 0.78, 0.32), ${pal.brazierColor}, 3.6, 0.2, 0.0)
	mat_bolt = _make_emissive_mat(Color(0.95, 0.98, 1.0), Color(0.45, 0.86, 1.0), 3.4, 0.15, 0.4)
	mat_orb = _make_emissive_mat(Color(0.75, 0.95, 1.0), Color(0.22, 0.78, 1.0), 2.9, 0.18, 0.6)
	mat_gem = _make_emissive_mat(Color(0.24, 0.96, 0.64), Color(0.16, 0.92, 0.56), 2.4, 0.15, 0.2)
	mat_gem_big = _make_emissive_mat(Color(0.38, 0.84, 1.0), Color(0.28, 0.76, 1.0), 3.0, 0.12, 0.3)
	mat_heart = _make_emissive_mat(Color(0.98, 0.22, 0.28), Color(0.98, 0.18, 0.24), 2.6, 0.2, 0.1)

	mat_nova = StandardMaterial3D.new()
	mat_nova.albedo_color = Color(0.98, 0.86, 0.42, 0.78)
	mat_nova.emission_enabled = true
	mat_nova.emission = Color(1.0, 0.78, 0.28)
	mat_nova.emission_energy_multiplier = 3.2
	mat_nova.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat_nova.roughness = 0.2

	mat_spark_gold = _make_emissive_mat(Color(1.0, 0.9, 0.4), Color(1.0, 0.78, 0.22), 3.2)
	mat_spark_red = _make_emissive_mat(Color(1.0, 0.34, 0.28), Color(0.96, 0.2, 0.18), 2.8)
	mat_spark_cyan = _make_emissive_mat(Color(0.42, 0.92, 1.0), Color(0.26, 0.84, 1.0), 3.0)

	mat_bat_body = StandardMaterial3D.new()
	mat_bat_body.albedo_color = Color(0.28, 0.08, 0.12)
	mat_bat_body.roughness = 0.55

	mat_bat_wing = StandardMaterial3D.new()
	mat_bat_wing.albedo_color = Color(0.56, 0.11, 0.16)
	mat_bat_wing.roughness = 0.65

	mat_brute_armor = StandardMaterial3D.new()
	mat_brute_armor.albedo_color = Color(0.28, 0.16, 0.38)
	mat_brute_armor.metallic = 0.55
	mat_brute_armor.roughness = 0.42

	mat_brute_horn = StandardMaterial3D.new()
	mat_brute_horn.albedo_color = Color(0.86, 0.84, 0.76)
	mat_brute_horn.roughness = 0.45

	mat_wraith_cloak = StandardMaterial3D.new()
	mat_wraith_cloak.albedo_color = Color(0.18, 0.58, 0.68, 0.72)
	mat_wraith_cloak.emission_enabled = true
	mat_wraith_cloak.emission = Color(0.16, 0.68, 0.82)
	mat_wraith_cloak.emission_energy_multiplier = 1.4
	mat_wraith_cloak.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat_wraith_cloak.roughness = 0.3

	mat_boss_armor = StandardMaterial3D.new()
	mat_boss_armor.albedo_color = Color(0.16, 0.07, 0.12)
	mat_boss_armor.metallic = 0.78
	mat_boss_armor.roughness = 0.28

	mat_boss_glow = _make_emissive_mat(Color(1.0, 0.18, 0.24), Color(1.0, 0.14, 0.2), 3.5)
	mat_eye_yellow = _make_emissive_mat(Color(1.0, 0.94, 0.36), Color(1.0, 0.86, 0.2), 3.4)
	mat_eye_rose = _make_emissive_mat(Color(1.0, 0.34, 0.48), Color(1.0, 0.22, 0.38), 3.4)
	mat_hit_flash = _make_emissive_mat(Color(1.0, 0.95, 0.95), Color(1.0, 0.95, 0.95), 3.0)

	mesh_bolt = CylinderMesh.new()
	mesh_bolt.top_radius = 0.06
	mesh_bolt.bottom_radius = 0.15
	mesh_bolt.height = 1.45
	mesh_bolt.radial_segments = 8

	mesh_orb = BoxMesh.new()
	mesh_orb.size = Vector3(0.24, 0.72, 0.12)

	mesh_gem = PrismMesh.new()
	mesh_gem.size = Vector3(0.42, 0.56, 0.42)

	mesh_heart = SphereMesh.new()
	mesh_heart.radius = 0.32
	mesh_heart.height = 0.64

	mesh_spark = BoxMesh.new()
	mesh_spark.size = Vector3(0.14, 0.14, 0.14)

	mesh_nova_ring = TorusMesh.new()
	mesh_nova_ring.inner_radius = 0.86
	mesh_nova_ring.outer_radius = 1.0
	mesh_nova_ring.rings = 32
	mesh_nova_ring.ring_segments = 10

func _build_environment() -> void:
	var sky_mat := ProceduralSkyMaterial.new()
	sky_mat.sky_top_color = ${pal.skyTop}
	sky_mat.sky_horizon_color = ${pal.skyHorizon}
	sky_mat.ground_bottom_color = ${pal.groundBottom}
	sky_mat.ground_horizon_color = ${pal.skyHorizon}
	sky_mat.sun_angle_max = 18.0

	var sky := Sky.new()
	sky.sky_material = sky_mat

	var env := Environment.new()
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = ${pal.ambientColor}
	env.ambient_light_energy = ${pal.ambientEnergy}
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_exposure = 1.12
	env.fog_enabled = true
	env.fog_light_color = ${pal.fogColor}
	env.fog_density = ${pal.fogDensity}
	env.fog_sky_affect = 0.42
	env.glow_enabled = true
	env.glow_intensity = 0.72
	env.glow_strength = 0.92
	env.glow_bloom = 0.24

	var world_env := WorldEnvironment.new()
	world_env.environment = env
	add_child(world_env)

	var moon := DirectionalLight3D.new()
	moon.light_color = ${pal.moonColor}
	moon.light_energy = ${pal.moonEnergy}
	moon.rotation_degrees = Vector3(-48.0, -34.0, 0.0)
	moon.shadow_enabled = true
	moon.shadow_blur = 1.6
	moon.directional_shadow_max_distance = 58.0
	add_child(moon)

	# Soft rim backlight to carve out dark silhouettes
	var rim := DirectionalLight3D.new()
	rim.light_color = Color(0.45, 0.62, 0.92)
	rim.light_energy = 0.36
	rim.rotation_degrees = Vector3(-22.0, 142.0, 0.0)
	rim.shadow_enabled = false
	add_child(rim)

func _build_arena() -> void:
	# Large tiled PBR cobblestone courtyard
	var floor_mesh := PlaneMesh.new()
	floor_mesh.size = Vector2(96.0, 96.0)
	var floor_mat := StandardMaterial3D.new()
	floor_mat.albedo_texture = tex_cobble_albedo
	floor_mat.normal_enabled = true
	floor_mat.normal_texture = tex_cobble_normal
	floor_mat.normal_scale = 1.35
	floor_mat.roughness_texture = tex_cobble_rough
	floor_mat.roughness = 0.92
	floor_mat.metallic = 0.08
	floor_mat.uv1_scale = Vector3(16.0, 16.0, 1.0)
	floor_mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS

	var floor_node := MeshInstance3D.new()
	floor_node.mesh = floor_mesh
	floor_node.material_override = floor_mat
	add_child(floor_node)

	# Raised central gothic ritual medallion ring
	var medallion := MeshInstance3D.new()
	var med_mesh := CylinderMesh.new()
	med_mesh.top_radius = 6.2
	med_mesh.bottom_radius = 6.6
	med_mesh.height = 0.08
	med_mesh.radial_segments = 24
	medallion.mesh = med_mesh
	medallion.material_override = mat_stone
	medallion.position = Vector3(0.0, 0.02, 0.0)
	add_child(medallion)

	# Perimeter gothic iron fence & corner stone pillars
	var wall_dist: float = ARENA_HALF + 1.4
	for i in range(9):
		var t: float = lerpf(-wall_dist, wall_dist, float(i) / 8.0)
		_spawn_pillar(Vector3(t, 0.0, -wall_dist), 4.6)
		_spawn_pillar(Vector3(t, 0.0, wall_dist), 4.6)
		if i > 0 and i < 8:
			_spawn_pillar(Vector3(-wall_dist, 0.0, t), 4.6)
			_spawn_pillar(Vector3(wall_dist, 0.0, t), 4.6)

	# Decorative iron fence rails along perimeter
	var rail_mesh := BoxMesh.new()
	rail_mesh.size = Vector3(wall_dist * 2.0, 0.16, 0.16)
	for side in [-1.0, 1.0]:
		var rail_z := MeshInstance3D.new()
		rail_z.mesh = rail_mesh
		rail_z.material_override = mat_metal
		rail_z.position = Vector3(0.0, 1.75, side * wall_dist)
		add_child(rail_z)
		var rail_x := MeshInstance3D.new()
		rail_x.mesh = rail_mesh
		rail_x.material_override = mat_metal
		rail_x.rotation_degrees = Vector3(0.0, 90.0, 0.0)
		rail_x.position = Vector3(side * wall_dist, 1.75, 0.0)
		add_child(rail_x)

	# 8 Flickering Flame Braziers ringing the courtyard
	for b in range(8):
		var angle: float = TAU * float(b) / 8.0 + 0.39
		var radius: float = 15.5 if b % 2 == 0 else 28.0
		_spawn_brazier(Vector3(cos(angle) * radius, 0.0, sin(angle) * radius), float(b) * 1.7)

	# Ruined interior pillars & tilted gravestones for depth and parallax
	var ruin_positions: Array[Vector3] = [
		Vector3(-19.0, 0.0, -14.0), Vector3(19.0, 0.0, -15.0),
		Vector3(-21.0, 0.0, 17.0), Vector3(20.0, 0.0, 16.0),
	]
	for rp in ruin_positions:
		_spawn_pillar(rp, randf_range(3.2, 5.8))

	for g in range(18):
		var ang: float = randf() * TAU
		var dist: float = randf_range(10.0, 34.0)
		_spawn_gravestone(Vector3(cos(ang) * dist, 0.0, sin(ang) * dist))

	world_entities = Node3D.new()
	add_child(world_entities)
	fx_layer = Node3D.new()
	add_child(fx_layer)

func _spawn_pillar(pos: Vector3, height: float) -> void:
	var root := Node3D.new()
	root.position = pos
	add_child(root)

	var base := MeshInstance3D.new()
	var base_mesh := BoxMesh.new()
	base_mesh.size = Vector3(1.85, 0.45, 1.85)
	base.mesh = base_mesh
	base.material_override = mat_stone
	base.position = Vector3(0.0, 0.22, 0.0)
	root.add_child(base)

	var shaft := MeshInstance3D.new()
	var shaft_mesh := BoxMesh.new()
	shaft_mesh.size = Vector3(1.3, height, 1.3)
	shaft.mesh = shaft_mesh
	shaft.material_override = mat_stone
	shaft.position = Vector3(0.0, height * 0.5 + 0.35, 0.0)
	root.add_child(shaft)

	var cap := MeshInstance3D.new()
	var cap_mesh := BoxMesh.new()
	cap_mesh.size = Vector3(1.75, 0.36, 1.75)
	cap.mesh = cap_mesh
	cap.material_override = mat_stone
	cap.position = Vector3(0.0, height + 0.48, 0.0)
	root.add_child(cap)

func _spawn_gravestone(pos: Vector3) -> void:
	var stone := MeshInstance3D.new()
	var gm := BoxMesh.new()
	gm.size = Vector3(0.75, randf_range(0.95, 1.55), 0.22)
	stone.mesh = gm
	stone.material_override = mat_stone
	stone.position = Vector3(pos.x, gm.size.y * 0.45, pos.z)
	stone.rotation_degrees = Vector3(randf_range(-8.0, 8.0), randf() * 360.0, randf_range(-10.0, 10.0))
	add_child(stone)

func _spawn_brazier(pos: Vector3, phase: float) -> void:
	var root := Node3D.new()
	root.position = pos
	add_child(root)

	var stand := MeshInstance3D.new()
	var stand_mesh := CylinderMesh.new()
	stand_mesh.top_radius = 0.65
	stand_mesh.bottom_radius = 0.45
	stand_mesh.height = 1.45
	stand.mesh = stand_mesh
	stand.material_override = mat_metal
	stand.position = Vector3(0.0, 0.72, 0.0)
	root.add_child(stand)

	var flame := MeshInstance3D.new()
	var flame_mesh := PrismMesh.new()
	flame_mesh.size = Vector3(0.7, 0.95, 0.7)
	flame.mesh = flame_mesh
	flame.material_override = mat_flame
	flame.position = Vector3(0.0, 1.75, 0.0)
	root.add_child(flame)

	var light := OmniLight3D.new()
	light.light_color = ${pal.brazierColor}
	light.light_energy = 4.2
	light.omni_range = 12.5
	light.omni_attenuation = 1.4
	light.position = Vector3(0.0, 2.25, 0.0)
	root.add_child(light)

	var embers := CPUParticles3D.new()
	embers.position = Vector3(0.0, 1.75, 0.0)
	embers.amount = 14
	embers.lifetime = 1.6
	embers.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
	embers.emission_sphere_radius = 0.32
	embers.direction = Vector3(0.0, 1.0, 0.0)
	embers.spread = 22.0
	embers.gravity = Vector3(0.0, 0.6, 0.0)
	embers.initial_velocity_min = 0.9
	embers.initial_velocity_max = 1.9
	embers.scale_amount_min = 0.6
	embers.scale_amount_max = 1.3
	embers.mesh = mesh_spark
	embers.material_override = mat_flame
	root.add_child(embers)

	brazier_lights.append({"light": light, "flame": flame, "phase": phase, "base_energy": 4.2})

func _build_player() -> void:
	player = Node3D.new()
	add_child(player)

	player_body = Node3D.new()
	player_body.scale = Vector3(1.18, 1.18, 1.18)
	player.add_child(player_body)

	var mat_armor := StandardMaterial3D.new()
	mat_armor.albedo_color = Color(0.32, 0.48, 0.72)
	mat_armor.metallic = 0.65
	mat_armor.roughness = 0.3
	mat_armor.emission_enabled = true
	mat_armor.emission = Color(0.12, 0.24, 0.42)
	mat_armor.emission_energy_multiplier = 0.65

	var mat_cloak := StandardMaterial3D.new()
	mat_cloak.albedo_color = Color(0.2, 0.4, 0.68)
	mat_cloak.roughness = 0.68
	mat_cloak.emission_enabled = true
	mat_cloak.emission = Color(0.08, 0.2, 0.38)
	mat_cloak.emission_energy_multiplier = 0.42

	var mat_boots := StandardMaterial3D.new()
	mat_boots.albedo_color = Color(0.18, 0.22, 0.3)
	mat_boots.roughness = 0.55

	var mat_trim := StandardMaterial3D.new()
	mat_trim.albedo_color = Color(0.96, 0.78, 0.28)
	mat_trim.metallic = 0.85
	mat_trim.roughness = 0.24
	mat_trim.emission_enabled = true
	mat_trim.emission = Color(0.7, 0.52, 0.12)
	mat_trim.emission_energy_multiplier = 0.45

	# Subtle glowing ground halo so hero stays unmistakable in huge hordes
	player_ring = MeshInstance3D.new()
	var ring_mesh := TorusMesh.new()
	ring_mesh.inner_radius = 0.86
	ring_mesh.outer_radius = 1.0
	ring_mesh.rings = 32
	ring_mesh.ring_segments = 10
	player_ring.mesh = ring_mesh
	var mat_ring := StandardMaterial3D.new()
	mat_ring.albedo_color = Color(0.4, 0.88, 1.0, 0.68)
	mat_ring.emission_enabled = true
	mat_ring.emission = Color(0.32, 0.84, 1.0)
	mat_ring.emission_energy_multiplier = 2.2
	mat_ring.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	player_ring.material_override = mat_ring
	player_ring.scale = Vector3(1.0, 0.25, 1.0)
	player_ring.position = Vector3(0.0, 0.08, 0.0)
	player.add_child(player_ring)

	# Articulated boots / legs
	var leg_mesh := BoxMesh.new()
	leg_mesh.size = Vector3(0.24, 0.62, 0.28)
	player_leg_l = MeshInstance3D.new()
	player_leg_l.mesh = leg_mesh
	player_leg_l.material_override = mat_boots
	player_leg_l.position = Vector3(-0.19, 0.34, 0.0)
	player_body.add_child(player_leg_l)
	player_tint_meshes.append(player_leg_l)
	player_base_mats.append(mat_boots)

	player_leg_r = MeshInstance3D.new()
	player_leg_r.mesh = leg_mesh
	player_leg_r.material_override = mat_boots
	player_leg_r.position = Vector3(0.19, 0.34, 0.0)
	player_body.add_child(player_leg_r)
	player_tint_meshes.append(player_leg_r)
	player_base_mats.append(mat_boots)

	# Armored torso
	var torso := MeshInstance3D.new()
	var torso_mesh := CapsuleMesh.new()
	torso_mesh.radius = 0.42
	torso_mesh.height = 1.25
	torso.mesh = torso_mesh
	torso.material_override = mat_armor
	torso.position = Vector3(0.0, 1.12, 0.0)
	player_body.add_child(torso)
	player_tint_meshes.append(torso)
	player_base_mats.append(mat_armor)

	# Shoulder pauldrons
	for sx in [-0.48, 0.48]:
		var p := MeshInstance3D.new()
		var pm := SphereMesh.new()
		pm.radius = 0.25
		pm.height = 0.4
		p.mesh = pm
		p.material_override = mat_trim
		p.position = Vector3(sx, 1.54, 0.0)
		player_body.add_child(p)
		player_tint_meshes.append(p)
		player_base_mats.append(mat_trim)

	# Hooded helm
	var head := MeshInstance3D.new()
	var head_mesh := SphereMesh.new()
	head_mesh.radius = 0.32
	head_mesh.height = 0.64
	head.mesh = head_mesh
	head.material_override = mat_cloak
	head.position = Vector3(0.0, 1.98, 0.0)
	player_body.add_child(head)
	player_tint_meshes.append(head)
	player_base_mats.append(mat_cloak)

	# Glowing hunter eyes (facing -Z)
	for ex in [-0.11, 0.11]:
		var eye := MeshInstance3D.new()
		var em := BoxMesh.new()
		em.size = Vector3(0.09, 0.05, 0.06)
		eye.mesh = em
		eye.material_override = mat_spark_cyan
		eye.position = Vector3(ex, 2.0, -0.28)
		player_body.add_child(eye)

	# Flowing rear cape
	player_cape = MeshInstance3D.new()
	var cape_mesh := BoxMesh.new()
	cape_mesh.size = Vector3(0.82, 1.32, 0.1)
	player_cape.mesh = cape_mesh
	player_cape.material_override = mat_cloak
	player_cape.position = Vector3(0.0, 1.12, 0.44)
	player_cape.rotation_degrees = Vector3(16.0, 0.0, 0.0)
	player_body.add_child(player_cape)
	player_tint_meshes.append(player_cape)
	player_base_mats.append(mat_cloak)

	# Glowing silver crossbow/staff in right hand
	var staff := MeshInstance3D.new()
	var staff_mesh := CylinderMesh.new()
	staff_mesh.top_radius = 0.045
	staff_mesh.bottom_radius = 0.065
	staff_mesh.height = 1.55
	staff.mesh = staff_mesh
	staff.material_override = mat_metal
	staff.position = Vector3(0.56, 1.24, -0.48)
	staff.rotation_degrees = Vector3(82.0, 0.0, 0.0)
	player_body.add_child(staff)

	var tip := MeshInstance3D.new()
	tip.mesh = mesh_gem
	tip.material_override = mat_bolt
	tip.scale = Vector3(0.5, 0.5, 0.5)
	tip.position = Vector3(0.56, 1.3, -1.24)
	player_body.add_child(tip)

	# Hip lantern visual + warm dynamic light across wet flagstones
	var lantern_orb := MeshInstance3D.new()
	var lantern_mesh := SphereMesh.new()
	lantern_mesh.radius = 0.16
	lantern_mesh.height = 0.32
	lantern_orb.mesh = lantern_mesh
	lantern_orb.material_override = mat_spark_cyan
	lantern_orb.position = Vector3(-0.46, 1.05, 0.08)
	player_body.add_child(lantern_orb)

	player_lantern = OmniLight3D.new()
	player_lantern.light_color = Color(0.58, 0.88, 1.0)
	player_lantern.light_energy = 3.8
	player_lantern.omni_range = 12.5
	player_lantern.omni_attenuation = 1.25
	player_lantern.position = Vector3(-0.42, 1.85, 0.0)
	player.add_child(player_lantern)

	# Angled tactical 3D camera — add_child MUST happen before look_at()
	camera = Camera3D.new()
	camera.fov = 50.0
	camera.near = 0.2
	camera.far = 180.0
	add_child(camera)
	camera.current = true
	_snap_camera()

	# Drifting moonlit dust motes
	dust_particles = CPUParticles3D.new()
	dust_particles.amount = 65
	dust_particles.lifetime = 5.5
	dust_particles.emission_shape = CPUParticles3D.EMISSION_SHAPE_BOX
	dust_particles.emission_box_extents = Vector3(18.0, 5.5, 18.0)
	dust_particles.position = Vector3(0.0, 3.2, 0.0)
	dust_particles.gravity = Vector3(0.15, -0.18, 0.08)
	dust_particles.initial_velocity_min = 0.25
	dust_particles.initial_velocity_max = 0.65
	dust_particles.scale_amount_min = 0.3
	dust_particles.scale_amount_max = 0.65
	dust_particles.mesh = mesh_spark
	dust_particles.material_override = mat_spark_cyan
	add_child(dust_particles)

func _build_fx_helpers() -> void:
	nova_ring_node = MeshInstance3D.new()
	nova_ring_node.mesh = mesh_nova_ring
	nova_ring_node.material_override = mat_nova
	nova_ring_node.visible = false
	add_child(nova_ring_node)

	level_pillar_node = MeshInstance3D.new()
	var p_mesh := CylinderMesh.new()
	p_mesh.top_radius = 1.9
	p_mesh.bottom_radius = 2.4
	p_mesh.height = 12.0
	level_pillar_node.mesh = p_mesh
	var p_mat := StandardMaterial3D.new()
	p_mat.albedo_color = Color(0.95, 0.85, 0.4, 0.32)
	p_mat.emission_enabled = true
	p_mat.emission = Color(1.0, 0.82, 0.25)
	p_mat.emission_energy_multiplier = 2.8
	p_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	level_pillar_node.material_override = p_mat
	level_pillar_node.visible = false
	add_child(level_pillar_node)

func _make_card_style(border_color: Color) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = Color(0.05, 0.07, 0.11, 0.9)
	s.border_color = border_color
	s.set_border_width_all(2)
	s.set_corner_radius_all(8)
	s.set_content_margin_all(12)
	return s

func _get_camera_offset() -> Vector3:
	var height: float = camera_distance * 0.92
	return Vector3(sin(camera_yaw) * camera_distance, height, cos(camera_yaw) * camera_distance)

func _snap_camera() -> void:
	if camera == null:
		return
	camera_base_pos = player_pos + _get_camera_offset()
	camera.position = camera_base_pos
	camera.look_at(player_pos + Vector3(0.0, CAMERA_LOOK_HEIGHT, 0.0), Vector3.UP)

func _wrap_centered(panel: Control) -> CenterContainer:
	var center := CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_FULL_RECT)
	center.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud_root.add_child(center)
	center.add_child(panel)
	return center

func _build_hud() -> void:
	hud_layer = CanvasLayer.new()
	add_child(hud_layer)

	hud_root = Control.new()
	hud_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	hud_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud_layer.add_child(hud_root)

	# Top-left stats card (anchored to top-left corner at any resolution)
	var top_card := PanelContainer.new()
	top_card.set_anchors_preset(Control.PRESET_TOP_LEFT)
	top_card.offset_left = 18.0
	top_card.offset_top = 16.0
	top_card.custom_minimum_size = Vector2(360, 0)
	top_card.mouse_filter = Control.MOUSE_FILTER_IGNORE
	top_card.add_theme_stylebox_override("panel", _make_card_style(Color(0.28, 0.42, 0.64, 0.72)))
	hud_root.add_child(top_card)

	var top_box := VBoxContainer.new()
	top_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	top_box.add_theme_constant_override("separation", 6)
	top_card.add_child(top_box)

	stats_label = Label.new()
	stats_label.add_theme_font_size_override("font_size", 17)
	stats_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	top_box.add_child(stats_label)

	hp_bar = ProgressBar.new()
	hp_bar.custom_minimum_size = Vector2(320, 16)
	hp_bar.show_percentage = false
	hp_bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var hp_fill := StyleBoxFlat.new()
	hp_fill.bg_color = Color(0.92, 0.2, 0.28)
	hp_fill.set_corner_radius_all(4)
	hp_bar.add_theme_stylebox_override("fill", hp_fill)
	top_box.add_child(hp_bar)

	dash_bar = ProgressBar.new()
	dash_bar.custom_minimum_size = Vector2(320, 8)
	dash_bar.show_percentage = false
	dash_bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var dash_fill := StyleBoxFlat.new()
	dash_fill.bg_color = Color(0.28, 0.84, 1.0)
	dash_fill.set_corner_radius_all(3)
	dash_bar.add_theme_stylebox_override("fill", dash_fill)
	top_box.add_child(dash_bar)

	xp_bar = ProgressBar.new()
	xp_bar.custom_minimum_size = Vector2(320, 10)
	xp_bar.show_percentage = false
	xp_bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var xp_fill := StyleBoxFlat.new()
	xp_fill.bg_color = Color(0.2, 0.9, 0.56)
	xp_fill.set_corner_radius_all(3)
	xp_bar.add_theme_stylebox_override("fill", xp_fill)
	top_box.add_child(xp_bar)

	weapon_label = Label.new()
	weapon_label.add_theme_font_size_override("font_size", 12)
	weapon_label.modulate = Color(0.75, 0.86, 0.98)
	weapon_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	top_box.add_child(weapon_label)

	# Center-top survival timer
	timer_label = Label.new()
	timer_label.set_anchors_preset(Control.PRESET_CENTER_TOP)
	timer_label.offset_left = -90.0
	timer_label.offset_right = 90.0
	timer_label.offset_top = 14.0
	timer_label.offset_bottom = 58.0
	timer_label.grow_horizontal = Control.GROW_DIRECTION_BOTH
	timer_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	timer_label.add_theme_font_size_override("font_size", 32)
	timer_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud_root.add_child(timer_label)

	# Boss health bar (anchored top-center beneath timer)
	boss_panel = PanelContainer.new()
	boss_panel.set_anchors_preset(Control.PRESET_CENTER_TOP)
	boss_panel.offset_left = -260.0
	boss_panel.offset_right = 260.0
	boss_panel.offset_top = 64.0
	boss_panel.grow_horizontal = Control.GROW_DIRECTION_BOTH
	boss_panel.custom_minimum_size = Vector2(520, 0)
	boss_panel.visible = false
	boss_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	boss_panel.add_theme_stylebox_override("panel", _make_card_style(Color(0.95, 0.2, 0.28, 0.9)))
	hud_root.add_child(boss_panel)

	var boss_box := VBoxContainer.new()
	boss_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	boss_panel.add_child(boss_box)
	boss_label = Label.new()
	boss_label.text = "DREAD LORD"
	boss_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	boss_label.add_theme_font_size_override("font_size", 15)
	boss_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	boss_box.add_child(boss_label)
	boss_bar = ProgressBar.new()
	boss_bar.custom_minimum_size = Vector2(490, 14)
	boss_bar.show_percentage = false
	boss_bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var b_fill := StyleBoxFlat.new()
	b_fill.bg_color = Color(0.98, 0.16, 0.22)
	boss_bar.add_theme_stylebox_override("fill", b_fill)
	boss_box.add_child(boss_bar)

	# Center-top event banner
	banner_label = Label.new()
	banner_label.set_anchors_preset(Control.PRESET_CENTER_TOP)
	banner_label.offset_left = -360.0
	banner_label.offset_right = 360.0
	banner_label.offset_top = 132.0
	banner_label.offset_bottom = 176.0
	banner_label.grow_horizontal = Control.GROW_DIRECTION_BOTH
	banner_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	banner_label.add_theme_font_size_override("font_size", 26)
	banner_label.modulate = Color(1.0, 0.82, 0.34, 0.0)
	banner_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud_root.add_child(banner_label)

	# Live mini-radar (anchored top-right)
	radar_control = Control.new()
	radar_control.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	radar_control.offset_left = -164.0
	radar_control.offset_right = -20.0
	radar_control.offset_top = 16.0
	radar_control.offset_bottom = 160.0
	radar_control.custom_minimum_size = Vector2(144, 144)
	radar_control.mouse_filter = Control.MOUSE_FILTER_IGNORE
	radar_control.draw.connect(_draw_radar)
	hud_root.add_child(radar_control)

	# Bottom-center controls hint
	controls_hint_label = Label.new()
	controls_hint_label.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	controls_hint_label.offset_left = -420.0
	controls_hint_label.offset_right = 420.0
	controls_hint_label.offset_top = -34.0
	controls_hint_label.offset_bottom = -10.0
	controls_hint_label.grow_horizontal = Control.GROW_DIRECTION_BOTH
	controls_hint_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	controls_hint_label.add_theme_font_size_override("font_size", 13)
	controls_hint_label.modulate = Color(0.82, 0.9, 1.0, 0.82)
	controls_hint_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	controls_hint_label.text = "WASD Move  ·  Q/E or Right-Drag Rotate  ·  Scroll Zoom  ·  Space Dash  ·  Esc Pause"
	hud_root.add_child(controls_hint_label)

	# Level-up card overlay (dead-center at any resolution)
	level_panel = PanelContainer.new()
	level_panel.custom_minimum_size = Vector2(580, 320)
	level_panel.visible = false
	level_panel.add_theme_stylebox_override("panel", _make_card_style(Color(0.28, 0.8, 1.0, 0.92)))
	_wrap_centered(level_panel)

	var lv_vbox := VBoxContainer.new()
	lv_vbox.add_theme_constant_override("separation", 12)
	level_panel.add_child(lv_vbox)

	var lv_title := Label.new()
	lv_title.text = "LEVEL UP — Choose an upgrade (1 / 2 / 3)"
	lv_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	lv_title.add_theme_font_size_override("font_size", 22)
	lv_vbox.add_child(lv_title)

	for i in range(3):
		var btn := Button.new()
		btn.custom_minimum_size = Vector2(530, 68)
		btn.pressed.connect(_on_upgrade_selected.bind(i))
		lv_vbox.add_child(btn)
		level_buttons.append(btn)

	# Pause panel (dead-center)
	pause_panel = PanelContainer.new()
	pause_panel.custom_minimum_size = Vector2(380, 140)
	pause_panel.visible = false
	pause_panel.add_theme_stylebox_override("panel", _make_card_style(Color(0.6, 0.72, 0.9, 0.8)))
	_wrap_centered(pause_panel)
	var p_lbl := Label.new()
	p_lbl.text = "PAUSED\\nPress Esc / P to resume"
	p_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	p_lbl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	p_lbl.add_theme_font_size_override("font_size", 24)
	pause_panel.add_child(p_lbl)

	# Game over panel (dead-center)
	gameover_panel = PanelContainer.new()
	gameover_panel.custom_minimum_size = Vector2(520, 195)
	gameover_panel.visible = false
	gameover_panel.add_theme_stylebox_override("panel", _make_card_style(Color(0.95, 0.25, 0.3, 0.92)))
	_wrap_centered(gameover_panel)

	var go_vbox := VBoxContainer.new()
	go_vbox.add_theme_constant_override("separation", 16)
	gameover_panel.add_child(go_vbox)

	gameover_label = Label.new()
	gameover_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	gameover_label.add_theme_font_size_override("font_size", 22)
	go_vbox.add_child(gameover_label)

	var retry_btn := Button.new()
	retry_btn.text = "Play Again (Enter)"
	retry_btn.custom_minimum_size = Vector2(240, 46)
	retry_btn.pressed.connect(_reset_game)
	go_vbox.add_child(retry_btn)

func _draw_radar() -> void:
	var center := Vector2(72.0, 72.0)
	var radius: float = 68.0
	var radar_range: float = 26.0
	radar_control.draw_circle(center, radius, Color(0.04, 0.06, 0.1, 0.78))
	radar_control.draw_arc(center, radius, 0.0, TAU, 48, Color(0.32, 0.56, 0.85, 0.72), 2.0)
	radar_control.draw_arc(center, radius * 0.5, 0.0, TAU, 36, Color(0.24, 0.38, 0.58, 0.35), 1.0)

	for g in gems:
		var gp: Vector3 = g["pos"]
		var rel: Vector2 = Vector2(gp.x - player_pos.x, gp.z - player_pos.z).rotated(camera_yaw) / radar_range * (radius - 6.0)
		if rel.length() < radius - 5.0:
			radar_control.draw_circle(center + rel, 2.0, Color(0.24, 0.94, 0.62, 0.85))

	for e in enemies:
		var ep: Vector3 = e["pos"]
		var rel: Vector2 = Vector2(ep.x - player_pos.x, ep.z - player_pos.z).rotated(camera_yaw) / radar_range * (radius - 6.0)
		if rel.length() < radius - 4.0:
			var is_boss: bool = bool(e["boss"])
			var dot_col: Color = Color(1.0, 0.2, 0.28) if is_boss else Color(0.95, 0.42, 0.34, 0.9)
			radar_control.draw_circle(center + rel, 5.0 if is_boss else 2.6, dot_col)

	# Player chevron
	radar_control.draw_circle(center, 4.0, Color(0.45, 0.88, 1.0))

func _reset_game() -> void:
	for child in world_entities.get_children():
		child.queue_free()
	for child in fx_layer.get_children():
		child.queue_free()
	enemies.clear()
	projectiles.clear()
	gems.clear()
	hearts.clear()
	orb_nodes.clear()
	popups.clear()
	bursts.clear()

	player_pos = Vector3.ZERO
	player.position = player_pos
	player_facing = 0.0
	player_body.rotation.y = player_facing
	player_body.position.y = 0.0
	player_leg_l.rotation.x = 0.0
	player_leg_r.rotation.x = 0.0
	player_max_hp = 120.0
	player_hp = 120.0
	player_speed = 8.4
	player_invuln = 0.0
	player_hit_flash = 0.0
	dash_timer = 0.0
	dash_cooldown = 0.0
	dash_cooldown_max = 2.4
	camera_yaw = 0.0
	camera_distance = CAMERA_DIST_DEFAULT
	camera_dragging = false
	camera_shake = 0.0
	_snap_camera()

	level = 1
	xp = 0.0
	xp_to_next = 10.0
	kills = 0
	elapsed_time = 0.0
	spawn_timer = 0.35
	fire_timer = 0.25
	nova_timer = 3.0
	next_boss_time = 55.0
	boss_active_hp = -1.0
	boss_active_max_hp = 1.0

	bolt_count = 1
	bolt_damage = 22.0
	bolt_cooldown = 0.56
	bolt_pierce = 0
	orb_count = 1
	orb_angle = 0.0
	orb_damage = 24.0
	nova_level = 0
	nova_cooldown = 4.2
	nova_radius = 5.4
	nova_damage = 42.0
	magnet_radius = 4.8

	is_leveling_up = false
	is_paused = false
	is_game_over = false
	level_panel.visible = false
	pause_panel.visible = false
	gameover_panel.visible = false
	boss_panel.visible = false
	nova_ring_node.visible = false
	level_pillar_node.visible = false
	_sync_orb_nodes()
	_show_banner("${pal.label.toUpperCase()} — SURVIVE", 2.4)
	_update_hud()

func _show_banner(text: String, duration: float) -> void:
	banner_label.text = text
	banner_life = duration

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseButton:
		var mb := event as InputEventMouseButton
		if mb.button_index == MOUSE_BUTTON_RIGHT or mb.button_index == MOUSE_BUTTON_MIDDLE:
			camera_dragging = mb.pressed
			return
		if mb.pressed and mb.button_index == MOUSE_BUTTON_WHEEL_UP:
			camera_distance = clampf(camera_distance - 1.4, CAMERA_DIST_MIN, CAMERA_DIST_MAX)
			return
		if mb.pressed and mb.button_index == MOUSE_BUTTON_WHEEL_DOWN:
			camera_distance = clampf(camera_distance + 1.4, CAMERA_DIST_MIN, CAMERA_DIST_MAX)
			return
	if event is InputEventMouseMotion and camera_dragging:
		var mm := event as InputEventMouseMotion
		camera_yaw = wrapf(camera_yaw - mm.relative.x * 0.0065, -PI, PI)
		return
	if event.is_action_pressed("pause") and not is_leveling_up and not is_game_over:
		is_paused = not is_paused
		pause_panel.visible = is_paused
		return
	if is_leveling_up and event is InputEventKey:
		var key_ev := event as InputEventKey
		if key_ev.pressed and not key_ev.echo:
			if key_ev.keycode == KEY_1 or key_ev.physical_keycode == KEY_1:
				_on_upgrade_selected(0)
			elif key_ev.keycode == KEY_2 or key_ev.physical_keycode == KEY_2:
				_on_upgrade_selected(1)
			elif key_ev.keycode == KEY_3 or key_ev.physical_keycode == KEY_3:
				_on_upgrade_selected(2)
	elif is_game_over and event.is_action_pressed("ui_accept"):
		_reset_game()

func _update_camera(delta: float, apply_shake: bool) -> void:
	if camera == null:
		return
	var turn_input: float = Input.get_axis("turn_left", "turn_right")
	if absf(turn_input) > 0.01:
		camera_yaw = wrapf(camera_yaw + turn_input * 1.9 * delta, -PI, PI)
	var target_fov: float = 55.0 if (apply_shake and dash_timer > 0.0) else 50.0
	camera.fov = lerpf(camera.fov, target_fov, minf(1.0, delta * 10.0))
	var desired_pos: Vector3 = player_pos + _get_camera_offset()
	camera_base_pos = camera_base_pos.lerp(desired_pos, minf(1.0, delta * 8.0))
	var shake_vec := Vector3.ZERO
	if apply_shake:
		camera_shake = maxf(0.0, camera_shake - delta * 2.6)
		if camera_shake > 0.001:
			shake_vec = Vector3(
				(randf() - 0.5) * camera_shake * 0.65,
				(randf() - 0.5) * camera_shake * 0.35,
				(randf() - 0.5) * camera_shake * 0.65
			)
	camera.position = camera_base_pos + shake_vec
	camera.look_at(player_pos + Vector3(0.0, CAMERA_LOOK_HEIGHT, 0.0), Vector3.UP)
	dust_particles.position = Vector3(player_pos.x, 3.2, player_pos.z)

func _process(delta: float) -> void:
	_animate_atmosphere(delta)
	if is_game_over or is_leveling_up or is_paused:
		_update_camera(delta, false)
		return

	elapsed_time += delta

	if banner_life > 0.0:
		banner_life = maxf(0.0, banner_life - delta)
		banner_label.modulate.a = clampf(banner_life, 0.0, 1.0)

	# 1. Camera-relative player movement & Arcane Dash
	var move_2d: Vector2 = Input.get_vector("move_left", "move_right", "move_up", "move_down")
	var cam_forward := Vector3(-sin(camera_yaw), 0.0, -cos(camera_yaw))
	var cam_right := Vector3(cos(camera_yaw), 0.0, -sin(camera_yaw))
	var move_dir: Vector3 = cam_right * move_2d.x - cam_forward * move_2d.y
	if move_dir.length_squared() > 1.0:
		move_dir = move_dir.normalized()

	if dash_cooldown > 0.0:
		dash_cooldown = maxf(0.0, dash_cooldown - delta)
	if Input.is_action_just_pressed("dash") and dash_cooldown <= 0.0 and dash_timer <= 0.0:
		dash_timer = 0.22
		dash_cooldown = dash_cooldown_max
		dash_dir = move_dir.normalized() if move_dir.length_squared() > 0.01 else Vector3(-sin(player_facing), 0.0, -cos(player_facing))
		player_invuln = maxf(player_invuln, 0.28)
		_spawn_burst(player_pos + Vector3(0.0, 0.6, 0.0), mat_spark_cyan, 10, 5.5)

	var speed_mult: float = 1.0
	var step_vec: Vector3 = move_dir
	if dash_timer > 0.0:
		dash_timer = maxf(0.0, dash_timer - delta)
		step_vec = dash_dir
		speed_mult = 2.85

	player_pos += step_vec * player_speed * speed_mult * delta
	player_pos.x = clampf(player_pos.x, -ARENA_HALF, ARENA_HALF)
	player_pos.z = clampf(player_pos.z, -ARENA_HALF, ARENA_HALF)
	player.position = player_pos

	if step_vec.length_squared() > 0.01:
		var target_angle: float = atan2(-step_vec.x, -step_vec.z)
		player_facing = lerp_angle(player_facing, target_angle, minf(1.0, delta * 14.0))
		walk_phase += delta * (14.0 if dash_timer > 0.0 else 10.5)
		player_body.position.y = absf(sin(walk_phase)) * 0.14
		player_leg_l.rotation.x = sin(walk_phase) * 0.55
		player_leg_r.rotation.x = -sin(walk_phase) * 0.55
		player_cape.rotation_degrees.x = 24.0 + sin(walk_phase * 2.0) * 6.0 + (18.0 if dash_timer > 0.0 else 0.0)
	else:
		player_body.position.y = lerpf(player_body.position.y, 0.0, minf(1.0, delta * 10.0))
		player_leg_l.rotation.x = lerpf(player_leg_l.rotation.x, 0.0, minf(1.0, delta * 10.0))
		player_leg_r.rotation.x = lerpf(player_leg_r.rotation.x, 0.0, minf(1.0, delta * 10.0))
		player_cape.rotation_degrees.x = lerpf(player_cape.rotation_degrees.x, 12.0 + sin(elapsed_time * 2.5) * 3.0, minf(1.0, delta * 6.0))
		# Aim toward nearest enemy while standing still
		if not enemies.is_empty():
			var aim_idx: int = -1
			var aim_d2: float = INF
			for e_i in range(enemies.size()):
				var ep: Vector3 = enemies[e_i]["pos"]
				var dd: float = player_pos.distance_squared_to(ep)
				if dd < aim_d2:
					aim_d2 = dd
					aim_idx = e_i
			if aim_idx >= 0:
				var aim_dir: Vector3 = (enemies[aim_idx]["pos"] as Vector3) - player_pos
				aim_dir.y = 0.0
				if aim_dir.length_squared() > 0.01:
					player_facing = lerp_angle(player_facing, atan2(-aim_dir.x, -aim_dir.z), minf(1.0, delta * 10.0))
	player_body.rotation.y = player_facing
	player_ring.rotation.y += delta * 1.4

	# Smooth orbit-follow camera with dash FOV kick & trauma shake
	_update_camera(delta, true)

	# Player hit-flash
	if player_invuln > 0.0:
		player_invuln = maxf(0.0, player_invuln - delta)
	if player_hit_flash > 0.0:
		player_hit_flash = maxf(0.0, player_hit_flash - delta)
		for m in player_tint_meshes:
			m.material_override = mat_hit_flash
	else:
		for i in range(player_tint_meshes.size()):
			player_tint_meshes[i].material_override = player_base_mats[i]

	# 2. Spawning enemies & Dread Lord mini-bosses
	spawn_timer -= delta
	if spawn_timer <= 0.0:
		var ramp: float = clampf(1.0 - elapsed_time / 240.0, 0.32, 1.0)
		spawn_timer = BASE_SPAWN_INTERVAL * ramp
		var burst: int = 1 + int(elapsed_time / 38.0)
		for _b in range(mini(burst, 4)):
			if enemies.size() < MAX_ENEMIES:
				_spawn_enemy(false)

	if elapsed_time >= next_boss_time:
		next_boss_time += 60.0
		_spawn_enemy(true)
		camera_shake = maxf(camera_shake, 0.75)
		_show_banner("DREAD LORD APPROACHES!", 2.8)

	# 3. Auto-aimed silver bolts
	fire_timer -= delta
	if fire_timer <= 0.0 and not enemies.is_empty():
		fire_timer = bolt_cooldown
		_fire_bolts()

	# 4. Orbiting lantern blades
	if orb_count > 0:
		orb_angle += 2.85 * delta
		_update_orbs(delta)

	# 5. Consecrated Nova shockwave
	if nova_level > 0:
		nova_timer -= delta
		if nova_timer <= 0.0:
			nova_timer = nova_cooldown
			_trigger_nova()

	_update_projectiles(delta)
	_update_enemies(delta)
	_update_pickups(delta)
	_update_fx(delta)
	_update_hud()
	radar_control.queue_redraw()

func _animate_atmosphere(delta: float) -> void:
	var t: float = Time.get_ticks_msec() * 0.001
	for b in brazier_lights:
		var light := b["light"] as OmniLight3D
		var flame := b["flame"] as MeshInstance3D
		var phase: float = float(b["phase"])
		var flicker: float = sin(t * 7.2 + phase) * 0.45 + sin(t * 13.7 + phase * 2.1) * 0.25
		light.light_energy = float(b["base_energy"]) + flicker
		flame.rotation.y += delta * 2.2
		flame.scale = Vector3(1.0 + flicker * 0.08, 1.0 + flicker * 0.16, 1.0 + flicker * 0.08)

	if nova_ring_life > 0.0:
		nova_ring_life = maxf(0.0, nova_ring_life - delta)
		var prog: float = 1.0 - nova_ring_life / 0.48
		var r: float = maxf(0.5, prog * nova_radius)
		nova_ring_node.scale = Vector3(r, 0.45, r)
		nova_ring_node.visible = nova_ring_life > 0.0
	if level_pillar_life > 0.0:
		level_pillar_life = maxf(0.0, level_pillar_life - delta)
		level_pillar_node.position = Vector3(player_pos.x, 6.0, player_pos.z)
		level_pillar_node.rotation.y += delta * 3.0
		var sc: float = clampf(level_pillar_life / 0.9, 0.0, 1.0)
		level_pillar_node.scale = Vector3(sc, 1.0, sc)
		level_pillar_node.visible = level_pillar_life > 0.0

func _build_enemy_mesh(kind: String) -> Dictionary:
	var root := Node3D.new()
	var tint_meshes: Array[MeshInstance3D] = []
	var base_mats: Array[StandardMaterial3D] = []
	var wing_l: Node3D = null
	var wing_r: Node3D = null

	if kind == "boss":
		var body := MeshInstance3D.new()
		var bm := CapsuleMesh.new()
		bm.radius = 0.95
		bm.height = 3.0
		body.mesh = bm
		body.material_override = mat_boss_armor
		body.position = Vector3(0.0, 1.8, 0.0)
		root.add_child(body)
		tint_meshes.append(body)
		base_mats.append(mat_boss_armor)
		for hx in [-0.65, 0.65]:
			var horn := MeshInstance3D.new()
			var hm := PrismMesh.new()
			hm.size = Vector3(0.45, 1.15, 0.45)
			horn.mesh = hm
			horn.material_override = mat_brute_horn
			horn.position = Vector3(hx, 3.25, 0.0)
			horn.rotation_degrees = Vector3(0.0, 0.0, -24.0 if hx < 0.0 else 24.0)
			root.add_child(horn)
		for ex in [-0.28, 0.28]:
			var eye := MeshInstance3D.new()
			eye.mesh = mesh_spark
			eye.scale = Vector3(1.5, 0.8, 1.0)
			eye.material_override = mat_boss_glow
			eye.position = Vector3(ex, 2.7, -0.82)
			root.add_child(eye)
		var aura := MeshInstance3D.new()
		aura.mesh = mesh_nova_ring
		aura.material_override = mat_boss_glow
		aura.scale = Vector3(2.2, 0.35, 2.2)
		aura.position = Vector3(0.0, 0.16, 0.0)
		root.add_child(aura)
	elif kind == "brute":
		var body := MeshInstance3D.new()
		var bm := BoxMesh.new()
		bm.size = Vector3(1.35, 1.65, 0.95)
		body.mesh = bm
		body.material_override = mat_brute_armor
		body.position = Vector3(0.0, 1.0, 0.0)
		root.add_child(body)
		tint_meshes.append(body)
		base_mats.append(mat_brute_armor)
		for hx in [-0.45, 0.45]:
			var horn := MeshInstance3D.new()
			var hm := PrismMesh.new()
			hm.size = Vector3(0.28, 0.62, 0.28)
			horn.mesh = hm
			horn.material_override = mat_brute_horn
			horn.position = Vector3(hx, 2.05, 0.0)
			root.add_child(horn)
		for ex in [-0.22, 0.22]:
			var eye := MeshInstance3D.new()
			eye.mesh = mesh_spark
			eye.scale = Vector3(1.1, 0.65, 0.8)
			eye.material_override = mat_eye_rose
			eye.position = Vector3(ex, 1.48, -0.49)
			root.add_child(eye)
	elif kind == "wraith":
		var robe := MeshInstance3D.new()
		var rm := CylinderMesh.new()
		rm.top_radius = 0.28
		rm.bottom_radius = 0.7
		rm.height = 1.9
		robe.mesh = rm
		robe.material_override = mat_wraith_cloak
		robe.position = Vector3(0.0, 1.35, 0.0)
		root.add_child(robe)
		tint_meshes.append(robe)
		base_mats.append(mat_wraith_cloak)
		var core := MeshInstance3D.new()
		core.mesh = mesh_gem
		core.scale = Vector3(0.75, 0.75, 0.75)
		core.material_override = mat_spark_cyan
		core.position = Vector3(0.0, 1.85, -0.22)
		root.add_child(core)
	else:
		var body := MeshInstance3D.new()
		var bm := SphereMesh.new()
		bm.radius = 0.36
		bm.height = 0.72
		body.mesh = bm
		body.material_override = mat_bat_body
		body.position = Vector3(0.0, 1.25, 0.0)
		root.add_child(body)
		tint_meshes.append(body)
		base_mats.append(mat_bat_body)
		wing_l = Node3D.new()
		wing_l.position = Vector3(-0.28, 1.3, 0.0)
		root.add_child(wing_l)
		var wlm := MeshInstance3D.new()
		var wmesh := BoxMesh.new()
		wmesh.size = Vector3(0.95, 0.08, 0.45)
		wlm.mesh = wmesh
		wlm.material_override = mat_bat_wing
		wlm.position = Vector3(-0.42, 0.0, 0.0)
		wing_l.add_child(wlm)
		tint_meshes.append(wlm)
		base_mats.append(mat_bat_wing)

		wing_r = Node3D.new()
		wing_r.position = Vector3(0.28, 1.3, 0.0)
		root.add_child(wing_r)
		var wrm := MeshInstance3D.new()
		wrm.mesh = wmesh
		wrm.material_override = mat_bat_wing
		wrm.position = Vector3(0.42, 0.0, 0.0)
		wing_r.add_child(wrm)
		tint_meshes.append(wrm)
		base_mats.append(mat_bat_wing)

		for ex in [-0.13, 0.13]:
			var eye := MeshInstance3D.new()
			eye.mesh = mesh_spark
			eye.scale = Vector3(0.65, 0.5, 0.5)
			eye.material_override = mat_eye_yellow
			eye.position = Vector3(ex, 1.3, -0.32)
			root.add_child(eye)

	return {"root": root, "meshes": tint_meshes, "mats": base_mats, "wing_l": wing_l, "wing_r": wing_r}

func _spawn_enemy(is_boss: bool) -> void:
	var angle: float = randf() * TAU
	var dist: float = randf_range(19.0, 25.0)
	var spawn_pos := Vector3(
		clampf(player_pos.x + cos(angle) * dist, -ARENA_HALF + 2.0, ARENA_HALF - 2.0),
		0.0,
		clampf(player_pos.z + sin(angle) * dist, -ARENA_HALF + 2.0, ARENA_HALF - 2.0),
	)
	var kind: String = "bat"
	if is_boss:
		kind = "boss"
	elif elapsed_time >= 32.0 and randf() < 0.2:
		kind = "wraith"
	elif elapsed_time >= 16.0 and randf() < clampf(0.12 + elapsed_time / 520.0, 0.12, 0.42):
		kind = "brute"

	var built: Dictionary = _build_enemy_mesh(kind)
	var root := built["root"] as Node3D
	root.position = spawn_pos
	world_entities.add_child(root)

	var hp_mult: float = 1.0 + elapsed_time / 95.0
	var max_hp: float = (640.0 if kind == "boss" else 82.0 if kind == "brute" else 44.0 if kind == "wraith" else 26.0) * hp_mult
	var speed: float = (3.1 if kind == "boss" else 2.8 if kind == "brute" else 4.9 if kind == "wraith" else 4.4) * ENEMY_SPEED_SCALE
	var radius: float = 1.45 if kind == "boss" else 0.92 if kind == "brute" else 0.72
	var damage: float = 28.0 if kind == "boss" else 18.0 if kind == "brute" else 12.0
	var xp_val: float = 18.0 if kind == "boss" else 4.0 if kind == "brute" else 2.5 if kind == "wraith" else 1.0

	enemies.append({
		"node": root,
		"meshes": built["meshes"],
		"mats": built["mats"],
		"wing_l": built["wing_l"],
		"wing_r": built["wing_r"],
		"kind": kind,
		"boss": is_boss,
		"pos": spawn_pos,
		"hp": max_hp,
		"max_hp": max_hp,
		"speed": speed,
		"damage": damage,
		"radius": radius,
		"xp": xp_val,
		"flash": 0.0,
		"hit_cd": 0.0,
		"phase": randf() * TAU,
	})

func _fire_bolts() -> void:
	var nearest_idx: int = -1
	var best_d2: float = INF
	for i in range(enemies.size()):
		var e_pos: Vector3 = enemies[i]["pos"]
		var d2: float = player_pos.distance_squared_to(e_pos)
		if d2 < best_d2:
			best_d2 = d2
			nearest_idx = i
	if nearest_idx < 0:
		return

	var target_pos: Vector3 = enemies[nearest_idx]["pos"]
	var to_target: Vector3 = target_pos - player_pos
	to_target.y = 0.0
	var base_angle: float = atan2(to_target.x, to_target.z)
	var spread: float = 0.16
	var muzzle_pos := player_pos + Vector3(0.0, 1.25, 0.0) + Vector3(sin(base_angle), 0.0, cos(base_angle)) * 0.65
	_spawn_burst(muzzle_pos, mat_spark_cyan, 2, 2.2)
	for i in range(bolt_count):
		var offset: float = (float(i) - float(bolt_count - 1) * 0.5) * spread
		var a: float = base_angle + offset
		var dir := Vector3(sin(a), 0.0, cos(a))
		var b_node := MeshInstance3D.new()
		b_node.mesh = mesh_bolt
		b_node.material_override = mat_bolt
		var start_pos := player_pos + Vector3(0.0, 1.25, 0.0)
		b_node.position = start_pos
		b_node.rotation = Vector3(PI * 0.5, a, 0.0)
		world_entities.add_child(b_node)
		projectiles.append({
			"node": b_node,
			"pos": start_pos,
			"vel": dir * bolt_speed,
			"life": 1.45,
			"damage": bolt_damage,
			"pierce": bolt_pierce,
			"last_hit_id": -1,
		})

func _sync_orb_nodes() -> void:
	while orb_nodes.size() < orb_count:
		var holder := Node3D.new()
		var blade := MeshInstance3D.new()
		blade.mesh = mesh_orb
		blade.material_override = mat_orb
		holder.add_child(blade)
		var halo := MeshInstance3D.new()
		halo.mesh = mesh_nova_ring
		halo.scale = Vector3(0.42, 0.2, 0.42)
		halo.material_override = mat_spark_cyan
		holder.add_child(halo)
		world_entities.add_child(holder)
		orb_nodes.append(holder)

func _update_orbs(delta: float) -> void:
	_sync_orb_nodes()
	var denom: float = float(maxi(orb_nodes.size(), 1))
	for i in range(orb_nodes.size()):
		var a: float = orb_angle + (TAU * float(i) / denom)
		var orb_pos := Vector3(player_pos.x + cos(a) * orb_radius, 1.15, player_pos.z + sin(a) * orb_radius)
		orb_nodes[i].position = orb_pos
		orb_nodes[i].rotation.y = -a + elapsed_time * 5.0
		for e_idx in range(enemies.size()):
			var e: Dictionary = enemies[e_idx]
			var hit_cd: float = float(e["hit_cd"])
			var e_pos: Vector3 = e["pos"]
			var dx: float = orb_pos.x - e_pos.x
			var dz: float = orb_pos.z - e_pos.z
			var hr: float = float(e["radius"]) + 0.65
			if hit_cd <= 0.0 and (dx * dx + dz * dz) < hr * hr:
				var kb: Vector3 = (e_pos - player_pos).normalized() * 0.9
				kb.y = 0.0
				_damage_enemy(e, orb_damage + (bolt_damage - 22.0) * 0.5, kb, false)
				e["hit_cd"] = 0.28
	for e_idx in range(enemies.size()):
		var e: Dictionary = enemies[e_idx]
		var hit_cd: float = float(e["hit_cd"])
		if hit_cd > 0.0:
			e["hit_cd"] = maxf(0.0, hit_cd - delta)

func _trigger_nova() -> void:
	nova_ring_node.position = Vector3(player_pos.x, 0.35, player_pos.z)
	nova_ring_node.visible = true
	nova_ring_life = 0.48
	camera_shake = maxf(camera_shake, 0.42)
	_spawn_burst(player_pos + Vector3(0.0, 0.5, 0.0), mat_spark_gold, 14, 7.5)
	var r2: float = nova_radius * nova_radius
	for e in enemies:
		var e_pos: Vector3 = e["pos"]
		var diff: Vector3 = e_pos - player_pos
		diff.y = 0.0
		if diff.length_squared() <= r2:
			_damage_enemy(e, nova_damage, diff.normalized() * 1.9, true)

func _update_projectiles(delta: float) -> void:
	for i in range(projectiles.size() - 1, -1, -1):
		var p: Dictionary = projectiles[i]
		var life: float = float(p["life"]) - delta
		var pos: Vector3 = p["pos"]
		var vel: Vector3 = p["vel"]
		var dmg: float = float(p["damage"])
		var pierce_left: int = int(p["pierce"])
		var last_hit_id: int = int(p["last_hit_id"])
		var node := p["node"] as MeshInstance3D

		pos = pos + vel * delta
		p["life"] = life
		p["pos"] = pos
		node.position = pos

		var remove_me: bool = false
		for e_idx in range(enemies.size()):
			var e: Dictionary = enemies[e_idx]
			var e_node := e["node"] as Node3D
			var e_id: int = e_node.get_instance_id()
			if e_id == last_hit_id:
				continue
			var e_pos: Vector3 = e["pos"]
			var dx: float = pos.x - e_pos.x
			var dz: float = pos.z - e_pos.z
			var hr: float = float(e["radius"]) + 0.55
			if (dx * dx + dz * dz) < hr * hr:
				_damage_enemy(e, dmg, vel.normalized() * 0.65, false)
				p["last_hit_id"] = e_id
				if pierce_left <= 0:
					remove_me = true
					break
				else:
					pierce_left -= 1
					p["pierce"] = pierce_left
		if remove_me or life <= 0.0:
			node.queue_free()
			projectiles.remove_at(i)

func _damage_enemy(e: Dictionary, dmg: float, knockback: Vector3, is_crit: bool) -> void:
	var cur_hp: float = float(e["hp"])
	var cur_pos: Vector3 = e["pos"]
	var kb_mult: float = 0.2 if bool(e["boss"]) else 0.45 if str(e["kind"]) == "brute" else 1.0
	e["hp"] = cur_hp - dmg
	var new_pos: Vector3 = cur_pos + knockback * kb_mult
	new_pos.x = clampf(new_pos.x, -ARENA_HALF, ARENA_HALF)
	new_pos.z = clampf(new_pos.z, -ARENA_HALF, ARENA_HALF)
	e["pos"] = new_pos
	e["flash"] = 0.1
	_spawn_burst(new_pos + Vector3(0.0, 1.2, 0.0), mat_spark_gold if is_crit else mat_spark_cyan, 4, 4.2)
	_spawn_popup(new_pos + Vector3(0.0, 2.25 if bool(e["boss"]) else 1.85, 0.0), int(roundf(dmg)), is_crit)

func _spawn_popup(pos: Vector3, amount: int, is_crit: bool) -> void:
	if popups.size() > 36:
		return
	var lbl := Label3D.new()
	lbl.text = str(amount)
	lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	lbl.font_size = 42 if is_crit else 30
	lbl.modulate = Color(1.0, 0.86, 0.26) if is_crit else Color(0.95, 0.97, 1.0)
	lbl.outline_size = 6
	lbl.position = pos
	fx_layer.add_child(lbl)
	popups.append({"node": lbl, "life": 0.58, "vel_y": 2.3})

func _spawn_burst(pos: Vector3, mat: StandardMaterial3D, count: int, speed: float) -> void:
	if bursts.size() > 90:
		return
	for _i in range(count):
		var spark := MeshInstance3D.new()
		spark.mesh = mesh_spark
		spark.material_override = mat
		spark.position = pos
		fx_layer.add_child(spark)
		var a: float = randf() * TAU
		var elev: float = randf_range(0.25, 0.95)
		var v := Vector3(cos(a) * speed, elev * speed, sin(a) * speed)
		bursts.append({"node": spark, "vel": v, "life": randf_range(0.22, 0.42)})

func _update_fx(delta: float) -> void:
	for i in range(popups.size() - 1, -1, -1):
		var pop: Dictionary = popups[i]
		var node := pop["node"] as Label3D
		var life: float = float(pop["life"]) - delta
		node.position.y += float(pop["vel_y"]) * delta
		node.modulate.a = clampf(life / 0.58, 0.0, 1.0)
		pop["life"] = life
		if life <= 0.0:
			node.queue_free()
			popups.remove_at(i)

	for i in range(bursts.size() - 1, -1, -1):
		var br: Dictionary = bursts[i]
		var node := br["node"] as MeshInstance3D
		var vel: Vector3 = br["vel"]
		var life: float = float(br["life"]) - delta
		vel.y -= 14.0 * delta
		node.position += vel * delta
		node.rotation += Vector3(5.0, 7.0, 4.0) * delta
		var sc: float = clampf(life / 0.35, 0.1, 1.0)
		node.scale = Vector3(sc, sc, sc)
		br["vel"] = vel
		br["life"] = life
		if life <= 0.0:
			node.queue_free()
			bursts.remove_at(i)

func _update_enemies(delta: float) -> void:
	boss_active_hp = -1.0
	for i in range(enemies.size() - 1, -1, -1):
		var e: Dictionary = enemies[i]
		var node := e["node"] as Node3D
		var e_pos: Vector3 = e["pos"]
		var e_hp: float = float(e["hp"])
		if e_hp <= 0.0:
			var is_boss: bool = bool(e["boss"])
			_spawn_burst(e_pos + Vector3(0.0, 1.1, 0.0), mat_spark_gold if is_boss else mat_spark_red, 16 if is_boss else 7, 6.5)
			_drop_loot(e_pos, float(e["xp"]), is_boss)
			if is_boss:
				camera_shake = maxf(camera_shake, 0.65)
				_show_banner("DREAD LORD BANISHED!", 2.4)
			node.queue_free()
			enemies.remove_at(i)
			kills += 1
			continue

		if bool(e["boss"]):
			boss_active_hp = e_hp
			boss_active_max_hp = maxf(1.0, float(e["max_hp"]))

		var to_player: Vector3 = player_pos - e_pos
		to_player.y = 0.0
		var dist: float = to_player.length()
		var kind: String = str(e["kind"])
		var phase: float = float(e["phase"])
		if dist > 0.15:
			var dir: Vector3 = to_player / dist
			if kind == "wraith":
				var perp := Vector3(-dir.z, 0.0, dir.x) * sin(elapsed_time * 3.8 + phase) * 0.45
				dir = (dir + perp).normalized()
			e_pos += dir * float(e["speed"]) * delta
			e["pos"] = e_pos
			node.rotation.y = atan2(-dir.x, -dir.z)

		# Procedural bob / wing flap animations
		var bob: float = sin(elapsed_time * 6.5 + phase) * 0.18 if kind == "bat" or kind == "wraith" else absf(sin(elapsed_time * 5.2 + phase)) * 0.12
		node.position = Vector3(e_pos.x, bob, e_pos.z)
		if e["wing_l"] != null and e["wing_r"] != null:
			var flap: float = sin(elapsed_time * 16.0 + phase) * 0.65
			(e["wing_l"] as Node3D).rotation.z = flap
			(e["wing_r"] as Node3D).rotation.z = -flap

		var flash: float = float(e["flash"])
		var meshes: Array[MeshInstance3D] = e["meshes"]
		var mats: Array[StandardMaterial3D] = e["mats"]
		if flash > 0.0:
			e["flash"] = maxf(0.0, flash - delta)
			for m in meshes:
				m.material_override = mat_hit_flash
		else:
			for m_idx in range(meshes.size()):
				meshes[m_idx].material_override = mats[m_idx]

		if player_invuln <= 0.0 and dist < (float(e["radius"]) + 0.62):
			player_hp -= float(e["damage"])
			player_invuln = 0.55
			player_hit_flash = 0.16
			camera_shake = maxf(camera_shake, 0.55)
			if player_hp <= 0.0:
				player_hp = 0.0
				_trigger_game_over()
				return

func _drop_loot(pos: Vector3, xp_value: float, is_boss: bool) -> void:
	var count: int = 5 if is_boss else 1
	for j in range(count):
		var gem_pos := pos + Vector3(randf_range(-0.9, 0.9) if is_boss else 0.0, 0.52, randf_range(-0.9, 0.9) if is_boss else 0.0)
		var gem := MeshInstance3D.new()
		gem.mesh = mesh_gem
		gem.material_override = mat_gem_big if xp_value >= 3.0 else mat_gem
		gem.position = gem_pos
		world_entities.add_child(gem)
		gems.append({"node": gem, "pos": gem_pos, "value": xp_value / float(count)})

	if is_boss or randf() < 0.055:
		var ht := MeshInstance3D.new()
		ht.mesh = mesh_heart
		ht.material_override = mat_heart
		var hp_pos := pos + Vector3(0.65, 0.6, -0.4)
		ht.position = hp_pos
		world_entities.add_child(ht)
		hearts.append({"node": ht, "pos": hp_pos})

func _update_pickups(delta: float) -> void:
	var mag_sq: float = magnet_radius * magnet_radius
	for i in range(gems.size() - 1, -1, -1):
		var g: Dictionary = gems[i]
		var g_pos: Vector3 = g["pos"]
		var g_node := g["node"] as MeshInstance3D
		g_node.rotation.y += delta * 2.8
		var dx: float = player_pos.x - g_pos.x
		var dz: float = player_pos.z - g_pos.z
		var d2: float = dx * dx + dz * dz
		if d2 < mag_sq:
			var pull := Vector3(dx, 0.0, dz).normalized()
			g_pos += pull * 13.5 * delta
			g["pos"] = g_pos
			g_node.position = Vector3(g_pos.x, 0.52 + sin(elapsed_time * 5.0 + float(i)) * 0.14, g_pos.z)
		if d2 < 1.15 * 1.15:
			xp += float(g["value"])
			g_node.queue_free()
			gems.remove_at(i)
			if xp >= xp_to_next:
				_open_level_up()
				break

	for i in range(hearts.size() - 1, -1, -1):
		var h: Dictionary = hearts[i]
		var h_pos: Vector3 = h["pos"]
		var h_node := h["node"] as MeshInstance3D
		h_node.rotation.y += delta * 2.0
		var dx: float = player_pos.x - h_pos.x
		var dz: float = player_pos.z - h_pos.z
		if (dx * dx + dz * dz) < 1.35 * 1.35:
			player_hp = minf(player_max_hp, player_hp + 30.0)
			_spawn_burst(player_pos + Vector3(0.0, 1.2, 0.0), mat_heart, 8, 4.0)
			h_node.queue_free()
			hearts.remove_at(i)

func _open_level_up() -> void:
	xp -= xp_to_next
	level += 1
	xp_to_next = roundf(xp_to_next * 1.36 + 5.0)
	is_leveling_up = true
	level_pillar_life = 0.9
	level_pillar_node.visible = true

	var pool: Array = upgrade_pool.duplicate()
	pool.shuffle()
	current_choices.clear()
	for i in range(3):
		var u: Dictionary = pool[i]
		current_choices.append(u)
		level_buttons[i].text = "[%d] %s\\n%s" % [i + 1, str(u["title"]), str(u["desc"])]
	level_panel.visible = true

func _on_upgrade_selected(idx: int) -> void:
	if not is_leveling_up or idx < 0 or idx >= current_choices.size():
		return
	var chosen: Dictionary = current_choices[idx]
	var id: String = str(chosen["id"])
	match id:
		"multishot":
			bolt_count += 1
		"rapid":
			bolt_cooldown = maxf(0.14, bolt_cooldown * 0.85)
		"damage":
			bolt_damage += 10.0
			orb_damage += 8.0
			nova_damage += 14.0
		"pierce":
			bolt_pierce += 1
		"orb":
			orb_count += 1
			_sync_orb_nodes()
		"nova":
			nova_level += 1
			nova_radius += 0.85
			nova_cooldown = maxf(2.0, nova_cooldown - 0.35)
			nova_damage += 18.0
			nova_timer = minf(nova_timer, 0.35)
		"speed":
			player_speed = minf(14.5, player_speed * 1.12)
			dash_cooldown_max = maxf(0.95, dash_cooldown_max * 0.88)
		"vitality":
			player_max_hp += 30.0
			player_hp = minf(player_max_hp, player_hp + 45.0)
	is_leveling_up = false
	level_panel.visible = false
	_update_hud()

func _trigger_game_over() -> void:
	is_game_over = true
	var mins: int = floori(elapsed_time / 60.0)
	var secs: int = int(elapsed_time) % 60
	gameover_label.text = "FALLEN IN THE NIGHT\\nSurvived: %02d:%02d  |  Kills: %d  |  Level: %d" % [mins, secs, kills, level]
	gameover_panel.visible = true

func _update_hud() -> void:
	hp_bar.max_value = player_max_hp
	hp_bar.value = player_hp
	dash_bar.max_value = dash_cooldown_max
	dash_bar.value = dash_cooldown_max - dash_cooldown
	xp_bar.max_value = xp_to_next
	xp_bar.value = xp
	stats_label.text = "HP %d/%d   LVL %d   Kills %d" % [int(player_hp), int(player_max_hp), level, kills]
	weapon_label.text = "Bolts: %d (P:%d) | Orbs: %d | Nova Lv.%d" % [bolt_count, bolt_pierce, orb_count, nova_level]
	var mins: int = floori(elapsed_time / 60.0)
	var secs: int = int(elapsed_time) % 60
	timer_label.text = "%02d:%02d" % [mins, secs]
	if boss_active_hp >= 0.0:
		boss_panel.visible = true
		boss_bar.max_value = boss_active_max_hp
		boss_bar.value = boss_active_hp
	else:
		boss_panel.visible = false
`;

  const readme = `# ${opts.title} (Godot 4.8 · 3D PBR Gothic Horde Survivor)

Generated automatically by PanelForge Jinky with zero-dependency procedural PBR textures (albedo, tangent-space normal maps, and roughness maps), Forward+ lighting, atmospheric fog, flickering braziers, and multi-part 3D characters.

## Controls
- **W / A / S / D** or **Arrow Keys**: Move (camera-relative)
- **Q / E** or **Right-Mouse / Middle-Mouse Drag**: Rotate camera
- **Mouse Wheel**: Zoom in / out
- **Space / Shift**: Arcane Dash (brief invulnerability + speed burst)
- **1 / 2 / 3** (or click card): Choose a Level-Up upgrade
- **Esc / P**: Pause / Resume
- **Enter**: Play again after Game Over

## Highlights
- **Procedural PBR textures** in \`assets/\`: \`cobble_albedo.png\`, \`cobble_normal.png\`, \`cobble_roughness.png\`, \`stone_wall_albedo.png\`, \`stone_wall_normal.png\`, \`metal_albedo.png\`
- **3 atmosphere presets**: Moonlit Courtyard, Blood Moon Eclipse, Foggy Crypt (selected: **${pal.label}**)
- **4 enemy archetypes**: Shadow Bats (flapping wings), Crypt Brutes (horned armored golems), Lantern Wraiths (weaving spectral stalkers), and Dread Lord mini-bosses (every 55s with boss health bar & crystal bursts)
- **Combat & juice**: Piercing silver bolts, orbiting radiant lantern blades, unlockable Consecrated Nova shockwave ring, floating 3D damage popups, spark/ember particles, camera trauma shake, and a live mini-radar
`;

  return {
    'project.godot': projectGodot,
    'main.gd': mainGd,
    'Main.tscn': mainTscn,
    'README.md': readme,
  };
}

export async function getSurvivor3dPipelineDir(projectId: string): Promise<string> {
  const workspaceRoot = await getJinkyProjectWorkspaceRoot(projectId);
  return path.join(workspaceRoot, SURVIVOR_3D_SUBDIR);
}

export async function openSurvivor3dPipelineTool(
  projectId: string,
  mode: 'play' | 'godot' | 'vscode',
): Promise<{ ok: true; message: string; projectDir: string }> {
  const projectDir = await getSurvivor3dPipelineDir(projectId);
  const stat = await fs.stat(projectDir).catch(() => null);
  if (!stat || !stat.isDirectory()) {
    throw new Error('Build the 3D Nightfall Survivor project first before opening or playing it.');
  }
  const toolId = mode === 'vscode' ? 'vscode' : 'godot';
  const resolved = await resolveExternalToolPath(toolId);
  if (!resolved.ok) throw new Error(resolved.reason);

  const args =
    mode === 'play'
      ? ['--path', projectDir]
      : mode === 'godot'
        ? ['--editor', '--path', projectDir]
        : [projectDir];

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const child = spawn(resolved.executablePath, args, {
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
      shell: false,
    });
    child.once('error', (error) => {
      if (settled) return;
      settled = true;
      reject(new Error(`Could not launch ${toolId}: ${error.message}`));
    });
    child.once('spawn', () => {
      if (settled) return;
      settled = true;
      child.unref();
      resolve();
    });
  });

  const message =
    mode === 'play'
      ? `Launched 3D Nightfall Survivor directly (no editor) from ${projectDir}.`
      : mode === 'godot'
        ? `Opened Godot 4.8 editor on ${projectDir}. Press F5 to play!`
        : `Opened VS Code on ${projectDir}.`;
  return { ok: true, projectDir, message };
}

export async function runSurvivor3dPipeline(
  projectId: string,
  rawOptions: unknown,
  targetDirOverride?: string,
): Promise<Survivor3dPipelineResult> {
  const opts = sanitizeSurvivor3dOptions(rawOptions);
  const projectDir = targetDirOverride
    ? path.resolve(targetDirOverride)
    : await getSurvivor3dPipelineDir(projectId);
  const assetsDir = path.join(projectDir, 'assets');
  const steps: PipelineStepLog[] = [];
  const textureFiles: string[] = [];
  const generatedFiles: string[] = [];
  let godotImportExecuted = false;
  let openedMode: 'none' | 'editor' | 'play' = 'none';
  let openedVscode = false;

  // Step 1: Generate procedural PBR textures (albedo, normal, roughness).
  let t0 = Date.now();
  await fs.mkdir(assetsDir, { recursive: true });
  const textures = buildSurvivor3dTextures();
  for (const [name, buffer] of Object.entries(textures)) {
    await fs.writeFile(path.join(assetsDir, name), buffer);
    textureFiles.push(name);
  }
  steps.push({
    step: '1. Generate procedural 3D PBR textures (PNG)',
    status: 'ok',
    durationMs: Date.now() - t0,
    message: `Created ${textureFiles.length} PBR texture maps in assets/ (${textureFiles.join(', ')}).`,
  });

  // Step 2: Write Godot 4.8 3D project files & GDScript.
  t0 = Date.now();
  const files = buildSurvivor3dGodotFiles(opts);
  for (const [name, content] of Object.entries(files)) {
    await fs.writeFile(path.join(projectDir, name), content, 'utf8');
    generatedFiles.push(name);
  }
  steps.push({
    step: '2. Generate Godot 4.8 3D world, AI & HUD scripts',
    status: 'ok',
    durationMs: Date.now() - t0,
    message: `Wrote ${generatedFiles.length} files (${generatedFiles.join(', ')}). Atmosphere: ${opts.atmosphere}, renderer: ${opts.renderer}.`,
  });

  // Step 3: Run Godot headless import + --check-only parse verification.
  let scriptCheckFailed = false;
  t0 = Date.now();
  if (!opts.runGodotImport) {
    steps.push({
      step: '3. Godot headless texture import & script check',
      status: 'skipped',
      durationMs: 0,
      message: 'Skipped by option.',
    });
  } else {
    const godot = await resolveExternalToolPath('godot');
    if (!godot.ok) {
      steps.push({
        step: '3. Godot headless texture import & script check',
        status: 'skipped',
        durationMs: Date.now() - t0,
        message: 'Godot not detected automatically; open the folder once Godot is configured.',
      });
    } else {
      const godotErrorPattern =
        /\b(Parse Error|SCRIPT ERROR|Compile Error|Failed loading resource|Failed to load script)\b/i;
      const readAndRemoveLog = async (logPath: string): Promise<string> => {
        const text = await fs.readFile(logPath, 'utf8').catch(() => '');
        await fs.unlink(logPath).catch(() => undefined);
        return text;
      };

      const importLogPath = path.join(projectDir, '.jinky-godot-import.log');
      try {
        const { stdout, stderr } = await execFileAsync(
          godot.executablePath,
          ['--headless', '--path', projectDir, '--log-file', importLogPath, '--import', '--quit'],
          { timeout: 60_000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
        );
        const fileLog = await readAndRemoveLog(importLogPath);
        const combined = [fileLog, stderr, stdout].filter(Boolean).join('\n').trim();
        godotImportExecuted = true;
        if (godotErrorPattern.test(combined)) {
          scriptCheckFailed = true;
          steps.push({
            step: '3a. Godot headless texture import',
            status: 'error',
            durationMs: Date.now() - t0,
            message: 'Godot imported textures but reported a script or resource error.',
            detail: combined.slice(-1500),
          });
        } else {
          steps.push({
            step: '3a. Godot headless texture import',
            status: 'ok',
            durationMs: Date.now() - t0,
            message: 'Godot imported all 3D PBR textures cleanly and exited.',
            detail: combined.slice(-800) || undefined,
          });
        }
      } catch (error) {
        const fileLog = await readAndRemoveLog(importLogPath);
        const errMsg = error instanceof Error ? error.message : String(error);
        scriptCheckFailed = true;
        steps.push({
          step: '3a. Godot headless texture import',
          status: 'error',
          durationMs: Date.now() - t0,
          message: `Godot headless import reported an error: ${errMsg}`,
          detail: fileLog.slice(-1500) || undefined,
        });
      }

      const checkTime = Date.now();
      const checkLogPath = path.join(projectDir, '.jinky-godot-check.log');
      try {
        const { stdout, stderr } = await execFileAsync(
          godot.executablePath,
          ['--headless', '--path', projectDir, '--log-file', checkLogPath, '--check-only', '--script', 'res://main.gd'],
          { timeout: 30_000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
        );
        const fileLog = await readAndRemoveLog(checkLogPath);
        const combined = [fileLog, stderr, stdout].filter(Boolean).join('\n').trim();
        if (godotErrorPattern.test(combined)) {
          scriptCheckFailed = true;
          steps.push({
            step: '3b. Godot GDScript parse check (main.gd)',
            status: 'error',
            durationMs: Date.now() - checkTime,
            message: 'Godot reported a GDScript error in main.gd — expand output below for exact line number.',
            detail: combined.slice(-1500),
          });
        } else {
          steps.push({
            step: '3b. Godot GDScript parse check (main.gd)',
            status: 'ok',
            durationMs: Date.now() - checkTime,
            message: '3D main.gd parsed cleanly with zero script errors.',
            detail: combined.slice(-800) || undefined,
          });
        }
      } catch (error) {
        const fileLog = await readAndRemoveLog(checkLogPath);
        const errObj = error as { stdout?: string; stderr?: string; message?: string };
        const combined = [fileLog, errObj?.stderr, errObj?.stdout, errObj?.message]
          .filter(Boolean)
          .join('\n')
          .trim();
        scriptCheckFailed = true;
        steps.push({
          step: '3b. Godot GDScript parse check (main.gd)',
          status: 'error',
          durationMs: Date.now() - checkTime,
          message: 'Godot rejected 3D main.gd — expand output below to see the exact error.',
          detail: combined.slice(-1500) || undefined,
        });
      }
    }
  }

  // Step 4: Optional auto-play / editor / VS Code launch.
  if (opts.openMode === 'play' || opts.openMode === 'editor') {
    t0 = Date.now();
    if (opts.openMode === 'play' && scriptCheckFailed) {
      steps.push({
        step: '4a. Launch 3D game window (no editor)',
        status: 'skipped',
        durationMs: 0,
        message: 'Paused auto-launch because Godot reported a script error above.',
      });
    } else {
      try {
        const opened = await openSurvivor3dPipelineTool(
          projectId,
          opts.openMode === 'play' ? 'play' : 'godot',
        );
        openedMode = opts.openMode;
        steps.push({
          step: opts.openMode === 'play' ? '4a. Launch 3D game window (no editor)' : '4a. Open in Godot 4.8 editor',
          status: 'ok',
          durationMs: Date.now() - t0,
          message: opened.message,
        });
      } catch (error) {
        steps.push({
          step: '4a. Open Godot',
          status: 'error',
          durationMs: Date.now() - t0,
          message: error instanceof Error ? error.message : 'Could not launch Godot.',
        });
      }
    }
  }
  if (opts.openInVscode) {
    t0 = Date.now();
    try {
      const opened = await openSurvivor3dPipelineTool(projectId, 'vscode');
      openedVscode = true;
      steps.push({
        step: '4b. Open project in VS Code',
        status: 'ok',
        durationMs: Date.now() - t0,
        message: opened.message,
      });
    } catch (error) {
      steps.push({
        step: '4b. Open project in VS Code',
        status: 'error',
        durationMs: Date.now() - t0,
        message: error instanceof Error ? error.message : 'Could not launch VS Code.',
      });
    }
  }

  const hasError = steps.some((s) => s.status === 'error');
  const summary = !hasError
    ? `${opts.title} ready! ${textureFiles.length} procedural PBR textures + full Godot 4.8 3D gothic survivor written to ${projectDir}.`
    : `Built ${opts.title} with warnings — check step details below.`;

  return {
    ok: !hasError,
    projectDir,
    assetsDir,
    textureFiles,
    generatedFiles,
    godotImportExecuted,
    openedMode,
    openedVscode,
    steps,
    summary,
  };
}
