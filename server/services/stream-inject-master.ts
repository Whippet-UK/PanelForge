import { execFile, spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import type { Express, Request } from 'express';
import type {
  MasterAssemblyEvent,
  MasterAssemblyJob,
  MasterAudioTrack,
  MasterOverlay,
  MasterOverlayAnchor,
  MasterPlaybackMode,
  MasterProject,
  MasterSegment,
  MasterSubtitle,
  MasterTransitionType,
  ProbedMasterMedia,
  ShowPackageTemplate,
} from '../../src/types/streamInjectMaster.ts';
import { sanitizeStreamInjectProject } from './stream-inject-engine.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const execFileAsync = promisify(execFile);

const VALID_TRANSITIONS = new Set<MasterTransitionType>([
  'cut',
  'crossfade',
  'dip_to_black',
  'dip_to_white',
  'wipe_left',
  'wipe_right',
]);
const VALID_ANCHORS = new Set<MasterOverlayAnchor>(['segment_start', 'segment_end']);
const VALID_PLAYBACK_MODES = new Set<MasterPlaybackMode>(['once', 'loop', 'freeze_last']);

const ALLOWED_STREAM_EXTENSIONS: Record<string, { family: 'video' | 'audio' | 'image' | 'subtitle'; mime: string }> = {
  '.mp4': { family: 'video', mime: 'video/mp4' },
  '.m4v': { family: 'video', mime: 'video/mp4' },
  '.mov': { family: 'video', mime: 'video/quicktime' },
  '.webm': { family: 'video', mime: 'video/webm' },
  '.mkv': { family: 'video', mime: 'video/x-matroska' },
  '.avi': { family: 'video', mime: 'video/x-msvideo' },
  '.wav': { family: 'audio', mime: 'audio/wav' },
  '.mp3': { family: 'audio', mime: 'audio/mpeg' },
  '.ogg': { family: 'audio', mime: 'audio/ogg' },
  '.m4a': { family: 'audio', mime: 'audio/mp4' },
  '.flac': { family: 'audio', mime: 'audio/flac' },
  '.aac': { family: 'audio', mime: 'audio/aac' },
  '.opus': { family: 'audio', mime: 'audio/opus' },
  '.png': { family: 'image', mime: 'image/png' },
  '.jpg': { family: 'image', mime: 'image/jpeg' },
  '.jpeg': { family: 'image', mime: 'image/jpeg' },
  '.webp': { family: 'image', mime: 'image/webp' },
  '.gif': { family: 'image', mime: 'image/gif' },
  '.bmp': { family: 'image', mime: 'image/bmp' },
  '.srt': { family: 'subtitle', mime: 'text/plain; charset=utf-8' },
  '.vtt': { family: 'subtitle', mime: 'text/vtt; charset=utf-8' },
  '.ass': { family: 'subtitle', mime: 'text/plain; charset=utf-8' },
};

const BROWSER_FRIENDLY_CONTAINERS = new Set(['.mp4', '.m4v', '.webm', '.mov', '.wav', '.mp3', '.ogg', '.m4a', '.aac', '.flac', '.opus']);
const BROWSER_FRIENDLY_VIDEO_CODECS = new Set(['h264', 'vp8', 'vp9', 'av1']);

function clamp(n: number, min: number, max: number, fallback: number): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function evenDim(n: number, min: number, max: number, fallback: number): number {
  const clamped = Math.round(clamp(n, min, max, fallback));
  return clamped % 2 === 0 ? clamped : Math.max(min, clamped - 1);
}

function safeId(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return cleaned || fallback;
}

function safeHex(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed : fallback;
}

function safePathString(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  if (/[\u0000-\u001f\u007f]/.test(raw)) return '';
  return raw.trim().slice(0, 1024);
}

function ffprobeBinary(): string {
  return (process.env.FFPROBE_BIN || 'ffprobe').trim() || 'ffprobe';
}

function parseFrameRate(raw?: string): number | null {
  if (!raw || typeof raw !== 'string') return null;
  const parts = raw.split('/');
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (Number.isFinite(num) && Number.isFinite(den) && den > 0 && num > 0) {
      return Math.round((num / den) * 1000) / 1000;
    }
  }
  const val = Number(raw);
  return Number.isFinite(val) && val > 0 ? Math.round(val * 1000) / 1000 : null;
}

export async function validateLocalMediaPath(
  rawPath: unknown,
  allowedFamilies?: Array<'video' | 'audio' | 'image' | 'subtitle'>,
): Promise<{
  realPath: string;
  ext: string;
  family: 'video' | 'audio' | 'image' | 'subtitle';
  mime: string;
  sizeBytes: number;
}> {
  if (typeof rawPath !== 'string' || !rawPath.trim()) {
    throw new Error('Missing media file path.');
  }
  if (/[\u0000-\u001f\u007f]/.test(rawPath)) {
    throw new Error('Media path contains invalid control characters.');
  }
  const candidate = path.resolve(rawPath.trim());
  const ext = path.extname(candidate).toLowerCase();
  const rule = ALLOWED_STREAM_EXTENSIONS[ext];
  if (!rule) {
    throw new Error(`Unsupported media file extension "${ext || '(none)'}".`);
  }
  if (allowedFamilies && !allowedFamilies.includes(rule.family)) {
    throw new Error(`File type "${ext}" is not allowed for this operation.`);
  }
  const realPath = await fs.promises.realpath(candidate);
  const realExt = path.extname(realPath).toLowerCase();
  const realRule = ALLOWED_STREAM_EXTENSIONS[realExt];
  if (!realRule || (allowedFamilies && !allowedFamilies.includes(realRule.family))) {
    throw new Error(`Resolved target extension "${realExt || '(none)'}" is not an allowed media type.`);
  }
  const stat = await fs.promises.stat(realPath);
  if (!stat.isFile()) {
    throw new Error('Target path is not a regular file.');
  }
  return {
    realPath,
    ext: realExt,
    family: realRule.family,
    mime: realRule.mime,
    sizeBytes: stat.size,
  };
}

export async function probeMasterMediaFile(filePath: string): Promise<ProbedMasterMedia> {
  const checked = await validateLocalMediaPath(filePath);
  const ext = checked.ext;
  let durationSec: number | null = null;
  let width: number | null = null;
  let height: number | null = null;
  let fps: number | null = null;
  let codecName: string | null = null;
  let container: string | null = null;
  let hasAudio = false;
  let hasVideo = false;

  if (checked.family === 'video' || checked.family === 'audio' || checked.family === 'image') {
    try {
      const { stdout } = await execFileAsync(
        ffprobeBinary(),
        [
          '-v', 'error',
          '-show_entries', 'format=format_name,duration:stream=codec_type,codec_name,width,height,r_frame_rate,avg_frame_rate,duration',
          '-of', 'json',
          checked.realPath,
        ],
        { timeout: 10_000, maxBuffer: 1024 * 1024 },
      );
      const parsed = JSON.parse(stdout || '{}') as {
        format?: { format_name?: string; duration?: string | number };
        streams?: Array<{
          codec_type?: string;
          codec_name?: string;
          width?: number;
          height?: number;
          r_frame_rate?: string;
          avg_frame_rate?: string;
          duration?: string | number;
        }>;
      };
      container = typeof parsed.format?.format_name === 'string' ? parsed.format.format_name : ext.slice(1);
      const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
      const vStream = streams.find((s) => s.codec_type === 'video');
      const aStream = streams.find((s) => s.codec_type === 'audio');
      hasVideo = Boolean(vStream);
      hasAudio = Boolean(aStream);
      codecName = vStream?.codec_name ?? aStream?.codec_name ?? null;
      width = vStream && typeof vStream.width === 'number' && vStream.width > 0 ? Math.round(vStream.width) : null;
      height = vStream && typeof vStream.height === 'number' && vStream.height > 0 ? Math.round(vStream.height) : null;
      fps = parseFrameRate(vStream?.avg_frame_rate) ?? parseFrameRate(vStream?.r_frame_rate);
      const fDur = Number(parsed.format?.duration);
      const sDur = Number(vStream?.duration ?? aStream?.duration);
      if (Number.isFinite(fDur) && fDur > 0) durationSec = round3(fDur);
      else if (Number.isFinite(sDur) && sDur > 0) durationSec = round3(sDur);
    } catch {
      container = ext.slice(1);
    }
  }

  let browserCompatible = BROWSER_FRIENDLY_CONTAINERS.has(ext) || checked.family === 'image';
  let compatibilityNote: string | undefined;
  if (checked.family === 'video') {
    const codecLower = (codecName || '').toLowerCase();
    if (ext === '.mkv' || ext === '.avi') {
      browserCompatible = false;
      compatibilityNote = `${ext.toUpperCase()} container may require a lightweight H.264 proxy for live browser preview.`;
    } else if (codecLower && !BROWSER_FRIENDLY_VIDEO_CODECS.has(codecLower)) {
      browserCompatible = false;
      compatibilityNote = `Video codec "${codecName}" may not decode natively in HTML5 <video>; use a proxy preview or convert via FFmpeg.`;
    }
  }

  return {
    path: checked.realPath,
    sizeBytes: checked.sizeBytes,
    durationSec,
    width,
    height,
    fps,
    codecName,
    container,
    hasAudio,
    hasVideo,
    browserCompatible,
    ...(compatibilityNote ? { compatibilityNote } : {}),
  };
}

export function createDefaultMasterProject(id = 'master-default', name = 'Show Package'): MasterProject {
  return {
    schemaVersion: 1,
    id,
    name,
    projectSettings: {
      width: 1920,
      height: 1080,
      fps: 30,
      loudnessTargetLufs: -14,
    },
    segments: [],
    overlays: [],
    subtitles: [],
    audioTracks: [],
    updatedAt: new Date().toISOString(),
  };
}

function estimateSegmentDurationSec(seg: MasterSegment): number | null {
  if (seg.type === 'procedural' && seg.proceduralConfig) {
    return Math.max(0.5, seg.proceduralConfig.durationSec);
  }
  if (seg.type === 'video_file' && seg.videoConfig) {
    const start = seg.videoConfig.trimStartSec ?? 0;
    const end = seg.videoConfig.trimEndSec ?? seg.videoConfig.sourceDurationSec;
    if (end !== undefined && Number.isFinite(end) && end > start) {
      return end - start;
    }
  }
  return null;
}

export function sanitizeMasterProject(input: unknown, forcedId?: string): MasterProject {
  const base = createDefaultMasterProject(forcedId || 'master-default');
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const id = safeId(forcedId ?? raw.id, base.id);
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 120) : base.name;

  const rawSettings = (raw.projectSettings && typeof raw.projectSettings === 'object'
    ? raw.projectSettings
    : {}) as Record<string, unknown>;
  const projectSettings = {
    width: evenDim(Number(rawSettings.width), 320, 3840, 1920),
    height: evenDim(Number(rawSettings.height), 240, 3840, 1080),
    fps: Math.round(clamp(Number(rawSettings.fps), 15, 60, 30)),
    loudnessTargetLufs: Math.round(clamp(Number(rawSettings.loudnessTargetLufs), -28, -8, -14) * 10) / 10,
  };

  const rawSegments = Array.isArray(raw.segments) ? raw.segments : [];
  const segments: MasterSegment[] = rawSegments.slice(0, 64).map((entry, idx) => {
    const s = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    const type: MasterSegment['type'] = s.type === 'procedural' ? 'procedural' : 'video_file';
    const rawTrans = (s.transitionOut && typeof s.transitionOut === 'object'
      ? s.transitionOut
      : {}) as Record<string, unknown>;
    const transType = VALID_TRANSITIONS.has(String(rawTrans.type) as MasterTransitionType)
      ? (String(rawTrans.type) as MasterTransitionType)
      : 'cut';
    const transDur = transType === 'cut' ? 0 : round3(clamp(Number(rawTrans.durationSec), 0.1, 10, 0.5));

    const seg: MasterSegment = {
      id: safeId(s.id, `seg-${idx + 1}`),
      label: typeof s.label === 'string' && s.label.trim() ? s.label.trim().slice(0, 80) : `Segment ${idx + 1}`,
      type,
      transitionOut: {
        type: transType,
        durationSec: transDur,
      },
    };

    if (type === 'procedural') {
      seg.proceduralConfig = sanitizeStreamInjectProject(s.proceduralConfig, seg.id);
    } else {
      const vc = (s.videoConfig && typeof s.videoConfig === 'object' ? s.videoConfig : {}) as Record<string, unknown>;
      const srcDurRaw = Number(vc.sourceDurationSec);
      const sourceDurationSec =
        vc.sourceDurationSec !== undefined && Number.isFinite(srcDurRaw) && srcDurRaw > 0
          ? round3(clamp(srcDurRaw, 0.05, 86400, 0.05))
          : undefined;
      const trimStartSec = round3(clamp(Number(vc.trimStartSec), 0, sourceDurationSec ?? 86400, 0));
      const trimEndRaw = Number(vc.trimEndSec);
      const trimEndSec =
        vc.trimEndSec !== undefined && Number.isFinite(trimEndRaw) && trimEndRaw > trimStartSec
          ? round3(clamp(trimEndRaw, trimStartSec + 0.05, sourceDurationSec ?? 86400, trimStartSec + 0.05))
          : undefined;
      seg.videoConfig = {
        path: safePathString(vc.path),
        trimStartSec,
        ...(trimEndSec !== undefined ? { trimEndSec } : {}),
        volume: Math.round(clamp(Number(vc.volume), 0, 2, 1) * 100) / 100,
        ...(typeof vc.muted === 'boolean' ? { muted: vc.muted } : {}),
        ...(sourceDurationSec !== undefined ? { sourceDurationSec } : {}),
      };
    }
    return seg;
  });

  // Pre-flight clamping: transitionOut.durationSec <= 40% of shorter adjacent segment duration
  for (let i = 0; i < segments.length - 1; i++) {
    const a = segments[i];
    const b = segments[i + 1];
    if (a.transitionOut.type === 'cut' || a.transitionOut.durationSec <= 0) continue;
    const da = estimateSegmentDurationSec(a);
    const db = estimateSegmentDurationSec(b);
    const shorter = da !== null && db !== null ? Math.min(da, db) : da ?? db;
    if (shorter !== null && shorter > 0) {
      const maxAllowed = round3(Math.max(0.05, shorter * 0.4));
      if (a.transitionOut.durationSec > maxAllowed) {
        a.transitionOut.durationSec = maxAllowed;
      }
    }
  }

  const rawOverlays = Array.isArray(raw.overlays) ? raw.overlays : [];
  const overlays: MasterOverlay[] = rawOverlays.slice(0, 64).map((entry, idx) => {
    const o = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    const rawDespill = (o.despill && typeof o.despill === 'object' ? o.despill : null) as Record<string, unknown> | null;
    const targetRaw = typeof o.targetSegmentId === 'string' && o.targetSegmentId.trim() ? o.targetSegmentId.trim() : 'global';
    const targetSegmentId = targetRaw === 'global' ? 'global' : safeId(targetRaw, 'global');
    const anchorTo: MasterOverlayAnchor = VALID_ANCHORS.has(String(o.anchorTo) as MasterOverlayAnchor)
      ? (String(o.anchorTo) as MasterOverlayAnchor)
      : 'segment_start';
    const playbackMode: MasterPlaybackMode = VALID_PLAYBACK_MODES.has(String(o.playbackMode) as MasterPlaybackMode)
      ? (String(o.playbackMode) as MasterPlaybackMode)
      : 'once';
    return {
      id: safeId(o.id, `ov-${idx + 1}`),
      label: typeof o.label === 'string' && o.label.trim() ? o.label.trim().slice(0, 80) : `Overlay ${idx + 1}`,
      targetSegmentId,
      anchorTo,
      offsetSec: round3(clamp(Number(o.offsetSec), 0, 86400, 0)),
      ...(o.durationSec !== undefined && Number.isFinite(Number(o.durationSec))
        ? { durationSec: round3(clamp(Number(o.durationSec), 0.05, 86400, 3)) }
        : {}),
      path: safePathString(o.path),
      x: clamp(Number(o.x), 0, 1, 0.5),
      y: clamp(Number(o.y), 0, 1, 0.5),
      width: clamp(Number(o.width), 0.05, 1, 0.3),
      height: clamp(Number(o.height), 0.05, 1, 0.3),
      opacity: clamp(Number(o.opacity), 0.05, 1, 1),
      volume: o.volume !== undefined ? Math.round(clamp(Number(o.volume), 0, 2, 1) * 100) / 100 : undefined,
      ...(typeof o.muted === 'boolean' ? { muted: o.muted } : {}),
      fadeInSec: o.fadeInSec !== undefined ? round3(clamp(Number(o.fadeInSec), 0, 30, 0)) : undefined,
      fadeOutSec: o.fadeOutSec !== undefined ? round3(clamp(Number(o.fadeOutSec), 0, 30, 0)) : undefined,
      playbackMode,
      ...(rawDespill
        ? {
            despill: {
              enabled: Boolean(rawDespill.enabled),
              keyColorHex: safeHex(rawDespill.keyColorHex, '#00FF00'),
              similarity: clamp(Number(rawDespill.similarity), 0.01, 0.9, 0.25),
              blend: clamp(Number(rawDespill.blend), 0, 0.5, 0.08),
              despillStrength: clamp(Number(rawDespill.despillStrength), 0, 1, 0.5),
            },
          }
        : {}),
    };
  });

  const rawSubs = Array.isArray(raw.subtitles) ? raw.subtitles : [];
  const subtitles: MasterSubtitle[] = rawSubs.slice(0, 32).map((entry, idx) => {
    const s = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    const rawStyle = (s.style && typeof s.style === 'object' ? s.style : null) as Record<string, unknown> | null;
    const targetRaw = typeof s.targetSegmentId === 'string' && s.targetSegmentId.trim() ? s.targetSegmentId.trim() : 'global';
    return {
      id: safeId(s.id, `sub-${idx + 1}`),
      targetSegmentId: targetRaw === 'global' ? 'global' : safeId(targetRaw, 'global'),
      path: safePathString(s.path),
      enabled: s.enabled !== false,
      ...(rawStyle
        ? {
            style: {
              ...(typeof rawStyle.fontName === 'string' ? { fontName: rawStyle.fontName.trim().slice(0, 64) } : {}),
              ...(rawStyle.fontSize !== undefined ? { fontSize: Math.round(clamp(Number(rawStyle.fontSize), 12, 96, 36)) } : {}),
              ...(rawStyle.primaryColorHex ? { primaryColorHex: safeHex(rawStyle.primaryColorHex, '#FFFFFF') } : {}),
              ...(rawStyle.outlineColorHex ? { outlineColorHex: safeHex(rawStyle.outlineColorHex, '#000000') } : {}),
              ...(rawStyle.marginBottomPx !== undefined ? { marginBottomPx: Math.round(clamp(Number(rawStyle.marginBottomPx), 0, 400, 48)) } : {}),
            },
          }
        : {}),
    };
  });

  const rawAudio = Array.isArray(raw.audioTracks) ? raw.audioTracks : [];
  const audioTracks: MasterAudioTrack[] = rawAudio.slice(0, 32).map((entry, idx) => {
    const a = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    const targetRaw = typeof a.targetSegmentId === 'string' && a.targetSegmentId.trim() ? a.targetSegmentId.trim() : 'global';
    return {
      id: safeId(a.id, `aud-${idx + 1}`),
      ...(typeof a.label === 'string' && a.label.trim() ? { label: a.label.trim().slice(0, 80) } : {}),
      targetSegmentId: targetRaw === 'global' ? 'global' : safeId(targetRaw, 'global'),
      path: safePathString(a.path),
      startSec: round3(clamp(Number(a.startSec), 0, 86400, 0)),
      volume: Math.round(clamp(Number(a.volume), 0, 2, 1) * 100) / 100,
      ...(typeof a.muted === 'boolean' ? { muted: a.muted } : {}),
      fadeInSec: round3(clamp(Number(a.fadeInSec), 0, 30, 0)),
      fadeOutSec: round3(clamp(Number(a.fadeOutSec), 0, 30, 0)),
      autoDuck: Boolean(a.autoDuck),
    };
  });

  return {
    schemaVersion: 1,
    id,
    name,
    projectSettings,
    segments,
    overlays,
    subtitles,
    audioTracks,
    updatedAt: new Date().toISOString(),
  };
}

export function extractShowPackageTemplate(project: MasterProject): ShowPackageTemplate {
  const safe = sanitizeMasterProject(project, project.id);
  const videoSlots = safe.segments
    .filter((s) => s.type === 'video_file')
    .map((s) => ({
      segmentId: s.id,
      label: s.label,
      defaultVolume: s.videoConfig?.volume ?? 1,
      transitionOut: { ...s.transitionOut },
    }));

  return {
    schemaVersion: 1,
    templateId: `tpl-${safe.id}`,
    name: `${safe.name} Template`,
    projectSettings: { ...safe.projectSettings },
    videoSlots,
    segments: safe.segments.map((s) =>
      s.type === 'video_file'
        ? { id: s.id, label: s.label, type: s.type, transitionOut: { ...s.transitionOut }, videoSlot: true }
        : { ...s },
    ),
    overlays: safe.overlays.map((o) => ({ ...o })),
    subtitles: safe.subtitles.map((sub) => ({ ...sub, path: '' })),
    audioTracks: safe.audioTracks.map((a) => ({ ...a })),
    createdAt: new Date().toISOString(),
  };
}

export function instantiateShowPackageTemplate(
  template: ShowPackageTemplate,
  videoSlotPaths: Record<string, string>,
): MasterProject {
  const segments: MasterSegment[] = template.segments.map((s) => {
    if (s.type === 'procedural') {
      return {
        id: s.id,
        label: s.label,
        type: 'procedural',
        transitionOut: { ...s.transitionOut },
        proceduralConfig: s.proceduralConfig,
      };
    }
    const slotMeta = template.videoSlots.find((v) => v.segmentId === s.id);
    return {
      id: s.id,
      label: s.label,
      type: 'video_file',
      transitionOut: { ...s.transitionOut },
      videoConfig: {
        path: safePathString(videoSlotPaths[s.id] ?? ''),
        trimStartSec: 0,
        volume: slotMeta?.defaultVolume ?? 1,
      },
    };
  });

  return sanitizeMasterProject({
    id: `pkg-${crypto.randomBytes(4).toString('hex')}`,
    name: template.name.replace(/\s*Template$/i, '') || 'Show Package',
    projectSettings: template.projectSettings,
    segments,
    overlays: template.overlays,
    subtitles: template.subtitles,
    audioTracks: template.audioTracks,
  });
}

let activeMasterProject: MasterProject = createDefaultMasterProject();
const MAX_ASSEMBLY_JOBS = 20;
const assemblyJobs: MasterAssemblyJob[] = [];
const activeAssemblyProcs = new Map<string, ChildProcess>();

function assembliesDir(): string {
  const base = path.resolve(process.env.PANELFORGE_STREAM_INJECT_DIR || path.join(__dirname, 'storage', 'stream-inject'));
  return path.join(base, 'assemblies');
}

function assemblerScriptPath(): string {
  return path.join(__dirname, 'assembler.py');
}

function appendAssemblyEvent(job: MasterAssemblyJob, evt: Omit<MasterAssemblyEvent, 'timestamp'>): void {
  job.events.push({
    timestamp: new Date().toISOString(),
    stage: evt.stage.slice(0, 40),
    severity: evt.severity,
    message: evt.message.slice(0, 400),
    ...(evt.progress !== undefined ? { progress: Math.max(0, Math.min(1, evt.progress)) } : {}),
  });
  if (evt.progress !== undefined) {
    job.progress = Math.max(0, Math.min(1, evt.progress));
  }
  if (job.events.length > 120) {
    job.events.splice(0, job.events.length - 120);
  }
}

export async function runMasterAssembly(
  projectInput: MasterProject,
  options?: { proceduralRenders?: Record<string, string> },
): Promise<MasterAssemblyJob> {
  const project = sanitizeMasterProject(projectInput, projectInput.id);
  if (project.segments.length === 0) {
    throw new Error('Add at least one procedural or video segment before assembling.');
  }
  await fs.promises.mkdir(assembliesDir(), { recursive: true });
  const jobId = crypto.randomUUID();
  const outputFileName = `assembly-${project.id}-${Date.now()}.mp4`;
  const outputPath = path.join(assembliesDir(), outputFileName);
  const manifestPath = path.join(assembliesDir(), `.manifest-${jobId}.json`);
  await fs.promises.writeFile(manifestPath, JSON.stringify(project, null, 2), 'utf8');

  const job: MasterAssemblyJob = {
    id: jobId,
    projectId: project.id,
    projectName: project.name,
    status: 'running',
    progress: 0.02,
    createdAt: new Date().toISOString(),
    outputFileName,
    events: [],
  };
  assemblyJobs.unshift(job);
  if (assemblyJobs.length > MAX_ASSEMBLY_JOBS) assemblyJobs.splice(MAX_ASSEMBLY_JOBS);
  appendAssemblyEvent(job, {
    stage: 'Queue',
    severity: 'info',
    message: `Starting master assembly (${project.segments.length} segment(s), ${project.projectSettings.width}×${project.projectSettings.height} @ ${project.projectSettings.fps}fps)`,
    progress: 0.02,
  });

  const startedMs = Date.now();
  const pythonBin = process.platform === 'win32' ? 'python' : 'python3';
  const args = [
    assemblerScriptPath(),
    '--manifest', manifestPath,
    '--output', outputPath,
    '--ffmpeg-bin', (process.env.FFMPEG_BIN || 'ffmpeg').trim() || 'ffmpeg',
    '--ffprobe-bin', ffprobeBinary(),
    '--procedural-renders', JSON.stringify(options?.proceduralRenders ?? {}),
  ];

  try {
    await new Promise<void>((resolve, reject) => {
      const child = spawn(pythonBin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
      activeAssemblyProcs.set(jobId, child);
      let stdoutBuf = '';
      let stderrBuf = '';
      let settled = false;
      const finish = (err?: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        activeAssemblyProcs.delete(jobId);
        if (err) reject(err);
        else resolve();
      };
      const timer = setTimeout(() => {
        child.kill('SIGTERM');
        finish(new Error('Master assembly timed out after 5 minutes.'));
      }, 300_000);

      child.stdout.on('data', (chunk: Buffer) => {
        stdoutBuf += chunk.toString('utf8');
        const lines = stdoutBuf.split(/\r?\n/);
        stdoutBuf = lines.pop() ?? '';
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          try {
            const parsed = JSON.parse(trimmed) as { stage?: string; severity?: string; message?: string; progress?: number };
            const sev =
              parsed.severity === 'success' || parsed.severity === 'warn' || parsed.severity === 'error'
                ? parsed.severity
                : 'info';
            appendAssemblyEvent(job, {
              stage: String(parsed.stage || 'Assembler'),
              severity: sev,
              message: String(parsed.message || trimmed),
              ...(typeof parsed.progress === 'number' && Number.isFinite(parsed.progress) ? { progress: parsed.progress } : {}),
            });
          } catch {
            appendAssemblyEvent(job, { stage: 'Assembler', severity: 'info', message: trimmed });
          }
        }
      });
      child.stderr.on('data', (chunk: Buffer) => {
        if (stderrBuf.length < 4000) stderrBuf += chunk.toString('utf8');
      });
      child.on('error', (err) => finish(err));
      child.on('close', (code, signal) => {
        if (job.status === 'cancelled') {
          finish(new Error('Assembly cancelled by user.'));
        } else if (code === 0) {
          finish();
        } else {
          const lastErr = [...job.events].reverse().find((e) => e.severity === 'error')?.message;
          finish(new Error(lastErr || `assembler.py exited (${code ?? signal}): ${stderrBuf.trim().slice(0, 260) || 'unknown error'}`));
        }
      });
    });

    const stat = await fs.promises.stat(outputPath);
    if (!stat.isFile() || stat.size <= 0) {
      throw new Error('Assembly completed, but output MP4 is missing or empty.');
    }
    job.status = 'completed';
    job.progress = 1;
    job.finishedAt = new Date().toISOString();
    job.durationMs = Date.now() - startedMs;
    job.outputSizeBytes = stat.size;
  } catch (err) {
    if (job.status !== 'cancelled') job.status = 'failed';
    job.finishedAt = new Date().toISOString();
    job.durationMs = Date.now() - startedMs;
    job.error = err instanceof Error ? err.message : 'Master assembly failed.';
    appendAssemblyEvent(job, { stage: 'Error', severity: job.status === 'cancelled' ? 'warn' : 'error', message: job.error });
    await fs.promises.rm(outputPath, { force: true }).catch(() => undefined);
  } finally {
    await fs.promises.rm(manifestPath, { force: true }).catch(() => undefined);
  }
  return job;
}

async function pickFilesWithOsDialog(options: {
  multiple: boolean;
  family: 'media' | 'video' | 'audio' | 'image' | 'subtitle' | 'all';
}): Promise<string[]> {
  if (process.platform === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) {
    throw new Error('No desktop display detected for native OS file picker. Pass a local file path or browse a directory instead.');
  }
  const filterMap: Record<typeof options.family, Array<[string, string]>> = {
    video: [['Video Files', '*.mp4 *.mov *.mkv *.webm *.m4v *.avi'], ['All Files', '*.*']],
    audio: [['Audio Files', '*.wav *.mp3 *.ogg *.m4a *.flac *.aac *.opus'], ['All Files', '*.*']],
    image: [['Image Files', '*.png *.jpg *.jpeg *.webp *.gif *.bmp'], ['All Files', '*.*']],
    subtitle: [['Subtitle Files', '*.srt *.vtt *.ass'], ['All Files', '*.*']],
    media: [
      ['Media Files', '*.mp4 *.mov *.mkv *.webm *.m4v *.avi *.wav *.mp3 *.ogg *.m4a *.flac *.aac *.opus *.png *.jpg *.jpeg *.webp *.gif *.bmp'],
      ['All Files', '*.*'],
    ],
    all: [['Media & Subtitles', '*.mp4 *.mov *.mkv *.webm *.m4v *.avi *.wav *.mp3 *.ogg *.m4a *.flac *.aac *.opus *.png *.jpg *.jpeg *.webp *.gif *.bmp *.srt *.vtt *.ass'], ['All Files', '*.*']],
  };

  const script = [
    'import json, sys, tkinter as tk',
    'from tkinter import filedialog',
    'cfg = json.loads(sys.argv[1])',
    'root = tk.Tk()',
    'root.withdraw()',
    'root.attributes("-topmost", True)',
    'types = [(a, b) for a, b in cfg["filetypes"]]',
    'if cfg["multiple"]:',
    '    res = list(filedialog.askopenfilenames(filetypes=types))',
    'else:',
    '    one = filedialog.askopenfilename(filetypes=types)',
    '    res = [one] if one else []',
    'root.destroy()',
    'print(json.dumps({"paths": res}))',
  ].join('\n');

  const payload = JSON.stringify({ multiple: options.multiple, filetypes: filterMap[options.family] });
  const pythonBin = process.platform === 'win32' ? 'python' : 'python3';

  return new Promise<string[]>((resolve, reject) => {
    const child = spawn(pythonBin, ['-c', script, payload], { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGTERM');
      reject(new Error('File picker dialog timed out.'));
    }, 60_000);
    child.stdout.on('data', (c: Buffer) => {
      if (stdout.length < 65536) stdout += c.toString('utf8');
    });
    child.stderr.on('data', (c: Buffer) => {
      if (stderr.length < 4096) stderr += c.toString('utf8');
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(new Error(`Unable to launch native file picker: ${err.message}`));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        reject(new Error(`Native file picker exited (${code}): ${stderr.trim().slice(0, 220) || 'no display or tkinter unavailable'}`));
        return;
      }
      try {
        const parsed = JSON.parse(stdout.trim() || '{}') as { paths?: unknown };
        const list = Array.isArray(parsed.paths) ? parsed.paths.filter((p): p is string => typeof p === 'string' && p.length > 0) : [];
        resolve(list);
      } catch {
        reject(new Error('Native file picker returned unreadable output.'));
      }
    });
  });
}

export function registerStreamInjectMasterServices(
  app: Express,
  deps: { isLocalRequest: (req: Request) => boolean },
): void {
  // Zero-copy native OS multi-file picker (local desktop only)
  app.post('/api/system/pick-file', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local workstation access only.' });
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const multiple = Boolean(body.multiple);
    const rawFamily = String(body.family || 'media');
    const family =
      rawFamily === 'video' || rawFamily === 'audio' || rawFamily === 'image' || rawFamily === 'subtitle' || rawFamily === 'all'
        ? rawFamily
        : 'media';

    try {
      const picked = await pickFilesWithOsDialog({ multiple, family });
      const results: ProbedMasterMedia[] = [];
      for (const p of picked.slice(0, 64)) {
        try {
          results.push(await probeMasterMediaFile(p));
        } catch {
          // Skip unsupported or vanished files.
        }
      }
      return res.json({ paths: results.map((r) => r.path), files: results });
    } catch (err) {
      return res.status(501).json({ error: err instanceof Error ? err.message : 'Native file picker unavailable.' });
    }
  });

  // Safe local directory listing for headless/web fallback picking (media files & subdirectories only)
  app.post('/api/system/list-dir', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local workstation access only.' });
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const rawDir = safePathString(body.dir || process.cwd());
    if (!rawDir) return res.status(400).json({ error: 'Invalid directory path.' });
    try {
      const resolvedDir = await fs.promises.realpath(path.resolve(rawDir));
      const dirStat = await fs.promises.stat(resolvedDir);
      if (!dirStat.isDirectory()) return res.status(400).json({ error: 'Target path is not a directory.' });
      const entries = await fs.promises.readdir(resolvedDir, { withFileTypes: true });
      const dirs: Array<{ name: string; path: string }> = [];
      const files: Array<{ name: string; path: string; family: string; ext: string }> = [];
      for (const entry of entries.slice(0, 250)) {
        if (entry.name.startsWith('.')) continue;
        const full = path.join(resolvedDir, entry.name);
        if (entry.isDirectory()) {
          dirs.push({ name: entry.name, path: full });
        } else if (entry.isFile()) {
          const ext = path.extname(entry.name).toLowerCase();
          const rule = ALLOWED_STREAM_EXTENSIONS[ext];
          if (rule) {
            files.push({ name: entry.name, path: full, family: rule.family, ext });
          }
        }
      }
      return res.json({ dir: resolvedDir, dirs, files });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to list directory.' });
    }
  });

  // Zero-copy HTTP 206 Byte-Range Media Streamer
  app.get('/api/media/stream', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local workstation access only.' });
    const rawPath = typeof req.query.path === 'string' ? req.query.path : '';
    let validated: Awaited<ReturnType<typeof validateLocalMediaPath>>;
    try {
      validated = await validateLocalMediaPath(rawPath, ['video', 'audio', 'image', 'subtitle']);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid media path.';
      const code = msg.includes('not allowed') || msg.includes('Unsupported') ? 403 : msg.includes('ENOENT') ? 404 : 400;
      return res.status(code).json({ error: msg });
    }

    const totalSize = validated.sizeBytes;
    const rangeHeader = req.headers.range;
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', validated.mime);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (rangeHeader) {
      const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
      if (!match) {
        res.setHeader('Content-Range', `bytes */${totalSize}`);
        return res.status(416).end();
      }
      let start = match[1] ? Number(match[1]) : 0;
      let end = match[2] ? Number(match[2]) : totalSize - 1;
      if (!match[1] && match[2]) {
        const suffixLen = Number(match[2]);
        start = Math.max(0, totalSize - suffixLen);
        end = totalSize - 1;
      }
      if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start >= totalSize || end < start) {
        res.setHeader('Content-Range', `bytes */${totalSize}`);
        return res.status(416).end();
      }
      end = Math.min(end, totalSize - 1);
      const chunkLength = end - start + 1;
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
      res.setHeader('Content-Length', String(chunkLength));
      const stream = fs.createReadStream(validated.realPath, { start, end });
      stream.on('error', () => {
        if (!res.headersSent) res.status(500).end();
        else res.destroy();
      });
      return stream.pipe(res);
    }

    res.status(200);
    res.setHeader('Content-Length', String(totalSize));
    const stream = fs.createReadStream(validated.realPath);
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
      else res.destroy();
    });
    return stream.pipe(res);
  });

  // Zero-copy ffprobe media metadata inspection
  app.post('/api/media/probe', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local workstation access only.' });
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    try {
      const info = await probeMasterMediaFile(String(body.path ?? ''));
      return res.json({ media: info });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to probe media file.' });
    }
  });

  // Unified MasterProject JSON routes & external automation hook
  app.get('/api/master-project/default', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local workstation access only.' });
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ project: activeMasterProject });
  });

  app.post('/api/master-project/validate', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local workstation access only.' });
    res.setHeader('Cache-Control', 'no-store');
    const project = sanitizeMasterProject(req.body);
    return res.json({ project, valid: true });
  });

  app.post('/api/project/load', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local workstation access only.' });
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const payload = body.project && typeof body.project === 'object' ? body.project : body;
    activeMasterProject = sanitizeMasterProject(payload);
    return res.json({ loaded: true, project: activeMasterProject });
  });

  app.post('/api/master-project/template/extract', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local workstation access only.' });
    res.setHeader('Cache-Control', 'no-store');
    const project = sanitizeMasterProject(req.body);
    return res.json({ template: extractShowPackageTemplate(project) });
  });

  app.post('/api/master-project/template/instantiate', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local workstation access only.' });
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const tpl = body.template as ShowPackageTemplate | undefined;
    if (!tpl || typeof tpl !== 'object' || !Array.isArray(tpl.segments)) {
      return res.status(400).json({ error: 'Invalid Show Package template payload.' });
    }
    const slots = (body.videoSlotPaths && typeof body.videoSlotPaths === 'object'
      ? body.videoSlotPaths
      : {}) as Record<string, string>;
    return res.json({ project: instantiateShowPackageTemplate(tpl, slots) });
  });

  // Part 3 — Phase 3 Master Assembly job routes
  app.post('/api/master-project/assemble', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local workstation access only.' });
    res.setHeader('Cache-Control', 'no-store');
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const payload = body.project && typeof body.project === 'object' ? body.project : body;
      const project = sanitizeMasterProject(payload);
      activeMasterProject = project;
      const job = await runMasterAssembly(project);
      return res.status(job.status === 'completed' ? 200 : job.status === 'cancelled' ? 409 : 500).json({ job });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to start master assembly.' });
    }
  });

  app.get('/api/master-project/assemblies', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local workstation access only.' });
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ jobs: assemblyJobs });
  });

  app.post('/api/master-project/assemblies/:id/cancel', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local workstation access only.' });
    res.setHeader('Cache-Control', 'no-store');
    const job = assemblyJobs.find((j) => j.id === req.params.id);
    const proc = activeAssemblyProcs.get(req.params.id);
    if (!job || job.status !== 'running' || !proc) {
      return res.json({ cancelled: false });
    }
    job.status = 'cancelled';
    try {
      proc.kill('SIGTERM');
    } catch {
      // Already exited.
    }
    return res.json({ cancelled: true });
  });

  app.get('/api/master-project/assemblies/:id/download', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local workstation access only.' });
    const job = assemblyJobs.find((j) => j.id === req.params.id);
    if (!job || !job.outputFileName || job.status !== 'completed') {
      return res.status(404).json({ error: 'Assembled MP4 not found.' });
    }
    const resolvedDir = await fs.promises.realpath(assembliesDir()).catch(() => null);
    if (!resolvedDir) return res.status(404).json({ error: 'Assemblies directory missing.' });
    const target = path.join(resolvedDir, path.basename(job.outputFileName));
    const realTarget = await fs.promises.realpath(target).catch(() => null);
    const rel = realTarget ? path.relative(resolvedDir, realTarget) : '..';
    if (!realTarget || rel === '' || rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) {
      return res.status(403).json({ error: 'Invalid assembly output path.' });
    }
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Content-Disposition', `attachment; filename="${path.basename(job.outputFileName)}"`);
    return res.sendFile(realTarget);
  });
}
