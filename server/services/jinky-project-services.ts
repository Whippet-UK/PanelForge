import express, { type Express, type Request } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getCreativeAssetRecord, registerCreativeAssetFile, resolveCreativeAssetFile } from './creative-asset-services.ts';
import type { CreativeAssetMediaFamily, CreativeAssetPublicRecord, CreativeAssetReference } from '../../src/types/creativeAssets.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_EVENT_BYTES = 64 * 1024;
const MAX_CHECKPOINT_BYTES = 128 * 1024;
const MAX_HISTORY_EVENTS = 5000;
const MAX_PROJECT_ASSET_BYTES = 50 * 1024 * 1024;
const MAX_PROJECT_ASSETS = 500;

export interface JinkyProjectRecord {
  schemaVersion: 1;
  id: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  status: 'active' | 'paused' | 'archived';
  originalBrief: string;
  summary: string;
  nextAction: string;
  dirty: boolean;
  lastCheckpointId: string | null;
  assets: CreativeAssetReference[];
}

export interface JinkyProjectEvent {
  id: string;
  sessionId: string;
  timestamp: string;
  type: string;
  data: Record<string, unknown>;
}

export interface JinkyProjectCheckpoint {
  schemaVersion: 1;
  id: string;
  projectId: string;
  sessionId: string | null;
  createdAt: string;
  summary: string;
  nextAction: string;
  completed: string[];
  pending: string[];
  state: Record<string, unknown>;
}

export interface JinkyProjectServicesDeps {
  isLocalRequest: (req: Request) => boolean;
}

function projectsRoot(): string {
  return path.resolve(process.env.JINKY_PROJECTS_DIR || path.join(__dirname, 'storage', 'jinky-projects'));
}

function isWithin(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative === '' || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative));
}

function validId(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

function boundedText(value: unknown, fallback: string, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : fallback;
}

async function ensureRoot(): Promise<string> {
  const root = projectsRoot();
  await fs.promises.mkdir(root, { recursive: true });
  const realRoot = await fs.promises.realpath(root);
  if (realRoot !== root) {
    // Resolve the configured root once so Windows casing and junctions are canonical.
    return realRoot;
  }
  return root;
}

async function ensureProjectDirectory(id: string): Promise<string> {
  const root = await ensureRoot();
  if (!validId(id)) throw new Error('Invalid project identifier.');
  const candidate = path.join(root, id);
  if (!isWithin(root, candidate) || candidate === root) throw new Error('Project path is outside managed storage.');
  await fs.promises.mkdir(candidate, { recursive: true });
  const realCandidate = await fs.promises.realpath(candidate);
  if (!isWithin(root, realCandidate) || realCandidate === root) throw new Error('Project directory resolved outside managed storage.');
  return realCandidate;
}

async function resolveExistingProjectDirectory(id: string): Promise<string> {
  const root = await ensureRoot();
  if (!validId(id)) throw new Error('Invalid project identifier.');
  const candidate = path.join(root, id);
  if (!isWithin(root, candidate) || candidate === root) throw new Error('Project path is outside managed storage.');
  const realCandidate = await fs.promises.realpath(candidate).catch(error => {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  });
  if (!realCandidate) throw new Error('Project was not found.');
  if (!isWithin(root, realCandidate) || realCandidate === root) throw new Error('Project directory resolved outside managed storage.');
  return realCandidate;
}

async function ensureManagedDirectory(projectDirectory: string, relativePath: string): Promise<string> {
  const realProject = await fs.promises.realpath(projectDirectory);
  const target = path.join(realProject, relativePath);
  if (!isWithin(realProject, target) || target === realProject) throw new Error('Managed directory path is invalid.');
  await fs.promises.mkdir(target, { recursive: true });
  const realTarget = await fs.promises.realpath(target);
  if (!isWithin(realProject, realTarget) || realTarget === realProject) throw new Error('Managed directory resolved outside its project.');
  return realTarget;
}

async function resolveManagedDirectory(projectDirectory: string, relativePath: string): Promise<string> {
  const realProject = await fs.promises.realpath(projectDirectory);
  const target = path.join(realProject, relativePath);
  if (!isWithin(realProject, target) || target === realProject) throw new Error('Managed directory path is invalid.');
  const realTarget = await fs.promises.realpath(target).catch(error => {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  });
  if (!realTarget) throw new Error('Managed directory was not found.');
  if (!isWithin(realProject, realTarget) || realTarget === realProject) throw new Error('Managed directory resolved outside its project.');
  return realTarget;
}

function projectFile(directory: string): string {
  return path.join(directory, 'project.json');
}

async function atomicWrite(filePath: string, content: string): Promise<void> {
  const directory = path.dirname(filePath);
  await fs.promises.mkdir(directory, { recursive: true });
  const temporary = path.join(directory, '.' + path.basename(filePath) + '.' + crypto.randomUUID() + '.tmp');
  await fs.promises.writeFile(temporary, content, { encoding: 'utf8', flag: 'wx' });
  try {
    await fs.promises.rename(temporary, filePath);
  } catch (error) {
    await fs.promises.rm(temporary, { force: true }).catch(() => undefined);
    throw error;
  }
}

async function readProject(id: string): Promise<{ directory: string; project: JinkyProjectRecord }> {
  const directory = await resolveExistingProjectDirectory(id);
  const filePath = projectFile(directory);
  let parsed: JinkyProjectRecord;
  try {
    parsed = JSON.parse(await fs.promises.readFile(filePath, 'utf8')) as JinkyProjectRecord;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw new Error('Project was not found.');
    throw new Error('Project metadata is unreadable or invalid; existing files were preserved.');
  }
  if (parsed.schemaVersion !== 1 || parsed.id !== id || typeof parsed.name !== 'string' || !parsed.name.trim()) {
    throw new Error('Project metadata has an unsupported or invalid schema; existing files were preserved.');
  }
  if (parsed.assets === undefined) parsed.assets = [];
  else if (!Array.isArray(parsed.assets) || parsed.assets.some(reference => !reference || !validId(reference.assetId) || !Number.isSafeInteger(reference.version) || reference.version < 1)) {
    throw new Error('Project asset references are invalid; existing metadata and files were preserved.');
  }
  return { directory, project: parsed };
}

async function writeProject(directory: string, project: JinkyProjectRecord): Promise<void> {
  await atomicWrite(projectFile(directory), JSON.stringify(project, null, 2) + '\n');
}

async function readSessionEvents(directory: string, sessionId: string): Promise<JinkyProjectEvent[]> {
  if (!validId(sessionId)) throw new Error('Invalid session identifier.');
  const root = await resolveManagedDirectory(directory, path.join('history', 'sessions'));
  const sessionDirectory = path.join(root, sessionId);
  const realDirectory = await fs.promises.realpath(sessionDirectory).catch(() => null);
  if (!realDirectory) throw new Error('History session was not found.');
  if (!isWithin(root, realDirectory) || realDirectory === root) throw new Error('History session path is outside managed storage.');
  const eventsPath = path.join(realDirectory, 'events.jsonl');
  const raw = await fs.promises.readFile(eventsPath, 'utf8').catch(error => {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return '';
    throw error;
  });
  return raw.split(/\r?\n/).filter(Boolean).slice(-MAX_HISTORY_EVENTS).map(line => {
    const event = JSON.parse(line) as JinkyProjectEvent;
    if (!event || event.sessionId !== sessionId || !validId(event.id) || typeof event.type !== 'string') {
      throw new Error('History contains an invalid event; it was not modified.');
    }
    return event;
  });
}

let mutationQueue: Promise<void> = Promise.resolve();

async function serializeMutation<T>(operation: () => Promise<T>): Promise<T> {
  const pending = mutationQueue.then(operation);
  mutationQueue = pending.then(() => undefined, () => undefined);
  return pending;
}

function localOnly(deps: JinkyProjectServicesDeps, req: Request): boolean {
  return deps.isLocalRequest(req);
}

export async function getJinkyProjectDirectory(projectId: string): Promise<string> {
  if (!validId(projectId)) throw new Error('Invalid project identifier.');
  const { directory } = await readProject(projectId);
  return directory;
}

export async function createJinkyProjectRecord(input: { name: string; description?: string; originalBrief?: string }): Promise<JinkyProjectRecord> {
  const name = boundedText(input.name, '', 120);
  if (!name) throw new Error('Enter a project name.');
  const id = crypto.randomUUID();
  return serializeMutation(async () => {
    const directory = await ensureProjectDirectory(id);
    await fs.promises.mkdir(path.join(directory, 'workspace'), { recursive: true });
    await fs.promises.mkdir(path.join(directory, 'assets'), { recursive: true });
    await fs.promises.mkdir(path.join(directory, 'history', 'sessions'), { recursive: true });
    await fs.promises.mkdir(path.join(directory, 'checkpoints'), { recursive: true });
    const now = new Date().toISOString();
    const record: JinkyProjectRecord = {
      schemaVersion: 1,
      id,
      name,
      description: boundedText(input.description, '', 1000),
      createdAt: now,
      updatedAt: now,
      status: 'active',
      originalBrief: boundedText(input.originalBrief, '', 12000),
      summary: '',
      nextAction: 'Define the project brief and first milestone.',
      dirty: false,
      lastCheckpointId: null,
      assets: [],
    };
    await writeProject(directory, record);
    return record;
  });
}

export async function writeJinkyProjectRecord(projectId: string, record: JinkyProjectRecord): Promise<JinkyProjectRecord> {
  if (!validId(projectId) || record.id !== projectId || record.schemaVersion !== 1) throw new Error('Invalid project record for managed storage.');
  return serializeMutation(async () => {
    const { directory, project } = await readProject(projectId);
    const updated = { ...record, assets: Array.isArray(record.assets) ? record.assets : project.assets, updatedAt: new Date().toISOString() };
    await writeProject(directory, updated);
    return updated;
  });
}

export async function getJinkyProjectRecord(projectId: string): Promise<JinkyProjectRecord> {
  if (!validId(projectId)) throw new Error('Invalid project identifier.');
  const { project } = await readProject(projectId);
  return project;
}

export async function getJinkyProjectAssetsRoot(projectId: string): Promise<string> {
  if (!validId(projectId)) throw new Error('Invalid project identifier.');
  const { directory } = await readProject(projectId);
  return ensureManagedDirectory(directory, 'assets');
}

function projectAssetType(extension: string): { mediaFamily: CreativeAssetMediaFamily } | null {
  if (['.png', '.jpg', '.jpeg', '.webp', '.avif', '.bmp'].includes(extension)) return { mediaFamily: 'image' };
  if (extension === '.gif') return { mediaFamily: 'animation' };
  if (['.wav', '.mp3', '.flac', '.ogg', '.m4a', '.aac', '.opus', '.aif', '.aiff'].includes(extension)) return { mediaFamily: 'audio' };
  if (['.mp4', '.webm'].includes(extension)) return { mediaFamily: 'video' };
  if (['.woff', '.woff2', '.ttf', '.otf'].includes(extension)) return { mediaFamily: 'other' };
  if (['.txt', '.md'].includes(extension)) return { mediaFamily: 'text' };
  if (extension === '.pdf') return { mediaFamily: 'document' };
  return null;
}

function hasExpectedAssetSignature(extension: string, bytes: Buffer): boolean {
  const ascii = (start: number, end: number) => bytes.toString('ascii', start, end);
  if (extension === '.png') return bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (extension === '.jpg' || extension === '.jpeg') return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (extension === '.gif') return ascii(0, 6) === 'GIF87a' || ascii(0, 6) === 'GIF89a';
  if (extension === '.webp') return ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP';
  if (extension === '.avif') return ascii(4, 12).includes('ftyp') && (ascii(8, 12) === 'avif' || ascii(8, 12) === 'avis');
  if (extension === '.bmp') return ascii(0, 2) === 'BM';
  if (extension === '.mp4' || extension === '.m4a') return ascii(4, 8) === 'ftyp';
  if (extension === '.webm') return bytes.length >= 4 && bytes.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  if (extension === '.wav') return ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WAVE';
  if (extension === '.aif' || extension === '.aiff') return ascii(0, 4) === 'FORM' && (ascii(8, 12) === 'AIFF' || ascii(8, 12) === 'AIFC');
  if (extension === '.mp3') return ascii(0, 3) === 'ID3' || (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0);
  if (extension === '.aac') return bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xf6) === 0xf0;
  if (extension === '.flac') return ascii(0, 4) === 'fLaC';
  if (extension === '.ogg' || extension === '.opus') return ascii(0, 4) === 'OggS';
  if (extension === '.pdf') return ascii(0, 5) === '%PDF-';
  if (extension === '.woff') return ascii(0, 4) === 'wOFF';
  if (extension === '.woff2') return ascii(0, 4) === 'wOF2';
  if (extension === '.ttf') return bytes.length >= 4 && bytes.subarray(0, 4).equals(Buffer.from([0, 1, 0, 0]));
  if (extension === '.otf') return ascii(0, 4) === 'OTTO';
  if (extension === '.txt' || extension === '.md') return !bytes.subarray(0, Math.min(bytes.length, 8192)).includes(0);
  return false;
}

export function validateJinkyProjectAssetPayload(requestedFileName: string, bytes: Buffer): { originalFileName: string; extension: string; mediaFamily: CreativeAssetMediaFamily } {
  const originalFileName = String(requestedFileName || '').split(/[\\/]/).pop()?.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 180) || '';
  if (!originalFileName || originalFileName === '.' || originalFileName === '..') throw new Error('The selected asset filename is invalid.');
  const extension = path.extname(originalFileName).toLowerCase();
  const type = projectAssetType(extension);
  if (!type) throw new Error('Unsupported asset format. Import supported image, animation, audio, video, font, text/Markdown or PDF files.');
  if (!Buffer.isBuffer(bytes) || bytes.length === 0 || !hasExpectedAssetSignature(extension, bytes)) throw new Error('The file contents do not match the selected asset extension.');
  return { originalFileName, extension, mediaFamily: type.mediaFamily };
}

export async function importJinkyProjectAsset(projectId: string, requestedFileName: string, bytes: Buffer): Promise<CreativeAssetPublicRecord> {
  if (!validId(projectId)) throw new Error('Invalid project identifier.');
  if (!Buffer.isBuffer(bytes) || bytes.length === 0) throw new Error('Choose a non-empty local asset.');
  if (bytes.length > MAX_PROJECT_ASSET_BYTES) throw new Error('Jinky project asset imports are limited to 50 MB per file.');
  const validated = validateJinkyProjectAssetPayload(requestedFileName, bytes);
  const { originalFileName, extension, mediaFamily } = validated;
  const { project: currentProject } = await readProject(projectId);
  if (currentProject.assets.length >= MAX_PROJECT_ASSETS) throw new Error('A project can reference up to 500 shared assets.');
  const assetsRoot = await getJinkyProjectAssetsRoot(projectId);
  const filePath = path.join(assetsRoot, crypto.randomUUID() + extension);
  await fs.promises.writeFile(filePath, bytes, { flag: 'wx' });
  let registered = false;
  try {
    const asset = await registerCreativeAssetFile(filePath, assetsRoot, {
      name: path.parse(originalFileName).name || originalFileName,
      originalFileName,
      mediaFamily,
      origin: 'user-file',
      source: { studio: 'jinky', projectId, operation: 'local-asset-import' },
      licensing: { status: 'unverified', warning: 'User-imported file. Verify ownership, permission and commercial-use rights before release.' },
    });
    registered = true;
    await serializeMutation(async () => {
      const { directory, project } = await readProject(projectId);
      const reference = { assetId: asset.assetId, version: asset.version };
      if (!project.assets.some(item => item.assetId === reference.assetId && item.version === reference.version)) {
        if (project.assets.length >= MAX_PROJECT_ASSETS) throw new Error('A project can reference up to 500 shared assets.');
        project.assets.push(reference);
        project.updatedAt = new Date().toISOString();
        await writeProject(directory, project);
      }
    });
    return asset;
  } catch (error) {
    // Once registered, preserve the bytes because the immutable global registry points at this exact file.
    if (!registered) await fs.promises.rm(filePath, { force: true }).catch(() => undefined);
    throw error;
  }
}

export async function getJinkyProjectWorkspaceRoot(projectId: string): Promise<string> {
  if (!validId(projectId)) throw new Error('Invalid project identifier.');
  const { directory } = await readProject(projectId);
  return resolveManagedDirectory(directory, 'workspace');
}

export function registerJinkyProjectServices(app: Express, deps: JinkyProjectServicesDeps): void {
  app.get('/api/jinky/projects', async (req, res) => {
    if (!localOnly(deps, req)) return res.status(403).json({ error: 'Jinky project access is available only on this PC.' });
    try {
      const root = await ensureRoot();
      const entries = await fs.promises.readdir(root, { withFileTypes: true });
      const projects: JinkyProjectRecord[] = [];
      for (const entry of entries) {
        if (!entry.isDirectory() || !validId(entry.name)) continue;
        try {
          const { project } = await readProject(entry.name);
          projects.push(project);
        } catch {
          // A damaged project is isolated from the list; it is never silently repaired or overwritten.
        }
      }
      projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ schemaVersion: 1, projects });
    } catch (error) {
      return res.status(503).json({ error: error instanceof Error ? error.message : 'Project storage is unavailable.' });
    }
  });

  app.post('/api/jinky/projects', async (req, res) => {
    if (!localOnly(deps, req)) return res.status(403).json({ error: 'Jinky project creation is available only on this PC.' });
    const name = boundedText(req.body?.name, '', 120);
    if (!name) return res.status(400).json({ error: 'Enter a project name.' });
    try {
      const project = await createJinkyProjectRecord({
        name,
        description: boundedText(req.body?.description, '', 1000),
        originalBrief: boundedText(req.body?.originalBrief, '', 12000),
      });
      return res.status(201).json({ project });
    } catch (error) {
      return res.status(500).json({ error: error instanceof Error ? error.message : 'Project could not be created.' });
    }
  });

  app.get('/api/jinky/projects/:projectId/assets', async (req, res) => {
    if (!localOnly(deps, req)) return res.status(403).json({ error: 'Jinky project assets are available only on this PC.' });
    if (!validId(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    try {
      const { project } = await readProject(req.params.projectId);
      const assets: CreativeAssetPublicRecord[] = [];
      const missingReferences: CreativeAssetReference[] = [];
      for (const reference of project.assets.slice(0, MAX_PROJECT_ASSETS)) {
        const record = await getCreativeAssetRecord(reference.assetId, reference.version);
        if (record) assets.push(record);
        else missingReferences.push(reference);
      }
      return res.json({ assets, missingReferences });
    } catch (error) {
      return res.status(404).json({ error: error instanceof Error ? error.message : 'Project assets could not be loaded.' });
    }
  });

  app.post('/api/jinky/projects/:projectId/assets/reference', async (req, res) => {
    if (!localOnly(deps, req)) return res.status(403).json({ error: 'Jinky asset linking is available only on this PC.' });
    if (!validId(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    const assetId = req.body?.assetId;
    const version = Number(req.body?.version);
    if (!validId(assetId) || !Number.isSafeInteger(version) || version < 1) return res.status(400).json({ error: 'A valid asset ID and exact version are required.' });
    try {
      const record = await getCreativeAssetRecord(assetId, version);
      if (!record) return res.status(404).json({ error: 'The selected shared asset version was not found.' });
      await resolveCreativeAssetFile(assetId, version);
      const project = await serializeMutation(async () => {
        const { directory, project: current } = await readProject(req.params.projectId);
        if (!current.assets.some(item => item.assetId === assetId && item.version === version)) {
          if (current.assets.length >= MAX_PROJECT_ASSETS) throw new Error('A project can reference up to 500 shared assets.');
          current.assets.push({ assetId, version });
          current.updatedAt = new Date().toISOString();
          await writeProject(directory, current);
        }
        return current;
      });
      return res.status(201).json({ asset: record, project });
    } catch (error) {
      return res.status(409).json({ error: error instanceof Error ? error.message : 'The shared asset could not be linked to this project.' });
    }
  });

  app.delete('/api/jinky/projects/:projectId/assets/:assetId/:version', async (req, res) => {
    if (!localOnly(deps, req)) return res.status(403).json({ error: 'Jinky asset unlinking is available only on this PC.' });
    if (!validId(req.params.projectId) || !validId(req.params.assetId)) return res.status(400).json({ error: 'Invalid project or asset identifier.' });
    const version = Number(req.params.version);
    if (!Number.isSafeInteger(version) || version < 1) return res.status(400).json({ error: 'Invalid asset version.' });
    try {
      const removed = await serializeMutation(async () => {
        const { directory, project } = await readProject(req.params.projectId);
        const before = project.assets.length;
        project.assets = project.assets.filter(item => item.assetId !== req.params.assetId || item.version !== version);
        if (project.assets.length === before) return false;
        project.updatedAt = new Date().toISOString();
        await writeProject(directory, project);
        return true;
      });
      if (!removed) return res.status(404).json({ error: 'This exact asset version is not linked to the project.' });
      return res.json({ ok: true, projectReferenceRemoved: true, sharedAssetPreserved: true, sourceFilePreserved: true });
    } catch (error) {
      return res.status(404).json({ error: error instanceof Error ? error.message : 'The asset reference could not be removed.' });
    }
  });

  app.post('/api/jinky/projects/:projectId/assets/import',
    (req, res, next) => {
      if (!localOnly(deps, req)) return res.status(403).json({ error: 'Jinky asset import is available only on this PC.' });
      if (!validId(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
      return next();
    },
    express.raw({ type: 'application/octet-stream', limit: '50mb' }),
    async (req, res) => {
      if (!Buffer.isBuffer(req.body)) return res.status(400).json({ error: 'Send the selected asset as application/octet-stream.' });
      try {
        const fileName = typeof req.query.filename === 'string' ? req.query.filename : '';
        const asset = await importJinkyProjectAsset(req.params.projectId, fileName, req.body);
        return res.status(201).json({ asset, message: 'Imported locally and registered as an exact-version Creative Asset. Licence status remains unverified.' });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Jinky asset import failed.';
        const status = /50 MB|Unsupported asset|contents do not match|filename|non-empty|invalid project/i.test(message) ? 400 : 503;
        return res.status(status).json({ error: message });
      }
    },
  );

  app.get('/api/jinky/projects/:projectId', async (req, res) => {
    if (!localOnly(deps, req)) return res.status(403).json({ error: 'Jinky project access is available only on this PC.' });
    if (!validId(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    try {
      const { project } = await readProject(req.params.projectId);
      return res.json({ project, workspaceAvailable: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Project could not be opened.';
      return res.status(message === 'Project was not found.' ? 404 : 503).json({ error: message });
    }
  });

  app.put('/api/jinky/projects/:projectId', async (req, res) => {
    if (!localOnly(deps, req)) return res.status(403).json({ error: 'Jinky project saving is available only on this PC.' });
    if (!validId(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    try {
      const project = await serializeMutation(async () => {
        const { directory, project: current } = await readProject(req.params.projectId);
        const input = req.body?.project && typeof req.body.project === 'object' ? req.body.project : req.body;
        const status = ['active', 'paused', 'archived'].includes(input?.status) ? input.status : current.status;
        const updated: JinkyProjectRecord = {
          ...current,
          name: boundedText(input?.name, current.name, 120) || current.name,
          description: boundedText(input?.description, current.description, 1000),
          originalBrief: boundedText(input?.originalBrief, current.originalBrief, 12000),
          summary: boundedText(input?.summary, current.summary, 12000),
          nextAction: boundedText(input?.nextAction, current.nextAction, 2000),
          status,
          dirty: typeof input?.dirty === 'boolean' ? input.dirty : current.dirty,
          updatedAt: new Date().toISOString(),
        };
        await writeProject(directory, updated);
        return updated;
      });
      return res.json({ project });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Project could not be saved.';
      return res.status(message === 'Project was not found.' ? 404 : 500).json({ error: message });
    }
  });

  app.get('/api/jinky/projects/:projectId/sessions', async (req, res) => {
    if (!localOnly(deps, req)) return res.status(403).json({ error: 'Jinky history is available only on this PC.' });
    if (!validId(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    try {
      const { directory } = await readProject(req.params.projectId);
      const sessionsRoot = await resolveManagedDirectory(directory, path.join('history', 'sessions'));
      const entries = await fs.promises.readdir(sessionsRoot, { withFileTypes: true });
      const sessions = [];
      for (const entry of entries) {
        if (!entry.isDirectory() || !validId(entry.name)) continue;
        try {
          const sessionDirectory = path.join(sessionsRoot, entry.name);
          const realSession = await fs.promises.realpath(sessionDirectory);
          if (!isWithin(sessionsRoot, realSession) || realSession === sessionsRoot) continue;
          const session = JSON.parse(await fs.promises.readFile(path.join(realSession, 'session.json'), 'utf8')) as {
            schemaVersion?: number; id?: string; projectId?: string; startedAt?: string; label?: string;
          };
          if (session.schemaVersion === 1 && session.id === entry.name && session.projectId === req.params.projectId) sessions.push(session);
        } catch {
          // Keep an unreadable session isolated; do not rewrite it during listing.
        }
      }
      sessions.sort((a, b) => String(b.startedAt || '').localeCompare(String(a.startedAt || '')));
      return res.json({ sessions });
    } catch (error) {
      return res.status(404).json({ error: error instanceof Error ? error.message : 'Project history could not be listed.' });
    }
  });

  app.post('/api/jinky/projects/:projectId/sessions', async (req, res) => {
    if (!localOnly(deps, req)) return res.status(403).json({ error: 'Jinky history is available only on this PC.' });
    if (!validId(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    try {
      const { directory, project } = await readProject(req.params.projectId);
      const sessionId = crypto.randomUUID();
      const sessionsRoot = await ensureManagedDirectory(directory, path.join('history', 'sessions'));
      const sessionDirectory = path.join(sessionsRoot, sessionId);
      await fs.promises.mkdir(sessionDirectory, { recursive: true });
      const realSessionDirectory = await fs.promises.realpath(sessionDirectory);
      if (!isWithin(sessionsRoot, realSessionDirectory) || realSessionDirectory === sessionsRoot) throw new Error('History session resolved outside managed storage.');
      const session = { schemaVersion: 1, id: sessionId, projectId: req.params.projectId, startedAt: new Date().toISOString(), label: boundedText(req.body?.label, 'Project session', 120) };
      await atomicWrite(path.join(sessionDirectory, 'session.json'), JSON.stringify(session, null, 2) + '\n');
      await atomicWrite(path.join(realSessionDirectory, 'events.jsonl'), '');
      await writeProject(directory, { ...project, updatedAt: session.startedAt });
      return res.status(201).json({ session });
    } catch (error) {
      return res.status(404).json({ error: error instanceof Error ? error.message : 'Project session could not be created.' });
    }
  });

  app.get('/api/jinky/projects/:projectId/history', async (req, res) => {
    if (!localOnly(deps, req)) return res.status(403).json({ error: 'Jinky history is available only on this PC.' });
    if (!validId(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    const sessionId = typeof req.query.sessionId === 'string' ? req.query.sessionId : '';
    if (!validId(sessionId)) return res.status(400).json({ error: 'A valid session identifier is required.' });
    try {
      const { directory } = await readProject(req.params.projectId);
      const events = await readSessionEvents(directory, sessionId);
      const limit = Math.max(1, Math.min(500, Number(req.query.limit) || 100));
      return res.json({ sessionId, events: events.slice(-limit) });
    } catch (error) {
      return res.status(404).json({ error: error instanceof Error ? error.message : 'History could not be read.' });
    }
  });

  app.post('/api/jinky/projects/:projectId/history/events', async (req, res) => {
    if (!localOnly(deps, req)) return res.status(403).json({ error: 'Jinky history is available only on this PC.' });
    if (!validId(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    const sessionId = req.body?.sessionId;
    const type = boundedText(req.body?.type, '', 80);
    const data = req.body?.data;
    if (!validId(sessionId) || !/^[a-z][a-z0-9_.-]*$/i.test(type) || !data || typeof data !== 'object' || Array.isArray(data)) {
      return res.status(400).json({ error: 'A valid sessionId, event type and object data are required.' });
    }
    const serializedData = JSON.stringify(data);
    if (Buffer.byteLength(serializedData, 'utf8') > MAX_EVENT_BYTES) return res.status(413).json({ error: 'History event exceeds the 64 KB limit.' });
    try {
      const event = await serializeMutation(async () => {
        const { directory, project } = await readProject(req.params.projectId);
        const realSessionsRoot = await resolveManagedDirectory(directory, path.join('history', 'sessions'));
        const sessionDirectory = path.join(realSessionsRoot, sessionId);
        const realSession = await fs.promises.realpath(sessionDirectory);
        if (!isWithin(realSessionsRoot, realSession) || realSession === realSessionsRoot) throw new Error('History session is outside managed storage.');
        const sessionInfo = JSON.parse(await fs.promises.readFile(path.join(realSession, 'session.json'), 'utf8')) as { projectId?: string; id?: string };
        if (sessionInfo.projectId !== req.params.projectId || sessionInfo.id !== sessionId) throw new Error('History session does not belong to this project.');
        const existing = await readSessionEvents(directory, sessionId);
        if (existing.length >= MAX_HISTORY_EVENTS) throw new Error('History session reached its 5,000-event limit. Start a new session to continue.');
        const record: JinkyProjectEvent = { id: crypto.randomUUID(), sessionId, timestamp: new Date().toISOString(), type, data: data as Record<string, unknown> };
        await fs.promises.appendFile(path.join(realSession, 'events.jsonl'), JSON.stringify(record) + '\n', { encoding: 'utf8', flag: 'a' });
        await writeProject(directory, { ...project, dirty: true, updatedAt: record.timestamp });
        return record;
      });
      return res.status(201).json({ event });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'History event could not be saved.';
      return res.status(404).json({ error: message });
    }
  });

  app.delete('/api/jinky/projects/:projectId/sessions/:sessionId', async (req, res) => {
    if (!localOnly(deps, req)) return res.status(403).json({ error: 'Jinky history deletion is available only on this PC.' });
    if (!validId(req.params.projectId) || !validId(req.params.sessionId)) return res.status(400).json({ error: 'Invalid project or session identifier.' });
    try {
      await serializeMutation(async () => {
        const { directory } = await readProject(req.params.projectId);
        const sessionsRoot = await resolveManagedDirectory(directory, path.join('history', 'sessions'));
        const sessionDirectory = path.join(sessionsRoot, req.params.sessionId);
        const realSession = await fs.promises.realpath(sessionDirectory);
        if (!isWithin(sessionsRoot, realSession) || realSession === sessionsRoot) throw new Error('History session is outside managed storage.');
        const sessionInfo = JSON.parse(await fs.promises.readFile(path.join(realSession, 'session.json'), 'utf8')) as { projectId?: string; id?: string };
        if (sessionInfo.projectId !== req.params.projectId || sessionInfo.id !== req.params.sessionId) throw new Error('History session does not belong to this project.');
        await fs.promises.rm(realSession, { recursive: true, force: false });
      });
      return res.json({ ok: true, projectFilesPreserved: true, projectAssetsPreserved: true });
    } catch (error) {
      return res.status(404).json({ error: error instanceof Error ? error.message : 'History session could not be deleted.' });
    }
  });

  app.post('/api/jinky/projects/:projectId/checkpoints', async (req, res) => {
    if (!localOnly(deps, req)) return res.status(403).json({ error: 'Jinky checkpoints are available only on this PC.' });
    if (!validId(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    const input = req.body && typeof req.body === 'object' ? req.body : {};
    const state = input.state && typeof input.state === 'object' && !Array.isArray(input.state) ? input.state as Record<string, unknown> : {};
    const checkpointPayload = { state, completed: Array.isArray(input.completed) ? input.completed : [], pending: Array.isArray(input.pending) ? input.pending : [] };
    if (Buffer.byteLength(JSON.stringify(checkpointPayload), 'utf8') > MAX_CHECKPOINT_BYTES) return res.status(413).json({ error: 'Checkpoint exceeds the 128 KB limit.' });
    if (input.sessionId !== undefined && input.sessionId !== null && !validId(input.sessionId)) return res.status(400).json({ error: 'Invalid checkpoint session identifier.' });
    try {
      const checkpoint = await serializeMutation(async () => {
        const { directory, project } = await readProject(req.params.projectId);
        const id = crypto.randomUUID();
        const record: JinkyProjectCheckpoint = {
          schemaVersion: 1,
          id,
          projectId: project.id,
          sessionId: validId(input.sessionId) ? input.sessionId : null,
          createdAt: new Date().toISOString(),
          summary: boundedText(input.summary, project.summary, 12000),
          nextAction: boundedText(input.nextAction, project.nextAction, 2000),
          completed: (checkpointPayload.completed as unknown[]).filter((item): item is string => typeof item === 'string').slice(0, 100).map(item => item.slice(0, 500)),
          pending: (checkpointPayload.pending as unknown[]).filter((item): item is string => typeof item === 'string').slice(0, 100).map(item => item.slice(0, 500)),
          state,
        };
        const checkpointsRoot = await ensureManagedDirectory(directory, 'checkpoints');
        await atomicWrite(path.join(checkpointsRoot, id + '.json'), JSON.stringify(record, null, 2) + '\n');
        const updated = { ...project, summary: record.summary, nextAction: record.nextAction, dirty: false, lastCheckpointId: id, updatedAt: record.createdAt };
        await writeProject(directory, updated);
        return record;
      });
      return res.status(201).json({ checkpoint });
    } catch (error) {
      return res.status(404).json({ error: error instanceof Error ? error.message : 'Checkpoint could not be saved.' });
    }
  });

  app.get('/api/jinky/projects/:projectId/checkpoints/latest', async (req, res) => {
    if (!localOnly(deps, req)) return res.status(403).json({ error: 'Jinky checkpoints are available only on this PC.' });
    if (!validId(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    try {
      const { directory, project } = await readProject(req.params.projectId);
      if (!project.lastCheckpointId || !validId(project.lastCheckpointId)) return res.status(404).json({ error: 'No project checkpoint exists yet.' });
      const checkpointRoot = await resolveManagedDirectory(directory, 'checkpoints');
      const checkpointPath = path.join(checkpointRoot, project.lastCheckpointId + '.json');
      const realCheckpoint = await fs.promises.realpath(checkpointPath);
      if (!isWithin(checkpointRoot, realCheckpoint) || realCheckpoint === checkpointRoot) throw new Error('Checkpoint path is outside managed storage.');
      const checkpoint = JSON.parse(await fs.promises.readFile(realCheckpoint, 'utf8')) as JinkyProjectCheckpoint;
      if (checkpoint.projectId !== project.id || checkpoint.id !== project.lastCheckpointId) throw new Error('Checkpoint metadata does not match the selected project.');
      return res.json({ checkpoint });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Checkpoint could not be loaded.';
      return res.status(message === 'No project checkpoint exists yet.' ? 404 : 503).json({ error: message });
    }
  });
}
