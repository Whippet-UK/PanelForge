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
      } catch {
        // Skip unreadable project files without failing dependency scan.
      }
    }
  } catch {
    // AudioDeck directory may not exist yet on fresh installs.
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
      } catch {
        // Skip unreadable StreamInject project files without failing dependency scan.
      }
    }
  } catch {
    // StreamInject projects directory may not exist yet on fresh installs.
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
      } catch {
        // Skip unreadable Jinky project metadata without failing dependency scan.
      }
    }
  } catch {
    // Jinky projects directory may not exist yet on fresh installs.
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
      } catch {
        // Skip unreadable Jinky task job records without failing dependency scan.
      }
    }
  } catch {
    // Jinky task history directory may not exist yet on fresh installs.
  }

  return { derivedAssets, audioDeckProjects, streamInjectProjects, jinkyProjects, jinkyTaskJobs };
}

export function registerCreativeAssetServices(app: Express, deps: CreativeAssetServicesDeps): void {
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
