import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { getJinkyProjectWorkspaceRoot } from './jinky-project-services.ts';
import { resolveExternalToolPath } from './jinky-external-tools.ts';
import type { GodotRendererMode, PipelineStepLog } from './jinky-godot-pipeline.ts';

const execFileAsync = promisify(execFile);
const SURVIVOR_SUBDIR = 'godot-nightfall-survivor';

export type SurvivorDifficulty = 'chill' | 'normal' | 'intense';

export interface SurvivorPipelineOptions {
  title?: string;
  renderer?: GodotRendererMode;
  difficulty?: SurvivorDifficulty;
  runGodotImport?: boolean;
  openMode?: 'none' | 'editor' | 'play';
  openInVscode?: boolean;
}

export interface SurvivorPipelineResult {
  ok: boolean;
  projectDir: string;
  assetsDir: string;
  spriteFiles: string[];
  generatedFiles: string[];
  godotImportExecuted: boolean;
  openedMode: 'none' | 'editor' | 'play';
  openedVscode: boolean;
  steps: PipelineStepLog[];
  summary: string;
}

export function sanitizeSurvivorOptions(raw: unknown): Required<SurvivorPipelineOptions> {
  const input = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const rawTitle = typeof input.title === 'string' ? input.title.trim().replace(/[\r\n"]/g, '') : '';
  const title = (rawTitle || 'Nightfall Survivor').slice(0, 80);
  const renderer: GodotRendererMode = input.renderer === 'forward_plus' ? 'forward_plus' : 'gl_compatibility';
  const difficulty: SurvivorDifficulty =
    input.difficulty === 'chill' || input.difficulty === 'intense' ? input.difficulty : 'normal';
  const openMode: 'none' | 'editor' | 'play' =
    input.openMode === 'editor' || input.openMode === 'play' ? input.openMode : 'none';
  return {
    title,
    renderer,
    difficulty,
    runGodotImport: input.runGodotImport !== false,
    openMode,
    openInVscode: input.openInVscode === true,
  };
}

// --- Zero-dependency RGBA PNG encoder (works on Windows/Linux/Mac with no external tools) ---

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

export function encodeRgbaPng(width: number, height: number, pixels: Uint8Array): Buffer {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter type None
    raw.set(pixels.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 6 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function parseHexRgba(hex: string): [number, number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const a = clean.length >= 8 ? parseInt(clean.slice(6, 8), 16) : 255;
  return [r, g, b, a];
}

function renderPixelGrid(rows: string[], palette: Record<string, string>, scale = 2): Buffer {
  const srcH = rows.length;
  const srcW = rows[0].length;
  const w = srcW * scale;
  const h = srcH * scale;
  const pixels = new Uint8Array(w * h * 4);
  for (let sy = 0; sy < srcH; sy++) {
    const row = rows[sy];
    for (let sx = 0; sx < srcW; sx++) {
      const ch = row[sx];
      const hex = palette[ch];
      if (!hex) continue;
      const [r, g, b, a] = parseHexRgba(hex);
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const idx = ((sy * scale + dy) * w + (sx * scale + dx)) * 4;
          pixels[idx] = r;
          pixels[idx + 1] = g;
          pixels[idx + 2] = b;
          pixels[idx + 3] = a;
        }
      }
    }
  }
  return encodeRgbaPng(w, h, pixels);
}

function buildFloorTilePng(): Buffer {
  const w = 64;
  const h = 64;
  const pixels = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Subtle dark slate cobblestone pattern with fine grain.
      const mortar = y === 0 || y === 32 || (y < 32 && (x === 0 || x === 32)) || (y >= 32 && (x === 16 || x === 48));
      const bevel = !mortar && (y === 1 || y === 33 || x === 1 || (y < 32 && x === 33) || (y >= 32 && (x === 17 || x === 49)));
      const hash = ((x * 374761393 + y * 668265263) ^ (x * y * 13)) >>> 0;
      const speckle = (hash % 7) - 3;
      const base = mortar ? 14 : bevel ? 28 : 22 + Math.round(speckle * 0.7);
      const idx = (y * w + x) * 4;
      pixels[idx] = Math.max(0, base);
      pixels[idx + 1] = Math.max(0, base + 4);
      pixels[idx + 2] = Math.max(0, base + 12);
      pixels[idx + 3] = 255;
    }
  }
  return encodeRgbaPng(w, h, pixels);
}

export function buildSurvivorSprites(): Record<string, Buffer> {
  const hero = renderPixelGrid(
    [
      '................',
      '......oooo......',
      '.....obbbbo.....',
      '....obbbbbbo....',
      '....obssssbo....',
      '....obsesebo....',
      '.....obbbbo.....',
      '...ooccccccgg...',
      '..occcccccccyg..',
      '..occcbbcccoyg..',
      '..o.occcccccoo..',
      '....occccccc....',
      '....occc.ccc....',
      '....odd..ddo....',
      '....ooo..ooo....',
      '................',
    ],
    {
      o: '#0b0e14',
      b: '#2e3e5e',
      c: '#446394',
      s: '#f1c7a6',
      e: '#38bdf8',
      g: '#f59e0b',
      y: '#fef08a',
      d: '#1e293b',
    },
    2,
  );

  const enemyBat = renderPixelGrid(
    [
      '................',
      '................',
      '.oo..........oo.',
      'oroo..oooo..ooro',
      'orroorrrrrroorro',
      'orrrrrrrrrrrrrro',
      '.orrrwrrrrwrrro.',
      '..orrerrrrerro..',
      '...orrrrrrrro...',
      '..orororrrroro..',
      '..o..oo..oo..o..',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    {
      o: '#1a0a10',
      r: '#dc2626',
      w: '#fda4af',
      e: '#fef08a',
    },
    2,
  );

  const enemyBrute = renderPixelGrid(
    [
      '..oo........oo..',
      '.oyyo..oo..oyyo.',
      '..oooppppppoo...',
      '...oppppppppo...',
      '..oppwwppwwppo..',
      '..oppeeppeeppo..',
      '.ooppppppppppoo.',
      'oppppmmmmmmmpppo',
      'opppmmggggmmpppo',
      'opppmmmmmmmmpppo',
      '.opoppppppppopo.',
      '..o.oppppppo.o..',
      '....oppp.pppo...',
      '....oddo.oddo...',
      '....oooo.oooo...',
      '................',
    ],
    {
      o: '#0f0a14',
      y: '#e2e8f0',
      p: '#7e22ce',
      m: '#581c87',
      w: '#f8fafc',
      e: '#fb7185',
      g: '#f59e0b',
      d: '#3b0764',
    },
    2,
  );

  const gemXp = renderPixelGrid(
    [
      '....oo..',
      '...ocoo.',
      '..ocwco.',
      '.ocwwcco',
      '.occccco',
      '..ocddo.',
      '...odo..',
      '....oo..',
    ],
    {
      o: '#064e3b',
      c: '#34d399',
      w: '#d1fae5',
      d: '#059669',
    },
    2,
  );

  const projectile = renderPixelGrid(
    [
      '..oooo..',
      '.oyyyyo.',
      'oyyyyywo',
      'oyyywwwo',
      'oyyywwwo',
      'oyyyyywo',
      '.oyyyyo.',
      '..oooo..',
    ],
    {
      o: '#92400e',
      y: '#fbbf24',
      w: '#fffbeb',
    },
    2,
  );

  const lanternOrb = renderPixelGrid(
    [
      '..oooo..',
      '.occcco.',
      'occwwcco',
      'ocwwwwco',
      'ocwwwwco',
      'occwwcco',
      '.occcco.',
      '..oooo..',
    ],
    {
      o: '#0c4a6e',
      c: '#38bdf8',
      w: '#e0f2fe',
    },
    2,
  );

  const heart = renderPixelGrid(
    [
      '.oo..oo.',
      'orroomro',
      'orwrrrro',
      'orrrrrro',
      '.orrrro.',
      '..orro..',
      '...oo...',
      '........',
    ],
    {
      o: '#450a0a',
      r: '#ef4444',
      w: '#fecaca',
      m: '#dc2626',
    },
    2,
  );

  return {
    'hero.png': hero,
    'enemy_bat.png': enemyBat,
    'enemy_brute.png': enemyBrute,
    'gem_xp.png': gemXp,
    'projectile.png': projectile,
    'lantern_orb.png': lanternOrb,
    'heart.png': heart,
    'floor_tile.png': buildFloorTilePng(),
  };
}

function keyEventEntry(physicalKeycode: number): string {
  return `Object(InputEventKey,"resource_local_to_scene":false,"resource_name":"","device":-1,"window_id":0,"alt_pressed":false,"shift_pressed":false,"ctrl_pressed":false,"meta_pressed":false,"pressed":false,"keycode":0,"physical_keycode":${physicalKeycode},"key_label":0,"unicode":0,"location":0,"echo":false,"script":null)`;
}

export function buildSurvivorGodotFiles(
  opts: Required<SurvivorPipelineOptions>,
): Record<string, string> {
  const featureLabel = opts.renderer === 'forward_plus' ? 'Forward Plus' : 'GL Compatibility';
  const renderingMethodLine =
    opts.renderer === 'forward_plus'
      ? ''
      : 'renderer/rendering_method="gl_compatibility"\nrenderer/rendering_method.mobile="gl_compatibility"\n';

  const spawnInterval = opts.difficulty === 'chill' ? 1.45 : opts.difficulty === 'intense' ? 0.72 : 1.05;
  const enemySpeedScale = opts.difficulty === 'chill' ? 0.85 : opts.difficulty === 'intense' ? 1.22 : 1.0;

  const projectGodot = `; Engine configuration file generated by PanelForge Jinky.
config_version=5

[application]

config/name="${opts.title}"
run/main_scene="res://Main.tscn"
config/features=PackedStringArray("4.8", "${featureLabel}")

[display]

window/size/viewport_width=1280
window/size/viewport_height=720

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

[rendering]

textures/canvas_textures/default_texture_filter=0
${renderingMethodLine}`;

  const mainGd = `extends Node2D

# Nightfall Survivor — Vampire Survivors-style 2D horde survival game.
# Swap any PNG in res://assets/ with your own Pixelorama or Krita art anytime!

const BASE_SPAWN_INTERVAL := ${spawnInterval.toFixed(2)}
const ENEMY_SPEED_SCALE := ${enemySpeedScale.toFixed(2)}
const MAX_ENEMIES := 140

var tex_hero: Texture2D
var tex_bat: Texture2D
var tex_brute: Texture2D
var tex_gem: Texture2D
var tex_proj: Texture2D
var tex_orb: Texture2D
var tex_heart: Texture2D
var tex_floor: Texture2D

var floor_sprite: Sprite2D
var player: Node2D
var player_sprite: Sprite2D
var camera: Camera2D
var world_entities: Node2D

var hud_layer: CanvasLayer
var hp_bar: ProgressBar
var xp_bar: ProgressBar
var stats_label: Label
var timer_label: Label
var weapon_label: Label
var level_panel: PanelContainer
var level_buttons: Array[Button] = []
var gameover_panel: PanelContainer
var gameover_label: Label

# Player state
var player_pos := Vector2.ZERO
var player_hp: float = 100.0
var player_max_hp: float = 100.0
var player_speed: float = 215.0
var player_invuln: float = 0.0
var player_hit_flash: float = 0.0

# Progression state
var level: int = 1
var xp: float = 0.0
var xp_to_next: float = 10.0
var kills: int = 0
var elapsed_time: float = 0.0
var spawn_timer: float = 0.35
var fire_timer: float = 0.25
var is_leveling_up: bool = false
var is_game_over: bool = false
var current_choices: Array[Dictionary] = []

# Weapon / passive stats
var bolt_count: int = 1
var bolt_damage: float = 16.0
var bolt_cooldown: float = 0.58
var bolt_speed: float = 520.0
var orb_count: int = 0
var orb_angle: float = 0.0
var orb_radius: float = 78.0
var orb_damage: float = 22.0
var magnet_radius: float = 95.0

# Live entity arrays
var enemies: Array[Dictionary] = []
var projectiles: Array[Dictionary] = []
var gems: Array[Dictionary] = []
var hearts: Array[Dictionary] = []
var orb_nodes: Array[Sprite2D] = []

var upgrade_pool: Array[Dictionary] = [
\t{"id": "multishot", "title": "Multi-Shot (+1 Bolt)", "desc": "Fire an extra auto-aimed silver bolt."},
\t{"id": "rapid", "title": "Rapid Fire (-15% CD)", "desc": "Shoot bolts faster at nearby enemies."},
\t{"id": "damage", "title": "Heavy Bolts (+8 DMG)", "desc": "Increase bolt and orb damage."},
\t{"id": "orb", "title": "Lantern Orbit (+1 Orb)", "desc": "Summon a spinning orb around your hunter."},
\t{"id": "speed", "title": "Fleet Boots (+15% SPD)", "desc": "Move faster to dodge incoming waves."},
\t{"id": "magnet", "title": "Soul Magnet (+55 px)", "desc": "Pull XP gems from further away."},
\t{"id": "vitality", "title": "Night Vitality (+25 HP)", "desc": "Raise max HP and heal 35 HP immediately."},
]

func _ready() -> void:
\trandomize()
\tprocess_mode = Node.PROCESS_MODE_ALWAYS
\tRenderingServer.set_default_clear_color(Color(0.06, 0.08, 0.13, 1.0))
\ttex_hero = _load_sprite("res://assets/hero.png", Vector2i(32, 32), Color(0.32, 0.56, 0.92))
\ttex_bat = _load_sprite("res://assets/enemy_bat.png", Vector2i(32, 32), Color(0.86, 0.18, 0.22))
\ttex_brute = _load_sprite("res://assets/enemy_brute.png", Vector2i(32, 32), Color(0.55, 0.18, 0.82))
\ttex_gem = _load_sprite("res://assets/gem_xp.png", Vector2i(16, 16), Color(0.20, 0.85, 0.58))
\ttex_proj = _load_sprite("res://assets/projectile.png", Vector2i(16, 16), Color(0.98, 0.78, 0.22))
\ttex_orb = _load_sprite("res://assets/lantern_orb.png", Vector2i(16, 16), Color(0.24, 0.76, 0.98))
\ttex_heart = _load_sprite("res://assets/heart.png", Vector2i(16, 16), Color(0.94, 0.26, 0.26))
\ttex_floor = _load_sprite("res://assets/floor_tile.png", Vector2i(64, 64), Color(0.09, 0.11, 0.16))

\t_build_world()
\t_build_hud()
\t_reset_game()

func _load_sprite(res_path: String, fallback_size: Vector2i, fallback_color: Color) -> Texture2D:
\tif ResourceLoader.exists(res_path):
\t\tvar loaded := load(res_path) as Texture2D
\t\tif loaded != null:
\t\t\treturn loaded
\tvar abs_path: String = ProjectSettings.globalize_path(res_path)
\tif FileAccess.file_exists(abs_path):
\t\tvar img := Image.load_from_file(abs_path)
\t\tif img != null and not img.is_empty():
\t\t\treturn ImageTexture.create_from_image(img)
\tvar fallback := Image.create_empty(fallback_size.x, fallback_size.y, false, Image.FORMAT_RGBA8)
\tfallback.fill(fallback_color)
\treturn ImageTexture.create_from_image(fallback)

func _build_world() -> void:
\tfloor_sprite = Sprite2D.new()
\tfloor_sprite.texture = tex_floor
\tfloor_sprite.texture_repeat = CanvasItem.TEXTURE_REPEAT_ENABLED
\tfloor_sprite.region_enabled = true
\tfloor_sprite.region_rect = Rect2(0, 0, 2560, 2560)
\tfloor_sprite.z_index = -10
\tadd_child(floor_sprite)

\tworld_entities = Node2D.new()
\tadd_child(world_entities)

\tplayer = Node2D.new()
\tadd_child(player)

\tplayer_sprite = Sprite2D.new()
\tplayer_sprite.texture = tex_hero
\tplayer_sprite.scale = Vector2(1.4, 1.4)
\tplayer_sprite.z_index = 5
\tplayer.add_child(player_sprite)

\tcamera = Camera2D.new()
\tcamera.position_smoothing_enabled = true
\tcamera.position_smoothing_speed = 7.0
\tplayer.add_child(camera)
\tcamera.make_current()

func _build_hud() -> void:
\thud_layer = CanvasLayer.new()
\tadd_child(hud_layer)

\tvar top_box := VBoxContainer.new()
\ttop_box.position = Vector2(18, 14)
\ttop_box.custom_minimum_size = Vector2(360, 0)
\thud_layer.add_child(top_box)

\tstats_label = Label.new()
\tstats_label.add_theme_font_size_override("font_size", 18)
\ttop_box.add_child(stats_label)

\thp_bar = ProgressBar.new()
\thp_bar.custom_minimum_size = Vector2(280, 18)
\thp_bar.show_percentage = false
\tvar hp_fill := StyleBoxFlat.new()
\thp_fill.bg_color = Color(0.9, 0.2, 0.26)
\thp_bar.add_theme_stylebox_override("fill", hp_fill)
\ttop_box.add_child(hp_bar)

\txp_bar = ProgressBar.new()
\txp_bar.custom_minimum_size = Vector2(280, 12)
\txp_bar.show_percentage = false
\tvar xp_fill := StyleBoxFlat.new()
\txp_fill.bg_color = Color(0.2, 0.85, 0.55)
\txp_bar.add_theme_stylebox_override("fill", xp_fill)
\ttop_box.add_child(xp_bar)

\tweapon_label = Label.new()
\tweapon_label.add_theme_font_size_override("font_size", 13)
\tweapon_label.modulate = Color(0.75, 0.84, 0.96)
\ttop_box.add_child(weapon_label)

\ttimer_label = Label.new()
\ttimer_label.position = Vector2(580, 14)
\ttimer_label.add_theme_font_size_override("font_size", 28)
\thud_layer.add_child(timer_label)

\t# Level-up upgrade card overlay
\tlevel_panel = PanelContainer.new()
\tlevel_panel.position = Vector2(360, 190)
\tlevel_panel.custom_minimum_size = Vector2(560, 290)
\tlevel_panel.visible = false
\tvar card_bg := StyleBoxFlat.new()
\tcard_bg.bg_color = Color(0.06, 0.08, 0.13, 0.96)
\tcard_bg.border_color = Color(0.22, 0.74, 0.97, 0.8)
\tcard_bg.set_border_width_all(2)
\tcard_bg.set_corner_radius_all(10)
\tcard_bg.set_content_margin_all(20)
\tlevel_panel.add_theme_stylebox_override("panel", card_bg)
\thud_layer.add_child(level_panel)

\tvar lv_vbox := VBoxContainer.new()
\tlv_vbox.add_theme_constant_override("separation", 12)
\tlevel_panel.add_child(lv_vbox)

\tvar lv_title := Label.new()
\tlv_title.text = "LEVEL UP! Choose an upgrade (1 / 2 / 3)"
\tlv_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
\tlv_title.add_theme_font_size_override("font_size", 22)
\tlv_vbox.add_child(lv_title)

\tfor i in range(3):
\t\tvar btn := Button.new()
\t\tbtn.custom_minimum_size = Vector2(500, 62)
\t\tbtn.pressed.connect(_on_upgrade_selected.bind(i))
\t\tlv_vbox.add_child(btn)
\t\tlevel_buttons.append(btn)

\t# Game over overlay
\tgameover_panel = PanelContainer.new()
\tgameover_panel.position = Vector2(400, 240)
\tgameover_panel.custom_minimum_size = Vector2(480, 180)
\tgameover_panel.visible = false
\tvar go_bg := card_bg.duplicate() as StyleBoxFlat
\tgameover_panel.add_theme_stylebox_override("panel", go_bg)
\thud_layer.add_child(gameover_panel)

\tvar go_vbox := VBoxContainer.new()
\tgo_vbox.add_theme_constant_override("separation", 14)
\tgameover_panel.add_child(go_vbox)

\tgameover_label = Label.new()
\tgameover_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
\tgameover_label.add_theme_font_size_override("font_size", 22)
\tgo_vbox.add_child(gameover_label)

\tvar retry_btn := Button.new()
\tretry_btn.text = "Play Again (Enter)"
\tretry_btn.custom_minimum_size = Vector2(220, 44)
\tretry_btn.pressed.connect(_reset_game)
\tgo_vbox.add_child(retry_btn)

func _reset_game() -> void:
\tfor child in world_entities.get_children():
\t\tchild.queue_free()
\tenemies.clear()
\tprojectiles.clear()
\tgems.clear()
\thearts.clear()
\torb_nodes.clear()

\tplayer_pos = Vector2.ZERO
\tplayer.position = player_pos
\tplayer_max_hp = 100.0
\tplayer_hp = 100.0
\tplayer_speed = 215.0
\tplayer_invuln = 0.0
\tplayer_hit_flash = 0.0
\tlevel = 1
\txp = 0.0
\txp_to_next = 10.0
\tkills = 0
\telapsed_time = 0.0
\tspawn_timer = 0.25
\tfire_timer = 0.2
\tbolt_count = 1
\tbolt_damage = 16.0
\tbolt_cooldown = 0.58
\tbolt_speed = 520.0
\torb_count = 0
\torb_angle = 0.0
\torb_damage = 22.0
\tmagnet_radius = 95.0
\tis_leveling_up = false
\tis_game_over = false
\tlevel_panel.visible = false
\tgameover_panel.visible = false
\t_update_hud()

func _unhandled_input(event: InputEvent) -> void:
\tif is_leveling_up and event is InputEventKey:
\t\tvar key_ev := event as InputEventKey
\t\tif key_ev.pressed and not key_ev.echo:
\t\t\tif key_ev.keycode == KEY_1 or key_ev.physical_keycode == KEY_1:
\t\t\t\t_on_upgrade_selected(0)
\t\t\telif key_ev.keycode == KEY_2 or key_ev.physical_keycode == KEY_2:
\t\t\t\t_on_upgrade_selected(1)
\t\t\telif key_ev.keycode == KEY_3 or key_ev.physical_keycode == KEY_3:
\t\t\t\t_on_upgrade_selected(2)
\telif is_game_over and event.is_action_pressed("ui_accept"):
\t\t_reset_game()

func _process(delta: float) -> void:
\tif is_game_over or is_leveling_up:
\t\treturn

\telapsed_time += delta

\t# 1. Player movement
\tvar move_dir: Vector2 = Input.get_vector("move_left", "move_right", "move_up", "move_down")
\tplayer_pos += move_dir * player_speed * delta
\tplayer.position = player_pos
\tif move_dir.x != 0.0:
\t\tplayer_sprite.flip_h = move_dir.x < 0.0

\t# Snap tiled floor beneath player for an infinite gothic arena.
\tfloor_sprite.position = Vector2(floorf(player_pos.x / 64.0) * 64.0, floorf(player_pos.y / 64.0) * 64.0)

\tif player_invuln > 0.0:
\t\tplayer_invuln = maxf(0.0, player_invuln - delta)
\tif player_hit_flash > 0.0:
\t\tplayer_hit_flash = maxf(0.0, player_hit_flash - delta)
\t\tplayer_sprite.modulate = Color(1.0, 0.35, 0.35)
\telse:
\t\tplayer_sprite.modulate = Color(1.0, 1.0, 1.0, 0.65 if player_invuln > 0.0 else 1.0)

\t# 2. Spawning enemies (ramps up over time)
\tspawn_timer -= delta
\tif spawn_timer <= 0.0:
\t\tvar ramp: float = clampf(1.0 - elapsed_time / 240.0, 0.3, 1.0)
\t\tspawn_timer = BASE_SPAWN_INTERVAL * ramp
\t\tvar burst: int = 1 + int(elapsed_time / 40.0)
\t\tfor _b in range(mini(burst, 5)):
\t\t\tif enemies.size() < MAX_ENEMIES:
\t\t\t\t_spawn_enemy()

\t# 3. Auto-aimed bolts
\tfire_timer -= delta
\tif fire_timer <= 0.0 and not enemies.is_empty():
\t\tfire_timer = bolt_cooldown
\t\t_fire_bolts()

\t# 4. Orbiting lantern blades
\tif orb_count > 0:
\t\torb_angle += 2.7 * delta
\t\t_update_orbs(delta)

\t# 5. Update projectiles, enemies, pickups
\t_update_projectiles(delta)
\t_update_enemies(delta)
\t_update_pickups(delta)
\t_update_hud()

func _spawn_enemy() -> void:
\tvar angle: float = randf() * TAU
\tvar dist: float = randf_range(440.0, 560.0)
\tvar spawn_pos: Vector2 = player_pos + Vector2(cos(angle), sin(angle)) * dist
\tvar is_brute: bool = elapsed_time >= 18.0 and randf() < clampf(0.08 + elapsed_time / 600.0, 0.08, 0.38)

\tvar sp := Sprite2D.new()
\tsp.texture = tex_brute if is_brute else tex_bat
\tsp.scale = Vector2(1.55, 1.55) if is_brute else Vector2(1.25, 1.25)
\tsp.position = spawn_pos
\tsp.z_index = 3
\tworld_entities.add_child(sp)

\tvar hp_mult: float = 1.0 + elapsed_time / 120.0
\tenemies.append({
\t\t"node": sp,
\t\t"pos": spawn_pos,
\t\t"hp": (58.0 if is_brute else 20.0) * hp_mult,
\t\t"speed": (72.0 if is_brute else 108.0) * ENEMY_SPEED_SCALE,
\t\t"damage": 18.0 if is_brute else 10.0,
\t\t"radius": 20.0 if is_brute else 14.0,
\t\t"xp": 3.0 if is_brute else 1.0,
\t\t"flash": 0.0,
\t\t"hit_cd": 0.0,
\t})

func _fire_bolts() -> void:
\t# Find nearest enemy direction.
\tvar nearest_idx: int = -1
\tvar best_d2: float = INF
\tfor i in range(enemies.size()):
\t\tvar enemy_data: Dictionary = enemies[i]
\t\tvar enemy_pos: Vector2 = enemy_data["pos"]
\t\tvar d2: float = player_pos.distance_squared_to(enemy_pos)
\t\tif d2 < best_d2:
\t\t\tbest_d2 = d2
\t\t\tnearest_idx = i
\tif nearest_idx < 0:
\t\treturn
\tvar target_data: Dictionary = enemies[nearest_idx]
\tvar target_pos: Vector2 = target_data["pos"]
\tvar base_dir: Vector2 = (target_pos - player_pos).normalized()
\tvar base_angle: float = base_dir.angle()
\tvar spread: float = 0.17
\tfor i in range(bolt_count):
\t\tvar offset: float = (float(i) - float(bolt_count - 1) * 0.5) * spread
\t\tvar dir: Vector2 = Vector2.from_angle(base_angle + offset)
\t\tvar sp := Sprite2D.new()
\t\tsp.texture = tex_proj
\t\tsp.position = player_pos
\t\tsp.z_index = 4
\t\tworld_entities.add_child(sp)
\t\tprojectiles.append({
\t\t\t"node": sp,
\t\t\t"pos": player_pos,
\t\t\t"vel": dir * bolt_speed,
\t\t\t"life": 1.6,
\t\t\t"damage": bolt_damage,
\t\t})

func _sync_orb_nodes() -> void:
\twhile orb_nodes.size() < orb_count:
\t\tvar sp := Sprite2D.new()
\t\tsp.texture = tex_orb
\t\tsp.scale = Vector2(1.4, 1.4)
\t\tsp.z_index = 6
\t\tworld_entities.add_child(sp)
\t\torb_nodes.append(sp)

func _update_orbs(delta: float) -> void:
\t_sync_orb_nodes()
\tvar denom: float = float(maxi(orb_nodes.size(), 1))
\tfor i in range(orb_nodes.size()):
\t\tvar a: float = orb_angle + (TAU * float(i) / denom)
\t\tvar orb_pos: Vector2 = player_pos + Vector2(cos(a), sin(a)) * orb_radius
\t\torb_nodes[i].position = orb_pos
\t\tfor e_idx in range(enemies.size()):
\t\t\tvar e: Dictionary = enemies[e_idx]
\t\t\tvar hit_cd: float = float(e["hit_cd"])
\t\t\tvar e_pos: Vector2 = e["pos"]
\t\t\tvar hit_r: float = float(e["radius"]) + 16.0
\t\t\tif hit_cd <= 0.0 and orb_pos.distance_squared_to(e_pos) < hit_r * hit_r:
\t\t\t\t_damage_enemy(e, orb_damage + (bolt_damage - 16.0) * 0.6, (e_pos - player_pos).normalized() * 34.0)
\t\t\t\te["hit_cd"] = 0.28
\tfor e_idx in range(enemies.size()):
\t\tvar e: Dictionary = enemies[e_idx]
\t\tvar hit_cd: float = float(e["hit_cd"])
\t\tif hit_cd > 0.0:
\t\t\te["hit_cd"] = maxf(0.0, hit_cd - delta)

func _update_projectiles(delta: float) -> void:
\tfor i in range(projectiles.size() - 1, -1, -1):
\t\tvar p: Dictionary = projectiles[i]
\t\tvar life: float = float(p["life"]) - delta
\t\tvar pos: Vector2 = p["pos"]
\t\tvar vel: Vector2 = p["vel"]
\t\tvar dmg: float = float(p["damage"])
\t\tvar node := p["node"] as Sprite2D
\t\tpos = pos + vel * delta
\t\tp["life"] = life
\t\tp["pos"] = pos
\t\tnode.position = pos
\t\tvar hit: bool = false
\t\tfor e_idx in range(enemies.size()):
\t\t\tvar e: Dictionary = enemies[e_idx]
\t\t\tvar e_pos: Vector2 = e["pos"]
\t\t\tvar hit_r: float = float(e["radius"]) + 10.0
\t\t\tif pos.distance_squared_to(e_pos) < hit_r * hit_r:
\t\t\t\t_damage_enemy(e, dmg, vel.normalized() * 18.0)
\t\t\t\thit = true
\t\t\t\tbreak
\t\tif hit or life <= 0.0:
\t\t\tnode.queue_free()
\t\t\tprojectiles.remove_at(i)

func _damage_enemy(e: Dictionary, dmg: float, knockback: Vector2) -> void:
\tvar cur_hp: float = float(e["hp"])
\tvar cur_pos: Vector2 = e["pos"]
\te["hp"] = cur_hp - dmg
\te["pos"] = cur_pos + knockback
\te["flash"] = 0.1

func _update_enemies(delta: float) -> void:
\tfor i in range(enemies.size() - 1, -1, -1):
\t\tvar e: Dictionary = enemies[i]
\t\tvar node := e["node"] as Sprite2D
\t\tvar e_pos: Vector2 = e["pos"]
\t\tvar e_hp: float = float(e["hp"])
\t\tif e_hp <= 0.0:
\t\t\t_drop_loot(e_pos, float(e["xp"]))
\t\t\tnode.queue_free()
\t\t\tenemies.remove_at(i)
\t\t\tkills += 1
\t\t\tcontinue

\t\tvar to_player: Vector2 = player_pos - e_pos
\t\tvar dist: float = to_player.length()
\t\tif dist > 1.0:
\t\t\tvar dir: Vector2 = to_player / dist
\t\t\te_pos = e_pos + dir * float(e["speed"]) * delta
\t\t\te["pos"] = e_pos
\t\t\tnode.flip_h = dir.x < 0.0
\t\tnode.position = e_pos

\t\tvar flash: float = float(e["flash"])
\t\tif flash > 0.0:
\t\t\te["flash"] = maxf(0.0, flash - delta)
\t\t\tnode.modulate = Color(2.2, 2.2, 2.2)
\t\telse:
\t\t\tnode.modulate = Color(1.0, 1.0, 1.0)

\t\tif player_invuln <= 0.0 and dist < (float(e["radius"]) + 13.0):
\t\t\tplayer_hp -= float(e["damage"])
\t\t\tplayer_invuln = 0.45
\t\t\tplayer_hit_flash = 0.14
\t\t\tif player_hp <= 0.0:
\t\t\t\tplayer_hp = 0.0
\t\t\t\t_trigger_game_over()
\t\t\t\treturn

func _drop_loot(pos: Vector2, xp_value: float) -> void:
\tvar gem := Sprite2D.new()
\tgem.texture = tex_gem
\tgem.position = pos
\tgem.z_index = 2
\tworld_entities.add_child(gem)
\tgems.append({"node": gem, "pos": pos, "value": xp_value})

\tif randf() < 0.045:
\t\tvar ht := Sprite2D.new()
\t\tht.texture = tex_heart
\t\tht.position = pos + Vector2(14, -10)
\t\tht.z_index = 2
\t\tworld_entities.add_child(ht)
\t\thearts.append({"node": ht, "pos": ht.position})

func _update_pickups(delta: float) -> void:
\tvar mag_sq: float = magnet_radius * magnet_radius
\tfor i in range(gems.size() - 1, -1, -1):
\t\tvar g: Dictionary = gems[i]
\t\tvar g_pos: Vector2 = g["pos"]
\t\tvar g_node := g["node"] as Sprite2D
\t\tvar d2: float = g_pos.distance_squared_to(player_pos)
\t\tif d2 < mag_sq:
\t\t\tvar dir: Vector2 = (player_pos - g_pos).normalized()
\t\t\tg_pos = g_pos + dir * 390.0 * delta
\t\t\tg["pos"] = g_pos
\t\t\tg_node.position = g_pos
\t\tif d2 < 24.0 * 24.0:
\t\t\txp += float(g["value"])
\t\t\tg_node.queue_free()
\t\t\tgems.remove_at(i)
\t\t\tif xp >= xp_to_next:
\t\t\t\t_open_level_up()
\t\t\t\tbreak

\tfor i in range(hearts.size() - 1, -1, -1):
\t\tvar h: Dictionary = hearts[i]
\t\tvar h_pos: Vector2 = h["pos"]
\t\tvar h_node := h["node"] as Sprite2D
\t\tif h_pos.distance_squared_to(player_pos) < 30.0 * 30.0:
\t\t\tplayer_hp = minf(player_max_hp, player_hp + 25.0)
\t\t\th_node.queue_free()
\t\t\thearts.remove_at(i)

func _open_level_up() -> void:
\txp -= xp_to_next
\tlevel += 1
\txp_to_next = roundf(xp_to_next * 1.38 + 4.0)
\tis_leveling_up = true

\tvar pool: Array = upgrade_pool.duplicate()
\tpool.shuffle()
\tcurrent_choices.clear()
\tfor i in range(3):
\t\tvar u: Dictionary = pool[i]
\t\tcurrent_choices.append(u)
\t\tlevel_buttons[i].text = "[%d] %s\\n%s" % [i + 1, str(u["title"]), str(u["desc"])]
\tlevel_panel.visible = true

func _on_upgrade_selected(idx: int) -> void:
\tif not is_leveling_up or idx < 0 or idx >= current_choices.size():
\t\treturn
\tvar chosen: Dictionary = current_choices[idx]
\tvar id: String = str(chosen["id"])
\tmatch id:
\t\t"multishot":
\t\t\tbolt_count += 1
\t\t"rapid":
\t\t\tbolt_cooldown = maxf(0.14, bolt_cooldown * 0.85)
\t\t"damage":
\t\t\tbolt_damage += 8.0
\t\t\torb_damage += 8.0
\t\t"orb":
\t\t\torb_count += 1
\t\t\t_sync_orb_nodes()
\t\t"speed":
\t\t\tplayer_speed = minf(400.0, player_speed * 1.15)
\t\t"magnet":
\t\t\tmagnet_radius += 55.0
\t\t"vitality":
\t\t\tplayer_max_hp += 25.0
\t\t\tplayer_hp = minf(player_max_hp, player_hp + 35.0)
\tis_leveling_up = false
\tlevel_panel.visible = false
\t_update_hud()

func _trigger_game_over() -> void:
\tis_game_over = true
\tvar mins: int = floori(elapsed_time / 60.0)
\tvar secs: int = int(elapsed_time) % 60
\tgameover_label.text = "FALLEN IN THE NIGHT\\nSurvived: %02d:%02d | Kills: %d | Level: %d" % [mins, secs, kills, level]
\tgameover_panel.visible = true

func _update_hud() -> void:
\thp_bar.max_value = player_max_hp
\thp_bar.value = player_hp
\txp_bar.max_value = xp_to_next
\txp_bar.value = xp
\tstats_label.text = "HP %d/%d   LVL %d   Kills %d" % [int(player_hp), int(player_max_hp), level, kills]
\tweapon_label.text = "Bolts: %d (%.0f dmg, %.2fs) | Orbs: %d | WASD / Arrows" % [bolt_count, bolt_damage, bolt_cooldown, orb_count]
\tvar mins: int = floori(elapsed_time / 60.0)
\tvar secs: int = int(elapsed_time) % 60
\ttimer_label.text = "%02d:%02d" % [mins, secs]
`;

  const mainTscn = `[gd_scene load_steps=2 format=3]

[ext_resource type="Script" path="res://main.gd" id="1_main"]

[node name="Main" type="Node2D"]
script = ExtResource("1_main")
`;

  const readme = `# ${opts.title} (Godot 4.8 · 2D Horde Survivor)

Generated automatically by PanelForge Jinky with built-in transparent pixel-art PNG sprites (no external tools required!).

## Controls
- **W / A / S / D** or **Arrow Keys**: Move (weapons auto-aim and fire!)
- **1 / 2 / 3** (or click card): Pick an upgrade on Level Up
- **Enter**: Play again after Game Over

## Customize the art in Pixelorama or Krita
Replace any PNG inside \`assets/\` and keep the same filename—Godot auto-reimports it:
- \`hero.png\` (32×32) — Your night hunter
- \`enemy_bat.png\` (32×32) — Fast crimson swarm enemy
- \`enemy_brute.png\` (32×32) — Heavy armored enemy (spawns after 18s)
- \`gem_xp.png\` (16×16) — XP crystal drop
- \`projectile.png\` (16×16) — Auto-aimed bolt
- \`lantern_orb.png\` (16×16) — Orbiting blade orb
- \`heart.png\` (16×16) — Healing pickup
- \`floor_tile.png\` (64×64) — Seamless dark cobblestone ground tile
`;

  return {
    'project.godot': projectGodot,
    'main.gd': mainGd,
    'Main.tscn': mainTscn,
    'README.md': readme,
  };
}

export async function getSurvivorPipelineDir(projectId: string): Promise<string> {
  const workspaceRoot = await getJinkyProjectWorkspaceRoot(projectId);
  return path.join(workspaceRoot, SURVIVOR_SUBDIR);
}

export async function openSurvivorPipelineTool(
  projectId: string,
  mode: 'play' | 'godot' | 'vscode',
): Promise<{ ok: true; message: string; projectDir: string }> {
  const projectDir = await getSurvivorPipelineDir(projectId);
  const stat = await fs.stat(projectDir).catch(() => null);
  if (!stat || !stat.isDirectory()) {
    throw new Error('Build the Nightfall Survivor project first before opening or playing it.');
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
      ? `Launched Nightfall Survivor directly (no editor) from ${projectDir}.`
      : mode === 'godot'
        ? `Opened Godot 4.8 editor on ${projectDir}. Press F5 to play!`
        : `Opened VS Code on ${projectDir}.`;
  return { ok: true, projectDir, message };
}

export async function runSurvivorPipeline(
  projectId: string,
  rawOptions: unknown,
  targetDirOverride?: string,
): Promise<SurvivorPipelineResult> {
  const opts = sanitizeSurvivorOptions(rawOptions);
  const projectDir = targetDirOverride ? path.resolve(targetDirOverride) : await getSurvivorPipelineDir(projectId);
  const assetsDir = path.join(projectDir, 'assets');
  const steps: PipelineStepLog[] = [];
  const spriteFiles: string[] = [];
  const generatedFiles: string[] = [];
  let godotImportExecuted = false;
  let openedMode: 'none' | 'editor' | 'play' = 'none';
  let openedVscode = false;

  // Step 1: Create project folder & transparent RGBA PNG pixel-art sprites.
  let t0 = Date.now();
  await fs.mkdir(assetsDir, { recursive: true });
  const sprites = buildSurvivorSprites();
  for (const [name, buffer] of Object.entries(sprites)) {
    await fs.writeFile(path.join(assetsDir, name), buffer);
    spriteFiles.push(name);
  }
  steps.push({
    step: '1. Generate transparent pixel-art sprites (PNG)',
    status: 'ok',
    durationMs: Date.now() - t0,
    message: `Created ${spriteFiles.length} RGBA PNG sprites in assets/ (${spriteFiles.join(', ')}). Replace any file later with Pixelorama/Krita exports!`,
  });

  // Step 2: Write Godot 4.8 project, scenes & full Vampire Survivors-style GDScript.
  t0 = Date.now();
  const files = buildSurvivorGodotFiles(opts);
  for (const [name, content] of Object.entries(files)) {
    await fs.writeFile(path.join(projectDir, name), content, 'utf8');
    generatedFiles.push(name);
  }
  steps.push({
    step: '2. Generate Godot 4.8 game & HUD scripts',
    status: 'ok',
    durationMs: Date.now() - t0,
    message: `Wrote ${generatedFiles.length} files (${generatedFiles.join(', ')}).`,
  });

  // Step 3: Run Godot headless import + GDScript syntax check (with --log-file so Windows GUI exe logs are captured).
  let scriptCheckFailed = false;
  t0 = Date.now();
  if (!opts.runGodotImport) {
    steps.push({
      step: '3. Godot headless asset import & script check',
      status: 'skipped',
      durationMs: 0,
      message: 'Skipped by option.',
    });
  } else {
    const godot = await resolveExternalToolPath('godot');
    if (!godot.ok) {
      steps.push({
        step: '3. Godot headless asset import & script check',
        status: 'skipped',
        durationMs: Date.now() - t0,
        message: 'Godot not detected automatically; open the folder once Godot is configured.',
      });
    } else {
      const godotErrorPattern = /\b(Parse Error|SCRIPT ERROR|Compile Error|Failed loading resource|Failed to load script)\b/i;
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
            step: '3a. Godot headless asset import & auto-close',
            status: 'error',
            durationMs: Date.now() - t0,
            message: 'Godot imported assets but reported a script or resource error.',
            detail: combined.slice(-1500),
          });
        } else {
          steps.push({
            step: '3a. Godot headless asset import & auto-close',
            status: 'ok',
            durationMs: Date.now() - t0,
            message: 'Godot imported all sprites & scripts cleanly and closed itself.',
            detail: combined.slice(-800) || undefined,
          });
        }
      } catch (error) {
        const fileLog = await readAndRemoveLog(importLogPath);
        const errMsg = error instanceof Error ? error.message : String(error);
        scriptCheckFailed = true;
        steps.push({
          step: '3a. Godot headless asset import & auto-close',
          status: 'error',
          durationMs: Date.now() - t0,
          message: `Godot headless import reported an error: ${errMsg}`,
          detail: fileLog.slice(-1500) || undefined,
        });
      }

      // Step 3b: Verify main.gd parses cleanly in the user's exact Godot 4.8 binary.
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
            message: 'main.gd parsed cleanly with zero script errors.',
            detail: combined.slice(-800) || undefined,
          });
        }
      } catch (error) {
        const fileLog = await readAndRemoveLog(checkLogPath);
        const errObj = error as { stdout?: string; stderr?: string; message?: string };
        const combined = [fileLog, errObj?.stderr, errObj?.stdout, errObj?.message].filter(Boolean).join('\n').trim();
        scriptCheckFailed = true;
        steps.push({
          step: '3b. Godot GDScript parse check (main.gd)',
          status: 'error',
          durationMs: Date.now() - checkTime,
          message: 'Godot rejected main.gd — expand output below to see the exact error.',
          detail: combined.slice(-1500) || undefined,
        });
      }
    }
  }

  // Step 4: Optional auto-play / open editor / open VS Code.
  if (opts.openMode === 'play' || opts.openMode === 'editor') {
    t0 = Date.now();
    if (opts.openMode === 'play' && scriptCheckFailed) {
      steps.push({
        step: '4a. Launch game window (no editor)',
        status: 'skipped',
        durationMs: 0,
        message: 'Paused auto-launch because Godot reported a script error above (prevents a blank grey window).',
      });
    } else {
      try {
        const opened = await openSurvivorPipelineTool(projectId, opts.openMode === 'play' ? 'play' : 'godot');
        openedMode = opts.openMode;
        steps.push({
          step: opts.openMode === 'play' ? '4a. Launch game window (no editor)' : '4a. Open in Godot 4.8 editor',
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
      const opened = await openSurvivorPipelineTool(projectId, 'vscode');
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
    ? `${opts.title} ready! ${spriteFiles.length} pixel-art PNG sprites + full Godot 4.8 horde survival game written to ${projectDir}.`
    : `Built ${opts.title} with warnings — check step details below.`;

  return {
    ok: !hasError,
    projectDir,
    assetsDir,
    spriteFiles,
    generatedFiles,
    godotImportExecuted,
    openedMode,
    openedVscode,
    steps,
    summary,
  };
}
