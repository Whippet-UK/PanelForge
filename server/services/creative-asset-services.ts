import type { Express, Request } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  CreativeAssetAvailability,
  CreativeAssetBatchVerifySummary,
  CreativeAssetLineageGraph,
  CreativeAssetLineageNode,
  CreativeAssetMediaFamily,
  CreativeAssetOrigin,
  CreativeAssetPublicRecord,
  CreativeAssetRecord,
  CreativeAssetReference,
  CreativeAssetSource,
  CreativeStudioCapabilities,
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
  '.mov': 'video/quicktime',
  '.svg': 'image/svg+xml',
  '.jxl': 'image/jxl',
};

export const STUDIO_CAPABILITY_MATRIX: CreativeStudioCapabilities[] = [
  {
    studioId: 'image-studio',
    label: 'Image Studio',
    accepts: [
      { mediaFamily: 'image', formats: ['png', 'jpg', 'webp'], import: true, reference: true, preview: true, edit: true, export: true },
    ],
  },
  {
    studioId: 'render-studio',
    label: 'Jinkymark Render Studio',
    accepts: [
      { mediaFamily: 'image', formats: ['png', 'jpg', 'webp'], import: true, reference: true, preview: true, edit: true, export: true },
    ],
  },
  {
    studioId: 'gif-story',
    label: 'GIF Maker & Story Studio',
    accepts: [
      { mediaFamily: 'image', formats: ['png', 'jpg', 'webp', 'svg'], import: true, reference: true, preview: true, edit: true, export: true },
      { mediaFamily: 'animation', formats: ['gif', 'webp', 'apng'], import: true, reference: true, preview: true, edit: true, export: true },
      { mediaFamily: 'video', formats: ['mp4', 'webm', 'mov'], import: true, reference: true, preview: true, edit: false, export: true },
    ],
  },
  {
    studioId: 'video-studio',
    label: 'Video Studio (ComfyUI Wan)',
    accepts: [
      { mediaFamily: 'image', formats: ['png', 'jpg', 'webp'], import: true, reference: true, preview: true, edit: false, export: false },
      { mediaFamily: 'video', formats: ['mp4', 'webp'], import: false, reference: true, preview: true, edit: false, export: true },
    ],
  },
  {
    studioId: 'music-studio',
    label: 'Music Studio',
    accepts: [
      { mediaFamily: 'music', formats: ['wav', 'mp3', 'flac', 'ogg'], import: true, reference: true, preview: true, edit: true, export: true },
      { mediaFamily: 'audio', formats: ['wav', 'mp3', 'flac'], import: true, reference: true, preview: true, edit: true, export: true },
    ],
  },
  {
    studioId: 'voice-generator',
    label: 'Voice Generator',
    accepts: [
      { mediaFamily: 'audio', formats: ['wav', 'mp3', 'flac'], import: true, reference: true, preview: true, edit: true, export: true },
    ],
  },
  {
    studioId: 'unified-audio-deck',
    label: 'Unified AudioDeck',
    accepts: [
      { mediaFamily: 'audio', formats: ['wav', 'mp3', 'flac'], import: true, reference: true, preview: true, edit: true, export: true },
      { mediaFamily: 'music', formats: ['wav', 'mp3', 'flac'], import: true, reference: true, preview: true, edit: true, export: true },
      { mediaFamily: 'document', formats: ['zip'], import: false, reference: true, preview: false, edit: false, export: true },
    ],
  },
  {
    studioId: 'stream-inject',
    label: 'StreamInject',
    accepts: [
      { mediaFamily: 'image', formats: ['png', 'jpg', 'webp'], import: true, reference: true, preview: true, edit: true, export: false },
      { mediaFamily: 'animation', formats: ['gif', 'webp'], import: true, reference: true, preview: true, edit: true, export: false },
      { mediaFamily: 'video', formats: ['mp4', 'webm', 'mov'], import: true, reference: true, preview: true, edit: true, export: true },
      { mediaFamily: 'audio', formats: ['wav', 'mp3', 'flac', 'ogg'], import: true, reference: true, preview: true, edit: true, export: false },
      { mediaFamily: 'music', formats: ['wav', 'mp3', 'flac', 'ogg'], import: true, reference: true, preview: true, edit: true, export: false },
    ],
  },
  {
    studioId: 'designer',
    label: 'Panel Designer',
    accepts: [
      { mediaFamily: 'image', formats: ['png', 'jpg', 'webp', 'svg'], import: true, reference: true, preview: true, edit: true, export: true },
      { mediaFamily: 'animation', formats: ['gif', 'webp'], import: true, reference: true, preview: true, edit: false, export: false },
    ],
  },
  {
    studioId: 'jinky',
    label: 'Jinky Creative Studio',
    accepts: [
      { mediaFamily: 'text', formats: ['txt', 'md'], import: true, reference: true, preview: true, edit: true, export: true },
      { mediaFamily: 'image', formats: ['png', 'jpg', 'webp'], import: true, reference: true, preview: true, edit: true, export: true },
      { mediaFamily: 'audio', formats: ['wav', 'mp3', 'flac'], import: true, reference: true, preview: true, edit: false, export: true },
      { mediaFamily: 'video', formats: ['mp4', 'webm'], import: true, reference: true, preview: true, edit: false, export: true },
      { mediaFamily: 'document', formats: ['zip', 'pdf'], import: false, reference: true, preview: false, edit: false, export: true },
    ],
  },
];

function decodeRecoveryDataUrl(dataUrl: unknown): { buffer: Buffer; mimeType: string; extension: string } {
  if (typeof dataUrl !== 'string') throw new Error('Replacement file must be supplied as a data URL.');
  const match = /^data:([a-zA-Z0-9.+/-]+);base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
  if (!match) throw new Error('Invalid base64 data URL for recovery file.');
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > 25 * 1024 * 1024) {
    throw new Error('Recovery file must be non-empty and no larger than 25 MB.');
  }
  const mimeType = match[1].toLowerCase();
  const extFromMime = Object.entries(MIME_TYPES).find(([, m]) => m === mimeType)?.[0] || '.bin';
  return { buffer, mimeType, extension: extFromMime };
}

function toLineageNode(record: CreativeAssetRecord, depth: number): CreativeAssetLineageNode {
  return {
    assetId: record.assetId,
    version: record.version,
    name: record.name,
    mediaFamily: record.mediaFamily,
    studio: record.source.studio,
    origin: record.origin,
    availability: record.availability,
    depth,
    ...(record.parent ? { parent: { ...record.parent } } : {}),
  };
}

export async function verifyAllCreativeAssets(): Promise<CreativeAssetBatchVerifySummary> {
  const checkedAt = new Date().toISOString();
  return updateRegistry(async (document) => {
    let available = 0;
    let missing = 0;
    let integrityError = 0;
    const results: CreativeAssetBatchVerifySummary['results'] = [];
    for (const asset of document.assets) {
      let status: CreativeAssetAvailability = 'available';
      let errorMsg: string | undefined;
      try {
        const realFile = await fs.promises.realpath(asset.storagePath);
        const stat = await fs.promises.stat(realFile);
        if (realFile !== asset.storagePath || !stat.isFile() || stat.size !== asset.sizeBytes || stat.mtime.toISOString() !== asset.modifiedAt) {
          status = 'integrity-error';
          errorMsg = 'File metadata or size changed since registration.';
        } else {
          const actualHash = await hashFile(realFile);
          if (actualHash !== asset.sha256) {
            status = 'integrity-error';
            errorMsg = 'SHA-256 digest does not match recorded hash.';
          }
        }
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
          status = 'missing';
          errorMsg = 'File is missing from local storage.';
        } else {
          status = 'integrity-error';
          errorMsg = err instanceof Error ? err.message : 'Unable to verify file.';
        }
      }
      asset.availability = status;
      if (status === 'available') available += 1;
      else if (status === 'missing') missing += 1;
      else integrityError += 1;
      results.push({
        assetId: asset.assetId,
        version: asset.version,
        name: asset.name,
        availability: status,
        ...(errorMsg ? { error: errorMsg } : {}),
      });
    }
    return {
      checkedAt,
      total: document.assets.length,
      available,
      missing,
      integrityError,
      results,
    };
  });
}

export async function buildCreativeAssetLineage(assetId: string, version: number): Promise<CreativeAssetLineageGraph | null> {
  const document = await readRegistry();
  const byKey = new Map<string, CreativeAssetRecord>();
  const childrenByKey = new Map<string, CreativeAssetRecord[]>();
  for (const asset of document.assets) {
    byKey.set(`${asset.assetId}@${asset.version}`, asset);
    if (asset.parent) {
      const pKey = `${asset.parent.assetId}@${asset.parent.version}`;
      const list = childrenByKey.get(pKey) ?? [];
      list.push(asset);
      childrenByKey.set(pKey, list);
    }
  }
  const rootRecord = byKey.get(`${assetId}@${version}`);
  if (!rootRecord) return null;

  const ancestors: CreativeAssetLineageNode[] = [];
  const seenUp = new Set<string>([`${rootRecord.assetId}@${rootRecord.version}`]);
  let cursor = rootRecord;
  let depthUp = -1;
  while (cursor.parent && depthUp >= -20) {
    const pKey = `${cursor.parent.assetId}@${cursor.parent.version}`;
    if (seenUp.has(pKey)) break;
    seenUp.add(pKey);
    const parentRecord = byKey.get(pKey);
    if (!parentRecord) break;
    ancestors.unshift(toLineageNode(parentRecord, depthUp));
    cursor = parentRecord;
    depthUp -= 1;
  }

  const descendants: CreativeAssetLineageNode[] = [];
  const seenDown = new Set<string>([`${rootRecord.assetId}@${rootRecord.version}`]);
  const queue: Array<{ rec: CreativeAssetRecord; depth: number }> = [{ rec: rootRecord, depth: 0 }];
  while (queue.length > 0 && descendants.length < 100) {
    const current = queue.shift()!;
    if (current.depth >= 10) continue;
    const kids = childrenByKey.get(`${current.rec.assetId}@${current.rec.version}`) ?? [];
    for (const kid of kids) {
      const kKey = `${kid.assetId}@${kid.version}`;
      if (seenDown.has(kKey)) continue;
      seenDown.add(kKey);
      descendants.push(toLineageNode(kid, current.depth + 1));
      queue.push({ rec: kid, depth: current.depth + 1 });
    }
  }

  return {
    root: toLineageNode(rootRecord, 0),
    ancestors,
    descendants,
    totalNodes: 1 + ancestors.length + descendants.length,
  };
}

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

export async function getCreativeAssetRegistryStats(): Promise<{
  totalAssets: number;
  totalBytes: number;
  byMediaFamily: Record<string, number>;
  byStudio: Record<string, number>;
}> {
  const document = await readRegistry();
  const byMediaFamily: Record<string, number> = {};
  const byStudio: Record<string, number> = {};
  let totalBytes = 0;
  for (const asset of document.assets) {
    totalBytes += Number.isFinite(asset.sizeBytes) ? asset.sizeBytes : 0;
    byMediaFamily[asset.mediaFamily] = (byMediaFamily[asset.mediaFamily] ?? 0) + 1;
    const studio = asset.source.studio || 'unknown';
    byStudio[studio] = (byStudio[studio] ?? 0) + 1;
  }
  return { totalAssets: document.assets.length, totalBytes, byMediaFamily, byStudio };
}

export interface CreativeAssetAnnotation {
  favorite: boolean;
  tags: string[];
  notes: string;
  updatedAt: string;
}

interface AnnotationStoreDocument {
  schemaVersion: 1;
  annotations: Record<string, CreativeAssetAnnotation>;
}

function annotationsPath(): string {
  return path.join(registryRoot(), 'asset-annotations.v1.json');
}

function annotationKey(assetId: string, version: number): string {
  return `${assetId}@v${version}`;
}

async function readAnnotations(): Promise<AnnotationStoreDocument> {
  await fs.promises.mkdir(registryRoot(), { recursive: true });
  try {
    const raw = await fs.promises.readFile(annotationsPath(), 'utf8');
    const parsed = JSON.parse(raw) as AnnotationStoreDocument;
    if (parsed.schemaVersion !== 1 || typeof parsed.annotations !== 'object' || parsed.annotations === null) {
      return { schemaVersion: 1, annotations: {} };
    }
    return parsed;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { schemaVersion: 1, annotations: {} };
    throw error;
  }
}

async function writeAnnotations(doc: AnnotationStoreDocument): Promise<void> {
  const root = registryRoot();
  await fs.promises.mkdir(root, { recursive: true });
  const target = annotationsPath();
  const temporary = path.join(root, `.annotations-${crypto.randomUUID()}.tmp`);
  await fs.promises.writeFile(temporary, JSON.stringify(doc, null, 2) + '\n', { encoding: 'utf8', flag: 'wx' });
  try {
    await fs.promises.rename(temporary, target);
  } catch (error) {
    await fs.promises.rm(temporary, { force: true }).catch(() => undefined);
    throw error;
  }
}

let annotationQueue: Promise<void> = Promise.resolve();

async function updateAnnotations<T>(fn: (doc: AnnotationStoreDocument) => Promise<T>): Promise<T> {
  const op = annotationQueue.then(async () => {
    const doc = await readAnnotations();
    const res = await fn(doc);
    await writeAnnotations(doc);
    return res;
  });
  annotationQueue = op.then(() => undefined, () => undefined);
  return op;
}

async function findAssetDependencies(assetId: string, version: number): Promise<{
  derivedAssets: Array<{ assetId: string; version: number; name: string; studio: string; mediaFamily: string }>;
  audioDeckProjects: Array<{
    projectId: string;
    title: string;
    roles: Array<'project-asset' | 'timeline' | 'speaker-reference' | 'generated-take'>;
  }>;
  streamInjectProjects: Array<{ projectId: string; name: string; roles: Array<'layer' | 'primary-audio' | 'bgm-audio'> }>;
  jinkyProjects: Array<{ projectId: string; name: string; roles: Array<'project-asset'> }>;
  jinkyTaskJobs: Array<{ jobId: string; summary: string; status: string; nodeIds: string[] }>;
}> {
  const document = await readRegistry();
  const derivedAssets = document.assets
    .filter((item) => item.parent && item.parent.assetId === assetId && item.parent.version === version)
    .map((item) => ({
      assetId: item.assetId,
      version: item.version,
      name: item.name,
      studio: item.source.studio,
      mediaFamily: item.mediaFamily,
    }));

  const audioDeckProjects: Array<{
    projectId: string;
    title: string;
    roles: Array<'project-asset' | 'timeline' | 'speaker-reference' | 'generated-take'>;
  }> = [];
  const deckDir = path.resolve(
    process.env.UNIFIED_AUDIO_DECK_PROJECTS_DIR ||
      process.env.PANELFORGE_AUDIODECK_DIR ||
      path.join(__dirname, 'storage', 'unified-audio-deck', 'projects'),
  );
  try {
    const entries = await fs.promises.readdir(deckDir);
    for (const entry of entries) {
      if (!entry.endsWith('.json')) continue;
      try {
        const raw = await fs.promises.readFile(path.join(deckDir, entry), 'utf8');
        if (!raw.includes(assetId)) continue;
        const parsed = JSON.parse(raw) as {
          id?: string;
          title?: string;
          name?: string;
          assets?: Array<{ assetId?: string; version?: number }>;
          speakers?: Array<{ referenceAssets?: Array<{ assetId?: string; version?: number }> }>;
          generationJobs?: Array<{ outputAsset?: { assetId?: string; version?: number } }>;
          timeline?: { tracks?: Array<{ clips?: Array<{ asset?: { assetId?: string; version?: number } }> }> };
        };
        const roles = new Set<'project-asset' | 'timeline' | 'speaker-reference' | 'generated-take'>();
        if (Array.isArray(parsed.assets)) {
          for (const ref of parsed.assets) {
            if (ref?.assetId === assetId && ref.version === version) roles.add('project-asset');
          }
        }
        if (Array.isArray(parsed.timeline?.tracks)) {
          for (const track of parsed.timeline.tracks) {
            if (!Array.isArray(track?.clips)) continue;
            for (const clip of track.clips) {
              if (clip?.asset?.assetId === assetId && clip.asset.version === version) roles.add('timeline');
            }
          }
        }
        if (Array.isArray(parsed.speakers)) {
          for (const speaker of parsed.speakers) {
            if (!Array.isArray(speaker?.referenceAssets)) continue;
            for (const ref of speaker.referenceAssets) {
              if (ref?.assetId === assetId && ref.version === version) roles.add('speaker-reference');
            }
          }
        }
        if (Array.isArray(parsed.generationJobs)) {
          for (const job of parsed.generationJobs) {
            if (job?.outputAsset?.assetId === assetId && job.outputAsset.version === version) {
              roles.add('generated-take');
            }
          }
        }
        if (roles.size > 0) {
          audioDeckProjects.push({
            projectId: typeof parsed.id === 'string' ? parsed.id : entry.replace(/\.json$/i, ''),
            title: typeof parsed.title === 'string' ? parsed.title : typeof parsed.name === 'string' ? parsed.name : entry,
            roles: Array.from(roles),
          });
        }
      } catch (error) {
        throw new Error(`Dependency scan could not inspect AudioDeck project ${entry}: ${error instanceof Error ? error.message : 'unknown error'}`);
      }
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }

  const streamInjectProjects: Array<{ projectId: string; name: string; roles: Array<'layer' | 'primary-audio' | 'bgm-audio'> }> = [];
  const streamInjectDir = path.resolve(
    process.env.PANELFORGE_STREAM_INJECT_DIR || path.join(__dirname, 'storage', 'stream-inject'),
    'projects',
  );
  try {
    const entries = await fs.promises.readdir(streamInjectDir);
    for (const entry of entries) {
      if (!entry.endsWith('.json')) continue;
      try {
        const raw = await fs.promises.readFile(path.join(streamInjectDir, entry), 'utf8');
        if (!raw.includes(assetId)) continue;
        const parsed = JSON.parse(raw) as {
          id?: string;
          name?: string;
          layers?: Array<{ assetRef?: { assetId?: string; version?: number } }>;
          audio?: {
            primaryTrack?: { assetId?: string; version?: number };
            bgmTrack?: { assetId?: string; version?: number };
          };
        };
        const roles = new Set<'layer' | 'primary-audio' | 'bgm-audio'>();
        if (Array.isArray(parsed.layers)) {
          for (const layer of parsed.layers) {
            if (layer?.assetRef?.assetId === assetId && layer.assetRef.version === version) {
              roles.add('layer');
            }
          }
        }
        if (parsed.audio?.primaryTrack?.assetId === assetId && parsed.audio.primaryTrack.version === version) {
          roles.add('primary-audio');
        }
        if (parsed.audio?.bgmTrack?.assetId === assetId && parsed.audio.bgmTrack.version === version) {
          roles.add('bgm-audio');
        }
        if (roles.size > 0) {
          streamInjectProjects.push({
            projectId: typeof parsed.id === 'string' ? parsed.id : entry.replace(/\.json$/i, ''),
            name: typeof parsed.name === 'string' ? parsed.name : entry,
            roles: Array.from(roles),
          });
        }
      } catch (error) {
        throw new Error(`Dependency scan could not inspect StreamInject project ${entry}: ${error instanceof Error ? error.message : 'unknown error'}`);
      }
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }

  const jinkyProjects: Array<{ projectId: string; name: string; roles: Array<'project-asset'> }> = [];
  const jinkyProjectsDir = path.resolve(
    process.env.JINKY_PROJECTS_DIR || path.join(__dirname, 'storage', 'jinky-projects'),
  );
  try {
    const entries = await fs.promises.readdir(jinkyProjectsDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const projectDir = path.join(jinkyProjectsDir, entry.name);
      if (!isWithin(jinkyProjectsDir, projectDir) || projectDir === jinkyProjectsDir) continue;
      try {
        const raw = await fs.promises.readFile(path.join(projectDir, 'project.json'), 'utf8');
        if (!raw.includes(assetId)) continue;
        const parsed = JSON.parse(raw) as {
          id?: string;
          name?: string;
          assets?: Array<{ assetId?: string; version?: number }>;
        };
        const hasMatch =
          Array.isArray(parsed.assets) &&
          parsed.assets.some((ref) => ref?.assetId === assetId && ref.version === version);
        if (hasMatch) {
          jinkyProjects.push({
            projectId: typeof parsed.id === 'string' && parsed.id.trim() ? parsed.id.trim().slice(0, 120) : entry.name,
            name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim().slice(0, 120) : entry.name,
            roles: ['project-asset'],
          });
        }
      } catch (error) {
        throw new Error(`Dependency scan could not inspect Jinky project ${entry.name}: ${error instanceof Error ? error.message : 'unknown error'}`);
      }
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }

  const jinkyTaskJobs: Array<{ jobId: string; summary: string; status: string; nodeIds: string[] }> = [];
  const jinkyTaskJobsDir = path.resolve(
    process.env.JINKY_TASK_HISTORY_DIR || path.join(__dirname, '..', 'storage', 'jinky-task-jobs'),
  );
  try {
    const entries = await fs.promises.readdir(jinkyTaskJobsDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
      const jobFile = path.join(jinkyTaskJobsDir, entry.name);
      if (!isWithin(jinkyTaskJobsDir, jobFile)) continue;
      try {
        const raw = await fs.promises.readFile(jobFile, 'utf8');
        if (!raw.includes(assetId)) continue;
        const parsed = JSON.parse(raw) as {
          id?: string;
          summary?: string;
          status?: string;
          nodeOutputs?: Record<string, { assets?: Array<{ assetId?: string; version?: number }> }>;
        };
        if (!parsed.nodeOutputs || typeof parsed.nodeOutputs !== 'object' || Array.isArray(parsed.nodeOutputs)) {
          continue;
        }
        const matchedNodeIds: string[] = [];
        for (const [nodeId, output] of Object.entries(parsed.nodeOutputs)) {
          if (!output || typeof output !== 'object' || !Array.isArray(output.assets)) continue;
          if (output.assets.some((ref) => ref?.assetId === assetId && ref.version === version)) {
            matchedNodeIds.push(nodeId.slice(0, 80));
          }
        }
        if (matchedNodeIds.length > 0) {
          jinkyTaskJobs.push({
            jobId:
              typeof parsed.id === 'string' && parsed.id.trim()
                ? parsed.id.trim().slice(0, 120)
                : entry.name.replace(/\.json$/i, ''),
            summary: typeof parsed.summary === 'string' ? parsed.summary.trim().slice(0, 240) : '',
            status: typeof parsed.status === 'string' ? parsed.status.trim().slice(0, 32) : 'unknown',
            nodeIds: matchedNodeIds.sort().slice(0, 50),
          });
        }
      } catch (error) {
        throw new Error(`Dependency scan could not inspect Jinky task record ${entry.name}: ${error instanceof Error ? error.message : 'unknown error'}`);
      }
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }

  return { derivedAssets, audioDeckProjects, streamInjectProjects, jinkyProjects, jinkyTaskJobs };
}

export function registerCreativeAssetServices(app: Express, deps: CreativeAssetServicesDeps): void {
  app.get('/api/creative-assets/capabilities', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Creative asset access is available only on this PC.' });
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ schemaVersion: 1, studios: STUDIO_CAPABILITY_MATRIX });
  });

  app.post('/api/creative-assets/verify-all', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Creative asset verification is available only on this PC.' });
    try {
      res.setHeader('Cache-Control', 'no-store');
      return res.json(await verifyAllCreativeAssets());
    } catch (error) {
      return res.status(503).json({ error: error instanceof Error ? error.message : 'Batch verification failed.' });
    }
  });

  app.get('/api/creative-assets/stats', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Creative asset access is available only on this PC.' });
    try {
      res.setHeader('Cache-Control', 'no-store');
      return res.json(await getCreativeAssetRegistryStats());
    } catch (error) {
      return res.status(503).json({ error: error instanceof Error ? error.message : 'Asset stats unavailable.' });
    }
  });

  app.get('/api/creative-assets/annotations', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Creative asset access is available only on this PC.' });
    try {
      res.setHeader('Cache-Control', 'no-store');
      return res.json(await readAnnotations());
    } catch (error) {
      return res.status(503).json({ error: error instanceof Error ? error.message : 'Asset annotations unavailable.' });
    }
  });

  app.put('/api/creative-assets/:assetId/:version/annotation', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Creative asset access is available only on this PC.' });
    const version = Number(req.params.version);
    if (!Number.isSafeInteger(version) || version < 1) return res.status(400).json({ error: 'Invalid creative asset version.' });
    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawTags = Array.isArray(body.tags) ? body.tags : [];
    const tags = Array.from(
      new Set(
        rawTags
          .filter((item): item is string => typeof item === 'string')
          .map((item) => item.trim().toLowerCase().slice(0, 32))
          .filter(Boolean),
      ),
    ).slice(0, 12);
    const favorite = Boolean(body.favorite);
    const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) : '';
    try {
      const record = await getCreativeAssetRecord(req.params.assetId, version);
      if (!record) return res.status(404).json({ error: 'Creative asset version was not found.' });
      const key = annotationKey(req.params.assetId, version);
      const saved = await updateAnnotations(async (doc) => {
        const entry: CreativeAssetAnnotation = {
          favorite,
          tags,
          notes,
          updatedAt: new Date().toISOString(),
        };
        doc.annotations[key] = entry;
        return entry;
      });
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ key, annotation: saved });
    } catch (error) {
      return res.status(503).json({ error: error instanceof Error ? error.message : 'Failed to save asset annotation.' });
    }
  });

  app.get('/api/creative-assets/:assetId/:version/lineage', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Creative asset access is available only on this PC.' });
    const version = Number(req.params.version);
    if (!Number.isSafeInteger(version) || version < 1) return res.status(400).json({ error: 'Invalid creative asset version.' });
    try {
      const lineage = await buildCreativeAssetLineage(req.params.assetId, version);
      if (!lineage) return res.status(404).json({ error: 'Creative asset version was not found.' });
      res.setHeader('Cache-Control', 'no-store');
      return res.json(lineage);
    } catch (error) {
      return res.status(503).json({ error: error instanceof Error ? error.message : 'Failed to build lineage graph.' });
    }
  });

  app.post('/api/creative-assets/:assetId/:version/recover', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Creative asset recovery is available only on this PC.' });
    const version = Number(req.params.version);
    if (!Number.isSafeInteger(version) || version < 1) return res.status(400).json({ error: 'Invalid creative asset version.' });
    try {
      const decoded = decodeRecoveryDataUrl(req.body?.dataUrl);
      const originalFileName = typeof req.body?.originalFileName === 'string'
        ? path.basename(req.body.originalFileName).slice(0, 120)
        : undefined;
      const requestedMode = req.body?.mode === 'new-version' ? 'new-version' : 'auto';
      const uploadedSha256 = crypto.createHash('sha256').update(decoded.buffer).digest('hex');

      const result = await updateRegistry(async (document) => {
        const existing = document.assets.find((item) => item.assetId === req.params.assetId && item.version === version);
        if (!existing) return null;

        const root = registryRoot();
        const recoveryDir = path.join(root, 'recovered');
        await fs.promises.mkdir(recoveryDir, { recursive: true });
        const realRecoveryDir = await fs.promises.realpath(recoveryDir);
        const safeExt = path.extname(originalFileName || '') || existing.extension || decoded.extension;
        const targetPath = path.join(realRecoveryDir, `${crypto.randomUUID()}${safeExt}`);
        await fs.promises.writeFile(targetPath, decoded.buffer, { flag: 'wx' });
        const stat = await fs.promises.stat(targetPath);

        if (requestedMode !== 'new-version' && uploadedSha256 === existing.sha256) {
          existing.storagePath = targetPath;
          existing.modifiedAt = stat.mtime.toISOString();
          existing.sizeBytes = stat.size;
          existing.availability = 'available';
          return {
            mode: 'restored-exact' as const,
            asset: toPublicRecord(existing),
            message: 'SHA-256 matched the recorded digest. Exact immutable asset version restored.',
          };
        }

        const versionsForAsset = document.assets.filter((item) => item.assetId === existing.assetId);
        const nextVersion = versionsForAsset.reduce((max, item) => Math.max(max, item.version), existing.version) + 1;
        const now = new Date().toISOString();
        const derived: CreativeAssetRecord = {
          assetId: existing.assetId,
          version: nextVersion,
          schemaVersion: 1,
          name: existing.name,
          originalFileName: originalFileName || existing.originalFileName,
          mediaFamily: existing.mediaFamily,
          mimeType: MIME_TYPES[safeExt.toLowerCase()] || decoded.mimeType || existing.mimeType,
          extension: safeExt.toLowerCase(),
          sizeBytes: stat.size,
          sha256: uploadedSha256,
          createdAt: now,
          registeredAt: now,
          modifiedAt: stat.mtime.toISOString(),
          source: { ...existing.source, operation: 'recovery-new-version' },
          origin: 'user-file',
          parent: { assetId: existing.assetId, version: existing.version },
          availability: 'available',
          ...(existing.licensing ? { licensing: { ...existing.licensing } } : {}),
          storagePath: targetPath,
        };
        document.assets.push(derived);
        return {
          mode: 'new-version' as const,
          asset: toPublicRecord(derived),
          message: `Replacement bytes differ from v${existing.version}. Preserved v${existing.version} untouched and registered v${nextVersion}.`,
        };
      });

      if (!result) return res.status(404).json({ error: 'Creative asset version was not found.' });
      res.setHeader('Cache-Control', 'no-store');
      return res.json(result);
    } catch (error) {
      return res.status(400).json({ error: error instanceof Error ? error.message : 'Asset recovery failed.' });
    }
  });

  app.get('/api/creative-assets/:assetId/:version/dependencies', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Creative asset access is available only on this PC.' });
    const version = Number(req.params.version);
    if (!Number.isSafeInteger(version) || version < 1) return res.status(400).json({ error: 'Invalid creative asset version.' });
    try {
      const record = await getCreativeAssetRecord(req.params.assetId, version);
      if (!record) return res.status(404).json({ error: 'Creative asset version was not found.' });
      const depsResult = await findAssetDependencies(req.params.assetId, version);
      res.setHeader('Cache-Control', 'no-store');
      return res.json({
        assetId: record.assetId,
        version: record.version,
        parent: record.parent ?? null,
        ...depsResult,
        totalReferences:
          depsResult.derivedAssets.length +
          depsResult.audioDeckProjects.length +
          depsResult.streamInjectProjects.length +
          depsResult.jinkyProjects.length +
          depsResult.jinkyTaskJobs.length,
      });
    } catch (error) {
      return res.status(503).json({ error: error instanceof Error ? error.message : 'Failed to inspect asset dependencies.' });
    }
  });

  app.post('/api/creative-assets/delete-batch', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Asset Library changes are available only on this PC.' });
    const rawItems = req.body?.items;
    if (!Array.isArray(rawItems) || rawItems.length < 1 || rawItems.length > 1000) {
      return res.status(400).json({ error: 'Select between 1 and 1000 exact asset versions.' });
    }
    const requested = new Map<string, { assetId: string; version: number }>();
    for (const item of rawItems) {
      const assetId = typeof item?.assetId === 'string' ? item.assetId.trim() : '';
      const version = Number(item?.version);
      if (!assetId || assetId.length > 120 || !Number.isSafeInteger(version) || version < 1) {
        return res.status(400).json({ error: 'Each item must contain a valid asset ID and exact version.' });
      }
      requested.set(`${assetId}@${version}`, { assetId, version });
    }
    if (requested.size !== rawItems.length) return res.status(400).json({ error: 'Duplicate asset versions are not allowed in a bulk request.' });
    try {
      const document = await readRegistry();
      const missing = Array.from(requested.values()).filter(ref => !document.assets.some(asset => asset.assetId === ref.assetId && asset.version === ref.version));
      if (missing.length) return res.status(404).json({ error: 'One or more selected asset versions no longer exist. Refresh the library and try again.', missing });
      const blocked: Array<{ assetId: string; version: number; name: string; totalReferences: number; dependencies: unknown }> = [];
      for (const ref of requested.values()) {
        const record = document.assets.find(asset => asset.assetId === ref.assetId && asset.version === ref.version)!;
        const found = await findAssetDependencies(ref.assetId, ref.version);
        const remainingDerived = found.derivedAssets.filter(child => !requested.has(`${child.assetId}@${child.version}`));
        const totalReferences = remainingDerived.length + found.audioDeckProjects.length + found.streamInjectProjects.length + found.jinkyProjects.length + found.jinkyTaskJobs.length;
        if (totalReferences > 0) blocked.push({ ...ref, name: record.name, totalReferences, dependencies: { ...found, derivedAssets: remainingDerived } });
      }
      if (blocked.length) {
        return res.status(409).json({
          error: 'Nothing was removed. One or more selected assets are still referenced by projects, jobs, or derived assets.',
          blocked,
        });
      }
      const keys = new Set(requested.keys());
      const removed = await updateRegistry(async current => {
        const before = current.assets.length;
        current.assets = current.assets.filter(asset => !keys.has(`${asset.assetId}@${asset.version}`));
        return before - current.assets.length;
      });
      let annotationsCleared = true;
      try {
        const annotationDoc = await readAnnotations();
        for (const key of keys) delete annotationDoc.annotations[key];
        await writeAnnotations(annotationDoc);
      } catch {
        annotationsCleared = false;
      }
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ removed, sourceFilesPreserved: true, annotationsCleared });
    } catch (error) {
      return res.status(503).json({ error: error instanceof Error ? error.message : 'Asset Library removal failed.' });
    }
  });

  app.post('/api/creative-assets/register-gif-export', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Creative asset registration is available only on this PC.' });
    const outputUrl = typeof req.body?.outputUrl === 'string' ? req.body.outputUrl.trim() : '';
    const match = /^\/storage\/exports\/([^/?#]+)(?:[?#].*)?$/.exec(outputUrl);
    if (!match) return res.status(400).json({ error: 'Only a completed GIF Maker export URL can be registered.' });
    let filename = '';
    try {
      filename = decodeURIComponent(match[1]);
    } catch {
      return res.status(400).json({ error: 'Invalid GIF Maker export filename.' });
    }
    if (!filename || filename !== path.basename(filename) || filename.includes('\\') || filename.includes('/') || filename.includes('..')) {
      return res.status(400).json({ error: 'Invalid GIF Maker export filename.' });
    }
    const extension = path.extname(filename).toLowerCase();
    const mediaFamily: CreativeAssetMediaFamily | null =
      ['.gif', '.webp', '.apng'].includes(extension) ? 'animation' :
      ['.mp4', '.webm', '.mov'].includes(extension) ? 'video' :
      ['.avif', '.jxl'].includes(extension) ? 'image' : null;
    if (!mediaFamily) return res.status(400).json({ error: 'This GIF Maker export format is not supported by the shared Asset Library.' });
    try {
      const storageRoot = path.resolve(process.env.STORAGE_DIR || path.join(__dirname, '..', '..', 'gif-story-maker', 'storage'));
      const exportsRoot = path.join(storageRoot, 'exports');
      const filePath = path.join(exportsRoot, filename);
      const stat = await fs.promises.stat(filePath);
      if (!stat.isFile() || stat.size <= 0 || stat.size > 1024 * 1024 * 1024) {
        return res.status(400).json({ error: 'GIF Maker export must be a non-empty file no larger than 1 GB.' });
      }
      const asset = await registerCreativeAssetFile(filePath, exportsRoot, {
        name: path.parse(filename).name,
        mediaFamily,
        source: { studio: 'gif-story', operation: 'export' },
        origin: 'generated',
        originalFileName: filename,
        licensing: {
          status: 'unverified',
          warning: 'Generated by GIF Maker. Review source media, model, and third-party asset rights before redistribution or commercial use.',
        },
      });
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ asset });
    } catch (error) {
      return res.status(503).json({ error: error instanceof Error ? error.message : 'GIF Maker export registration failed.' });
    }
  });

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
