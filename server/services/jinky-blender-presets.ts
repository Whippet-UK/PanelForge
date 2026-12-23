import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { getJinkyProjectAssetsRoot, getJinkyProjectRecord, writeJinkyProjectRecord } from './jinky-project-services.ts';
import { registerCreativeAssetFile } from './creative-asset-services.ts';

const run = promisify(execFile);
const script = fileURLToPath(new URL('./scripts/jinky_blender_primitive.py', import.meta.url));
const styledScript = fileURLToPath(new URL('./scripts/jinky_blender_styled_asset.py', import.meta.url));
const sceneScript = fileURLToPath(new URL('./scripts/jinky_blender_scene_preset.py', import.meta.url));
let busy = false;

export const BLENDER_BASIC_PRIMITIVES = ['sphere', 'cube', 'cylinder', 'cone', 'torus'] as const;
export const BLENDER_STYLED_PRIMITIVES = ['sphere', 'cube', 'cylinder', 'cone', 'torus', 'plane', 'icosphere'] as const;
export const BLENDER_STYLED_MODIFIERS = ['none', 'bevel', 'subdivide', 'wireframe'] as const;
export const BLENDER_STYLED_MATERIALS = ['cobalt_satin', 'crimson_carbon', 'brushed_steel', 'amber_gold', 'matte_slate', 'emerald_glass'] as const;
export const BLENDER_STYLED_CAMERA_ANGLES = ['iso', 'front', 'top', 'side'] as const;
export const BLENDER_LIGHTING_PRESETS = ['studio', 'dramatic', 'soft'] as const;
export const BLENDER_STYLED_RESOLUTIONS = [256, 512, 1024] as const;
export const BLENDER_OUTPUT_MODES = ['2d_sprite', '3d_glb', 'both'] as const;

export type BlenderStyledPrimitive = (typeof BLENDER_STYLED_PRIMITIVES)[number];
export type BlenderStyledModifier = (typeof BLENDER_STYLED_MODIFIERS)[number];
export type BlenderStyledMaterial = (typeof BLENDER_STYLED_MATERIALS)[number];
export type BlenderStyledCameraAngle = (typeof BLENDER_STYLED_CAMERA_ANGLES)[number];
export type BlenderLightingPreset = (typeof BLENDER_LIGHTING_PRESETS)[number];
export type BlenderStyledResolution = (typeof BLENDER_STYLED_RESOLUTIONS)[number];
export type BlenderOutputMode = (typeof BLENDER_OUTPUT_MODES)[number];

export interface BlenderStyledAssetOptions {
  primitive: BlenderStyledPrimitive;
  mode: BlenderOutputMode;
  modifier: BlenderStyledModifier;
  material: BlenderStyledMaterial;
  cameraAngle: BlenderStyledCameraAngle;
  resolution: BlenderStyledResolution;
}

export interface BlenderSceneObjectSpec {
  primitive: BlenderStyledPrimitive;
  modifier: BlenderStyledModifier;
  material: BlenderStyledMaterial;
  location: [number, number, number];
  rotationDeg: [number, number, number];
  scale: [number, number, number];
}

export interface BlenderSceneOptions {
  mode: BlenderOutputMode;
  cameraAngle: BlenderStyledCameraAngle;
  lightingPreset: BlenderLightingPreset;
  resolution: BlenderStyledResolution;
  groundPlane: boolean;
  objects: BlenderSceneObjectSpec[];
}

const DEFAULT_WINDOWS_BLENDER_CANDIDATES = [
  'C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe',
];

export async function resolveBlenderExecutablePath(): Promise<
  | { ok: true; executablePath: string; source: 'env' | 'env-dir' | 'windows-default' }
  | { ok: false; reason: string }
> {
  const configured = process.env.BLENDER_PATH?.trim();
  if (configured) {
    if (!path.isAbsolute(configured)) {
      return { ok: false, reason: 'Set BLENDER_PATH to the absolute Blender executable or install folder path.' };
    }
    try {
      const stat = await fs.stat(configured);
      if (stat.isFile()) {
        return { ok: true, executablePath: configured, source: 'env' };
      }
      if (stat.isDirectory()) {
        const candidateNames = process.platform === 'win32' ? ['blender.exe'] : ['blender', 'blender.exe'];
        for (const name of candidateNames) {
          const candidate = path.join(configured, name);
          try {
            const candidateStat = await fs.stat(candidate);
            if (candidateStat.isFile()) {
              return { ok: true, executablePath: candidate, source: 'env-dir' };
            }
          } catch {
            // Try next candidate executable name inside directory.
          }
        }
        return { ok: false, reason: 'Configured Blender folder does not contain a Blender executable (blender.exe).' };
      }
      return { ok: false, reason: 'Configured BLENDER_PATH is neither a file nor a directory.' };
    } catch {
      return { ok: false, reason: 'Configured Blender executable was not found.' };
    }
  }
  if (process.platform === 'win32') {
    for (const candidate of DEFAULT_WINDOWS_BLENDER_CANDIDATES) {
      try {
        const stat = await fs.stat(candidate);
        if (stat.isFile()) {
          return { ok: true, executablePath: candidate, source: 'windows-default' };
        }
      } catch {
        // Not installed at this default path.
      }
    }
  }
  return { ok: false, reason: 'Set BLENDER_PATH to the absolute Blender executable or install folder path (for example C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe).' };
}

export async function blenderPresetStatus() {
  const resolved = await resolveBlenderExecutablePath();
  if (!resolved.ok) return { available: false, reason: resolved.reason };
  const suffix = resolved.source === 'windows-default'
    ? ' (detected at default Windows Blender 5.3 install path).'
    : '.';
  return { available: true, reason: `Executable found; runtime compatibility is not yet verified${suffix}` };
}

async function runBlenderJob(
  projectId: string,
  expectedCount: number,
  scriptPath: string,
  scriptArgs: string[],
  outputs: string[],
  operation: string,
  signal?: AbortSignal,
  specJson?: { filename: string; content: string },
) {
  if (busy) throw new Error('Another Blender preset is running.');
  busy = true;
  let specPath: string | null = null;
  try {
    if (signal?.aborted) throw new Error('Blender preset was cancelled before dispatch.');
    const resolved = await resolveBlenderExecutablePath();
    if (!resolved.ok) throw new Error(resolved.reason);
    const project = await getJinkyProjectRecord(projectId);
    if (project.assets.length + expectedCount > 500) throw new Error('Project asset limit would be exceeded by this Blender preset.');
    const root = await getJinkyProjectAssetsRoot(projectId);
    const jobId = randomUUID();
    const directory = path.join(root, 'blender-' + jobId);
    await fs.mkdir(directory);
    if (specJson) {
      specPath = path.join(directory, specJson.filename);
      await fs.writeFile(specPath, specJson.content, 'utf8');
    }
    await run(resolved.executablePath, ['--background', '--factory-startup', '--disable-autoexec', '--python-exit-code', '1', '--python', scriptPath, '--', directory, ...scriptArgs], {
      timeout: 180000, maxBuffer: 4 * 1024 * 1024, windowsHide: true, ...(signal ? { signal } : {}),
    });
    if (signal?.aborted) throw new Error('Blender preset was cancelled before asset registration.');
    const records = [];
    for (const name of outputs) {
      const outputPath = path.join(directory, name);
      const outputStat = await fs.lstat(outputPath);
      if (!outputStat.isFile() || outputStat.isSymbolicLink() || outputStat.size < 1 || outputStat.size > 50 * 1024 * 1024) throw new Error('Blender produced an invalid or oversized preset asset.');
      const record = await registerCreativeAssetFile(outputPath, root, {
        name, mediaFamily: name.endsWith('.png') ? 'image' : 'other', origin: 'generated',
        source: { studio: 'blender', projectId, jobId, operation },
        licensing: { status: 'unverified', warning: 'Review asset and Blender add-on terms before publishing.' },
      });
      records.push(record);
    }
    const latest = await getJinkyProjectRecord(projectId);
    if (latest.assets.length + records.length > 500) throw new Error('Project asset limit reached; generated assets remain in the registry.');
    await writeJinkyProjectRecord(projectId, { ...latest, dirty: true, assets: [...latest.assets, ...records.map(r => ({ assetId: r.assetId, version: r.version }))] });
    return { jobId, assets: records };
  } finally {
    if (specPath) await fs.unlink(specPath).catch(() => undefined);
    busy = false;
  }
}

export async function createBlenderPreset(projectId: string, mode: unknown, signal?: AbortSignal, primitive: unknown = 'sphere') {
  if (mode !== '2d_sprite' && mode !== '3d_glb' && mode !== 'both') throw new Error('Invalid preset mode.');
  if (!BLENDER_BASIC_PRIMITIVES.includes(String(primitive) as (typeof BLENDER_BASIC_PRIMITIVES)[number])) throw new Error('Invalid Blender primitive.');
  const expectedOutputs = mode === 'both' ? 2 : 1;
  const outputs = mode === 'both' ? [`${primitive}.png`, `${primitive}.glb`] : mode === '2d_sprite' ? [`${primitive}.png`] : [`${primitive}.glb`];
  return runBlenderJob(projectId, expectedOutputs, script, [mode, String(primitive)], outputs, `${String(primitive)}-${mode}`, signal);
}

export async function createBlenderStyledAsset(projectId: string, options: BlenderStyledAssetOptions, signal?: AbortSignal) {
  if (!BLENDER_OUTPUT_MODES.includes(options.mode)) throw new Error('Invalid preset mode.');
  if (!BLENDER_STYLED_PRIMITIVES.includes(options.primitive)) throw new Error('Invalid Blender primitive.');
  if (!BLENDER_STYLED_MODIFIERS.includes(options.modifier)) throw new Error('Invalid Blender modifier.');
  if (!BLENDER_STYLED_MATERIALS.includes(options.material)) throw new Error('Invalid Blender material.');
  if (!BLENDER_STYLED_CAMERA_ANGLES.includes(options.cameraAngle)) throw new Error('Invalid Blender camera angle.');
  if (!BLENDER_STYLED_RESOLUTIONS.includes(options.resolution)) throw new Error('Invalid Blender render resolution.');
  const stem = `${options.primitive}_${options.modifier}_${options.material}`;
  const expectedOutputs = options.mode === 'both' ? 2 : 1;
  const outputs = options.mode === 'both' ? [`${stem}.png`, `${stem}.glb`] : options.mode === '2d_sprite' ? [`${stem}.png`] : [`${stem}.glb`];
  return runBlenderJob(
    projectId,
    expectedOutputs,
    styledScript,
    [options.mode, options.primitive, options.modifier, options.material, options.cameraAngle, String(options.resolution)],
    outputs,
    `styled-${stem}-${options.mode}`,
    signal,
  );
}

export async function createBlenderScenePreset(projectId: string, options: BlenderSceneOptions, signal?: AbortSignal) {
  if (!BLENDER_OUTPUT_MODES.includes(options.mode)) throw new Error('Invalid preset mode.');
  if (!BLENDER_STYLED_CAMERA_ANGLES.includes(options.cameraAngle)) throw new Error('Invalid Blender camera angle.');
  if (!BLENDER_LIGHTING_PRESETS.includes(options.lightingPreset)) throw new Error('Invalid Blender lighting preset.');
  if (!BLENDER_STYLED_RESOLUTIONS.includes(options.resolution)) throw new Error('Invalid Blender render resolution.');
  if (!Array.isArray(options.objects) || options.objects.length < 1 || options.objects.length > 8) {
    throw new Error('Blender scene preset requires 1 to 8 objects.');
  }
  const expectedOutputs = options.mode === 'both' ? 2 : 1;
  const outputs = options.mode === 'both' ? ['scene.png', 'scene.glb'] : options.mode === '2d_sprite' ? ['scene.png'] : ['scene.glb'];
  const filename = 'scene_spec.json';
  return runBlenderJob(
    projectId,
    expectedOutputs,
    sceneScript,
    [filename],
    outputs,
    `scene-${options.objects.length}obj-${options.mode}`,
    signal,
    { filename, content: JSON.stringify(options) },
  );
}
