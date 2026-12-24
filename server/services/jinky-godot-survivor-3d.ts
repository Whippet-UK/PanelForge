import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { getJinkyProjectWorkspaceRoot } from './jinky-project-services.ts';
import { resolveExternalToolPath } from './jinky-external-tools.ts';
import type { GodotRendererMode, PipelineStepLog } from './jinky-godot-pipeline.ts';
import { encodeRgbaPng, type SurvivorDifficulty } from './jinky-godot-survivor.ts';
import { buildSurvivor3dDataSection } from './jinky-godot-survivor-3d-data.ts';
import { buildSurvivor3dWorldSection } from './jinky-godot-survivor-3d-world.ts';
import { buildSurvivor3dCombatSection } from './jinky-godot-survivor-3d-combat.ts';
import { buildSurvivor3dCombosSection } from './jinky-godot-survivor-3d-combos.ts';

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

  const mainGd =
    buildSurvivor3dDataSection(opts.title, spawnInterval, enemySpeedScale, pal) +
    buildSurvivor3dWorldSection(pal.label) +
    buildSurvivor3dCombatSection() +
    buildSurvivor3dCombosSection();

  const readme = `# ${opts.title} (Godot 4.8 · 3D PBR Gothic Action-RPG Survivor)

Generated automatically by PanelForge Jinky with zero-dependency procedural PBR textures (albedo, tangent-space normal maps, and roughness maps), Forward+ lighting, atmospheric fog, flickering braziers, and 4 playable 3D heroes.

## Heroes (1 / 2 / 3 / 4 on Hero Select)
- **Wizard** — High Spell Power & fast cooldowns; starts with Fireball & Glacial Shard; lower HP/Defense.
- **Titan Robot** — Huge HP, Defense, Thorns & Aegis Shield + Arcane Turret; slower speed & lower base damage.
- **Knight** — High Strength, balanced HP/Defense, twin Orbiting Blades & Consecrated Nova.
- **Rogue** — Highest Speed, Crit & Dodge; starts with 2x damaging Arcane Dash & Chain Lightning; fragile HP.

## Controls
- **W / A / S / D** or **Arrow Keys**: Move (camera-relative)
- **Q / E** or **Right-Mouse / Middle-Mouse Drag**: Rotate camera
- **Mouse Wheel**: Zoom in / out
- **Space / Shift**: Arcane Dash (multi-charge, distance, cooldown & damage upgrades!)
- **1 / 2 / 3**: Choose Level-Up upgrades · **[1] Equip / [2] Salvage** on Loot cards
- **I / Tab**: Stats & Equipped Gear sheet
- **Esc / P**: Pause / Resume
- **Enter / R**: Play again after Game Over · **H**: Change Hero

## Highlights
- **5 Gear Slots & 4 Loot Rarities** from chests & Dread Lord mini-bosses: **Chest Armour**, **Boots**, **Weapon**, **Gauntlets**, **Leg Armour** in **Green (1–2 stats)**, **Blue (3–5 stats)**, **Epic (6–8 stats)**, and **Golden (9–15 stats)**
- **Full RPG Stats**: Max HP, Defense (mitigation), Strength, Spell Power, Move Speed, Crit Chance, Cooldown Reduction, Dodge, HP Regen, Magnet Radius, and Thorns
- **Magnet All Orbs** pull every XP gem on the entire map simultaneously
- **Multi-Ability Kit**: Silver Bolts, Orbiting Blades, Consecrated Nova, Fireball (explosion + burn DoT), Glacial Shard (slow + 3D ice cube freeze), Chain Lightning (arcing bolts + stun), Blight Cloud (poison DoT), Aegis Shield (3D barrier + thorns), Meteor Strike, Arcane Turret, Gravity Well, Chrono Warp, and Doom Mark
- **Emergent Spellcrafting & Combos**: Prism Splitter (perpendicular split shots), Ricochet Sigil (bounce), Horizon Lance (distance-scaled giant shots), On-Kill Parasite & Corpse Harvest, Elemental Reactions (**Melt**, **Thermal Shock**, **Superconduct**, **Ignite**), Volatile **Oil Barrels & Frost Crystals**, **High-Risk Pacts** (Blood Tithe, Glass Cannon, Reckless Greed), and **Cursed Reroll** (\`R\` for -10% HP)
- **Atmosphere**: ${pal.label}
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
