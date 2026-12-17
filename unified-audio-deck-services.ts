import type { Express, Request } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { UnifiedAudioDeckProject, UnifiedAudioProductionType } from './src/types/unifiedAudioDeck.ts';
import { getCreativeAssetRecord } from './creative-asset-services.ts';

export interface UnifiedAudioDeckServicesDeps {
  isLocalRequest: (req: Request) => boolean;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_SCHEMA_VERSION = 1;
const PRODUCTION_TYPES = new Set<UnifiedAudioProductionType>([
  'narration',
  'audiobook',
  'multi-character-dialogue',
  'voiceover',
  'hybrid',
]);

function projectsRoot(): string {
  return path.resolve(process.env.UNIFIED_AUDIO_DECK_PROJECTS_DIR || path.join(__dirname, 'storage', 'unified-audio-deck', 'projects'));
}

function isProjectId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

async function ensureProjectsRoot(): Promise<string> {
  await fs.promises.mkdir(projectsRoot(), { recursive: true });
  return fs.promises.realpath(projectsRoot());
}

function projectPath(root: string, id: string): string {
  if (!isProjectId(id)) throw new Error('Invalid AudioDeck project ID.');
  const target = path.resolve(root, `${id}.json`);
  if (path.dirname(target) !== root) throw new Error('Invalid AudioDeck project path.');
  return target;
}

async function readProject(root: string, id: string): Promise<UnifiedAudioDeckProject | null> {
  try {
    const file = projectPath(root, id);
    const realFile = await fs.promises.realpath(file);
    if (realFile !== file) throw new Error('Project file resolved outside its managed location.');
    const parsed = JSON.parse(await fs.promises.readFile(realFile, 'utf8')) as UnifiedAudioDeckProject;
    if (!parsed || parsed.id !== id || parsed.schemaVersion !== PROJECT_SCHEMA_VERSION) {
      throw new Error('AudioDeck project schema is invalid or unsupported; the original file was preserved.');
    }
    return { ...parsed, scriptRows: Array.isArray(parsed.scriptRows) ? parsed.scriptRows : [], generationJobs: Array.isArray(parsed.generationJobs) ? parsed.generationJobs : [] };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

async function writeProject(root: string, project: UnifiedAudioDeckProject): Promise<void> {
  const target = projectPath(root, project.id);
  const temporary = path.join(root, `.${project.id}.${crypto.randomUUID()}.tmp`);
  const backup = `${target}.bak`;
  try {
    await fs.promises.copyFile(target, backup);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  await fs.promises.writeFile(temporary, JSON.stringify(project, null, 2) + '\n', { encoding: 'utf8', flag: 'wx' });
  try {
    await fs.promises.rename(temporary, target);
  } catch (error) {
    await fs.promises.rm(temporary, { force: true }).catch(() => undefined);
    throw error;
  }
}

async function validateProjectAssetReferences(project: Record<string, any>): Promise<string | null> {
  const references: unknown[] = [];
  if (Array.isArray(project.assets)) references.push(...project.assets);
  if (Array.isArray(project.speakers)) {
    for (const speaker of project.speakers) {
      if (Array.isArray(speaker?.referenceAssets)) references.push(...speaker.referenceAssets);
    }
  }
  for (const track of Array.isArray(project.timeline?.tracks) ? project.timeline.tracks : []) {
    for (const clip of Array.isArray(track?.clips) ? track.clips : []) {
      if (clip?.asset !== undefined) references.push(clip.asset);
    }
  }
  for (const reference of references) {
    if (!reference || typeof reference !== 'object' || typeof (reference as any).assetId !== 'string'
      || !Number.isSafeInteger((reference as any).version) || (reference as any).version < 1) {
      return 'Project contains an invalid shared asset reference.';
    }
    const resolved = await getCreativeAssetRecord((reference as any).assetId, (reference as any).version);
    if (!resolved) return `Referenced creative asset ${(reference as any).assetId} v${(reference as any).version} was not found; no project changes were saved.`;
  }
  return null;
}

export function registerUnifiedAudioDeckServices(app: Express, deps: UnifiedAudioDeckServicesDeps): void {
  app.get('/api/unified-audio-deck/projects', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck project access is available only on this PC.' });
    try {
      const root = await ensureProjectsRoot();
      const entries = await fs.promises.readdir(root, { withFileTypes: true });
      const projects: UnifiedAudioDeckProject[] = [];
      let unreadable = 0;
      for (const entry of entries) {
        if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
        try {
          const id = entry.name.slice(0, -5);
          const project = await readProject(root, id);
          if (project) projects.push(project);
        } catch { unreadable += 1; }
      }
      projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ projects, unreadableProjectFiles: unreadable });
    } catch (error) {
      return res.status(503).json({ error: error instanceof Error ? error.message : 'AudioDeck project storage is unavailable.' });
    }
  });

  app.post('/api/unified-audio-deck/projects', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck project creation is available only on this PC.' });
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 120) : '';
    const productionType = req.body?.productionType as UnifiedAudioProductionType;
    if (!name) return res.status(400).json({ error: 'Enter a project name.' });
    if (!PRODUCTION_TYPES.has(productionType)) return res.status(400).json({ error: 'Choose a supported AudioDeck production type.' });
    try {
      const root = await ensureProjectsRoot();
      const now = new Date().toISOString();
      const project: UnifiedAudioDeckProject = {
        id: crypto.randomUUID(),
        schemaVersion: PROJECT_SCHEMA_VERSION,
        name,
        productionType,
        createdAt: now,
        updatedAt: now,
        settings: {},
        assets: [],
        scenes: [],
        scriptRows: [],
        speakers: [],
        generationJobs: [],
        timeline: { tracks: [] },
      };
      await writeProject(root, project);
      return res.status(201).json({ project });
    } catch (error) {
      return res.status(503).json({ error: error instanceof Error ? error.message : 'AudioDeck project could not be created.' });
    }
  });

  app.get('/api/unified-audio-deck/projects/:id', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck project access is available only on this PC.' });
    try {
      const root = await ensureProjectsRoot();
      const project = await readProject(root, req.params.id);
      if (!project) return res.status(404).json({ error: 'AudioDeck project was not found.' });
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ project });
    } catch (error) {
      return res.status(409).json({ error: error instanceof Error ? error.message : 'AudioDeck project could not be read.' });
    }
  });

  app.put('/api/unified-audio-deck/projects/:id', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck project editing is available only on this PC.' });
    const id = req.params.id;
    if (!isProjectId(id)) return res.status(400).json({ error: 'Invalid AudioDeck project ID.' });
    const incoming = req.body?.project;
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming) || incoming.id !== id) {
      return res.status(400).json({ error: 'Send the complete project document with its matching project ID.' });
    }
    if (incoming.schemaVersion !== PROJECT_SCHEMA_VERSION) {
      return res.status(409).json({ error: 'This AudioDeck project schema is not supported by the current application; no changes were saved.' });
    }
    if (!PRODUCTION_TYPES.has(incoming.productionType)
      || !incoming.settings || typeof incoming.settings !== 'object' || Array.isArray(incoming.settings)
      || !Array.isArray(incoming.assets) || !Array.isArray(incoming.scenes) || (incoming.scriptRows !== undefined && !Array.isArray(incoming.scriptRows)) || !Array.isArray(incoming.speakers)
      || (incoming.generationJobs !== undefined && !Array.isArray(incoming.generationJobs))
      || !incoming.timeline || typeof incoming.timeline !== 'object' || !Array.isArray(incoming.timeline.tracks)) {
      return res.status(400).json({ error: 'AudioDeck project data is incomplete or has an invalid structure; no changes were saved.' });
    }
    try {
      const root = await ensureProjectsRoot();
      const existing = await readProject(root, id);
      if (!existing) return res.status(404).json({ error: 'AudioDeck project was not found.' });
      const name = typeof incoming.name === 'string' ? incoming.name.trim().slice(0, 120) : '';
      if (!name) return res.status(400).json({ error: 'Project name cannot be empty.' });
      const project = {
        ...incoming,
        id,
        schemaVersion: PROJECT_SCHEMA_VERSION,
        name,
        createdAt: existing.createdAt,
        scriptRows: Array.isArray(incoming.scriptRows) ? incoming.scriptRows : (existing.scriptRows ?? []),
        generationJobs: Array.isArray(incoming.generationJobs) ? incoming.generationJobs : existing.generationJobs,
        updatedAt: new Date().toISOString(),
      } as UnifiedAudioDeckProject;
      const referenceError = await validateProjectAssetReferences(project as unknown as Record<string, any>);
      if (referenceError) return res.status(409).json({ error: referenceError });
      await writeProject(root, project);
      return res.json({ project });
    } catch (error) {
      return res.status(503).json({ error: error instanceof Error ? error.message : 'AudioDeck project could not be saved.' });
    }
  });
}
