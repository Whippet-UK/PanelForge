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
  StreamInjectMediaMetadata,
  StreamInjectProject,
  StreamInjectRenderJob,
  StreamInjectUploadLayerDefaults,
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
  hasTwoPassVfx,
  sanitizeStreamInjectProject,
} from './stream-inject-engine.ts';
import { registerStreamInjectMasterServices } from './stream-inject-master.ts';
import {
  type AudioReactiveFrameFeatures,
  computeAudioReactiveFrames,
} from '../../src/utils/streamInjectAudioReactive.ts';
import {
  StreamInjectPixelFxSession,
  PIXEL_BUFFER_FX_TAGS,
  hasPixelBufferFx,
} from '../../src/utils/streamInjectPixelFx.ts';
import {
  StreamInjectSimulationSession,
  applyPixelSortingInPlace,
  getSimRenderSize,
  hasOverlaySimulations,
  hasPixelSorting,
  normalizeSimSettings,
} from '../../src/utils/streamInjectSimEngine.ts';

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
const activeProcesses = new Map<string, ChildProcess[]>();

function trackJobProcess(jobId: string, child: ChildProcess): void {
  const list = activeProcesses.get(jobId) ?? [];
  list.push(child);
  activeProcesses.set(jobId, list);
}

function untrackJobProcess(jobId: string, child: ChildProcess): void {
  const list = activeProcesses.get(jobId);
  if (!list) return;
  const next = list.filter((p) => p !== child);
  if (next.length === 0) activeProcesses.delete(jobId);
  else activeProcesses.set(jobId, next);
}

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

/** Prefer a concrete Windows font file so FFmpeg drawtext never needs Fontconfig discovery. */
function streamInjectDrawtextFontFile(): string | undefined {
  if (process.platform !== 'win32') return undefined;
  const windowsDir = process.env.WINDIR || process.env.SystemRoot || 'C:\\Windows';
  const candidates = ['arial.ttf', 'segoeui.ttf', 'tahoma.ttf'].map(name => path.join(windowsDir, 'Fonts', name));
  return candidates.find(candidate => fs.existsSync(candidate));
}

function uploadsDir(): string {
  return path.join(storageRoot(), 'uploads');
}

interface AllowedMediaRule {
  family: 'image' | 'video' | 'audio';
  mimeType: string;
  maxBytes: number;
}

const ALLOWED_MEDIA_RULES: Record<string, AllowedMediaRule> = {
  '.png': { family: 'image', mimeType: 'image/png', maxBytes: 25 * 1024 * 1024 },
  '.jpg': { family: 'image', mimeType: 'image/jpeg', maxBytes: 25 * 1024 * 1024 },
  '.jpeg': { family: 'image', mimeType: 'image/jpeg', maxBytes: 25 * 1024 * 1024 },
  '.webp': { family: 'image', mimeType: 'image/webp', maxBytes: 25 * 1024 * 1024 },
  '.gif': { family: 'image', mimeType: 'image/gif', maxBytes: 25 * 1024 * 1024 },
  '.bmp': { family: 'image', mimeType: 'image/bmp', maxBytes: 25 * 1024 * 1024 },
  '.mp4': { family: 'video', mimeType: 'video/mp4', maxBytes: 150 * 1024 * 1024 },
  '.mov': { family: 'video', mimeType: 'video/quicktime', maxBytes: 150 * 1024 * 1024 },
  '.webm': { family: 'video', mimeType: 'video/webm', maxBytes: 150 * 1024 * 1024 },
  '.mkv': { family: 'video', mimeType: 'video/x-matroska', maxBytes: 150 * 1024 * 1024 },
  '.m4v': { family: 'video', mimeType: 'video/mp4', maxBytes: 150 * 1024 * 1024 },
  '.wav': { family: 'audio', mimeType: 'audio/wav', maxBytes: 50 * 1024 * 1024 },
  '.mp3': { family: 'audio', mimeType: 'audio/mpeg', maxBytes: 50 * 1024 * 1024 },
  '.ogg': { family: 'audio', mimeType: 'audio/ogg', maxBytes: 50 * 1024 * 1024 },
  '.m4a': { family: 'audio', mimeType: 'audio/mp4', maxBytes: 50 * 1024 * 1024 },
  '.flac': { family: 'audio', mimeType: 'audio/flac', maxBytes: 50 * 1024 * 1024 },
  '.aac': { family: 'audio', mimeType: 'audio/aac', maxBytes: 50 * 1024 * 1024 },
  '.opus': { family: 'audio', mimeType: 'audio/opus', maxBytes: 50 * 1024 * 1024 },
};

function safeUploadBaseName(raw: string): string {
  const cleaned = raw.replace(/\\/g, '/').split('/').pop()?.trim() ?? 'media';
  const safe = cleaned.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '_').slice(0, 120);
  return safe || 'media';
}

function hasValidMagicBytes(ext: string, buf: Buffer): boolean {
  if (buf.length < 4) return false;
  switch (ext) {
    case '.png':
      return (
        buf.length >= 8 &&
        buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
        buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
      );
    case '.jpg':
    case '.jpeg':
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    case '.gif':
      return buf.length >= 6 && (buf.subarray(0, 6).toString('ascii') === 'GIF87a' || buf.subarray(0, 6).toString('ascii') === 'GIF89a');
    case '.webp':
      return buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP';
    case '.bmp':
      return buf[0] === 0x42 && buf[1] === 0x4d;
    case '.mp4':
    case '.m4v':
    case '.m4a':
      return buf.length >= 8 && buf.subarray(4, 8).toString('ascii') === 'ftyp';
    case '.mov': {
      if (buf.length < 8) return false;
      const box = buf.subarray(4, 8).toString('ascii');
      return box === 'ftyp' || box === 'moov' || box === 'mdat' || box === 'wide' || box === 'free' || box === 'skip';
    }
    case '.webm':
    case '.mkv':
      return buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
    case '.wav':
      return buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WAVE';
    case '.ogg':
    case '.opus':
      return buf.subarray(0, 4).toString('ascii') === 'OggS';
    case '.flac':
      return buf.subarray(0, 4).toString('ascii') === 'fLaC';
    case '.mp3':
      return (
        buf.subarray(0, 3).toString('ascii') === 'ID3' ||
        (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)
      );
    case '.aac':
      return (
        (buf[0] === 0xff && (buf[1] & 0xf0) === 0xf0) ||
        (buf.length >= 8 && buf.subarray(4, 8).toString('ascii') === 'ftyp')
      );
    default:
      return false;
  }
}

export interface ParsedStreamInjectMultipart {
  fields: Record<string, string>;
  file?: { filename: string; contentType: string; data: Buffer };
}

export function parseStreamInjectMultipart(rawBody: Buffer, contentType: string): ParsedStreamInjectMultipart {
  const match = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentType);
  if (!match) {
    throw new Error('Missing multipart boundary.');
  }
  const boundary = match[1] || match[2];
  const boundaryBuf = Buffer.from(`--${boundary}`);
  const headerSep = Buffer.from('\r\n\r\n');
  const fields: Record<string, string> = {};
  let uploadedFile: ParsedStreamInjectMultipart['file'];

  let pos = rawBody.indexOf(boundaryBuf);
  while (pos !== -1) {
    const partStart = pos + boundaryBuf.length;
    if (rawBody.subarray(partStart, partStart + 2).toString() === '--') break;
    const bodyStartIdx = rawBody.indexOf(headerSep, partStart);
    if (bodyStartIdx === -1) break;
    const headerText = rawBody.subarray(partStart, bodyStartIdx).toString('utf8');
    const dataStart = bodyStartIdx + 4;
    const nextBoundaryIdx = rawBody.indexOf(boundaryBuf, dataStart);
    if (nextBoundaryIdx === -1) break;
    const dataEnd =
      nextBoundaryIdx >= 2 && rawBody[nextBoundaryIdx - 2] === 13 && rawBody[nextBoundaryIdx - 1] === 10
        ? nextBoundaryIdx - 2
        : nextBoundaryIdx;
    const partData = rawBody.subarray(dataStart, dataEnd);

    const nameMatch = /name="([^"]+)"/i.exec(headerText);
    const fileMatch = /filename="([^"]*)"/i.exec(headerText);
    const partTypeMatch = /content-type:\s*([^\r\n;]+)/i.exec(headerText);
    if (nameMatch) {
      const fieldName = nameMatch[1];
      if (fileMatch && fileMatch[1]) {
        if (uploadedFile) {
          throw new Error('Only one file may be uploaded per request.');
        }
        uploadedFile = {
          filename: fileMatch[1],
          contentType: partTypeMatch ? partTypeMatch[1].trim().toLowerCase() : '',
          data: partData,
        };
      } else if (Object.keys(fields).length < 16 && partData.length <= 4096) {
        fields[fieldName] = partData.toString('utf8');
      }
    }
    pos = nextBoundaryIdx;
  }

  return { fields, file: uploadedFile };
}

export function validateUploadedMediaFile(
  filename: string,
  claimedMime: string,
  data: Buffer,
): { safeBaseName: string; ext: string; rule: AllowedMediaRule } {
  const safeBaseName = safeUploadBaseName(filename);
  const ext = path.extname(safeBaseName).toLowerCase();
  const rule = ALLOWED_MEDIA_RULES[ext];
  if (!rule) {
    throw new Error(`Unsupported file type "${ext || '(none)'}". Upload an image, video, or audio file.`);
  }
  if (!data || data.length === 0) {
    throw new Error('Uploaded file is empty.');
  }
  if (data.length > rule.maxBytes) {
    throw new Error(`File exceeds the ${Math.round(rule.maxBytes / (1024 * 1024))} MB limit for ${rule.family} uploads.`);
  }
  const normalizedMime = claimedMime.trim().toLowerCase();
  if (
    normalizedMime &&
    normalizedMime !== 'application/octet-stream' &&
    !normalizedMime.startsWith(`${rule.family}/`)
  ) {
    throw new Error(`MIME type "${normalizedMime}" does not match expected ${rule.family} upload.`);
  }
  if (!hasValidMagicBytes(ext, data)) {
    throw new Error(`File contents do not match the declared "${ext}" media format.`);
  }
  return { safeBaseName, ext, rule };
}

export async function probeMediaMetadata(filePath: string): Promise<{
  durationSec: number | null;
  width: number | null;
  height: number | null;
  hasAudio: boolean;
  hasVideo: boolean;
}> {
  try {
    const { stdout } = await execFileAsync(
      ffprobeBinary(),
      [
        '-v', 'error',
        '-show_entries', 'format=duration:stream=codec_type,width,height,duration',
        '-of', 'json',
        filePath,
      ],
      { timeout: 10_000, maxBuffer: 512 * 1024 },
    );
    const parsed = JSON.parse(stdout || '{}') as {
      format?: { duration?: string | number };
      streams?: Array<{ codec_type?: string; width?: number; height?: number; duration?: string | number }>;
    };
    const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
    const videoStream = streams.find((s) => s.codec_type === 'video');
    const audioStream = streams.find((s) => s.codec_type === 'audio');
    const rawFormatDur = Number(parsed.format?.duration);
    const rawStreamDur = Number(videoStream?.duration ?? audioStream?.duration);
    const duration =
      Number.isFinite(rawFormatDur) && rawFormatDur > 0
        ? Math.round(rawFormatDur * 1000) / 1000
        : Number.isFinite(rawStreamDur) && rawStreamDur > 0
        ? Math.round(rawStreamDur * 1000) / 1000
        : null;
    const width = videoStream && typeof videoStream.width === 'number' && Number.isFinite(videoStream.width) && videoStream.width > 0
      ? Math.round(videoStream.width)
      : null;
    const height = videoStream && typeof videoStream.height === 'number' && Number.isFinite(videoStream.height) && videoStream.height > 0
      ? Math.round(videoStream.height)
      : null;
    return {
      durationSec: duration,
      width,
      height,
      hasAudio: Boolean(audioStream),
      hasVideo: Boolean(videoStream),
    };
  } catch {
    return {
      durationSec: null,
      width: null,
      height: null,
      hasAudio: false,
      hasVideo: false,
    };
  }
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
  const layerHasAudio: Record<string, boolean> = {};
  const sourceRecords: Array<{ assetId: string; version: number; name: string; role: string; licensingStatus: 'unverified' | 'non-commercial-only' | 'reviewed' }> = [];
  for (const layer of project.layers) {
    if (!layer.visible || !layer.assetRef) continue;
    const resolved = await resolveCreativeAssetFile(layer.assetRef.assetId, layer.assetRef.version);
    layerFiles[layer.id] = resolved.filePath;
    if (layer.kind === 'video' || layer.kind === 'audio') {
      if (typeof layer.hasAudio === 'boolean') {
        layerHasAudio[layer.id] = layer.hasAudio;
      } else if (caps.ffprobeAvailable) {
        const probed = await probeMediaMetadata(resolved.filePath);
        layerHasAudio[layer.id] = probed.hasAudio || layer.kind === 'audio';
      } else {
        layerHasAudio[layer.id] = layer.kind === 'audio';
      }
    }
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

  const physicsFxTags = project.vfx?.physicsFx ?? [];
  const fxSet = new Set(physicsFxTags);
  const simSettings = normalizeSimSettings(project.vfx?.simulations);
  const useSimOverlay = hasOverlaySimulations(simSettings);
  const usePixelSort = hasPixelSorting(simSettings);
  const usePixelFx = hasPixelBufferFx(physicsFxTags);
  const usePostFramePass = usePixelSort || usePixelFx;
  const useTwoPassCodec = hasTwoPassVfx(physicsFxTags);
  const simSize = getSimRenderSize(project.width, project.height);
  const pass1OutputPath = usePostFramePass || useTwoPassCodec
    ? path.join(rendersDir(), `.pass1-${jobId}.mp4`)
    : outputPath;
  const pass2OutputPath = usePostFramePass && useTwoPassCodec
    ? path.join(rendersDir(), `.pass2-${jobId}.mp4`)
    : outputPath;
  const tempFilesToClean: string[] = [];
  if (pass1OutputPath !== outputPath) tempFilesToClean.push(pass1OutputPath);
  if (pass2OutputPath !== outputPath) tempFilesToClean.push(pass2OutputPath);

  // Global Audio-Reactive Bridge (FFmpeg mono 44.1 kHz f32le PCM -> FFT bands)
  const audioSourcePath = primaryAudioFile ?? bgmAudioFile;
  let audioFrames: AudioReactiveFrameFeatures[] | undefined;
  const totalFrames = Math.max(1, Math.ceil(project.durationSec * project.fps));
  if (simSettings.audioReactive && audioSourcePath && (useSimOverlay || usePostFramePass)) {
    audioFrames = await extractAudioReactiveFeatures(audioSourcePath, project.fps, totalFrames);
    if (audioFrames.length > 0) {
      recordStreamInjectEvent({
        severity: 'info',
        stage: 'AudioFFT',
        message: `Extracted ${audioFrames.length} FFT audio-reactive frames (${project.fps} fps, 44.1 kHz mono PCM)`,
      });
    } else {
      audioFrames = undefined;
      recordStreamInjectEvent({
        severity: 'warn',
        stage: 'AudioFFT',
        message: 'Could not decode PCM audio for FFT modulation; running simulations without audio reactivity.',
      });
    }
  }

  const videoEncoder: 'libx264' | 'mpeg4' = caps.encoders.libx264 ? 'libx264' : 'mpeg4';
  const { args, filterComplex } = buildStreamInjectFfmpegArgs(project, {
    layerFiles,
    layerHasAudio,
    primaryAudioFile,
    bgmAudioFile,
    srtFilePath,
    outputPath: pass1OutputPath,
    videoEncoder,
    supportsDrawtext: caps.filters.drawtext,
    fontFile: streamInjectDrawtextFontFile(),
    supportsSubtitles: caps.filters.subtitles,
    supportsSidechain: caps.filters.sidechaincompress,
    ...(useSimOverlay ? { simOverlayPipe: simSize } : {}),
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

  const simLabels = simSettings.enabled.length ? ` · sims: ${simSettings.enabled.join(', ')}` : '';
  const fxLabel = physicsFxTags.length ? ` · fx: ${physicsFxTags.length}` : '';
  recordStreamInjectEvent({
    severity: 'info',
    stage: 'Render',
    message: `Started headless FFmpeg render (${project.width}×${project.height}, ${project.fps} fps, ${project.durationSec}s, ${videoEncoder}${fxLabel}${simLabels})`,
    detail: `Job ${jobId.slice(0, 8)}`,
  });

  const startedMs = Date.now();

  try {
    await new Promise<void>((resolve, reject) => {
      const child = spawn(ffmpegBinary(), args, {
        stdio: [useSimOverlay ? 'pipe' : 'ignore', 'ignore', 'pipe'],
      });
      trackJobProcess(jobId, child);
      let stderr = '';
      let settled = false;
      const finish = (err?: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        untrackJobProcess(jobId, child);
        if (err) reject(err);
        else resolve();
      };

      const timer = setTimeout(() => {
        child.kill('SIGKILL');
        finish(new Error(`Render timed out after ${RENDER_TIMEOUT_MS / 1000}s.`));
      }, RENDER_TIMEOUT_MS);

      child.stderr?.on('data', (chunk: Buffer) => {
        if (stderr.length < 4000) stderr += chunk.toString('utf8');
      });
      child.on('error', (err) => finish(err));
      child.on('close', (code, signal) => {
        if (job.status === 'cancelled') {
          finish(new Error('Render cancelled by user.'));
          return;
        }
        if (code === 0) finish();
        else finish(new Error(`FFmpeg exited with code ${code ?? signal}: ${stderr.trim().slice(0, 300) || 'unknown error'}`));
      });

      // Stream deterministic RGBA physics overlay frames into FFmpeg stdin when active
      if (useSimOverlay && child.stdin) {
        child.stdin.on('error', () => {
          // Ignore EPIPE when FFmpeg closes early (handled by close event).
        });
        void (async () => {
          const frameBuf = Buffer.allocUnsafe(simSize.width * simSize.height * 4);
          const session = new StreamInjectSimulationSession(simSize.width, simSize.height);
          session.reset(simSettings);
          recordStreamInjectEvent({
            severity: 'info',
            stage: 'PhysicsSim',
            message: `Streaming ${totalFrames} RGBA frames (${simSize.width}×${simSize.height}) for ${simSettings.enabled.filter((t) => t !== 'pixel_sorting').join(', ')}${audioFrames ? ' [audio-reactive]' : ''}`,
          });
          for (let f = 0; f < totalFrames; f++) {
            if (settled || job.status === 'cancelled' || child.stdin!.destroyed) break;
            const audio = audioFrames && f < audioFrames.length ? audioFrames[f] : undefined;
            session.renderOverlayFrame(frameBuf, f / project.fps, simSettings, audio);
            const ok = child.stdin!.write(frameBuf);
            if (!ok) {
              await new Promise<void>((resDrain) => {
                const onDone = () => {
                  child.stdin?.off('drain', onDone);
                  child.stdin?.off('close', onDone);
                  child.stdin?.off('error', onDone);
                  resDrain();
                };
                child.stdin?.once('drain', onDone);
                child.stdin?.once('close', onDone);
                child.stdin?.once('error', onDone);
              });
            }
          }
          if (!child.stdin!.destroyed) {
            child.stdin!.end();
          }
        })();
      }
    });

    // Optional Pass 2: Unified RGBA Pixel-Buffer FX & Luminance Pixel Sorting
    if (usePostFramePass) {
      const activeBufferFx = physicsFxTags.filter((t) => PIXEL_BUFFER_FX_TAGS.has(t));
      const stages = [
        ...(activeBufferFx.length ? [`fx: ${activeBufferFx.join(', ')}`] : []),
        ...(usePixelSort ? [`pixel_sorting (${simSettings.pixelSortDirection}, thr ${simSettings.pixelSortThreshold.toFixed(2)})`] : []),
      ];
      recordStreamInjectEvent({
        severity: 'info',
        stage: 'PixelBufferFX',
        message: `Running 2-pass RGBA buffer pass (${simSize.width}×${simSize.height}) — ${stages.join(' + ')}`,
      });
      await runPostFrameBufferPass({
        job,
        project,
        physicsFxTags,
        simSettings,
        usePixelSort,
        usePixelFx,
        bufferSize: simSize,
        inputMp4Path: pass1OutputPath,
        outputMp4Path: pass2OutputPath,
        videoEncoder,
        audioFrames,
      });
    }

    // Optional Pass 3: 2-pass codec motion-vector overlay and/or bitstream macroblock datamosh
    if (useTwoPassCodec) {
      const codecInput = usePostFramePass ? pass2OutputPath : pass1OutputPath;
      const runMosh = fxSet.has('bitstream_datamosh');
      const runMv = fxSet.has('motion_vectors');
      recordStreamInjectEvent({
        severity: 'info',
        stage: 'CodecPass',
        message: `Running codec pass: ${[runMosh ? 'bitstream_datamosh' : '', runMv ? 'motion_vectors' : ''].filter(Boolean).join(' + ')}`,
      });
      await runCodecMotionOrMoshPass({
        job,
        project,
        inputMp4Path: codecInput,
        outputMp4Path: outputPath,
        videoEncoder,
        runMosh,
        runMotionVectors: runMv,
        tempFilesToClean,
      });
    }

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
    for (const tmpPath of tempFilesToClean) {
      await fs.promises.rm(tmpPath, { force: true }).catch(() => undefined);
    }
  }

  return job;
}

async function extractAudioReactiveFeatures(
  audioFilePath: string,
  fps: number,
  totalFrames: number,
): Promise<AudioReactiveFrameFeatures[]> {
  const sampleRate = 44100;
  try {
    const pcmBuf = await new Promise<Buffer>((resolve, reject) => {
      const chunks: Buffer[] = [];
      let totalBytes = 0;
      const maxBytes = 64 * 1024 * 1024;
      const child = spawn(
        ffmpegBinary(),
        [
          '-hide_banner',
          '-loglevel', 'error',
          '-i', audioFilePath,
          '-vn',
          '-f', 'f32le',
          '-ac', '1',
          '-ar', String(sampleRate),
          'pipe:1',
        ],
        { stdio: ['ignore', 'pipe', 'ignore'] },
      );
      const timer = setTimeout(() => {
        child.kill('SIGKILL');
        reject(new Error('Audio FFT extraction timed out'));
      }, 20_000);
      child.stdout.on('data', (chunk: Buffer) => {
        if (totalBytes + chunk.length <= maxBytes) {
          chunks.push(chunk);
          totalBytes += chunk.length;
        }
      });
      child.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        if (code === 0) resolve(Buffer.concat(chunks));
        else reject(new Error(`Audio PCM extraction exited with code ${code}`));
      });
    });

    if (pcmBuf.length < 4) return [];
    const sampleCount = Math.floor(pcmBuf.length / 4);
    const samples = new Float32Array(sampleCount);
    for (let i = 0; i < sampleCount; i++) {
      samples[i] = pcmBuf.readFloatLE(i * 4);
    }
    return computeAudioReactiveFrames(samples, sampleRate, fps, totalFrames);
  } catch {
    return [];
  }
}

async function runPostFrameBufferPass(params: {
  job: StreamInjectRenderJob;
  project: StreamInjectProject;
  physicsFxTags: NonNullable<StreamInjectProject['vfx']>['physicsFx'];
  simSettings: ReturnType<typeof normalizeSimSettings>;
  usePixelSort: boolean;
  usePixelFx: boolean;
  bufferSize: { width: number; height: number };
  inputMp4Path: string;
  outputMp4Path: string;
  videoEncoder: 'libx264' | 'mpeg4';
  audioFrames?: AudioReactiveFrameFeatures[];
}): Promise<void> {
  const {
    job,
    project,
    physicsFxTags,
    simSettings,
    usePixelSort,
    usePixelFx,
    bufferSize,
    inputMp4Path,
    outputMp4Path,
    videoEncoder,
    audioFrames,
  } = params;
  const frameBytes = bufferSize.width * bufferSize.height * 4;
  const pixelFxSession = usePixelFx ? new StreamInjectPixelFxSession(bufferSize.width, bufferSize.height) : null;
  const decArgs = [
    '-hide_banner',
    '-loglevel', 'error',
    '-i', inputMp4Path,
    '-vf', `scale=${bufferSize.width}:${bufferSize.height}:flags=bilinear`,
    '-f', 'rawvideo',
    '-pix_fmt', 'rgba',
    'pipe:1',
  ];
  const encArgs = [
    '-y',
    '-hide_banner',
    '-loglevel', 'error',
    '-f', 'rawvideo',
    '-pix_fmt', 'rgba',
    '-s', `${bufferSize.width}x${bufferSize.height}`,
    '-r', String(project.fps),
    '-i', 'pipe:0',
    '-i', inputMp4Path,
    '-map', '0:v',
    '-map', '1:a?',
    '-vf', `scale=${project.width}:${project.height}:flags=bilinear`,
    ...(videoEncoder === 'libx264'
      ? ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p']
      : ['-c:v', 'mpeg4', '-q:v', '5', '-pix_fmt', 'yuv420p']),
    '-c:a', 'copy',
    '-movflags', '+faststart',
    outputMp4Path,
  ];

  await new Promise<void>((resolve, reject) => {
    const decoder = spawn(ffmpegBinary(), decArgs, { stdio: ['ignore', 'pipe', 'pipe'] });
    const encoder = spawn(ffmpegBinary(), encArgs, { stdio: ['pipe', 'ignore', 'pipe'] });
    trackJobProcess(job.id, decoder);
    trackJobProcess(job.id, encoder);

    let decErr = '';
    let encErr = '';
    let decCode: number | null = null;
    let encCode: number | null = null;
    let settled = false;

    const cleanup = (err?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      untrackJobProcess(job.id, decoder);
      untrackJobProcess(job.id, encoder);
      if (err) {
        decoder.kill('SIGKILL');
        encoder.kill('SIGKILL');
        reject(err);
      } else {
        resolve();
      }
    };

    const timer = setTimeout(() => {
      cleanup(new Error(`Pixel-buffer FX pass timed out after ${RENDER_TIMEOUT_MS / 1000}s.`));
    }, RENDER_TIMEOUT_MS);

    decoder.stderr.on('data', (c: Buffer) => {
      if (decErr.length < 2000) decErr += c.toString('utf8');
    });
    encoder.stderr.on('data', (c: Buffer) => {
      if (encErr.length < 2000) encErr += c.toString('utf8');
    });
    encoder.stdin.on('error', () => {
      // Handled by encoder close event.
    });

    const frameBuf = Buffer.allocUnsafe(frameBytes);
    let fill = 0;
    let frameIndex = 0;

    decoder.stdout.on('data', (chunk: Buffer) => {
      if (settled || job.status === 'cancelled') return;
      let offset = 0;
      while (offset < chunk.length) {
        const take = Math.min(frameBytes - fill, chunk.length - offset);
        chunk.copy(frameBuf, fill, offset, offset + take);
        fill += take;
        offset += take;
        if (fill === frameBytes) {
          fill = 0;
          const tSec = frameIndex / Math.max(1, project.fps);
          const audio = audioFrames && frameIndex < audioFrames.length ? audioFrames[frameIndex] : undefined;
          if (pixelFxSession && physicsFxTags?.length) {
            pixelFxSession.applyStack(frameBuf, physicsFxTags, tSec, audio);
          }
          if (usePixelSort) {
            const audioGain = simSettings.audioReactiveGain ?? 1;
            const modThreshold = audio
              ? Math.max(0.12, Math.min(0.92, simSettings.pixelSortThreshold - audio.bass * 0.18 * audioGain))
              : simSettings.pixelSortThreshold;
            applyPixelSortingInPlace(frameBuf, bufferSize.width, bufferSize.height, {
              direction: simSettings.pixelSortDirection,
              threshold: modThreshold,
              intensity: simSettings.intensity,
              timeSec: tSec,
              speed: simSettings.speed,
            });
          }
          frameIndex++;
          if (!encoder.stdin.destroyed) {
            const ok = encoder.stdin.write(frameBuf);
            if (!ok) {
              decoder.stdout.pause();
              encoder.stdin.once('drain', () => {
                if (!settled && !decoder.stdout.destroyed) decoder.stdout.resume();
              });
            }
          }
        }
      }
    });

    const checkDone = () => {
      if (decCode === null || encCode === null) return;
      if (job.status === 'cancelled') {
        cleanup(new Error('Render cancelled by user.'));
        return;
      }
      if (decCode === 0 && encCode === 0) cleanup();
      else {
        const detail = (encErr || decErr).trim().slice(0, 300) || `decode=${decCode} encode=${encCode}`;
        cleanup(new Error(`Pixel-buffer FX pass failed: ${detail}`));
      }
    };

    decoder.on('error', (err) => cleanup(err));
    encoder.on('error', (err) => cleanup(err));
    decoder.on('close', (code) => {
      decCode = code ?? 1;
      if (!encoder.stdin.destroyed) encoder.stdin.end();
      checkDone();
    });
    encoder.on('close', (code) => {
      encCode = code ?? 1;
      checkDone();
    });
  });
}

async function runCodecFfmpeg(job: StreamInjectRenderJob, args: string[], label: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(ffmpegBinary(), args, { stdio: ['ignore', 'ignore', 'pipe'] });
    trackJobProcess(job.id, child);
    let stderr = '';
    let settled = false;
    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      untrackJobProcess(job.id, child);
      if (err) reject(err);
      else resolve();
    };
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      finish(new Error(`${label} timed out after ${RENDER_TIMEOUT_MS / 1000}s.`));
    }, RENDER_TIMEOUT_MS);
    child.stderr?.on('data', (c: Buffer) => {
      if (stderr.length < 2000) stderr += c.toString('utf8');
    });
    child.on('error', (err) => finish(err));
    child.on('close', (code, signal) => {
      if (job.status === 'cancelled') finish(new Error('Render cancelled by user.'));
      else if (code === 0) finish();
      else finish(new Error(`${label} failed (${code ?? signal}): ${stderr.trim().slice(0, 260) || 'unknown error'}`));
    });
  });
}

async function runCodecMotionOrMoshPass(params: {
  job: StreamInjectRenderJob;
  project: StreamInjectProject;
  inputMp4Path: string;
  outputMp4Path: string;
  videoEncoder: 'libx264' | 'mpeg4';
  runMosh: boolean;
  runMotionVectors: boolean;
  tempFilesToClean: string[];
}): Promise<void> {
  const { job, project, inputMp4Path, outputMp4Path, videoEncoder, runMosh, runMotionVectors, tempFilesToClean } = params;
  let currentPath = inputMp4Path;

  const encodeFlags =
    videoEncoder === 'libx264'
      ? ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p']
      : ['-c:v', 'mpeg4', '-q:v', '5', '-pix_fmt', 'yuv420p'];

  if (runMosh) {
    const moshIntermediate = path.join(rendersDir(), `.mosh-${job.id}.avi`);
    tempFilesToClean.push(moshIntermediate);
    const moshOut = runMotionVectors ? path.join(rendersDir(), `.mosh-out-${job.id}.mp4`) : outputMp4Path;
    if (moshOut !== outputMp4Path) tempFilesToClean.push(moshOut);

    // Long-GOP low-bitrate MPEG4 macroblock smear (portable across FFmpeg builds without bsf noise=drop)
    await runCodecFfmpeg(
      job,
      [
        '-y', '-hide_banner', '-loglevel', 'error',
        '-i', currentPath,
        '-c:v', 'mpeg4',
        '-g', '999',
        '-keyint_min', '999',
        '-sc_threshold', '0',
        '-q:v', '22',
        '-an',
        moshIntermediate,
      ],
      'Bitstream datamosh encode',
    );
    await runCodecFfmpeg(
      job,
      [
        '-y', '-hide_banner', '-loglevel', 'error',
        '-i', moshIntermediate,
        '-i', currentPath,
        '-map', '0:v',
        '-map', '1:a?',
        '-vf', 'lagfun=decay=0.9,chromashift=cbh=6:crh=-6,format=yuv420p',
        ...encodeFlags,
        '-c:a', 'copy',
        '-movflags', '+faststart',
        moshOut,
      ],
      'Bitstream datamosh composite',
    );
    currentPath = moshOut;
  }

  if (runMotionVectors) {
    const mvSource = path.join(rendersDir(), `.mv-${job.id}.avi`);
    tempFilesToClean.push(mvSource);
    await runCodecFfmpeg(
      job,
      [
        '-y', '-hide_banner', '-loglevel', 'error',
        '-i', currentPath,
        '-c:v', 'mpeg4',
        '-q:v', '5',
        '-g', String(Math.max(12, project.fps)),
        '-an',
        mvSource,
      ],
      'Motion-vector analysis encode',
    );
    await runCodecFfmpeg(
      job,
      [
        '-y', '-hide_banner', '-loglevel', 'error',
        '-flags2', '+export_mvs',
        '-i', mvSource,
        '-i', currentPath,
        '-map', '0:v',
        '-map', '1:a?',
        '-vf', 'codecview=mv=pf+bf+bb,format=yuv420p',
        ...encodeFlags,
        '-c:a', 'copy',
        '-movflags', '+faststart',
        outputMp4Path,
      ],
      'Motion-vector overlay render',
    );
  }
}

export function cancelStreamInjectJob(jobId: string): boolean {
  const job = jobs.find((j) => j.id === jobId);
  if (!job || job.status !== 'running') return false;
  const procs = activeProcesses.get(jobId);
  if (!procs || procs.length === 0) return false;
  job.status = 'cancelled';
  for (const child of procs) {
    try {
      child.kill('SIGTERM');
    } catch {
      // Process may already have exited.
    }
  }
  return true;
}

export function registerStreamInjectServices(app: Express, deps: StreamInjectServicesDeps): void {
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

  app.post(
    '/api/stream-inject/upload',
    express.raw({ type: 'multipart/form-data', limit: '160mb' }),
    async (req, res) => {
      if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'StreamInject is available only on this PC.' });
      res.setHeader('Cache-Control', 'no-store');
      const contentType = String(req.headers['content-type'] || '');
      if (!Buffer.isBuffer(req.body) || !contentType.toLowerCase().includes('multipart/form-data')) {
        return res.status(400).json({ error: 'Expected multipart/form-data media upload.' });
      }
      let parsed: ParsedStreamInjectMultipart;
      try {
        parsed = parseStreamInjectMultipart(req.body, contentType);
      } catch (err) {
        return res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid multipart upload.' });
      }
      if (!parsed.file) {
        return res.status(400).json({ error: 'No media file provided.' });
      }

      let validated: ReturnType<typeof validateUploadedMediaFile>;
      try {
        validated = validateUploadedMediaFile(parsed.file.filename, parsed.file.contentType, parsed.file.data);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Media validation failed.';
        const status = /limit/i.test(msg) ? 413 : 400;
        recordStreamInjectEvent({ severity: 'warn', stage: 'Upload', message: `Rejected upload: ${msg}` });
        return res.status(status).json({ error: msg });
      }

      const rawProjDur = Number(parsed.fields.projectDurationSec);
      const projectDurationSec = Number.isFinite(rawProjDur) && rawProjDur >= 1 ? Math.min(300, rawProjDur) : 6;
      const uploadFolder = uploadsDir();
      await fs.promises.mkdir(uploadFolder, { recursive: true });
      const storedName = `${crypto.randomUUID()}${validated.ext}`;
      const targetPath = path.join(uploadFolder, storedName);
      let written = false;

      try {
        await fs.promises.writeFile(targetPath, parsed.file.data, { flag: 'wx' });
        written = true;
        const realDir = await fs.promises.realpath(uploadFolder);
        const realTarget = await fs.promises.realpath(targetPath);
        const relUpload = path.relative(realDir, realTarget);
        if (relUpload === '' || relUpload === '..' || relUpload.startsWith('..' + path.sep) || path.isAbsolute(relUpload)) {
          throw new Error('Upload confinement check failed.');
        }

        const caps = await probeStreamInjectCapabilities();
        const probed = caps.ffprobeAvailable
          ? await probeMediaMetadata(realTarget)
          : { durationSec: null, width: null, height: null, hasAudio: false, hasVideo: false };

        const metadata: StreamInjectMediaMetadata = {
          mediaFamily: validated.rule.family,
          mimeType: validated.rule.mimeType,
          extension: validated.ext,
          sizeBytes: parsed.file.data.length,
          durationSec: probed.durationSec,
          width: probed.width,
          height: probed.height,
          hasAudio: validated.rule.family === 'audio' ? true : probed.hasAudio,
          hasVideo: validated.rule.family === 'video' ? true : probed.hasVideo,
        };

        const displayName = path.basename(validated.safeBaseName, validated.ext).slice(0, 80) || validated.safeBaseName;
        const asset = await registerCreativeAssetFile(realTarget, realDir, {
          name: displayName,
          mediaFamily: validated.rule.family,
          origin: 'imported',
          source: { studio: 'stream-inject', operation: 'upload' },
          technical: {
            ...(metadata.width !== null ? { width: metadata.width } : {}),
            ...(metadata.height !== null ? { height: metadata.height } : {}),
            ...(metadata.durationSec !== null ? { durationMs: Math.round(metadata.durationSec * 1000) } : {}),
            hasAudio: metadata.hasAudio,
          },
          licensing: {
            status: 'unverified',
            warning: 'Imported local media file. Confirm usage rights before publishing or commercial distribution.',
          },
          originalFileName: validated.safeBaseName,
        });

        const defaultEndSec =
          metadata.durationSec !== null
            ? Math.round(Math.max(0.1, Math.min(projectDurationSec, metadata.durationSec)) * 1000) / 1000
            : projectDurationSec;

        const layerDefaults: StreamInjectUploadLayerDefaults = {
          kind: validated.rule.family,
          track: validated.rule.family === 'audio' ? 'audio' : 'media',
          startSec: 0,
          endSec: defaultEndSec,
          inPointSec: 0,
          ...(metadata.durationSec !== null ? { sourceDurationSec: metadata.durationSec } : {}),
          audioGain: 1,
          hasAudio: metadata.hasAudio,
          mediaMimeType: metadata.mimeType,
          originalFileName: validated.safeBaseName,
        };

        recordStreamInjectEvent({
          severity: 'success',
          stage: 'Upload',
          message: `Uploaded ${validated.safeBaseName} (${metadata.mediaFamily}, ${Math.round(metadata.sizeBytes / 1024)} KB${metadata.durationSec !== null ? `, ${metadata.durationSec.toFixed(2)}s` : ''})`,
        });

        return res.status(201).json({ asset, metadata, layerDefaults });
      } catch (err) {
        if (written) {
          await fs.promises.rm(targetPath, { force: true }).catch(() => undefined);
        }
        const msg = err instanceof Error ? err.message : 'Failed to store uploaded media.';
        recordStreamInjectEvent({ severity: 'error', stage: 'Upload', message: `Upload failed: ${msg}` });
        return res.status(500).json({ error: msg });
      }
    },
  );

  app.post('/api/stream-inject/preview-filtergraph', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'StreamInject is available only on this PC.' });
    const caps = await probeStreamInjectCapabilities();
    const project = sanitizeStreamInjectProject(req.body);
    const layerFiles: Record<string, string> = {};
    const layerHasAudio: Record<string, boolean> = {};
    for (const layer of project.layers) {
      if (layer.visible && layer.assetRef) {
        layerFiles[layer.id] = `<asset:${layer.assetRef.assetId}@v${layer.assetRef.version}>`;
        if (layer.kind === 'audio') {
          layerHasAudio[layer.id] = true;
        } else if (layer.kind === 'video' && typeof layer.hasAudio === 'boolean') {
          layerHasAudio[layer.id] = layer.hasAudio;
        }
      }
    }
    const graph = buildStreamInjectFiltergraph(project, {
      layerFiles,
      layerHasAudio,
      primaryAudioFile: project.audio.primaryTrack ? `<asset:${project.audio.primaryTrack.assetId}@v${project.audio.primaryTrack.version}>` : undefined,
      bgmAudioFile: project.audio.bgmTrack ? `<asset:${project.audio.bgmTrack.assetId}@v${project.audio.bgmTrack.version}>` : undefined,
      srtFilePath: project.captions.length > 0 ? '<captions.srt>' : undefined,
      supportsDrawtext: caps.filters.drawtext,
      fontFile: streamInjectDrawtextFontFile(),
      supportsSubtitles: caps.filters.subtitles,
      supportsSidechain: caps.filters.sidechaincompress,
      ...(hasOverlaySimulations(project.vfx?.simulations)
        ? { simOverlayPipe: getSimRenderSize(project.width, project.height) }
        : {}),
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
      return res.status(job.status === 'completed' ? 200 : job.status === 'cancelled' ? 409 : 500).json({ job });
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
    const relRender = realTarget ? path.relative(resolvedDir, realTarget) : '..';
    if (!realTarget || relRender === '' || relRender === '..' || relRender.startsWith('..' + path.sep) || path.isAbsolute(relRender)) {
      return res.status(403).json({ error: 'Invalid render output path.' });
    }
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Content-Disposition', `attachment; filename="${path.basename(job.outputFileName)}"`);
    return res.sendFile(realTarget);
  });

  registerStreamInjectMasterServices(app, deps);
}
