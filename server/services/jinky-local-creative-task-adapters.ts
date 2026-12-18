import fs from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { registerCreativeAssetFile, resolveCreativeAssetFile } from './creative-asset-services.ts';
import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutionContext } from './jinky-task-execution.ts';
import type { JinkyTaskPlanNode } from './jinky-task-orchestrator.ts';
import { DEFAULT_BEZEL_CONFIG, generateBezelSvg, type VectorBezelConfig } from '../../src/utils/vectorBezelEngine.ts';
import { getBuiltinGaugePacks } from '../../src/utils/gaugeGenerator.ts';
import { buildPlatformer } from './jinky-game-starter.ts';
import { getJinkyHardwareProfileWithTelemetry, type ClientDisplayProfile } from './jinky-hardware-profile.ts';
import { buildWebsite } from './jinky-website-builder.ts';
import { blenderPresetStatus, createBlenderPreset } from './jinky-blender-presets.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const execFileAsync = promisify(execFile);
const OUTPUT_ROOT = path.resolve(__dirname, 'storage', 'jinky-local-creative-outputs');
const COLOR = /^#[0-9a-f]{6}$/i;
const MIX_AUDIO_MIME_TYPES = new Set(['audio/wav','audio/x-wav','audio/mpeg','audio/ogg','audio/flac','audio/mp4','audio/aac','audio/webm']);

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

async function writeAndRegister(options: { fileName: string; content: string | Buffer; name: string; mediaFamily: 'image' | 'document'; studio: string; operation: string; technical?: Record<string, string | number | boolean | null> }) {
  await fs.mkdir(OUTPUT_ROOT, { recursive: true });
  const directory = path.join(OUTPUT_ROOT, randomUUID());
  await fs.mkdir(directory);
  const filePath = path.join(directory, options.fileName);
  try {
    const bytes = Buffer.isBuffer(options.content) ? options.content : Buffer.from(options.content, 'utf8');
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



export function validateAudioMixInputs(value: unknown, assetCount: number): { name: string; gainsDb: number[]; sourceNodeIds: string[] } {
  if (!plainObject(value)) throw new Error('AudioDeck mix inputs must be a JSON object.');
  onlyKeys(value, ['name','gainsDb','sourceNodeIds']);
  const sourceNodeIds = value.sourceNodeIds === undefined ? [] : value.sourceNodeIds;
  if (!Array.isArray(sourceNodeIds) || sourceNodeIds.length > 6 || sourceNodeIds.some(id => typeof id !== 'string' || !/^[a-z0-9-]{1,80}$/.test(id)) || new Set(sourceNodeIds).size !== sourceNodeIds.length) throw new Error('sourceNodeIds must contain up to six unique valid dependency node IDs.');
  const trackCount = assetCount + sourceNodeIds.length;
  if (!Number.isSafeInteger(trackCount) || trackCount < 2 || trackCount > 8) throw new Error('AudioDeck mixdown requires 2–8 exact source audio assets or upstream audio outputs.');
  if (value.name !== undefined && (typeof value.name !== 'string' || !value.name.trim() || value.name.length > 120)) throw new Error('Mixdown name must contain 1–120 characters.');
  let gainsDb = Array.from({ length: trackCount }, () => 0);
  if (value.gainsDb !== undefined) {
    if (!Array.isArray(value.gainsDb) || value.gainsDb.length !== trackCount || value.gainsDb.some(gain => typeof gain !== 'number' || !Number.isFinite(gain) || gain < -24 || gain > 12)) throw new Error('gainsDb must contain one gain from -24 to +12 dB for each source track.');
    gainsDb = value.gainsDb as number[];
  }
  return { name: typeof value.name === 'string' ? value.name.trim() : 'AudioDeck mixdown', gainsDb, sourceNodeIds };
}

export function validateForgeImageInputs(value: unknown): { prompt: string; negativePrompt: string; width: number; height: number; steps: number; cfg: number; seed?: number; name: string } {
  if (!plainObject(value)) throw new Error('Render Studio inputs must be a JSON object.');
  onlyKeys(value, ['prompt','negativePrompt','width','height','steps','cfg','seed','name']);
  if (typeof value.prompt !== 'string' || !value.prompt.trim() || value.prompt.length > 6000) throw new Error('Render Studio prompt must contain 1–6000 characters.');
  const dimension = (key: 'width' | 'height', fallback: number) => {
    const n = value[key] === undefined ? fallback : value[key];
    if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 256 || n > 1536 || n % 8 !== 0) throw new Error('Render Studio dimensions must be multiples of 8 from 256–1536.');
    return n;
  };
  const steps = boundedNumber(value.steps, 1, 50, 24);
  const cfg = value.cfg === undefined ? 7 : value.cfg;
  if (typeof cfg !== 'number' || !Number.isFinite(cfg) || cfg < 1 || cfg > 25) throw new Error('Render Studio CFG must be from 1–25.');
  if (value.negativePrompt !== undefined && (typeof value.negativePrompt !== 'string' || value.negativePrompt.length > 4000)) throw new Error('Negative prompt is limited to 4000 characters.');
  if (value.seed !== undefined && (typeof value.seed !== 'number' || !Number.isSafeInteger(value.seed) || value.seed < 0 || value.seed > 2_000_000_000)) throw new Error('Seed must be an integer from 0–2000000000.');
  if (value.name !== undefined && (typeof value.name !== 'string' || !value.name.trim() || value.name.length > 120)) throw new Error('Asset name must contain 1–120 characters.');
  return {
    prompt: value.prompt.trim(),
    negativePrompt: typeof value.negativePrompt === 'string' ? value.negativePrompt : '',
    width: dimension('width', 768), height: dimension('height', 768), steps, cfg,
    ...(typeof value.seed === 'number' ? { seed: value.seed } : {}),
    name: typeof value.name === 'string' ? value.name.trim() : 'Render Studio image',
  };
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

export function validateHardwareSnapshotInputs(value: unknown): { display?: ClientDisplayProfile } {
  if (!plainObject(value)) throw new Error('Hardware snapshot inputs must be a JSON object.');
  onlyKeys(value, ['display']);
  if (value.display === undefined) return {};
  if (!plainObject(value.display)) throw new Error('Display telemetry must be a JSON object.');
  onlyKeys(value.display, ['width','height','devicePixelRatio']);
  const { width, height, devicePixelRatio } = value.display;
  if (typeof width !== 'number' || !Number.isSafeInteger(width) || width < 320 || width > 16384 ||
      typeof height !== 'number' || !Number.isSafeInteger(height) || height < 240 || height > 16384 ||
      typeof devicePixelRatio !== 'number' || !Number.isFinite(devicePixelRatio) || devicePixelRatio < 0.5 || devicePixelRatio > 8) {
    throw new Error('Display telemetry must contain a bounded width, height and device pixel ratio.');
  }
  return { display: { width, height, devicePixelRatio } };
}







export function registerJinkyLocalCreativeTaskAdapters(): Array<() => void> {
  const unregister: Array<() => void> = [];
  unregister.push(registerJinkyTaskExecutor('audio-mixer', 'mix', async (node, context: JinkyTaskNodeExecutionContext) => {
    const settings = validateAudioMixInputs(node.inputs, node.inputAssets.length);
    const references = [...node.inputAssets];
    for (const sourceNodeId of settings.sourceNodeIds) {
      const dependency = context.dependencyResults.get(sourceNodeId);
      if (!dependency || typeof dependency !== 'object') throw new Error('AudioDeck dependency did not return a registered asset result.');
      const result = dependency as Record<string, unknown>;
      const candidates = Array.isArray(result.assetReferences) ? result.assetReferences
        : Array.isArray(result.assets) ? result.assets
        : result.asset && typeof result.asset === 'object' ? [result.asset] : [];
      const first = candidates[0] as Record<string, unknown> | undefined;
      if (!first || typeof first.assetId !== 'string' || !Number.isSafeInteger(first.version)) throw new Error('AudioDeck dependency did not return an exact assetId/version reference.');
      references.push({ assetId: first.assetId, version: first.version } as { assetId: string; version: number });
    }
    if (references.length < 2 || references.length > 8) throw new Error('AudioDeck mixdown requires 2–8 exact audio source references.');
    const uniqueReferences = references.filter((reference, index) => references.findIndex(item => item.assetId === reference.assetId && item.version === reference.version) === index);
    if (uniqueReferences.length !== references.length) throw new Error('AudioDeck mixdown source references must be unique.');
    const resolved = [];
    let totalBytes = 0;
    for (const reference of uniqueReferences) {
      const asset = await resolveCreativeAssetFile(reference.assetId, reference.version);
      if (!['audio','music'].includes(asset.record.mediaFamily) || !MIX_AUDIO_MIME_TYPES.has(asset.record.mimeType.toLowerCase())) throw new Error('AudioDeck mixdown accepts only supported registered audio formats.');
      if (asset.record.sizeBytes > 50 * 1024 * 1024) throw new Error('Each AudioDeck source asset is limited to 50 MB.');
      totalBytes += asset.record.sizeBytes;
      resolved.push({ path: asset.filePath, assetId: asset.record.assetId, version: asset.record.version });
    }
    if (totalBytes > 200 * 1024 * 1024) throw new Error('AudioDeck mixdown source assets are limited to 200 MB total.');
    if (context.signal?.aborted) throw new Error('AudioDeck mixdown was cancelled.');
    await fs.mkdir(OUTPUT_ROOT, { recursive: true });
    const directory = path.join(OUTPUT_ROOT, randomUUID());
    await fs.mkdir(directory);
    const outputPath = path.join(directory, 'mixdown.wav');
    let registered = false;
    try {
      const filters = resolved.map((_, index) => `[${index}:a]volume=${settings.gainsDb[index] ?? 0}dB[a${index}]`);
      filters.push(resolved.map((_, index) => `[a${index}]`).join('') + `amix=inputs=${resolved.length}:duration=longest:dropout_transition=2:normalize=0,alimiter=limit=0.95[out]`);
      const args = ['-hide_banner','-nostdin','-v','error','-n'];
      for (const item of resolved) args.push('-i', item.path);
      args.push('-map_metadata', '-1', '-map_chapters', '-1', '-filter_complex', filters.join(';'), '-map', '[out]', '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2', '-f', 'wav', outputPath);
      const ffmpeg = process.env.FFMPEG_BIN?.trim() || 'ffmpeg';
      context.onProgress('Mixing ' + resolved.length + ' exact-version source tracks with bounded FFmpeg settings.');
      await execFileAsync(ffmpeg, args, { timeout: 180_000, maxBuffer: 4 * 1024 * 1024, windowsHide: true, signal: context.signal });
      if (context.signal?.aborted) throw new Error('AudioDeck mixdown was cancelled after rendering.');
      const stat = await fs.stat(outputPath);
      if (stat.size < 44 || stat.size > 200 * 1024 * 1024) throw new Error('AudioDeck mixdown WAV size is invalid or exceeds 200 MB.');
      const handle = await fs.open(outputPath, 'r');
      const header = Buffer.alloc(44);
      try { await handle.read(header, 0, 44, 0); } finally { await handle.close(); }
      if (header.toString('ascii', 0, 4) !== 'RIFF' || header.toString('ascii', 8, 12) !== 'WAVE' || header.toString('ascii', 12, 16) !== 'fmt ' || header.readUInt16LE(20) !== 1 || header.readUInt16LE(22) !== 2 || header.readUInt32LE(24) !== 48000 || header.readUInt16LE(34) !== 16) throw new Error('AudioDeck mixdown must be 48 kHz, 16-bit stereo PCM WAV.');
      const asset = await registerCreativeAssetFile(outputPath, directory, {
        name: settings.name, mediaFamily: 'audio',
        source: { studio: 'AudioDeck', operation: 'mixdown' },
        origin: 'generated',
        parent: { assetId: resolved[0]!.assetId, version: resolved[0]!.version },
        technical: { format: 'wav', sampleRate: 48000, channels: 2, trackCount: resolved.length, gainsDb: settings.gainsDb.join(',') },
      });
      registered = true;
      context.onProgress('Validated and registered the AudioDeck WAV mixdown.');
      const assetReference = { assetId: asset.assetId, version: asset.version, name: asset.name, sha256: asset.sha256 };
      const sourceAssetReferences = resolved.map(item => ({ assetId: item.assetId, version: item.version }));
      return {
        asset: assetReference,
        assetReferences: [{ assetId: asset.assetId, version: asset.version }],
        sourceAssetReferences,
        format: 'wav', trackCount: resolved.length, sampleRate: 48000, channels: 2,
      };
    } catch (error) {
      if (!registered) await fs.rm(directory, { recursive: true, force: true }).catch(() => undefined);
      throw error;
    }
  }, node => {
    validateAudioMixInputs(node.inputs, node.inputAssets.length);
    if (node.outputFormats.length !== 1 || node.outputFormats[0] !== 'wav') throw new Error('AudioDeck mixdown currently exports WAV only.');
  }));


  unregister.push(registerJinkyTaskExecutor('render-studio', 'generate', async (node, context: JinkyTaskNodeExecutionContext) => {
    const settings = validateForgeImageInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('Render Studio task was cancelled.');
    context.onProgress('Submitting one bounded image to the configured local SD WebUI Forge engine.');
    const timeoutSignal = AbortSignal.timeout(180_000);
    const requestSignal = context.signal ? AbortSignal.any([context.signal, timeoutSignal]) : timeoutSignal;
    const response = await fetch('http://127.0.0.1:7860/sdapi/v1/txt2img', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      signal: requestSignal,
      body: JSON.stringify({
        prompt: settings.prompt, negative_prompt: settings.negativePrompt,
        width: settings.width, height: settings.height, steps: settings.steps, cfg_scale: settings.cfg,
        ...(settings.seed === undefined ? {} : { seed: settings.seed }),
        batch_size: 1, n_iter: 1, send_images: true, save_images: false,
        do_not_save_samples: true, do_not_save_grid: true, override_settings_restore_afterwards: true,
      }),
    });
    if (!response.ok) throw new Error('SD WebUI Forge returned HTTP ' + response.status + '.');
    const declaredLength = Number(response.headers.get('content-length'));
    if (Number.isFinite(declaredLength) && declaredLength > 24 * 1024 * 1024) throw new Error('Render Studio response exceeded the 24 MB response limit.');
    const raw = await response.text();
    if (raw.length > 24 * 1024 * 1024) throw new Error('Render Studio response exceeded the 24 MB response limit.');
    const payload = JSON.parse(raw) as { images?: unknown[] };
    const encoded = payload.images?.[0];
    if (typeof encoded !== 'string') throw new Error('Render Studio did not return an image.');
    const cleanBase64 = encoded.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, '');
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(cleanBase64) || cleanBase64.length > 22 * 1024 * 1024) throw new Error('Render Studio returned an invalid or oversized image payload.');
    const bytes = Buffer.from(cleanBase64, 'base64');
    if (bytes.length < 24 || bytes.length > 16 * 1024 * 1024 || !bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) || bytes.subarray(12, 16).toString('ascii') !== 'IHDR') throw new Error('Render Studio output is not a valid bounded PNG.');
    const actualWidth = bytes.readUInt32BE(16);
    const actualHeight = bytes.readUInt32BE(20);
    if (actualWidth !== settings.width || actualHeight !== settings.height) throw new Error('Render Studio PNG dimensions did not match the approved settings.');
    if (context.signal?.aborted) throw new Error('Render Studio task was cancelled before asset registration.');
    const asset = await writeAndRegister({
      fileName: 'render-studio.png', content: bytes, name: settings.name,
      mediaFamily: 'image', studio: 'Render Studio', operation: 'generate',
      technical: { format: 'png', width: settings.width, height: settings.height, steps: settings.steps, cfg: settings.cfg, seed: settings.seed ?? null },
    });
    context.onProgress('Validated and registered the generated PNG asset.');
    return { asset: { assetId: asset.assetId, version: asset.version, name: asset.name, sha256: asset.sha256 }, format: 'png', width: settings.width, height: settings.height };
  }, node => {
    if (node.inputAssets.length) throw new Error('Render Studio text-to-image adapter does not consume reference assets yet.');
    validateForgeImageInputs(node.inputs);
    if (node.outputFormats.some(format => format !== 'png')) throw new Error('Render Studio task adapter currently exports PNG only.');
  }));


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
    const settings = validateHardwareSnapshotInputs(node.inputs);
    const profile = await getJinkyHardwareProfileWithTelemetry(settings.display);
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
