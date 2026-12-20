import { execFile, spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import express, { type Express, type Request } from 'express';
import type {
  StreamInjectCapabilities,
  StreamInjectEvent,
  StreamInjectProject,
  StreamInjectRenderJob,
} from '../../src/types/streamInject.ts';
import {
  registerCreativeAssetFile,
  resolveCreativeAssetFile,
} from './creative-asset-services.ts';
import {
  buildSrtContent,
  buildStreamInjectFfmpegArgs,
  buildStreamInjectFiltergraph,
  createDefaultStreamInjectProject,
  sanitizeStreamInjectProject,
} from './stream-inject-engine.ts';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));

export interface StreamInjectServicesDeps {
  isLocalRequest: (req: Request) => boolean;
}

const MAX_EVENTS = 120;
const MAX_JOBS = 40;
const RENDER_TIMEOUT_MS = 180_000;

const events: StreamInjectEvent[] = [];
const jobs: StreamInjectRenderJob[] = [];
const activeProcesses = new Map<string, ChildProcess>();

let cachedCaps: StreamInjectCapabilities | null = null;
let cachedCapsAt = 0;

function storageRoot(): string {
  return path.resolve(process.env.PANELFORGE_STREAM_INJECT_DIR || path.join(__dirname, 'storage', 'stream-inject'));
}

function projectsDir(): string {
  return path.join(storageRoot(), 'projects');
}

function rendersDir(): string {
  return path.join(storageRoot(), 'renders');
}

function safeProjectId(raw: string): string | null {
  const cleaned = raw.trim();
  return /^[a-zA-Z0-9_-]{1,64}$/.test(cleaned) ? cleaned : null;
}

function ffmpegBinary(): string {
  return (process.env.FFMPEG_BIN || 'ffmpeg').trim() || 'ffmpeg';
}

function ffprobeBinary(): string {
  return (process.env.FFPROBE_BIN || 'ffprobe').trim() || 'ffprobe';
}

export function recordStreamInjectEvent(
  event: Omit<StreamInjectEvent, 'id' | 'timestamp'>,
): StreamInjectEvent {
  const entry: StreamInjectEvent = {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    severity: event.severity,
    stage: event.stage.slice(0, 64),
    message: event.message.slice(0, 300),
    ...(event.detail ? { detail: event.detail.slice(0, 1000) } : {}),
  };
  events.push(entry);
  if (events.length > MAX_EVENTS) events.splice(0, events.length - MAX_EVENTS);
  return entry;
}

export function getStreamInjectEvents(limit = 60): StreamInjectEvent[] {
  const bounded = Math.max(1, Math.min(MAX_EVENTS, Math.floor(limit) || 60));
  return events.slice(-bounded).reverse();
}

export async function probeStreamInjectCapabilities(forceRefresh = false): Promise<StreamInjectCapabilities> {
  if (!forceRefresh && cachedCaps && Date.now() - cachedCapsAt < 60_000) return cachedCaps;
  const bin = ffmpegBinary();
  const probeBin = ffprobeBinary();
  const notes: string[] = [];
  let ffmpegAvailable = false;
  let ffmpegVersion: string | null = null;
  let ffprobeAvailable = false;
  const encoders = { libx264: false, mpeg4: false, aac: false };
  const filters = { colorkey: false, drawtext: false, subtitles: false, sidechaincompress: false, overlay: false };

  try {
    const { stdout } = await execFileAsync(bin, ['-version'], { timeout: 5000 });
    ffmpegAvailable = true;
    ffmpegVersion = stdout.split(/\r?\n/)[0]?.trim() || 'ffmpeg';
  } catch (err) {
    notes.push(`FFmpeg binary (${bin}) unavailable: ${err instanceof Error ? err.message : 'not found'}`);
  }

  try {
    await execFileAsync(probeBin, ['-version'], { timeout: 5000 });
    ffprobeAvailable = true;
  } catch {
    notes.push(`FFprobe binary (${probeBin}) not detected.`);
  }

  if (ffmpegAvailable) {
    try {
      const { stdout: encOut } = await execFileAsync(bin, ['-hide_banner', '-encoders'], { timeout: 6000 });
      encoders.libx264 = /\blibx264\b/.test(encOut);
      encoders.mpeg4 = /\bmpeg4\b/.test(encOut);
      encoders.aac = /\baac\b/.test(encOut);
      if (!encoders.libx264 && encoders.mpeg4) {
        notes.push('libx264 not present; renders will fall back to mpeg4 MP4 encoding.');
      }
    } catch {
      notes.push('Could not enumerate FFmpeg encoders.');
    }

    try {
      const { stdout: fltOut } = await execFileAsync(bin, ['-hide_banner', '-filters'], { timeout: 6000 });
      filters.colorkey = /\bcolorkey\b/.test(fltOut);
      filters.drawtext = /\bdrawtext\b/.test(fltOut);
      filters.subtitles = /\bsubtitles\b/.test(fltOut);
      filters.sidechaincompress = /\bsidechaincompress\b/.test(fltOut);
      filters.overlay = /\boverlay\b/.test(fltOut);
      if (!filters.drawtext) notes.push('drawtext filter unavailable — text/watermark burn-in skipped during headless render.');
      if (!filters.subtitles) notes.push('subtitles (libass) filter unavailable — SRT burn-in skipped during headless render.');
    } catch {
      notes.push('Could not enumerate FFmpeg filters.');
    }
  }

  const result: StreamInjectCapabilities = {
    checkedAt: new Date().toISOString(),
    ffmpegAvailable,
    ffmpegVersion,
    ffprobeAvailable,
    encoders,
    filters,
    notes,
  };
  cachedCaps = result;
  cachedCapsAt = Date.now();
  return result;
}

async function listProjects(): Promise<StreamInjectProject[]> {
  await fs.promises.mkdir(projectsDir(), { recursive: true });
  const entries = await fs.promises.readdir(projectsDir());
  const list: StreamInjectProject[] = [];
  for (const entry of entries) {
    if (!entry.endsWith('.json')) continue;
    try {
      const raw = await fs.promises.readFile(path.join(projectsDir(), entry), 'utf8');
      list.push(sanitizeStreamInjectProject(JSON.parse(raw), entry.replace(/\.json$/i, '')));
    } catch {
      // Skip malformed files safely.
    }
  }
  return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

async function readProject(id: string): Promise<StreamInjectProject | null> {
  const safeId = safeProjectId(id);
  if (!safeId) return null;
  try {
    const raw = await fs.promises.readFile(path.join(projectsDir(), `${safeId}.json`), 'utf8');
    return sanitizeStreamInjectProject(JSON.parse(raw), safeId);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw err;
  }
}

async function writeProject(project: StreamInjectProject): Promise<StreamInjectProject> {
  const sanitized = sanitizeStreamInjectProject(project, project.id);
  await fs.promises.mkdir(projectsDir(), { recursive: true });
  const target = path.join(projectsDir(), `${sanitized.id}.json`);
  const tmp = path.join(projectsDir(), `.${sanitized.id}-${crypto.randomUUID()}.tmp`);
  await fs.promises.writeFile(tmp, JSON.stringify(sanitized, null, 2) + '\n', { encoding: 'utf8', flag: 'wx' });
  try {
    await fs.promises.rename(tmp, target);
  } catch (err) {
    await fs.promises.rm(tmp, { force: true }).catch(() => undefined);
    throw err;
  }
  return sanitized;
}

export async function runStreamInjectRender(projectInput: StreamInjectProject): Promise<StreamInjectRenderJob> {
  const project = sanitizeStreamInjectProject(projectInput, projectInput.id);
  const caps = await probeStreamInjectCapabilities();
  if (!caps.ffmpegAvailable) {
    throw new Error('FFmpeg is unavailable on this host. Configure FFMPEG_BIN or install FFmpeg to render MP4 output.');
  }
  if (!caps.encoders.libx264 && !caps.encoders.mpeg4) {
    throw new Error('No supported MP4 video encoder (libx264 or mpeg4) was reported by FFmpeg.');
  }

  await fs.promises.mkdir(rendersDir(), { recursive: true });
  const jobId = crypto.randomUUID();
  const outputFileName = `streaminject-${project.id}-${Date.now()}.mp4`;
  const outputPath = path.join(rendersDir(), outputFileName);
  const srtFilePath = project.captions.length > 0 && caps.filters.subtitles
    ? path.join(rendersDir(), `.captions-${jobId}.srt`)
    : undefined;

  const layerFiles: Record<string, string> = {};
  const sourceRecords: Array<{ assetId: string; version: number; name: string; role: string; licensingStatus: 'unverified' | 'non-commercial-only' | 'reviewed' }> = [];
  for (const layer of project.layers) {
    if (!layer.visible || !layer.assetRef) continue;
    const resolved = await resolveCreativeAssetFile(layer.assetRef.assetId, layer.assetRef.version);
    layerFiles[layer.id] = resolved.filePath;
    sourceRecords.push({
      assetId: resolved.record.assetId,
      version: resolved.record.version,
      name: resolved.record.name,
      role: `layer:${layer.id}`,
      licensingStatus: resolved.record.licensing?.status ?? 'unverified',
    });
  }
  const primaryAudioResolved = project.audio.primaryTrack
    ? await resolveCreativeAssetFile(project.audio.primaryTrack.assetId, project.audio.primaryTrack.version)
    : undefined;
  const primaryAudioFile = primaryAudioResolved?.filePath;
  if (primaryAudioResolved) {
    sourceRecords.push({
      assetId: primaryAudioResolved.record.assetId,
      version: primaryAudioResolved.record.version,
      name: primaryAudioResolved.record.name,
      role: 'audio:primary',
      licensingStatus: primaryAudioResolved.record.licensing?.status ?? 'unverified',
    });
  }
  const bgmAudioResolved = project.audio.bgmTrack
    ? await resolveCreativeAssetFile(project.audio.bgmTrack.assetId, project.audio.bgmTrack.version)
    : undefined;
  const bgmAudioFile = bgmAudioResolved?.filePath;
  if (bgmAudioResolved) {
    sourceRecords.push({
      assetId: bgmAudioResolved.record.assetId,
      version: bgmAudioResolved.record.version,
      name: bgmAudioResolved.record.name,
      role: 'audio:bgm',
      licensingStatus: bgmAudioResolved.record.licensing?.status ?? 'unverified',
    });
  }

  if (srtFilePath) {
    await fs.promises.writeFile(srtFilePath, buildSrtContent(project.captions), 'utf8');
  }

  const videoEncoder: 'libx264' | 'mpeg4' = caps.encoders.libx264 ? 'libx264' : 'mpeg4';
  const { args, filterComplex } = buildStreamInjectFfmpegArgs(project, {
    layerFiles,
    primaryAudioFile,
    bgmAudioFile,
    srtFilePath,
    outputPath,
    videoEncoder,
    supportsDrawtext: caps.filters.drawtext,
    supportsSubtitles: caps.filters.subtitles,
    supportsSidechain: caps.filters.sidechaincompress,
  });

  const job: StreamInjectRenderJob = {
    id: jobId,
    projectId: project.id,
    projectName: project.name,
    status: 'running',
    createdAt: new Date().toISOString(),
    startedAt: new Date().toISOString(),
    encoderUsed: videoEncoder,
    outputFileName,
    filtergraphPreview: filterComplex,
  };
  jobs.unshift(job);
  if (jobs.length > MAX_JOBS) jobs.splice(MAX_JOBS);

  recordStreamInjectEvent({
    severity: 'info',
    stage: 'Render',
    message: `Started headless FFmpeg render (${project.width}×${project.height}, ${project.fps} fps, ${project.durationSec}s, ${videoEncoder})`,
    detail: `Job ${jobId.slice(0, 8)}`,
  });

  const startedMs = Date.now();

  try {
    await new Promise<void>((resolve, reject) => {
      const child = spawn(ffmpegBinary(), args, { stdio: ['ignore', 'ignore', 'pipe'] });
      activeProcesses.set(jobId, child);
      let stderr = '';
      const timer = setTimeout(() => {
        child.kill('SIGKILL');
        reject(new Error(`Render timed out after ${RENDER_TIMEOUT_MS / 1000}s.`));
      }, RENDER_TIMEOUT_MS);

      child.stderr.on('data', (chunk: Buffer) => {
        if (stderr.length < 4000) stderr += chunk.toString('utf8');
      });
      child.on('error', (err) => {
        clearTimeout(timer);
        activeProcesses.delete(jobId);
        reject(err);
      });
      child.on('close', (code, signal) => {
        clearTimeout(timer);
        activeProcesses.delete(jobId);
        if (job.status === 'cancelled') {
          reject(new Error('Render cancelled by user.'));
          return;
        }
        if (code === 0) resolve();
        else reject(new Error(`FFmpeg exited with code ${code ?? signal}: ${stderr.trim().slice(0, 300) || 'unknown error'}`));
      });
    });

    const stat = await fs.promises.stat(outputPath);
    if (!stat.isFile() || stat.size <= 0) {
      throw new Error('FFmpeg reported success, but output MP4 is missing or empty.');
    }

    job.status = 'completed';
    job.finishedAt = new Date().toISOString();
    job.durationMs = Date.now() - startedMs;
    job.outputSizeBytes = stat.size;

    const primaryParent = sourceRecords.length > 0
      ? { assetId: sourceRecords[0].assetId, version: sourceRecords[0].version }
      : undefined;
    const nonCommercialInputs = sourceRecords.filter((item) => item.licensingStatus === 'non-commercial-only');
    const derivedLicensingStatus: 'non-commercial-only' | 'unverified' =
      nonCommercialInputs.length > 0 ? 'non-commercial-only' : 'unverified';
    const derivedLicensingWarning = nonCommercialInputs.length > 0
      ? `Derived from non-commercial-only source asset(s): ${nonCommercialInputs.map((i) => `${i.name} v${i.version}`).join(', ')}. Do not use commercially.`
      : sourceRecords.length > 0
        ? `Derived from ${sourceRecords.length} pinned source asset(s) (${sourceRecords.map((i) => `${i.name} v${i.version}`).join(', ')}). Output rights depend on all source media, audio, and fonts used.`
        : 'Output rights depend on all source media, audio, and fonts used.';

    try {
      const asset = await registerCreativeAssetFile(outputPath, rendersDir(), {
        name: `${project.name} (${project.aspect})`,
        mediaFamily: 'video',
        origin: primaryParent ? 'derived' : 'generated',
        ...(primaryParent ? { parent: primaryParent } : {}),
        source: { studio: 'stream-inject', projectId: project.id, jobId, operation: 'render' },
        technical: {
          width: project.width,
          height: project.height,
          frameRate: project.fps,
          durationMs: Math.round(project.durationSec * 1000),
          sourceAssetCount: sourceRecords.length,
        },
        licensing: {
          status: derivedLicensingStatus,
          warning: derivedLicensingWarning,
        },
        originalFileName: outputFileName,
      });
      job.registeredAsset = { assetId: asset.assetId, version: asset.version };
    } catch (regErr) {
      recordStreamInjectEvent({
        severity: 'warn',
        stage: 'Registry',
        message: 'Rendered MP4 saved, but shared asset registration failed',
        detail: regErr instanceof Error ? regErr.message : undefined,
      });
    }

    recordStreamInjectEvent({
      severity: 'success',
      stage: 'Render',
      message: `Completed ${outputFileName} (${Math.round(stat.size / 1024)} KB in ${job.durationMs} ms)${sourceRecords.length ? ` · lineage from ${sourceRecords.length} source asset(s), licence=${derivedLicensingStatus}` : ''}`,
    });
  } catch (err) {
    if (job.status !== 'cancelled') job.status = 'failed';
    job.finishedAt = new Date().toISOString();
    job.durationMs = Date.now() - startedMs;
    job.error = err instanceof Error ? err.message : 'Render failed.';
    await fs.promises.rm(outputPath, { force: true }).catch(() => undefined);
    recordStreamInjectEvent({
      severity: job.status === 'cancelled' ? 'warn' : 'error',
      stage: 'Render',
      message: job.status === 'cancelled' ? `Cancelled render job ${jobId.slice(0, 8)}` : `Render failed: ${job.error}`,
    });
  } finally {
    if (srtFilePath) {
      await fs.promises.rm(srtFilePath, { force: true }).catch(() => undefined);
    }
  }

  return job;
}

export function cancelStreamInjectJob(jobId: string): boolean {
  const job = jobs.find((j) => j.id === jobId);
  if (!job || job.status !== 'running') return false;
  job.status = 'cancelled';
  const child = activeProcesses.get(jobId);
  if (child) {
    child.kill('SIGTERM');
    return true;
  }
  return false;
}

export function registerStreamInjectServices(app: Express, deps: StreamInjectServicesDeps): void {
  app.post('/api/stream-inject/media-upload', express.raw({ type: 'application/octet-stream', limit: '250mb' }), async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'StreamInject uploads are available only on this PC.' });
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) return res.status(400).json({ error: 'Choose a non-empty media file.' });
    const originalName = typeof req.query.filename === 'string' ? path.basename(req.query.filename).slice(0, 180) : 'streaminject-media';
    const ext = path.extname(originalName).toLowerCase();
    const family = /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(ext) ? 'image'
      : /\.(mp4|mov|m4v|webm|mkv|avi)$/i.test(ext) ? 'video'
      : /\.(mp3|wav|m4a|aac|ogg|flac|opus)$/i.test(ext) ? 'audio' : null;
    if (!family) return res.status(415).json({ error: 'Supported uploads: common image, video and audio formats.' });
    const uploadRoot = path.join(storageRoot(), 'media');
    await fs.promises.mkdir(uploadRoot, { recursive: true });
    const target = path.join(uploadRoot, `${crypto.randomUUID()}${ext}`);
    try {
      await fs.promises.writeFile(target, req.body, { flag: 'wx' });
      const asset = await registerCreativeAssetFile(target, uploadRoot, {
        name: path.basename(originalName, ext).slice(0, 120),
        mediaFamily: family,
        source: { studio: 'stream-inject' },
        origin: 'imported',
        originalFileName: originalName,
      });
      recordStreamInjectEvent({ severity: 'success', stage: 'Media Import', message: `Imported ${asset.name} (${family}) into the media library.` });
      return res.status(201).json({ asset });
    } catch (error) {
      await fs.promises.rm(target, { force: true }).catch(() => undefined);
      return res.status(500).json({ error: error instanceof Error ? error.message : 'Media upload failed.' });
    }
  });
  app.get('/api/stream-inject/capabilities', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'StreamInject is available only on this PC.' });
    res.setHeader('Cache-Control', 'no-store');
    const force = req.query.refresh === '1';
    return res.json(await probeStreamInjectCapabilities(force));
  });

  app.get('/api/stream-inject/projects', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'StreamInject is available only on this PC.' });
    res.setHeader('Cache-Control', 'no-store');
    try {
      const existing = await listProjects();
      if (existing.length === 0) {
        return res.json({ projects: [createDefaultStreamInjectProject()], seeded: true });
      }
      return res.json({ projects: existing, seeded: false });
    } catch (err) {
      return res.status(503).json({ error: err instanceof Error ? err.message : 'Unable to list StreamInject projects.' });
    }
  });

  app.get('/api/stream-inject/projects/:id', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'StreamInject is available only on this PC.' });
    const project = await readProject(req.params.id);
    if (!project) return res.status(404).json({ error: 'StreamInject project not found.' });
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ project });
  });

  app.put('/api/stream-inject/projects/:id', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'StreamInject is available only on this PC.' });
    const safeId = safeProjectId(req.params.id);
    if (!safeId) return res.status(400).json({ error: 'Invalid project ID.' });
    try {
      const saved = await writeProject(sanitizeStreamInjectProject(req.body, safeId));
      recordStreamInjectEvent({ severity: 'info', stage: 'Project', message: `Saved "${saved.name}" (${saved.aspect}, ${saved.layers.length} layers)` });
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ project: saved });
    } catch (err) {
      return res.status(503).json({ error: err instanceof Error ? err.message : 'Failed to save project.' });
    }
  });

  app.delete('/api/stream-inject/projects/:id', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'StreamInject is available only on this PC.' });
    const safeId = safeProjectId(req.params.id);
    if (!safeId) return res.status(400).json({ error: 'Invalid project ID.' });
    await fs.promises.rm(path.join(projectsDir(), `${safeId}.json`), { force: true });
    recordStreamInjectEvent({ severity: 'info', stage: 'Project', message: `Deleted project ${safeId} (source assets untouched)` });
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ deleted: true });
  });

  app.post('/api/stream-inject/preview-filtergraph', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'StreamInject is available only on this PC.' });
    const caps = await probeStreamInjectCapabilities();
    const project = sanitizeStreamInjectProject(req.body);
    const layerFiles: Record<string, string> = {};
    for (const layer of project.layers) {
      if (layer.visible && layer.assetRef) {
        layerFiles[layer.id] = `<asset:${layer.assetRef.assetId}@v${layer.assetRef.version}>`;
      }
    }
    const graph = buildStreamInjectFiltergraph(project, {
      layerFiles,
      primaryAudioFile: project.audio.primaryTrack ? `<asset:${project.audio.primaryTrack.assetId}@v${project.audio.primaryTrack.version}>` : undefined,
      bgmAudioFile: project.audio.bgmTrack ? `<asset:${project.audio.bgmTrack.assetId}@v${project.audio.bgmTrack.version}>` : undefined,
      srtFilePath: project.captions.length > 0 ? '<captions.srt>' : undefined,
      supportsDrawtext: caps.filters.drawtext,
      supportsSubtitles: caps.filters.subtitles,
      supportsSidechain: caps.filters.sidechaincompress,
    });
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      filterComplex: graph.filterComplex,
      videoMap: graph.videoMap,
      audioMap: graph.audioMap,
      srtPreview: buildSrtContent(project.captions),
      capabilities: caps,
    });
  });

  app.post('/api/stream-inject/render', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'StreamInject is available only on this PC.' });
    try {
      const project = sanitizeStreamInjectProject(req.body);
      const job = await runStreamInjectRender(project);
      res.setHeader('Cache-Control', 'no-store');
      return res.status(job.status === 'completed' ? 200 : 500).json({ job });
    } catch (err) {
      return res.status(503).json({ error: err instanceof Error ? err.message : 'Unable to start render.' });
    }
  });

  app.get('/api/stream-inject/jobs', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'StreamInject is available only on this PC.' });
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ jobs });
  });

  app.post('/api/stream-inject/jobs/:id/cancel', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'StreamInject is available only on this PC.' });
    const cancelled = cancelStreamInjectJob(req.params.id);
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ cancelled });
  });

  app.get('/api/stream-inject/events', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'StreamInject is available only on this PC.' });
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 60;
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ events: getStreamInjectEvents(limit) });
  });

  app.post('/api/stream-inject/events/clear', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'StreamInject is available only on this PC.' });
    events.length = 0;
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ cleared: true });
  });

  app.get('/api/stream-inject/renders/:id/download', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'StreamInject is available only on this PC.' });
    const job = jobs.find((j) => j.id === req.params.id);
    if (!job || !job.outputFileName || job.status !== 'completed') {
      return res.status(404).json({ error: 'Rendered MP4 not found.' });
    }
    const resolvedDir = await fs.promises.realpath(rendersDir()).catch(() => null);
    if (!resolvedDir) return res.status(404).json({ error: 'Renders directory missing.' });
    const target = path.join(resolvedDir, path.basename(job.outputFileName));
    const realTarget = await fs.promises.realpath(target).catch(() => null);
    if (!realTarget || !realTarget.startsWith(resolvedDir + path.sep)) {
      return res.status(403).json({ error: 'Invalid render output path.' });
    }
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Content-Disposition', `attachment; filename="${path.basename(job.outputFileName)}"`);
    return res.sendFile(realTarget);
  });
}
