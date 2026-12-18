# v1.6.176 — Code and configuration archive

Exact complete repository snapshots at the v1.6.176 delivery branch. Archive files are self-referential records and are not embedded in themselves.


## `server/services/creative-asset-services.ts`

`````text
import type { Express, Request } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  CreativeAssetMediaFamily,
  CreativeAssetOrigin,
  CreativeAssetPublicRecord,
  CreativeAssetRecord,
  CreativeAssetReference,
  CreativeAssetSource,
} from '../../src/types/creativeAssets.ts';

export interface CreativeAssetServicesDeps {
  isLocalRequest: (req: Request) => boolean;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));

interface RegistryDocument {
  schemaVersion: 1;
  assets: CreativeAssetRecord[];
}

const MIME_TYPES: Record<string, string> = {
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.opus': 'audio/opus',
  '.aif': 'audio/aiff',
  '.aiff': 'audio/aiff',
  '.mid': 'audio/midi',
  '.midi': 'audio/midi',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.png': 'image/png',
  '.glb': 'model/gltf-binary',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.pdf': 'application/pdf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
  '.zip': 'application/zip',
};

function registryRoot(): string {
  return path.resolve(process.env.PANELFORGE_CREATIVE_ASSETS_DIR || path.join(__dirname, 'storage', 'creative-assets'));
}

function registryPath(): string {
  return path.join(registryRoot(), 'registry.v1.json');
}

function isWithin(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative === '' || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative));
}

async function hashFile(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', chunk => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

async function readRegistry(): Promise<RegistryDocument> {
  await fs.promises.mkdir(registryRoot(), { recursive: true });
  try {
    const raw = await fs.promises.readFile(registryPath(), 'utf8');
    const parsed = JSON.parse(raw) as RegistryDocument;
    if (parsed.schemaVersion !== 1 || !Array.isArray(parsed.assets)) {
      throw new Error('Creative asset registry has an unsupported or invalid schema. The existing registry was preserved.');
    }
    return parsed;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { schemaVersion: 1, assets: [] };
    throw error;
  }
}

async function writeRegistry(document: RegistryDocument): Promise<void> {
  const root = registryRoot();
  await fs.promises.mkdir(root, { recursive: true });
  const target = registryPath();
  const temporary = path.join(root, `.registry-${crypto.randomUUID()}.tmp`);
  await fs.promises.writeFile(temporary, JSON.stringify(document, null, 2) + '\n', { encoding: 'utf8', flag: 'wx' });
  try {
    await fs.promises.rename(temporary, target);
  } catch (error) {
    await fs.promises.rm(temporary, { force: true }).catch(() => undefined);
    throw error;
  }
}

let registryQueue: Promise<void> = Promise.resolve();

async function updateRegistry<T>(update: (document: RegistryDocument) => Promise<T>): Promise<T> {
  const operation = registryQueue.then(async () => {
    const document = await readRegistry();
    const result = await update(document);
    await writeRegistry(document);
    return result;
  });
  registryQueue = operation.then(() => undefined, () => undefined);
  return operation;
}

function toPublicRecord(record: CreativeAssetRecord): CreativeAssetPublicRecord {
  const { storagePath: _storagePath, ...publicRecord } = record;
  return publicRecord;
}

/**
 * Register a completed file that belongs to a studio-managed directory.
 * The caller supplies the owning root; realpath checks prevent symlink escape.
 * Existing bytes are never copied, moved, rewritten or overwritten.
 */
export async function registerCreativeAssetFile(
  filePath: string,
  allowedRoot: string,
  details: {
    name?: string;
    mediaFamily: CreativeAssetMediaFamily;
    source: CreativeAssetSource;
    origin: CreativeAssetOrigin;
    parent?: CreativeAssetReference;
    technical?: CreativeAssetRecord['technical'];
    licensing?: CreativeAssetRecord['licensing'];
    originalFileName?: string;
  },
): Promise<CreativeAssetPublicRecord> {
  const realRoot = await fs.promises.realpath(path.resolve(allowedRoot));
  const realFile = await fs.promises.realpath(path.resolve(filePath));
  if (!isWithin(realRoot, realFile) || realFile === realRoot) {
    throw new Error('Asset registration rejected: the file is outside its approved studio storage directory.');
  }
  const stat = await fs.promises.stat(realFile);
  if (!stat.isFile() || stat.size <= 0) throw new Error('Asset registration requires a non-empty regular file.');
  const extension = path.extname(realFile).toLowerCase();
  const sha256 = await hashFile(realFile);
  const now = new Date().toISOString();

  return updateRegistry(async document => {
    const existing = document.assets.find(asset => asset.storagePath === realFile);
    if (existing) {
      if (existing.sha256 !== sha256 || existing.sizeBytes !== stat.size) {
        throw new Error('Asset path has changed since registration. Immutable asset versions cannot be silently replaced.');
      }
      return toPublicRecord(existing);
    }
    const record: CreativeAssetRecord = {
      assetId: crypto.randomUUID(),
      version: 1,
      schemaVersion: 1,
      name: (details.name || path.basename(realFile)).trim().slice(0, 180) || path.basename(realFile),
      originalFileName: details.originalFileName ? path.basename(details.originalFileName) : path.basename(realFile),
      mediaFamily: details.mediaFamily,
      mimeType: MIME_TYPES[extension] || 'application/octet-stream',
      extension,
      sizeBytes: stat.size,
      sha256,
      createdAt: (stat.birthtimeMs > 0 ? stat.birthtime : stat.mtime).toISOString(),
      registeredAt: now,
      modifiedAt: stat.mtime.toISOString(),
      source: { ...details.source },
      origin: details.origin,
      ...(details.parent ? { parent: { ...details.parent } } : {}),
      ...(details.technical ? { technical: { ...details.technical } } : {}),
      ...(details.licensing ? { licensing: { ...details.licensing } } : {}),
      availability: 'available',
      storagePath: realFile,
    };
    document.assets.push(record);
    return toPublicRecord(record);
  });
}

export async function getCreativeAssetByStoragePath(filePath: string): Promise<CreativeAssetPublicRecord | null> {
  const resolved = path.resolve(filePath);
  const document = await readRegistry();
  const record = document.assets.find(asset => asset.storagePath === resolved);
  return record ? toPublicRecord(record) : null;
}

export async function getCreativeAssetRecord(assetId: string, version: number): Promise<CreativeAssetPublicRecord | null> {
  if (!assetId || !Number.isSafeInteger(version) || version < 1) return null;
  const document = await readRegistry();
  const record = document.assets.find(asset => asset.assetId === assetId && asset.version === version);
  return record ? toPublicRecord(record) : null;
}

/** Resolve an exact asset version for trusted server-side processing after verifying its identity and bytes. Never expose filePath to a renderer. */
export async function resolveCreativeAssetFile(assetId: string, version: number): Promise<{ record: CreativeAssetPublicRecord; filePath: string }> {
  if (!assetId || !Number.isSafeInteger(version) || version < 1) throw new Error('Invalid creative asset reference.');
  const document = await readRegistry();
  const record = document.assets.find(asset => asset.assetId === assetId && asset.version === version);
  if (!record) throw new Error('Creative asset ' + assetId + ' v' + version + ' was not found.');
  const realFile = await fs.promises.realpath(record.storagePath);
  const stat = await fs.promises.stat(realFile);
  if (realFile !== record.storagePath || !stat.isFile() || stat.size !== record.sizeBytes || stat.mtime.toISOString() !== record.modifiedAt) throw new Error('Creative asset ' + assetId + ' v' + version + ' failed its file integrity checks.');
  const actualHash = await hashFile(realFile);
  if (actualHash !== record.sha256) throw new Error('Creative asset ' + assetId + ' v' + version + ' failed SHA-256 verification.');
  return { record: toPublicRecord(record), filePath: realFile };
}

export function registerCreativeAssetServices(app: Express, deps: CreativeAssetServicesDeps): void {
  app.get('/api/creative-assets', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Creative asset access is available only on this PC.' });
    try {
      const document = await readRegistry();
      const family = typeof req.query.mediaFamily === 'string' ? req.query.mediaFamily : '';
      const studio = typeof req.query.sourceStudio === 'string' ? req.query.sourceStudio : '';
      const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
      const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
      const assets = document.assets
        .filter(asset => (!family || asset.mediaFamily === family) && (!studio || asset.source.studio === studio) && (!projectId || asset.source.projectId === projectId))
        .filter(asset => !search || asset.name.toLowerCase().includes(search) || asset.originalFileName.toLowerCase().includes(search))
        .sort((a, b) => b.registeredAt.localeCompare(a.registeredAt))
        .slice(0, 500)
        .map(toPublicRecord);
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ schemaVersion: 1, assets });
    } catch (error) {
      return res.status(503).json({ error: error instanceof Error ? error.message : 'Creative asset registry is unavailable.' });
    }
  });

  app.get('/api/creative-assets/:assetId/:version/verify', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Creative asset verification is available only on this PC.' });
    const version = Number(req.params.version);
    if (!Number.isSafeInteger(version) || version < 1) return res.status(400).json({ error: 'Invalid creative asset version.' });
    try {
      const document = await readRegistry();
      const asset = document.assets.find(item => item.assetId === req.params.assetId && item.version === version);
      if (!asset) return res.status(404).json({ error: 'Creative asset version was not found.' });
      const realFile = await fs.promises.realpath(asset.storagePath);
      const stat = await fs.promises.stat(realFile);
      if (realFile !== asset.storagePath || !stat.isFile() || stat.size !== asset.sizeBytes || stat.mtime.toISOString() !== asset.modifiedAt) {
        return res.status(409).json({ valid: false, error: 'Creative asset is missing or its file metadata changed.' });
      }
      const actualHash = await hashFile(realFile);
      const valid = actualHash === asset.sha256;
      return res.status(valid ? 200 : 409).json({ valid, assetId: asset.assetId, version: asset.version, expectedSha256: asset.sha256, actualSha256: actualHash });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return res.status(404).json({ valid: false, error: 'Creative asset file is missing from local storage.' });
      return res.status(503).json({ valid: false, error: error instanceof Error ? error.message : 'Creative asset verification failed.' });
    }
  });

  app.get('/api/creative-assets/:assetId/:version/content', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Creative asset access is available only on this PC.' });
    const version = Number(req.params.version);
    if (!Number.isSafeInteger(version) || version < 1) return res.status(400).json({ error: 'Invalid creative asset version.' });
    try {
      const document = await readRegistry();
      const asset = document.assets.find(item => item.assetId === req.params.assetId && item.version === version);
      if (!asset) return res.status(404).json({ error: 'Creative asset version was not found.' });
      const realFile = await fs.promises.realpath(asset.storagePath);
      const stat = await fs.promises.stat(realFile);
      if (realFile !== asset.storagePath || !stat.isFile() || stat.size !== asset.sizeBytes || stat.mtime.toISOString() !== asset.modifiedAt) {
        return res.status(409).json({ error: 'Creative asset is missing or its file size changed; the stored version is not safe to serve.' });
      }
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Type', asset.mimeType);
      res.setHeader('Content-Length', String(asset.sizeBytes));
      return res.sendFile(realFile);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return res.status(404).json({ error: 'Creative asset file is missing from local storage.' });
      return res.status(503).json({ error: error instanceof Error ? error.message : 'Creative asset could not be resolved.' });
    }
  });

  app.get('/api/creative-assets/:assetId/:version', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Creative asset access is available only on this PC.' });
    const version = Number(req.params.version);
    if (!Number.isSafeInteger(version) || version < 1) return res.status(400).json({ error: 'Invalid creative asset version.' });
    try {
      const document = await readRegistry();
      const asset = document.assets.find(item => item.assetId === req.params.assetId && item.version === version);
      if (!asset) return res.status(404).json({ error: 'Creative asset version was not found.' });
      return res.json(toPublicRecord(asset));
    } catch (error) {
      return res.status(503).json({ error: error instanceof Error ? error.message : 'Creative asset registry is unavailable.' });
    }
  });
}


/**
 * Persist a bounded generated PNG into registry-managed storage, then register
 * it as an immutable shared asset. The caller's studio output is never modified.
 */
export async function registerCreativeAssetBuffer(
  bytes: Buffer,
  details: {
    name?: string;
    mediaFamily: CreativeAssetMediaFamily;
    source: CreativeAssetSource;
    origin: CreativeAssetOrigin;
    parent?: CreativeAssetReference;
    technical?: CreativeAssetRecord['technical'];
    licensing?: CreativeAssetRecord['licensing'];
    originalFileName?: string;
  },
): Promise<CreativeAssetPublicRecord> {
  const MAX_GENERATED_PNG_BYTES = 18 * 1024 * 1024;
  const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (!Buffer.isBuffer(bytes) || bytes.length < pngSignature.length || bytes.length > MAX_GENERATED_PNG_BYTES) {
    throw new Error('Generated PNG must be non-empty and no larger than 18 MB.');
  }
  if (!bytes.subarray(0, pngSignature.length).equals(pngSignature)) {
    throw new Error('Generated image bytes do not contain a valid PNG signature.');
  }
  if (details.mediaFamily !== 'image' || details.origin !== 'generated') {
    throw new Error('Generated buffer registration currently accepts generated image assets only.');
  }
  const root = registryRoot();
  const generatedRoot = path.join(root, 'generated');
  await fs.promises.mkdir(generatedRoot, { recursive: true });
  const realRoot = await fs.promises.realpath(root);
  const realGeneratedRoot = await fs.promises.realpath(generatedRoot);
  if (!isWithin(realRoot, realGeneratedRoot) || realGeneratedRoot === realRoot) {
    throw new Error('Generated asset storage resolved outside the Creative Asset Registry.');
  }
  const filePath = path.join(realGeneratedRoot, crypto.randomUUID() + '.png');
  await fs.promises.writeFile(filePath, bytes, { flag: 'wx' });
  try {
    return await registerCreativeAssetFile(filePath, realGeneratedRoot, {
      ...details,
      originalFileName: details.originalFileName || 'generated-image.png',
    });
  } catch (error) {
    await fs.promises.rm(filePath, { force: true }).catch(() => undefined);
    throw error;
  }
}

`````


## `tests/creative-asset-buffer.test.ts`

`````text
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { registerCreativeAssetBuffer, resolveCreativeAssetFile } from '../server/services/creative-asset-services.ts';

const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

test('registers generated PNG bytes as a versioned shared asset with SHA-256 integrity', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-creative-assets-'));
  const previous = process.env.PANELFORGE_CREATIVE_ASSETS_DIR;
  process.env.PANELFORGE_CREATIVE_ASSETS_DIR = root;
  try {
    const bytes = Buffer.concat([pngHeader, Buffer.from('test-png-payload')]);
    const asset = await registerCreativeAssetBuffer(bytes, {
      name: 'Jinky generated still',
      mediaFamily: 'image',
      source: { studio: 'image-studio', operation: 'generate' },
      origin: 'generated',
      originalFileName: 'comfy-output.png',
      technical: { width: 1024, height: 1024 },
    });
    assert.equal(asset.version, 1);
    assert.equal(asset.mimeType, 'image/png');
    assert.equal(asset.source.studio, 'image-studio');
    assert.equal(asset.origin, 'generated');
    assert.equal(asset.sha256.length, 64);
    const resolved = await resolveCreativeAssetFile(asset.assetId, asset.version);
    assert.deepEqual(await fs.readFile(resolved.filePath), bytes);
    assert.equal(resolved.record.sha256, asset.sha256);
  } finally {
    if (previous === undefined) delete process.env.PANELFORGE_CREATIVE_ASSETS_DIR;
    else process.env.PANELFORGE_CREATIVE_ASSETS_DIR = previous;
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('rejects non-PNG, empty and unsupported generated asset buffers', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-creative-assets-invalid-'));
  const previous = process.env.PANELFORGE_CREATIVE_ASSETS_DIR;
  process.env.PANELFORGE_CREATIVE_ASSETS_DIR = root;
  const details = { mediaFamily: 'image' as const, source: { studio: 'image-studio' }, origin: 'generated' as const };
  try {
    await assert.rejects(registerCreativeAssetBuffer(Buffer.from('not a png'), details), /PNG signature/);
    await assert.rejects(registerCreativeAssetBuffer(Buffer.alloc(0), details), /non-empty/);
    await assert.rejects(registerCreativeAssetBuffer(Buffer.concat([pngHeader, Buffer.from('x')]), { ...details, origin: 'imported' as any }), /generated image assets only/);
  } finally {
    if (previous === undefined) delete process.env.PANELFORGE_CREATIVE_ASSETS_DIR;
    else process.env.PANELFORGE_CREATIVE_ASSETS_DIR = previous;
    await fs.rm(root, { recursive: true, force: true });
  }
});

`````


## `server/services/jinky-image-studio-task-adapter.ts`

`````text
import { registerCreativeAssetBuffer } from './creative-asset-services.ts';
import {
  registerJinkyTaskExecutor,
  type JinkyTaskNodeExecutor,
} from './jinky-task-execution.ts';

export interface ImageStudioTaskInputs {
  prompt: string;
  negativePrompt?: string;
  width: number;
  height: number;
  steps: number;
  cfg: number;
  seed?: number;
  sampler?: string;
  scheduler?: string;
}

const INPUT_KEYS = new Set(['prompt', 'negativePrompt', 'width', 'height', 'steps', 'cfg', 'seed', 'sampler', 'scheduler']);
const MAX_RESPONSE_CHARS = 24 * 1024 * 1024;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}

/** Validate the deliberately narrow first generation contract; no uploads, model changes or VRAM purge. */
export function validateImageStudioTaskInputs(value: unknown): ImageStudioTaskInputs {
  if (!isPlainRecord(value) || Object.keys(value).some(key => !INPUT_KEYS.has(key))) {
    throw new Error('Image Studio task inputs contain unsupported fields.');
  }
  const prompt = value.prompt;
  const negativePrompt = value.negativePrompt;
  const width = value.width === undefined ? 1024 : value.width;
  const height = value.height === undefined ? 1024 : value.height;
  const steps = value.steps === undefined ? 25 : value.steps;
  const cfg = value.cfg === undefined ? 6.5 : value.cfg;
  const seed = value.seed;
  const sampler = value.sampler;
  const scheduler = value.scheduler;
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 6000) throw new Error('Image Studio generation requires a prompt of 1–6000 characters.');
  if (negativePrompt !== undefined && (typeof negativePrompt !== 'string' || negativePrompt.length > 4000)) throw new Error('Image Studio negative prompt must be at most 4000 characters.');
  if (!Number.isInteger(width) || (width as number) < 256 || (width as number) > 1536 || (width as number) % 8 !== 0) throw new Error('Image Studio width must be a multiple of 8 between 256 and 1536.');
  if (!Number.isInteger(height) || (height as number) < 256 || (height as number) > 1536 || (height as number) % 8 !== 0) throw new Error('Image Studio height must be a multiple of 8 between 256 and 1536.');
  if (typeof steps !== 'number' || !Number.isInteger(steps) || steps < 1 || steps > 50) throw new Error('Image Studio steps must be an integer between 1 and 50.');
  if (typeof cfg !== 'number' || !Number.isFinite(cfg) || cfg < 1 || cfg > 25) throw new Error('Image Studio CFG must be between 1 and 25.');
  if (seed !== undefined && (typeof seed !== 'number' || !Number.isSafeInteger(seed) || seed < 0 || seed > 2_000_000_000)) throw new Error('Image Studio seed must be an integer between 0 and 2000000000.');
  if (sampler !== undefined && (typeof sampler !== 'string' || !/^[a-z0-9_-]{1,64}$/i.test(sampler))) throw new Error('Image Studio sampler name is invalid.');
  if (scheduler !== undefined && (typeof scheduler !== 'string' || !/^[a-z0-9_-]{1,64}$/i.test(scheduler))) throw new Error('Image Studio scheduler name is invalid.');
  return {
    prompt: prompt.trim(),
    ...(typeof negativePrompt === 'string' && negativePrompt.trim() ? { negativePrompt: negativePrompt.trim() } : {}),
    width: width as number,
    height: height as number,
    steps,
    cfg,
    ...(typeof seed === 'number' ? { seed } : {}),
    ...(typeof sampler === 'string' ? { sampler } : {}),
    ...(typeof scheduler === 'string' ? { scheduler } : {}),
  };
}

function validateLoopbackBaseUrl(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) {
    throw new Error('Image Studio task adapter must use a local loopback HTTP origin.');
  }
  return url.origin;
}

export function createJinkyImageStudioGenerateExecutor(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
  registerAsset: typeof registerCreativeAssetBuffer = registerCreativeAssetBuffer,
): JinkyTaskNodeExecutor {
  const origin = validateLoopbackBaseUrl(baseUrl);
  return async (node, context) => {
    const inputs = validateImageStudioTaskInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('Image Studio generation was cancelled before dispatch.');
    context.onProgress('Submitting the approved prompt to the existing Image Studio generation route.');
    const cancelGeneration = () => {
      void fetchImpl(`${origin}/api/image-studio/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(3500),
      }).catch(() => undefined);
    };
    context.signal?.addEventListener('abort', cancelGeneration, { once: true });
    try {
      const response = await fetchImpl(`${origin}/api/image-studio/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...inputs, imageNumber: 1, prePurgeVram: false }),
        ...(context.signal ? { signal: context.signal } : {}),
      });
      const raw = await response.text();
      if (raw.length > MAX_RESPONSE_CHARS) throw new Error('Image Studio returned an output payload larger than the task response limit.');
      let payload: any;
      try { payload = JSON.parse(raw); } catch { throw new Error('Image Studio returned an invalid response.'); }
      if (!response.ok || payload?.ok !== true) {
        throw new Error(typeof payload?.error === 'string' ? payload.error.slice(0, 400) : `Image Studio returned HTTP ${response.status}.`);
      }
      if (!Array.isArray(payload.images) || payload.images.length !== 1 ||
          typeof payload.images[0]?.dataUrl !== 'string' || typeof payload.images[0]?.filename !== 'string') {
        throw new Error('Image Studio did not return exactly one valid generated image.');
      }
      const dataUrl = payload.images[0].dataUrl as string;
      const dataUrlMatch = /^data:image[/]png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
      if (!dataUrlMatch) throw new Error('Image Studio output was not a valid PNG data URL.');
      const imageBytes = Buffer.from(dataUrlMatch[1], 'base64');
      if (imageBytes.toString('base64') !== dataUrlMatch[1]) throw new Error('Image Studio output contained invalid base64 image bytes.');
      const asset = await registerAsset(imageBytes, {
        name: payload.images[0].filename,
        originalFileName: payload.images[0].filename,
        mediaFamily: 'image',
        source: { studio: 'image-studio', operation: 'generate' },
        origin: 'generated',
        technical: { width: inputs.width, height: inputs.height },
        licensing: { status: 'unverified', warning: 'The local model and generated output licence have not been independently verified.' },
      });
      context.onProgress('Image Studio completed generation and registered the PNG as a versioned shared asset.');
      return {
        images: payload.images,
        assets: [asset],
        assetReferences: [{ assetId: asset.assetId, version: asset.version }],
        meta: payload.meta ?? null,
        vram: payload.vram ?? null,
      };
    } finally {
      context.signal?.removeEventListener('abort', cancelGeneration);
    }
  };
}

export function registerJinkyImageStudioTaskExecutor(
  portValue: unknown = process.env.PORT,
  fetchImpl: typeof fetch = fetch,
): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  const executor = createJinkyImageStudioGenerateExecutor(`http://127.0.0.1:${port}`, fetchImpl);
  return registerJinkyTaskExecutor('image-studio', 'generate', executor);
}

`````


## `tests/jinky-image-studio-task-adapter.test.ts`

`````text
import test from 'node:test';
import assert from 'node:assert/strict';
import { createJinkyImageStudioGenerateExecutor, validateImageStudioTaskInputs } from '../server/services/jinky-image-studio-task-adapter.ts';
import type { JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';

const node = (inputs: Record<string, unknown>) => ({
  id: 'generate', capabilityId: 'image-studio', operation: 'generate', purpose: 'Generate an approved still.',
  dependsOn: [], inputAssets: [], outputFormats: ['png'], inputs,
}) as JinkyTaskPlanNode;

test('validates bounded generation inputs and applies safe defaults', () => {
  assert.deepEqual(validateImageStudioTaskInputs({ prompt: '  A lighthouse  ' }), {
    prompt: 'A lighthouse', width: 1024, height: 1024, steps: 25, cfg: 6.5,
  });
  assert.throws(() => validateImageStudioTaskInputs({ prompt: 'x', imageNumber: 4 }), /unsupported fields/);
  assert.throws(() => validateImageStudioTaskInputs({ prompt: 'x', width: 1025 }), /multiple of 8/);
  assert.throws(() => validateImageStudioTaskInputs({ prompt: 'x'.repeat(6001) }), /prompt/);
  assert.throws(() => validateImageStudioTaskInputs({ prompt: 'x', steps: 80 }), /steps/);
});

test('only loopback HTTP origins are accepted', () => {
  assert.throws(() => createJinkyImageStudioGenerateExecutor('https://127.0.0.1:3000'), /loopback/);
  assert.throws(() => createJinkyImageStudioGenerateExecutor('http://example.com'), /loopback/);
});

test('adapter reuses existing generation route without VRAM purge and returns exact image output', async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fakeFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    calls.push({ url, init });
    return new Response(JSON.stringify({
      ok: true,
      images: [{ dataUrl: 'data:image/png;base64,iVBORw0KGgo=', filename: 'generated.png' }],
      meta: { seed: 123 }, vram: { vramUsedMb: 4000 },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  const progress: string[] = [];
  let registeredBytes: Buffer | null = null;
  const fakeRegisterAsset = async (bytes: Buffer, _details: any) => {
    registeredBytes = bytes;
    return { assetId: 'asset-id', version: 1, name: 'generated.png', sha256: 'a'.repeat(64) } as any;
  };
  const executor = createJinkyImageStudioGenerateExecutor('http://127.0.0.1:3000', fakeFetch, fakeRegisterAsset);
  const result = await executor(node({ prompt: 'A lighthouse' }), {
    dependencyResults: new Map(), onProgress: message => progress.push(message),
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'http://127.0.0.1:3000/api/image-studio/generate');
  const body = JSON.parse(String(calls[0].init?.body));
  assert.equal(body.prePurgeVram, false);
  assert.equal(body.imageNumber, 1);
  assert.equal((result as any).images[0].filename, 'generated.png');
  assert.deepEqual(registeredBytes, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  assert.deepEqual((result as any).assetReferences, [{ assetId: 'asset-id', version: 1 }]);
  assert.equal(progress.length, 2);
});

test('adapter invokes the existing cancel route when the task is cancelled', async () => {
  const calls: string[] = [];
  const controller = new AbortController();
  const fakeFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    calls.push(url);
    if (url.endsWith('/generate')) {
      return await new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
      });
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  const executor = createJinkyImageStudioGenerateExecutor('http://127.0.0.1:3000', fakeFetch);
  const running = executor(node({ prompt: 'A lighthouse' }), { signal: controller.signal, dependencyResults: new Map(), onProgress: () => undefined });
  controller.abort();
  await assert.rejects(running);
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.ok(calls.some(url => url.endsWith('/api/image-studio/cancel')));
});

`````


## `src/components/jinky/JinkyCreativeRoutePlanner.tsx`

`````text
import React, { useState } from 'react';
import { planCreativeRequest } from '../../../server/services/jinky-creative-capabilities.ts';

type PreparedTask = {
  approvalId: string;
  preview: {
    plan: { summary: string; nodes: Array<{ id: string; purpose: string; inputs: Record<string, unknown> }> };
    approvalsRequired: Array<{ nodeId: string; permission: string }>;
    warnings: string[];
    declaredPeakDemand: { estimatedVramMb: number | null; estimatedRamMb: number | null; exclusiveGpu: boolean };
  };
};

type GeneratedImage = { dataUrl: string; filename: string };
type RegisteredAsset = { assetId: string; version: number; name: string; sha256: string };

export const JinkyCreativeRoutePlanner: React.FC<{ initialBrief: string }> = ({ initialBrief }) => {
  const [brief, setBrief] = useState(initialBrief);
  const [routes, setRoutes] = useState<ReturnType<typeof planCreativeRequest> | null>(null);
  const [prepared, setPrepared] = useState<PreparedTask | null>(null);
  const [taskBusy, setTaskBusy] = useState(false);
  const [taskMessage, setTaskMessage] = useState('');
  const [taskError, setTaskError] = useState('');
  const [images, setImages] = useState<GeneratedImage[]>([]);
  const [assets, setAssets] = useState<RegisteredAsset[]>([]);

  const prepareImageTask = async () => {
    setTaskBusy(true);
    setTaskError('');
    setTaskMessage('');
    setImages([]);
    setAssets([]);
    try {
      const response = await fetch('/api/jinky/tasks/prepare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan: {
            schemaVersion: 1,
            summary: 'Generate one image in the existing Image Studio pipeline.',
            nodes: [{
              id: 'image-generation',
              capabilityId: 'image-studio',
              operation: 'generate',
              purpose: 'Generate one PNG from the reviewed prompt.',
              dependsOn: [],
              inputAssets: [],
              outputFormats: ['png'],
              inputs: { prompt: brief.trim(), width: 1024, height: 1024, steps: 25, cfg: 6.5 },
            }],
          },
        }),
      });
      const payload = await response.json();
      if (!response.ok || !payload?.approvalId || !payload?.preview) throw new Error(payload?.error || payload?.errors?.join(' ') || 'Unable to prepare the Image Studio task.');
      setPrepared(payload);
      setTaskMessage('Review the exact prompt and settings below. No image generation has started.');
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : 'Unable to prepare the Image Studio task.');
    } finally {
      setTaskBusy(false);
    }
  };

  const decideTask = async (approved: boolean) => {
    if (!prepared) return;
    setTaskBusy(true);
    setTaskError('');
    setTaskMessage(approved ? 'Approval accepted. Checking ComfyUI and starting the approved task…' : 'Declining the task…');
    try {
      const response = await fetch('/api/jinky/tasks/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: prepared.approvalId, approved }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error || 'The task could not be completed.');
      if (!approved) {
        setTaskMessage('Declined. The one-use approval ticket has been consumed; no nodes were started.');
        setPrepared(null);
        return;
      }
      const output = payload?.result?.outputs?.['image-generation'];
      if (!Array.isArray(output?.images)) throw new Error('The task completed without a usable image output.');
      setImages(output.images);
      setAssets(Array.isArray(output.assets) ? output.assets : []);
      setTaskMessage('Image Studio generation completed. The PNG is registered as a versioned shared asset.');
      setPrepared(null);
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : 'The task could not be completed.');
      setPrepared(null);
    } finally {
      setTaskBusy(false);
    }
  };

  const hasImageStudio = Boolean(routes?.some(route => route.id === 'image-studio'));

  return <details className="mt-3 rounded border border-slate-700 p-2">
    <summary className="cursor-pointer text-xs text-slate-200">Creative route planner</summary>
    <p className="mt-2 text-[10px] text-slate-400">Suggest compatible studio capabilities for a mixed-media brief. Suggestions do not start engines or modify files. Availability describes implementation state, not live engine health.</p>
    <label className="mt-2 block text-[10px] text-slate-400">Creative brief
      <textarea value={brief} onChange={e => { setBrief(e.target.value); setRoutes(null); setPrepared(null); setImages([]); setAssets([]); setTaskMessage(''); setTaskError(''); }} maxLength={6000} className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-slate-200" />
    </label>
    <button type="button" disabled={!brief.trim() || taskBusy} onClick={() => { setRoutes(planCreativeRequest(brief)); setPrepared(null); setImages([]); setTaskMessage(''); setTaskError(''); }} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">Suggest routes</button>
    {routes && (routes.length ? <ul className="mt-2 space-y-1 text-[10px] text-slate-300">{routes.map(route => <li key={route.id} className="rounded border border-slate-700 p-2"><strong>{route.purpose}</strong> · {route.availability} · {route.resource}<p>{route.notes}</p></li>)}</ul> : <p className="mt-2 text-[10px] text-slate-400">No matching capability found. Refine the brief.</p>)}
    {routes && hasImageStudio && <section className="mt-3 rounded border border-sky-800/60 bg-sky-950/20 p-2">
      <h4 className="text-xs font-semibold text-slate-100">Approval-gated Image Studio generation</h4>
      <p className="mt-1 text-[10px] text-slate-300">Prepare a one-image task using the existing ComfyUI generation route. Defaults: 1024×1024, 25 steps, CFG 6.5. The adapter does not upload references, change models or purge VRAM. Generation starts only after you review and approve the exact plan.</p>
      {!prepared && <button type="button" disabled={taskBusy || !brief.trim()} onClick={prepareImageTask} className="mt-2 rounded border border-sky-700 px-2 py-1 text-[10px] text-sky-100 disabled:opacity-40">{taskBusy ? 'Preparing…' : 'Prepare generation for approval'}</button>}
      {prepared && <div className="mt-2 rounded border border-slate-700 p-2">
        <p className="text-[10px] font-semibold text-slate-100">{prepared.preview.plan.summary}</p>
        <p className="mt-1 whitespace-pre-wrap break-words text-[10px] text-slate-300">{String(prepared.preview.plan.nodes[0]?.inputs.prompt || '')}</p>
        <p className="mt-1 text-[10px] text-slate-400">1024×1024 · 1 image · 25 steps · CFG 6.5 · VRAM purge off</p>
        <p className="mt-1 text-[10px] text-amber-200">Requires explicit approval ({prepared.preview.approvalsRequired.map(item => item.permission).join(', ') || 'review'}). Estimated VRAM metadata: {prepared.preview.declaredPeakDemand.estimatedVramMb === null ? 'unknown' : prepared.preview.declaredPeakDemand.estimatedVramMb + ' MB'}; this is a declared estimate, not live telemetry.</p>
        {prepared.preview.warnings.map((warning, index) => <p key={index} className="mt-1 text-[10px] text-slate-400">{warning}</p>)}
        <div className="mt-2 flex gap-2">
          <button type="button" disabled={taskBusy} onClick={() => decideTask(true)} className="rounded border border-emerald-700 px-2 py-1 text-[10px] text-emerald-100 disabled:opacity-40">Approve and generate</button>
          <button type="button" disabled={taskBusy} onClick={() => decideTask(false)} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">Decline</button>
        </div>
      </div>}
      {taskMessage && <p className="mt-2 text-[10px] text-slate-300">{taskMessage}</p>}
      {taskError && <p role="alert" className="mt-2 text-[10px] text-rose-300">{taskError}</p>}
      {assets.map(asset => <p key={asset.assetId + ':' + asset.version} className="mt-2 break-all text-[10px] text-emerald-200">Saved in Creative Asset Registry: {asset.name} · v{asset.version} · {asset.assetId} · SHA-256 {asset.sha256}</p>)}
      {images.map((image, index) => <figure key={image.filename + index} className="mt-3">
        <img src={image.dataUrl} alt="Generated Image Studio output" className="max-h-96 max-w-full rounded border border-slate-700 object-contain" />
        <figcaption className="mt-1 text-[10px] text-slate-400">{image.filename} · <a href={image.dataUrl} download={image.filename} className="text-sky-300 underline">Save PNG</a></figcaption>
      </figure>)}
    </section>}
  </details>;
};

`````


## `package.json`

`````text
{
  "name": "react-example",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "tsx server.ts",
    "start": "node server.ts",
    "build": "vite build",
    "preview": "vite preview",
    "clean": "rm -rf dist server.js",
    "lint": "tsc --noEmit",
    "test:audiodeck": "tsx --test tests/unified-audio-deck-api.test.ts",
    "test:jinky-projects": "tsx --test tests/jinky-project-services.test.ts",
    "test:jinky-website-reference": "tsx --test tests/jinky-website-reference.test.ts",
    "test:jinky-github-research": "tsx --test tests/jinky-github-research.test.ts",
    "test:jinky-website-builder": "tsx --test tests/jinky-website-builder.test.ts",
    "test:jinky-tool-runner": "tsx --test tests/jinky-tool-runner.test.ts",
    "test:jinky-project-tool-services": "tsx --test tests/jinky-project-tool-services.test.ts",
    "test:jinky-patch-approval": "tsx --test tests/jinky-patch-approval.test.ts",
    "test:jinky-game-starter": "tsx --test tests/jinky-game-starter.test.ts",
    "test:jinky-workspace-tools": "tsx --test tests/jinky-workspace-tools.test.ts",
    "test:jinky-creative-capabilities": "tsx --test tests/jinky-creative-capabilities.test.ts tests/jinky-capability-registry.test.ts tests/jinky-hardware-profile.test.ts",
    "test:jinky-website-assets": "tsx --test tests/jinky-website-assets.test.ts",
    "test:jinky-tool-planner": "tsx --test tests/jinky-tool-planner.test.ts tests/jinky-task-orchestrator.test.ts",
    "test:jinky-studio-adapters": "tsx --test tests/jinky-studio-adapters.test.ts",
    "test:jinky-task-execution": "tsx --test tests/jinky-task-execution.test.ts",
    "test:jinky-task-approval": "tsx --test tests/jinky-task-approval.test.ts",
    "test:jinky-image-studio-task-adapter": "tsx --test tests/jinky-image-studio-task-adapter.test.ts",
    "test:jinky-task-services": "tsx --test tests/jinky-task-services.test.ts",
    "test:creative-asset-buffer": "tsx --test tests/creative-asset-buffer.test.ts"
  },
  "dependencies": {
    "@google/genai": "^3.8.0",
    "@tailwindcss/vite": "^4.3.3",
    "@vitejs/plugin-react": "^6.1.1",
    "dotenv": "^17.2.3",
    "express": "^4.21.2",
    "lucide-react": "^0.546.0",
    "motion": "^12.23.24",
    "playwright-core": "^1.66.0",
    "react": "^19.0.1",
    "react-dom": "^19.0.1",
    "vite": "^8.3.0"
  },
  "devDependencies": {
    "@types/node": "^22.14.0",
    "@types/react": "^19.3.0",
    "@types/react-dom": "^19.3.0",
    "autoprefixer": "^10.4.21",
    "esbuild": "^0.28.0",
    "tailwindcss": "^4.3.3",
    "tsx": "^4.21.0",
    "typescript": "^7.0.2",
    "@types/express": "^4.17.21"
  },
  "license": "MIT"
}

`````


## `.github/workflows/panelforge-validation.yml`

`````text
name: PanelForge validation

on:
  workflow_dispatch:
  push:
    branches: [main]
  pull_request:
    branches: [main]

permissions:
  contents: read

jobs:
  validate:
    concurrency:
      group: panelforge-validation-${{ github.ref }}-${{ matrix.os }}
      cancel-in-progress: true
    name: TypeScript, AudioDeck API and production build (${{ matrix.os }})
    strategy:
      fail-fast: false
      matrix:
        os: [ubuntu-latest, windows-latest]
    runs-on: ${{ matrix.os }}
    timeout-minutes: 25
    steps:
      - name: Check out source
        uses: actions/checkout@v4
      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - name: Install locked dependencies
        run: npm ci
      - name: Install FFmpeg (Ubuntu)
        if: runner.os == 'Linux'
        run: sudo apt-get update && sudo apt-get install -y ffmpeg
      - name: Install FFmpeg (Windows)
        if: runner.os == 'Windows'
        shell: pwsh
        run: |
          choco install ffmpeg --no-progress -y
          $ffmpeg = Get-ChildItem "$env:ProgramData\chocolatey\lib\ffmpeg" -Filter ffmpeg.exe -Recurse | Select-Object -First 1
          if (-not $ffmpeg) { throw "FFmpeg executable was not found after installation." }
          $ffmpeg.DirectoryName | Out-File -FilePath $env:GITHUB_PATH -Append -Encoding utf8
      - name: TypeScript validation
        run: npm run lint
      - name: AudioDeck API and bundle tests
        run: npm run test:audiodeck
      - name: Jinky project, history and checkpoint tests
        run: npm run test:jinky-projects
      - name: Jinky website reference routing tests
        run: npm run test:jinky-website-reference
      - name: Jinky GitHub repository research tests
        run: npm run test:jinky-github-research
      - name: Jinky website builder tests
        run: npm run test:jinky-website-builder
      - name: Jinky website asset planning tests
        run: npm run test:jinky-website-assets
      - name: Test creative capability routing
        run: npm run test:jinky-creative-capabilities
      - name: Test workspace paths
        run: npm run test:jinky-workspace-tools
      - name: Test platformer starter
        run: npm run test:jinky-game-starter
      - name: Test project tool allowlist
        run: npm run test:jinky-tool-runner
      - name: Test project tool API integration
        run: npm run test:jinky-project-tool-services
      - name: Test patch approval tickets
        run: npm run test:jinky-patch-approval
      - name: Test structured project tool planning
        run: npm run test:jinky-tool-planner
      - name: Test approval-gated task execution
        run: npm run test:jinky-task-execution
      - name: Test server-side task approval tickets
        run: npm run test:jinky-task-approval
      - name: Test read-only studio adapters
        run: npm run test:jinky-studio-adapters
      - name: Test approval-gated Image Studio task adapter
        run: npm run test:jinky-image-studio-task-adapter
      - name: Test local Jinky task approval API
        run: npm run test:jinky-task-services
      - name: Test generated Creative Asset registration
        run: npm run test:creative-asset-buffer
      - name: Production build
        run: npm run build

`````
