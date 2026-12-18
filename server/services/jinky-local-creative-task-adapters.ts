import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { registerCreativeAssetFile } from './creative-asset-services.ts';
import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutionContext } from './jinky-task-execution.ts';
import type { JinkyTaskPlanNode } from './jinky-task-orchestrator.ts';
import { DEFAULT_BEZEL_CONFIG, generateBezelSvg, type VectorBezelConfig } from '../../src/utils/vectorBezelEngine.ts';
import { getBuiltinGaugePacks } from '../../src/utils/gaugeGenerator.ts';
import { buildPlatformer } from './jinky-game-starter.ts';
import { getJinkyHardwareProfileWithTelemetry } from './jinky-hardware-profile.ts';
import { buildWebsite } from './jinky-website-builder.ts';
import { blenderPresetStatus, createBlenderPreset } from './jinky-blender-presets.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUTPUT_ROOT = path.resolve(__dirname, 'storage', 'jinky-local-creative-outputs');
const COLOR = /^#[0-9a-f]{6}$/i;

function plainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype;
}
function onlyKeys(value: Record<string, unknown>, allowed: readonly string[]): void {
  if (Object.keys(value).some(key => !allowed.includes(key))) throw new Error('Task inputs contain unsupported fields.');
}
function boundedNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (value === undefined) return fallback;
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) throw new Error('A numeric generator setting must be an integer within its supported range.');
  return value;
}

export function validateVectorBezelInputs(value: unknown): VectorBezelConfig {
  if (!plainObject(value)) throw new Error('Vector Bezel inputs must be a JSON object.');
  onlyKeys(value, ['name','bezelShape','outerRadius','bevelThickness','sweepDeg','tickCount','majorTickEvery','chamferRings','cornerNotches','notchDepth','metallicSheen','finish','glowIntensity','bezelColor','accentColor','glowColor','innerFill','stateTheme','showGlassReflection','showScaleNumbers','transparentInner']);
  const config: VectorBezelConfig = {
    ...DEFAULT_BEZEL_CONFIG,
    name: typeof value.name === 'string' ? value.name.trim().slice(0, 120) : DEFAULT_BEZEL_CONFIG.name,
    outerRadius: boundedNumber(value.outerRadius, 150, 230, DEFAULT_BEZEL_CONFIG.outerRadius),
    bevelThickness: boundedNumber(value.bevelThickness, 10, 50, DEFAULT_BEZEL_CONFIG.bevelThickness),
    tickCount: boundedNumber(value.tickCount, 0, 100, DEFAULT_BEZEL_CONFIG.tickCount),
    chamferRings: boundedNumber(value.chamferRings, 0, 3, DEFAULT_BEZEL_CONFIG.chamferRings),
    notchDepth: boundedNumber(value.notchDepth, 4, 18, DEFAULT_BEZEL_CONFIG.notchDepth),
    metallicSheen: boundedNumber(value.metallicSheen, 0, 100, DEFAULT_BEZEL_CONFIG.metallicSheen),
    glowIntensity: boundedNumber(value.glowIntensity, 0, 100, DEFAULT_BEZEL_CONFIG.glowIntensity),
  };
  const enums: Record<string, readonly unknown[]> = {
    bezelShape: ['circular','rect-chamfer','rounded-hud','octagonal'],
    sweepDeg: [180,270,360],
    majorTickEvery: [5,10,20],
    cornerNotches: [0,4,8,12],
    finish: ['titanium','crimson','brass','carbon','matte-dark','sapphire'],
    stateTheme: ['dark','light','warning','critical'],
  };
  for (const [key, allowed] of Object.entries(enums)) if (value[key] !== undefined && !allowed.includes(value[key])) throw new Error('Unsupported Vector Bezel setting: ' + key + '.');
  for (const key of ['bezelColor','accentColor','glowColor','innerFill']) if (value[key] !== undefined && (typeof value[key] !== 'string' || !COLOR.test(value[key] as string))) throw new Error('Vector Bezel colours must be six-digit hexadecimal values.');
  for (const key of ['showGlassReflection','showScaleNumbers','transparentInner']) if (value[key] !== undefined && typeof value[key] !== 'boolean') throw new Error('Vector Bezel display flags must be boolean.');
  if (value.name !== undefined && (typeof value.name !== 'string' || !value.name.trim() || value.name.length > 120)) throw new Error('Vector Bezel name must contain 1–120 characters.');
  return { ...config, ...Object.fromEntries(Object.keys(enums).filter(key => value[key] !== undefined).map(key => [key, value[key]])), ...Object.fromEntries(['bezelColor','accentColor','glowColor','innerFill','showGlassReflection','showScaleNumbers','transparentInner'].filter(key => value[key] !== undefined).map(key => [key, value[key]])) } as VectorBezelConfig;
}

export function validateBuiltinGaugeInputs(value: unknown): { packId: string } {
  if (!plainObject(value)) throw new Error('Gauge Studio inputs must be a JSON object.');
  onlyKeys(value, ['packId']);
  const packId = typeof value.packId === 'string' ? value.packId : 'builtin-crimson-101';
  if (!/^builtin-[a-z0-9-]{3,80}$/.test(packId)) throw new Error('Invalid built-in gauge pack identifier.');
  if (!getBuiltinGaugePacks().some(pack => pack.id === packId)) throw new Error('Unknown built-in gauge pack identifier.');
  return { packId };
}

async function writeAndRegister(options: { fileName: string; content: string; name: string; mediaFamily: 'image' | 'document'; studio: string; operation: string; technical?: Record<string, string | number | boolean | null> }) {
  await fs.mkdir(OUTPUT_ROOT, { recursive: true });
  const directory = path.join(OUTPUT_ROOT, randomUUID());
  await fs.mkdir(directory);
  const filePath = path.join(directory, options.fileName);
  try {
    const bytes = Buffer.from(options.content, 'utf8');
    if (!bytes.length || bytes.length > 8 * 1024 * 1024) throw new Error('Generated creative asset must be between 1 byte and 8 MB.');
    await fs.writeFile(filePath, bytes, { flag: 'wx' });
    return await registerCreativeAssetFile(filePath, directory, {
      name: options.name, mediaFamily: options.mediaFamily,
      source: { studio: options.studio, operation: options.operation },
      origin: 'generated', technical: options.technical,
    });
  } catch (error) {
    await fs.rm(directory, { recursive: true, force: true }).catch(() => undefined);
    throw error;
  }
}

export function validateGameStarterInputs(value: unknown): { title: string } {
  if (!plainObject(value)) throw new Error('Game starter inputs must be a JSON object.');
  onlyKeys(value, ['title']);
  const title = value.title === undefined ? 'Platform adventure' : value.title;
  if (typeof title !== 'string' || !title.trim() || title.length > 100) throw new Error('Game title must contain 1–100 characters.');
  return { title: title.trim() };
}



export function validateBlenderPresetInputs(value: unknown): { projectId: string; mode: '2d_sprite' | '3d_glb' | 'both' } {
  if (!plainObject(value)) throw new Error('Blender preset inputs must be a JSON object.');
  onlyKeys(value, ['projectId','mode']);
  if (typeof value.projectId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.projectId)) throw new Error('Blender task requires a server-bound active project identifier.');
  if (value.mode !== '2d_sprite' && value.mode !== '3d_glb' && value.mode !== 'both') throw new Error('Blender preset mode must be 2d_sprite, 3d_glb or both.');
  return { projectId: value.projectId, mode: value.mode };
}

export function validateWebsiteDraftInputs(value: unknown): { title: string; tagline: string; sections: Array<{ heading: string; body: string }> } {
  if (!plainObject(value)) throw new Error('Website draft inputs must be a JSON object.');
  onlyKeys(value, ['title','tagline','sections']);
  const title = typeof value.title === 'string' ? value.title.trim() : '';
  const tagline = typeof value.tagline === 'string' ? value.tagline.trim() : '';
  if (!title || title.length > 120 || tagline.length > 250) throw new Error('Website title is required (max 120 characters) and tagline is limited to 250 characters.');
  if (!Array.isArray(value.sections) || value.sections.length < 1 || value.sections.length > 8) throw new Error('Website draft requires 1–8 original content sections.');
  const sections = value.sections.map((section, index) => {
    if (!plainObject(section)) throw new Error('Website section ' + (index + 1) + ' must be an object.');
    onlyKeys(section, ['heading','body']);
    if (typeof section.heading !== 'string' || !section.heading.trim() || section.heading.length > 120 ||
        typeof section.body !== 'string' || !section.body.trim() || section.body.length > 1600) throw new Error('Website section ' + (index + 1) + ' has invalid heading/body text.');
    return { heading: section.heading.trim(), body: section.body.trim() };
  });
  return { title, tagline, sections };
}

export function validateHardwareSnapshotInputs(value: unknown): void {
  if (!plainObject(value)) throw new Error('Hardware snapshot inputs must be a JSON object.');
  onlyKeys(value, []);
}







export function registerJinkyLocalCreativeTaskAdapters(): Array<() => void> {
  const unregister: Array<() => void> = [];
  unregister.push(registerJinkyTaskExecutor('game-builder', 'starter', async (node, context: JinkyTaskNodeExecutionContext) => {
    const { title } = validateGameStarterInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('Game starter task was cancelled.');
    const files = buildPlatformer(title);
    const html = files['index.html'].replace('<script src="game.js"></script>', '<script>\n' + files['game.js'] + '\n</script>');
    const asset = await writeAndRegister({
      fileName: 'platformer-starter.html', content: html, name: title + ' — Offline Platformer Starter',
      mediaFamily: 'document', studio: 'Game Builder', operation: 'starter',
      technical: { format: 'html', offline: true, canvasWidth: 960, canvasHeight: 480 },
    });
    context.onProgress('Generated and registered the offline platformer HTML starter.');
    return { assets: [{ assetId: asset.assetId, version: asset.version, name: asset.name, sha256: asset.sha256 }], format: 'html', offline: true };
  }, node => {
    if (node.inputAssets.length) throw new Error('Game Builder starter does not consume source asset references yet.');
    validateGameStarterInputs(node.inputs);
    if (node.outputFormats.some(format => format !== 'html')) throw new Error('Game Builder starter currently exports a single offline HTML file.');
  }));

  unregister.push(registerJinkyTaskExecutor('sensor-panel', 'snapshot', async (node, context: JinkyTaskNodeExecutionContext) => {
    if (context.signal?.aborted) throw new Error('Hardware snapshot was cancelled.');
    const profile = await getJinkyHardwareProfileWithTelemetry();
    if (context.signal?.aborted) throw new Error('Hardware snapshot was cancelled.');
    context.onProgress('Collected the current measured host and GPU telemetry profile.');
    return { sampledAt: new Date().toISOString(), profile };
  }, node => {
    if (node.inputAssets.length) throw new Error('Hardware snapshot does not consume source assets.');
    validateHardwareSnapshotInputs(node.inputs);
    if (node.outputFormats.some(format => format !== 'json')) throw new Error('Hardware snapshot currently returns JSON telemetry only.');
  }));

  unregister.push(registerJinkyTaskExecutor('website-builder', 'static-draft', async (node, context: JinkyTaskNodeExecutionContext) => {
    const draft = validateWebsiteDraftInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('Website draft task was cancelled.');
    const build = buildWebsite(draft, {});
    const html = build.files['index.html'].replace('<link rel="stylesheet" href="styles.css">', '<style>' + build.files['styles.css'] + '</style>');
    const asset = await writeAndRegister({
      fileName: 'website-draft.html', content: html, name: draft.title,
      mediaFamily: 'document', studio: 'Website Builder', operation: 'static-draft',
      technical: { format: 'html', responsive: true, sectionCount: draft.sections.length },
    });
    context.onProgress('Generated and registered the responsive original HTML website draft.');
    return { asset: { assetId: asset.assetId, version: asset.version, name: asset.name, sha256: asset.sha256 }, format: 'html', responsive: true, sectionCount: draft.sections.length, requiredAssets: [] };
  }, node => {
    if (node.inputAssets.length) throw new Error('Static Website Builder draft does not consume source asset references yet.');
    validateWebsiteDraftInputs(node.inputs);
    if (node.outputFormats.some(format => format !== 'html')) throw new Error('Static Website Builder currently exports one self-contained HTML file.');
  }));

  unregister.push(registerJinkyTaskExecutor('blender', 'sphere', async (node, context: JinkyTaskNodeExecutionContext) => {
    const { projectId, mode } = validateBlenderPresetInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('Blender preset task was cancelled.');
    context.onProgress('Starting the fixed, background-only Blender sphere preset.');
    const result = await createBlenderPreset(projectId, mode, context.signal);
    context.onProgress('Blender completed and registered the generated project assets.');
    return {
      projectLinked: true, mode,
      assets: result.assets.map(asset => ({ assetId: asset.assetId, version: asset.version, name: asset.name, sha256: asset.sha256 })),
    };
  }, node => {
    if (node.inputAssets.length) throw new Error('The fixed Blender sphere preset does not consume source assets.');
    const { mode } = validateBlenderPresetInputs(node.inputs);
    const expected = mode === '2d_sprite' ? ['png'] : mode === '3d_glb' ? ['glb'] : ['png','glb'];
    if (node.outputFormats.length !== expected.length || expected.some(format => !node.outputFormats.includes(format))) throw new Error('Blender output formats must exactly match the selected preset mode.');
  }));

  unregister.push(registerJinkyTaskExecutor('vector-textures', 'bezel', async (node, context: JinkyTaskNodeExecutionContext) => {
    const config = validateVectorBezelInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('Vector Bezel task was cancelled.');
    const svg = generateBezelSvg(config);
    const asset = await writeAndRegister({
      fileName: 'vector-bezel.svg', content: svg, name: config.name,
      mediaFamily: 'image', studio: 'Vector Texture Studio', operation: 'bezel',
      technical: { width: 500, height: 500, format: 'svg' },
    });
    context.onProgress('Generated and registered the vector bezel SVG.');
    return { asset: { assetId: asset.assetId, version: asset.version, name: asset.name, sha256: asset.sha256 }, format: 'svg', width: 500, height: 500 };
  }, node => {
    if (node.inputAssets.length) throw new Error('Vector Bezel does not consume source assets yet.');
    validateVectorBezelInputs(node.inputs);
    if (node.outputFormats.some(format => format !== 'svg')) throw new Error('Vector Bezel currently exports SVG only.');
  }));

  unregister.push(registerJinkyTaskExecutor('gauge-studio', 'builtin-pack', async (node, context: JinkyTaskNodeExecutionContext) => {
    const { packId } = validateBuiltinGaugeInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('Gauge pack generation was cancelled.');
    const pack = getBuiltinGaugePacks().find(item => item.id === packId);
    if (!pack) throw new Error('Built-in gauge pack is no longer available.');
    const asset = await writeAndRegister({
      fileName: 'gauge-pack.json', content: JSON.stringify(pack), name: pack.name,
      mediaFamily: 'document', studio: 'Gauge Studio', operation: 'builtin-pack',
      technical: { frameCount: pack.frameCount, format: 'json' },
    });
    context.onProgress('Generated and registered the 101-state gauge pack.');
    return { assets: [{ assetId: asset.assetId, version: asset.version, name: asset.name, sha256: asset.sha256 }], packId, frameCount: pack.frameCount, format: 'json' };
  }, node => {
    if (node.inputAssets.length) throw new Error('Built-in Gauge Studio pack generation does not consume source assets.');
    validateBuiltinGaugeInputs(node.inputs);
    if (node.outputFormats.some(format => format !== 'json')) throw new Error('Gauge Studio built-in pack export currently produces JSON only.');
  }));
  return unregister;
}
