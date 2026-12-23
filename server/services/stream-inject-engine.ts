import type {
  StreamInjectAspect,
  StreamInjectCaptionCue,
  StreamInjectLayer,
  StreamInjectMotionPreset,
  StreamInjectProject,
  StreamInjectWatermarkCorner,
} from '../../src/types/streamInject.ts';

const VALID_ASPECTS = new Set<StreamInjectAspect>(['16:9', '9:16']);
const VALID_MOTIONS = new Set<StreamInjectMotionPreset>(['none', 'spring', 'drift', 'pulse', 'float', 'orbit']);
const VALID_TRACKS = new Set(['background', 'media', 'pip', 'text', 'audio']);
const VALID_KINDS = new Set(['solid', 'image', 'video', 'audio', 'pip-window', 'profile-circle', 'text']);
const VALID_CORNERS = new Set<StreamInjectWatermarkCorner>(['top-left', 'top-right', 'bottom-left', 'bottom-right']);
const MIN_LAYER_WINDOW_SEC = 0.05;

function clamp(n: number, min: number, max: number, fallback: number): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function safeBaseDisplayName(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw.replace(/\\/g, '/').split('/').pop()?.trim() ?? '';
  const safe = cleaned.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 120);
  return safe || undefined;
}

export function getLayerTimeWindow(
  layer: Pick<StreamInjectLayer, 'startSec' | 'endSec' | 'inPointSec' | 'sourceDurationSec' | 'audioGain'>,
  projectDurationSec: number,
): {
  startSec: number;
  endSec: number;
  activeDurationSec: number;
  inPointSec: number;
  audioGain: number;
  isTimed: boolean;
} {
  const safeProjDur = Math.max(1, Number.isFinite(projectDurationSec) ? projectDurationSec : 6);
  const rawStart = typeof layer.startSec === 'number' && Number.isFinite(layer.startSec) ? layer.startSec : 0;
  const maxStart = Math.max(0, safeProjDur - MIN_LAYER_WINDOW_SEC);
  const startSec = round3(Math.max(0, Math.min(maxStart, rawStart)));

  const rawEnd = typeof layer.endSec === 'number' && Number.isFinite(layer.endSec) ? layer.endSec : safeProjDur;
  const minEnd = Math.min(safeProjDur, startSec + MIN_LAYER_WINDOW_SEC);
  const endSec = round3(Math.max(minEnd, Math.min(safeProjDur, rawEnd)));
  const activeDurationSec = round3(Math.max(MIN_LAYER_WINDOW_SEC, endSec - startSec));

  const maxIn =
    typeof layer.sourceDurationSec === 'number' && Number.isFinite(layer.sourceDurationSec) && layer.sourceDurationSec > MIN_LAYER_WINDOW_SEC
      ? Math.max(0, layer.sourceDurationSec - MIN_LAYER_WINDOW_SEC)
      : 36000;
  const rawIn = typeof layer.inPointSec === 'number' && Number.isFinite(layer.inPointSec) ? layer.inPointSec : 0;
  const inPointSec = round3(Math.max(0, Math.min(maxIn, rawIn)));

  const rawGain = typeof layer.audioGain === 'number' && Number.isFinite(layer.audioGain) ? layer.audioGain : 1;
  const audioGain = Math.round(Math.max(0, Math.min(2, rawGain)) * 100) / 100;

  const isTimed = startSec > 0.001 || endSec < safeProjDur - 0.001;
  return { startSec, endSec, activeDurationSec, inPointSec, audioGain, isTimed };
}

function safeHex(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed : fallback;
}

export function createDefaultStreamInjectProject(id = 'default-stream', name = 'Broadcast Scene'): StreamInjectProject {
  return {
    id,
    name,
    aspect: '16:9',
    width: 1920,
    height: 1080,
    fps: 30,
    durationSec: 6,
    backgroundColor: '#0A0F18',
    layers: [
      {
        id: 'layer-media-main',
        track: 'media',
        kind: 'solid',
        label: 'Main Media Slot',
        visible: true,
        x: 0.5,
        y: 0.48,
        width: 0.72,
        height: 0.68,
        opacity: 0.96,
        zIndex: 10,
        color: '#1E293B',
        backgroundColor: '#111827',
        motion: { preset: 'none', amplitude: 8, frequencyHz: 0.6 },
        chromaKey: { enabled: false, colorHex: '#00FF00', similarity: 0.25, blend: 0.08 },
      },
      {
        id: 'layer-pip-a',
        track: 'pip',
        kind: 'pip-window',
        label: 'PiP Window A',
        visible: true,
        x: 0.16,
        y: 0.74,
        width: 0.22,
        height: 0.26,
        opacity: 1,
        zIndex: 20,
        color: '#38BDF8',
        backgroundColor: '#0F172A',
        motion: { preset: 'float', amplitude: 6, frequencyHz: 0.45 },
      },
      {
        id: 'layer-pip-b',
        track: 'pip',
        kind: 'profile-circle',
        label: 'Host Profile Ring',
        visible: true,
        x: 0.87,
        y: 0.76,
        width: 0.13,
        height: 0.23,
        opacity: 1,
        zIndex: 25,
        color: '#EF4444',
        backgroundColor: '#111827',
        motion: { preset: 'pulse', amplitude: 10, frequencyHz: 1.2 },
        pulseRing: { enabled: true, colorHex: '#EF4444', thicknessPx: 5 },
      },
      {
        id: 'layer-title',
        track: 'text',
        kind: 'text',
        label: 'Animated Headline',
        visible: true,
        x: 0.5,
        y: 0.13,
        width: 0.78,
        height: 0.14,
        opacity: 1,
        zIndex: 30,
        color: '#F8FAFC',
        text: 'Jinkymark Live Broadcast',
        fontSize: 56,
        motion: { preset: 'spring', amplitude: 10, frequencyHz: 0.8 },
      },
    ],
    captions: [
      { id: 'cue-1', startSec: 0, endSec: 3, text: 'Welcome to StreamInject Studio.' },
      { id: 'cue-2', startSec: 3, endSec: 6, text: '6-track headless FFmpeg compositor ready.' },
    ],
    watermark: {
      enabled: true,
      text: 'Jinkymark Studio',
      corner: 'top-right',
      opacity: 0.7,
      fontSize: 22,
    },
    audio: {
      primaryVolume: 1,
      bgmVolume: 0.35,
      autoDucking: {
        enabled: true,
        threshold: 0.03,
        ratio: 8,
        releaseMs: 350,
      },
    },
    updatedAt: new Date().toISOString(),
  };
}

export function sanitizeStreamInjectProject(input: unknown, forcedId?: string): StreamInjectProject {
  const base = createDefaultStreamInjectProject(forcedId || 'default-stream');
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const rawId = typeof forcedId === 'string' && forcedId.trim()
    ? forcedId.trim()
    : typeof raw.id === 'string'
    ? raw.id.trim()
    : base.id;
  const id = rawId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'default-stream';
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 120) : base.name;
  const aspect: StreamInjectAspect = VALID_ASPECTS.has(raw.aspect as StreamInjectAspect)
    ? (raw.aspect as StreamInjectAspect)
    : '16:9';
  const width = aspect === '9:16' ? 1080 : 1920;
  const height = aspect === '9:16' ? 1920 : 1080;
  const fps = Math.round(clamp(Number(raw.fps), 15, 60, 30));
  const durationSec = clamp(Number(raw.durationSec), 1, 300, 6);
  const backgroundColor = safeHex(raw.backgroundColor, base.backgroundColor);

  const rawLayers = Array.isArray(raw.layers) ? raw.layers : base.layers;
  const layers: StreamInjectLayer[] = rawLayers.slice(0, 24).map((entry, idx) => {
    const l = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    const track = VALID_TRACKS.has(String(l.track)) ? (l.track as StreamInjectLayer['track']) : 'media';
    const kind = VALID_KINDS.has(String(l.kind)) ? (l.kind as StreamInjectLayer['kind']) : 'solid';
    const rawMotion = (l.motion && typeof l.motion === 'object' ? l.motion : {}) as Record<string, unknown>;
    const preset = VALID_MOTIONS.has(String(rawMotion.preset) as StreamInjectMotionPreset)
      ? (rawMotion.preset as StreamInjectMotionPreset)
      : 'none';
    const rawAsset = (l.assetRef && typeof l.assetRef === 'object' ? l.assetRef : null) as Record<string, unknown> | null;
    const assetRef =
      rawAsset && typeof rawAsset.assetId === 'string' && rawAsset.assetId.trim() && Number.isSafeInteger(Number(rawAsset.version)) && Number(rawAsset.version) >= 1
        ? {
            assetId: rawAsset.assetId.trim().slice(0, 100),
            version: Math.floor(Number(rawAsset.version)),
            ...(typeof rawAsset.name === 'string' ? { name: rawAsset.name.trim().slice(0, 120) } : {}),
          }
        : undefined;
    const rawChroma = (l.chromaKey && typeof l.chromaKey === 'object' ? l.chromaKey : null) as Record<string, unknown> | null;
    const rawPulse = (l.pulseRing && typeof l.pulseRing === 'object' ? l.pulseRing : null) as Record<string, unknown> | null;

    const rawSourceDur = Number(l.sourceDurationSec);
    const sourceDurationSec =
      l.sourceDurationSec !== undefined && Number.isFinite(rawSourceDur) && rawSourceDur > 0
        ? round3(clamp(rawSourceDur, MIN_LAYER_WINDOW_SEC, 36000, MIN_LAYER_WINDOW_SEC))
        : undefined;

    const hasTimingFields =
      l.startSec !== undefined ||
      l.endSec !== undefined ||
      l.inPointSec !== undefined ||
      sourceDurationSec !== undefined;
    const timing = hasTimingFields
      ? getLayerTimeWindow(
          {
            startSec: l.startSec !== undefined ? Number(l.startSec) : 0,
            endSec: l.endSec !== undefined ? Number(l.endSec) : durationSec,
            inPointSec: l.inPointSec !== undefined ? Number(l.inPointSec) : 0,
            sourceDurationSec,
            audioGain: l.audioGain !== undefined ? Number(l.audioGain) : 1,
          },
          durationSec,
        )
      : null;
    const audioGain =
      l.audioGain !== undefined && Number.isFinite(Number(l.audioGain))
        ? Math.round(clamp(Number(l.audioGain), 0, 2, 1) * 100) / 100
        : undefined;
    const muted = typeof l.muted === 'boolean' ? l.muted : undefined;
    const fitMode = l.fitMode === 'cover' || l.fitMode === 'contain' ? l.fitMode : undefined;
    const hasAudio = typeof l.hasAudio === 'boolean' ? l.hasAudio : undefined;
    const mediaMimeType =
      typeof l.mediaMimeType === 'string' && l.mediaMimeType.trim()
        ? l.mediaMimeType.trim().slice(0, 80)
        : undefined;
    const originalFileName = safeBaseDisplayName(l.originalFileName);

    return {
      id: typeof l.id === 'string' && l.id.trim() ? l.id.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) : `layer-${idx + 1}`,
      track,
      kind,
      label: typeof l.label === 'string' && l.label.trim() ? l.label.trim().slice(0, 80) : `Layer ${idx + 1}`,
      visible: l.visible !== false,
      x: clamp(Number(l.x), 0.02, 0.98, 0.5),
      y: clamp(Number(l.y), 0.02, 0.98, 0.5),
      width: clamp(Number(l.width), 0.05, 1, 0.3),
      height: clamp(Number(l.height), 0.05, 1, 0.3),
      opacity: clamp(Number(l.opacity), 0.05, 1, 1),
      zIndex: Math.round(clamp(Number(l.zIndex), 0, 100, idx * 10)),
      color: safeHex(l.color, '#F8FAFC'),
      backgroundColor: l.backgroundColor ? safeHex(l.backgroundColor, '#0F172A') : undefined,
      text: typeof l.text === 'string' ? l.text.slice(0, 160) : undefined,
      fontSize: l.fontSize !== undefined ? Math.round(clamp(Number(l.fontSize), 12, 160, 48)) : undefined,
      ...(timing && l.startSec !== undefined ? { startSec: timing.startSec } : {}),
      ...(timing && l.endSec !== undefined ? { endSec: timing.endSec } : {}),
      ...(timing && l.inPointSec !== undefined ? { inPointSec: timing.inPointSec } : {}),
      ...(sourceDurationSec !== undefined ? { sourceDurationSec } : {}),
      ...(audioGain !== undefined ? { audioGain } : {}),
      ...(muted !== undefined ? { muted } : {}),
      ...(fitMode !== undefined ? { fitMode } : {}),
      ...(hasAudio !== undefined ? { hasAudio } : {}),
      ...(mediaMimeType ? { mediaMimeType } : {}),
      ...(originalFileName ? { originalFileName } : {}),
      ...(assetRef ? { assetRef } : {}),
      motion: {
        preset,
        amplitude: clamp(Number(rawMotion.amplitude), 0, 80, 8),
        frequencyHz: clamp(Number(rawMotion.frequencyHz), 0.1, 6, 0.8),
      },
      ...(rawChroma
        ? {
            chromaKey: {
              enabled: Boolean(rawChroma.enabled),
              colorHex: safeHex(rawChroma.colorHex, '#00FF00'),
              similarity: clamp(Number(rawChroma.similarity), 0.01, 0.9, 0.25),
              blend: clamp(Number(rawChroma.blend), 0, 0.5, 0.08),
            },
          }
        : {}),
      ...(rawPulse
        ? {
            pulseRing: {
              enabled: Boolean(rawPulse.enabled),
              colorHex: safeHex(rawPulse.colorHex, '#EF4444'),
              thicknessPx: Math.round(clamp(Number(rawPulse.thicknessPx), 1, 20, 5)),
            },
          }
        : {}),
    };
  });

  const rawCaptions = Array.isArray(raw.captions) ? raw.captions : base.captions;
  const captions: StreamInjectCaptionCue[] = rawCaptions
    .slice(0, 200)
    .map((entry, idx) => {
      const c = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
      const startSec = clamp(Number(c.startSec), 0, durationSec, 0);
      const endSec = clamp(Number(c.endSec), startSec + 0.1, durationSec + 0.5, Math.min(durationSec, startSec + 2));
      return {
        id: typeof c.id === 'string' && c.id.trim() ? c.id.trim().slice(0, 64) : `cue-${idx + 1}`,
        startSec,
        endSec,
        text: typeof c.text === 'string' ? c.text.trim().slice(0, 240) : '',
      };
    })
    .filter((cue) => cue.text.length > 0 && cue.endSec > cue.startSec);

  const rawWm = (raw.watermark && typeof raw.watermark === 'object' ? raw.watermark : {}) as Record<string, unknown>;
  const watermark = {
    enabled: rawWm.enabled !== undefined ? Boolean(rawWm.enabled) : base.watermark.enabled,
    text: typeof rawWm.text === 'string' ? rawWm.text.trim().slice(0, 80) : base.watermark.text,
    corner: VALID_CORNERS.has(String(rawWm.corner) as StreamInjectWatermarkCorner)
      ? (rawWm.corner as StreamInjectWatermarkCorner)
      : base.watermark.corner,
    opacity: clamp(Number(rawWm.opacity), 0.1, 1, base.watermark.opacity),
    fontSize: Math.round(clamp(Number(rawWm.fontSize), 12, 72, base.watermark.fontSize)),
  };

  const rawAudio = (raw.audio && typeof raw.audio === 'object' ? raw.audio : {}) as Record<string, unknown>;
  const rawDuck = (rawAudio.autoDucking && typeof rawAudio.autoDucking === 'object' ? rawAudio.autoDucking : {}) as Record<string, unknown>;
  const parseAudioRef = (val: unknown) => {
    if (!val || typeof val !== 'object') return undefined;
    const obj = val as Record<string, unknown>;
    if (typeof obj.assetId !== 'string' || !obj.assetId.trim()) return undefined;
    const v = Number(obj.version);
    if (!Number.isSafeInteger(v) || v < 1) return undefined;
    return {
      assetId: obj.assetId.trim().slice(0, 100),
      version: Math.floor(v),
      ...(typeof obj.name === 'string' ? { name: obj.name.trim().slice(0, 120) } : {}),
    };
  };

  const primaryTrack = parseAudioRef(rawAudio.primaryTrack);
  const bgmTrack = parseAudioRef(rawAudio.bgmTrack);
  const primaryMuted = typeof rawAudio.primaryMuted === 'boolean' ? rawAudio.primaryMuted : undefined;
  const bgmMuted = typeof rawAudio.bgmMuted === 'boolean' ? rawAudio.bgmMuted : undefined;
  const primaryOffsetSec =
    rawAudio.primaryOffsetSec !== undefined && Number.isFinite(Number(rawAudio.primaryOffsetSec))
      ? round3(clamp(Number(rawAudio.primaryOffsetSec), 0, durationSec, 0))
      : undefined;
  const bgmOffsetSec =
    rawAudio.bgmOffsetSec !== undefined && Number.isFinite(Number(rawAudio.bgmOffsetSec))
      ? round3(clamp(Number(rawAudio.bgmOffsetSec), 0, durationSec, 0))
      : undefined;

  return {
    id,
    name,
    aspect,
    width,
    height,
    fps,
    durationSec,
    backgroundColor,
    layers,
    captions,
    watermark,
    audio: {
      ...(primaryTrack ? { primaryTrack } : {}),
      primaryVolume: clamp(Number(rawAudio.primaryVolume), 0, 2, 1),
      ...(primaryMuted !== undefined ? { primaryMuted } : {}),
      ...(primaryOffsetSec !== undefined ? { primaryOffsetSec } : {}),
      ...(bgmTrack ? { bgmTrack } : {}),
      bgmVolume: clamp(Number(rawAudio.bgmVolume), 0, 2, 0.35),
      ...(bgmMuted !== undefined ? { bgmMuted } : {}),
      ...(bgmOffsetSec !== undefined ? { bgmOffsetSec } : {}),
      autoDucking: {
        enabled: rawDuck.enabled !== undefined ? Boolean(rawDuck.enabled) : true,
        threshold: clamp(Number(rawDuck.threshold), 0.001, 0.5, 0.03),
        ratio: clamp(Number(rawDuck.ratio), 1, 20, 8),
        releaseMs: Math.round(clamp(Number(rawDuck.releaseMs), 20, 2000, 350)),
      },
    },
    updatedAt: new Date().toISOString(),
  };
}

/** Deterministic keyframe-free physics offset shared by live preview & FFmpeg expressions. */
export function computeMotionOffset(
  preset: StreamInjectMotionPreset,
  timeSec: number,
  amplitude: number,
  frequencyHz: number,
): { dx: number; dy: number; scale: number } {
  const w = 2 * Math.PI * Math.max(0.05, frequencyHz);
  const amp = Math.max(0, amplitude);
  switch (preset) {
    case 'spring': {
      const damping = Math.exp(-Math.min(timeSec, 6) * 1.4);
      return { dx: 0, dy: -amp * 1.6 * damping * Math.cos(w * timeSec * 1.8), scale: 1 + 0.04 * damping * Math.sin(w * timeSec) };
    }
    case 'drift':
      return { dx: amp * Math.sin(w * timeSec), dy: amp * 0.35 * Math.cos(w * timeSec * 0.7), scale: 1 };
    case 'float':
      return { dx: 0, dy: amp * Math.sin(w * timeSec), scale: 1 };
    case 'orbit':
      return { dx: amp * Math.cos(w * timeSec), dy: amp * Math.sin(w * timeSec), scale: 1 };
    case 'pulse':
      return { dx: 0, dy: 0, scale: 1 + Math.min(0.18, amp / 140) * (0.5 + 0.5 * Math.sin(w * timeSec)) };
    case 'none':
    default:
      return { dx: 0, dy: 0, scale: 1 };
  }
}

function formatSrtTimestamp(sec: number): string {
  const totalMs = Math.max(0, Math.round(sec * 1000));
  const ms = totalMs % 1000;
  const s = Math.floor(totalMs / 1000) % 60;
  const m = Math.floor(totalMs / 60000) % 60;
  const h = Math.floor(totalMs / 3600000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function buildSrtContent(captions: StreamInjectCaptionCue[]): string {
  if (!captions.length) return '';
  return captions
    .slice()
    .sort((a, b) => a.startSec - b.startSec)
    .map((cue, idx) => `${idx + 1}\n${formatSrtTimestamp(cue.startSec)} --> ${formatSrtTimestamp(cue.endSec)}\n${cue.text}\n`)
    .join('\n');
}

function escapeDrawtext(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'")
    .replace(/%/g, '\\%')
    .replace(/\r?\n/g, ' ');
}

function escapeFilterPath(filePath: string): string {
  return filePath
    .replace(/\\/g, '/')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'");
}

function ffmpegHex(hex: string): string {
  return '0x' + hex.replace(/^#/, '').toUpperCase();
}

function buildMotionExpr(
  preset: StreamInjectMotionPreset,
  baseX: number,
  baseY: number,
  amplitude: number,
  frequencyHz: number,
): { xExpr: string; yExpr: string } {
  const omega = (2 * Math.PI * Math.max(0.05, frequencyHz)).toFixed(3);
  const amp = amplitude.toFixed(1);
  switch (preset) {
    case 'spring':
      return {
        xExpr: `${baseX}`,
        yExpr: `${baseY}-(${amp}*1.6*exp(-min(t\\,6)*1.4)*cos(${omega}*1.8*t))`,
      };
    case 'drift':
      return {
        xExpr: `${baseX}+(${amp}*sin(${omega}*t))`,
        yExpr: `${baseY}+(${(amplitude * 0.35).toFixed(1)}*cos(${omega}*0.7*t))`,
      };
    case 'float':
      return {
        xExpr: `${baseX}`,
        yExpr: `${baseY}+(${amp}*sin(${omega}*t))`,
      };
    case 'orbit':
      return {
        xExpr: `${baseX}+(${amp}*cos(${omega}*t))`,
        yExpr: `${baseY}+(${amp}*sin(${omega}*t))`,
      };
    case 'none':
    case 'pulse':
    default:
      return { xExpr: `${baseX}`, yExpr: `${baseY}` };
  }
}

export interface StreamInjectResolvedMedia {
  /** Map from layer.id -> verified absolute local file path */
  layerFiles: Record<string, string>;
  /** Optional map from layer.id -> whether the resolved media contains an audio stream */
  layerHasAudio?: Record<string, boolean>;
  primaryAudioFile?: string;
  bgmAudioFile?: string;
  srtFilePath?: string;
  outputPath: string;
  videoEncoder: 'libx264' | 'mpeg4';
  supportsDrawtext: boolean;
  /** Explicit system font path avoids Fontconfig font discovery on Windows. */
  fontFile?: string;
  supportsSubtitles: boolean;
  supportsSidechain: boolean;
}

export function buildStreamInjectFiltergraph(
  project: StreamInjectProject,
  resolved: Omit<StreamInjectResolvedMedia, 'outputPath' | 'videoEncoder'>,
): {
  inputs: string[];
  filterComplex: string;
  videoMap: string;
  audioMap: string | null;
} {
  const inputs: string[] = [];
  const chains: string[] = [];

  // Base canvas
  inputs.push('-f', 'lavfi', '-i', `color=c=${ffmpegHex(project.backgroundColor)}:s=${project.width}x${project.height}:r=${project.fps}:d=${project.durationSec}`);
  let currentVideo = '[0:v]';
  let inputIdx = 1;
  let stageIdx = 0;
  const nextLabel = (prefix: string) => `[${prefix}${++stageIdx}]`;

  const layerAudioEntries: Array<{
    inputIndex: number;
    startSec: number;
    activeDurationSec: number;
    audioGain: number;
  }> = [];

  const visibleLayers = project.layers.filter((l) => l.visible).sort((a, b) => a.zIndex - b.zIndex);

  for (const layer of visibleLayers) {
    const win = getLayerTimeWindow(layer, project.durationSec);
    const enableExpr = win.isTimed ? `:enable='between(t,${win.startSec.toFixed(3)},${win.endSec.toFixed(3)})'` : '';
    const filePath = resolved.layerFiles[layer.id];

    // Dedicated audio-only timeline layer
    if (layer.kind === 'audio') {
      if (!layer.muted && filePath && resolved.layerHasAudio?.[layer.id] !== false && win.audioGain > 0.001) {
        const idx = inputIdx++;
        if (win.inPointSec > 0.001) {
          inputs.push('-ss', win.inPointSec.toFixed(3));
        }
        inputs.push('-t', win.activeDurationSec.toFixed(3), '-i', filePath);
        layerAudioEntries.push({
          inputIndex: idx,
          startSec: win.startSec,
          activeDurationSec: win.activeDurationSec,
          audioGain: win.audioGain,
        });
      }
      continue;
    }

    const pxW = Math.max(16, Math.round(layer.width * project.width));
    const pxH = Math.max(16, Math.round(layer.height * project.height));
    const baseX = Math.round(layer.x * project.width - pxW / 2);
    const baseY = Math.round(layer.y * project.height - pxH / 2);
    const { xExpr, yExpr } = buildMotionExpr(layer.motion.preset, baseX, baseY, layer.motion.amplitude, layer.motion.frequencyHz);

    if (layer.kind === 'text') {
      if (resolved.supportsDrawtext && layer.text?.trim()) {
        const textOut = nextLabel('v');
        const fontSize = Math.round(layer.fontSize ?? 48);
        const txtX = Math.round(layer.x * project.width);
        const txtY = Math.round(layer.y * project.height);
        const textPos = buildMotionExpr(layer.motion.preset, txtX, txtY, layer.motion.amplitude, layer.motion.frequencyHz);
        chains.push(
          `${currentVideo}drawtext=text='${escapeDrawtext(layer.text)}'${resolved.fontFile ? `:fontfile='${escapeFilterPath(resolved.fontFile)}'` : ''}:fontsize=${fontSize}:fontcolor=${ffmpegHex(layer.color)}@${layer.opacity.toFixed(2)}:x=${textPos.xExpr}-text_w/2:y=${textPos.yExpr}-text_h/2${enableExpr}${textOut}`,
        );
        currentVideo = textOut;
      }
      continue;
    }

    if (filePath) {
      const idx = inputIdx++;
      if (layer.kind === 'image') {
        inputs.push('-loop', '1', '-t', win.activeDurationSec.toFixed(3), '-i', filePath);
      } else {
        const needsLoop =
          win.inPointSec <= 0.001 &&
          (layer.sourceDurationSec === undefined || layer.sourceDurationSec < win.activeDurationSec - 0.05);
        if (win.inPointSec > 0.001) {
          inputs.push('-ss', win.inPointSec.toFixed(3));
        } else if (needsLoop) {
          inputs.push('-stream_loop', '-1');
        }
        inputs.push('-t', win.activeDurationSec.toFixed(3), '-i', filePath);

        if (!layer.muted && resolved.layerHasAudio?.[layer.id] === true && win.audioGain > 0.001) {
          layerAudioEntries.push({
            inputIndex: idx,
            startSec: win.startSec,
            activeDurationSec: win.activeDurationSec,
            audioGain: win.audioGain,
          });
        }
      }
      const scaledLabel = nextLabel('layer');
      const scaleFilter =
        layer.fitMode === 'cover'
          ? `scale=${pxW}:${pxH}:force_original_aspect_ratio=increase,crop=${pxW}:${pxH},format=rgba`
          : `scale=${pxW}:${pxH}:force_original_aspect_ratio=decrease,format=rgba`;
      const parts: string[] = [scaleFilter];
      if (layer.chromaKey?.enabled) {
        parts.push(`colorkey=${ffmpegHex(layer.chromaKey.colorHex)}:${layer.chromaKey.similarity.toFixed(2)}:${layer.chromaKey.blend.toFixed(2)}`);
      }
      if (layer.opacity < 0.999) {
        parts.push(`colorchannelmixer=aa=${layer.opacity.toFixed(2)}`);
      }
      if (win.startSec > 0.001) {
        parts.push(`setpts=PTS-STARTPTS+${win.startSec.toFixed(3)}/TB`);
      } else {
        parts.push('setpts=PTS-STARTPTS');
      }
      chains.push(`[${idx}:v]${parts.join(',')}${scaledLabel}`);
      const overLabel = nextLabel('v');
      // Use eof_action=pass instead of shortest=1 so timed layers never truncate the base canvas.
      chains.push(`${currentVideo}${scaledLabel}overlay=x=${xExpr}:y=${yExpr}:eof_action=pass${enableExpr}${overLabel}`);
      currentVideo = overLabel;
    } else {
      // Honest geometric placeholder box representing empty media/PiP/profile slot
      const boxOut = nextLabel('v');
      const fillHex = layer.backgroundColor ?? layer.color;
      chains.push(
        `${currentVideo}drawbox=x=${Math.max(0, baseX)}:y=${Math.max(0, baseY)}:w=${pxW}:h=${pxH}:color=${ffmpegHex(fillHex)}@${(layer.opacity * 0.65).toFixed(2)}:t=fill${enableExpr}${boxOut}`,
      );
      currentVideo = boxOut;
      const borderOut = nextLabel('v');
      chains.push(
        `${currentVideo}drawbox=x=${Math.max(0, baseX)}:y=${Math.max(0, baseY)}:w=${pxW}:h=${pxH}:color=${ffmpegHex(layer.pulseRing?.enabled ? layer.pulseRing.colorHex : layer.color)}@0.95:t=${layer.pulseRing?.thicknessPx ?? 3}${enableExpr}${borderOut}`,
      );
      currentVideo = borderOut;
    }
  }

  // Watermark branding
  if (project.watermark.enabled && project.watermark.text.trim() && resolved.supportsDrawtext) {
    const pad = 28;
    const cornerPos: Record<StreamInjectWatermarkCorner, { x: string; y: string }> = {
      'top-left': { x: `${pad}`, y: `${pad}` },
      'top-right': { x: `w-text_w-${pad}`, y: `${pad}` },
      'bottom-left': { x: `${pad}`, y: `h-text_h-${pad}` },
      'bottom-right': { x: `w-text_w-${pad}`, y: `h-text_h-${pad}` },
    };
    const pos = cornerPos[project.watermark.corner];
    const wmOut = nextLabel('v');
    chains.push(
      `${currentVideo}drawtext=text='${escapeDrawtext(project.watermark.text)}'${resolved.fontFile ? `:fontfile='${escapeFilterPath(resolved.fontFile)}'` : ''}:fontsize=${project.watermark.fontSize}:fontcolor=white@${project.watermark.opacity.toFixed(2)}:x=${pos.x}:y=${pos.y}${wmOut}`,
    );
    currentVideo = wmOut;
  }

  // SRT Caption burn-in
  if (resolved.srtFilePath && project.captions.length > 0 && resolved.supportsSubtitles) {
    const subOut = nextLabel('v');
    chains.push(`${currentVideo}subtitles='${escapeFilterPath(resolved.srtFilePath)}'${subOut}`);
    currentVideo = subOut;
  }

  // Ensure standard yuv420p output format
  const finalV = '[vout]';
  chains.push(`${currentVideo}format=yuv420p${finalV}`);

  // Audio mixdown + optional BGM auto-ducking via sidechaincompress + timed layer audio
  let audioMap: string | null = null;
  let primaryAudioIdx: number | null = null;
  let bgmAudioIdx: number | null = null;

  const usePrimary = Boolean(resolved.primaryAudioFile) && !project.audio.primaryMuted && project.audio.primaryVolume > 0.001;
  const useBgm = Boolean(resolved.bgmAudioFile) && !project.audio.bgmMuted && project.audio.bgmVolume > 0.001;
  const primaryOffsetMs = Math.max(0, Math.round(Math.min(project.durationSec, project.audio.primaryOffsetSec ?? 0) * 1000));
  const bgmOffsetMs = Math.max(0, Math.round(Math.min(project.durationSec, project.audio.bgmOffsetSec ?? 0) * 1000));
  const buildGlobalAudioFilters = (volume: number, offsetMs: number) => [
    `volume=${volume.toFixed(2)}`,
    ...(offsetMs > 0 ? [`adelay=${offsetMs}|${offsetMs}`] : []),
    `atrim=0:${project.durationSec.toFixed(3)}`,
    'aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo',
  ].join(',');

  if (usePrimary && resolved.primaryAudioFile) {
    primaryAudioIdx = inputIdx++;
    const primWindow = Math.max(0.05, project.durationSec - primaryOffsetMs / 1000);
    inputs.push('-t', primWindow.toFixed(3), '-i', resolved.primaryAudioFile);
  }
  if (useBgm && resolved.bgmAudioFile) {
    bgmAudioIdx = inputIdx++;
    const bgmWindow = Math.max(0.05, project.durationSec - bgmOffsetMs / 1000);
    inputs.push('-stream_loop', '-1', '-t', bgmWindow.toFixed(3), '-i', resolved.bgmAudioFile);
  }

  const audioBranches: string[] = [];
  if (primaryAudioIdx !== null && bgmAudioIdx !== null) {
    chains.push(`[${primaryAudioIdx}:a]${buildGlobalAudioFilters(project.audio.primaryVolume, primaryOffsetMs)}[aprim]`);
    chains.push(`[${bgmAudioIdx}:a]${buildGlobalAudioFilters(project.audio.bgmVolume, bgmOffsetMs)}[abgm]`);
    const baseMixLabel = layerAudioEntries.length > 0 ? '[abase]' : '[aout]';
    if (project.audio.autoDucking.enabled && resolved.supportsSidechain) {
      chains.push(
        `[abgm][aprim]sidechaincompress=threshold=${project.audio.autoDucking.threshold.toFixed(3)}:ratio=${project.audio.autoDucking.ratio.toFixed(1)}:attack=20:release=${project.audio.autoDucking.releaseMs}[aducked]`,
      );
      chains.push(`[aprim][aducked]amix=inputs=2:duration=longest:normalize=0${baseMixLabel}`);
    } else {
      chains.push(`[aprim][abgm]amix=inputs=2:duration=longest:normalize=0${baseMixLabel}`);
    }
    audioBranches.push(baseMixLabel);
  } else if (primaryAudioIdx !== null) {
    const label = layerAudioEntries.length > 0 ? '[aprim]' : '[aout]';
    chains.push(`[${primaryAudioIdx}:a]${buildGlobalAudioFilters(project.audio.primaryVolume, primaryOffsetMs)}${label}`);
    audioBranches.push(label);
  } else if (bgmAudioIdx !== null) {
    const label = layerAudioEntries.length > 0 ? '[abgm]' : '[aout]';
    chains.push(`[${bgmAudioIdx}:a]${buildGlobalAudioFilters(project.audio.bgmVolume, bgmOffsetMs)}${label}`);
    audioBranches.push(label);
  }

  for (let i = 0; i < layerAudioEntries.length; i++) {
    const entry = layerAudioEntries[i];
    const delayMs = Math.max(0, Math.round(entry.startSec * 1000));
    const singleOnly = audioBranches.length === 0 && layerAudioEntries.length === 1;
    const label = singleOnly ? '[aout]' : `[alayer${i + 1}]`;
    const filters = [
      `atrim=0:${entry.activeDurationSec.toFixed(3)}`,
      'asetpts=PTS-STARTPTS',
      `volume=${entry.audioGain.toFixed(2)}`,
      ...(delayMs > 0 ? [`adelay=${delayMs}|${delayMs}`] : []),
      'aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo',
    ];
    chains.push(`[${entry.inputIndex}:a]${filters.join(',')}${label}`);
    audioBranches.push(label);
  }

  if (audioBranches.length === 1) {
    audioMap = audioBranches[0];
  } else if (audioBranches.length > 1) {
    chains.push(`${audioBranches.join('')}amix=inputs=${audioBranches.length}:duration=longest:normalize=0[aout]`);
    audioMap = '[aout]';
  }

  return {
    inputs,
    filterComplex: chains.join(';'),
    videoMap: finalV,
    audioMap,
  };
}

export function buildStreamInjectFfmpegArgs(
  project: StreamInjectProject,
  resolved: StreamInjectResolvedMedia,
): { args: string[]; filterComplex: string } {
  const { inputs, filterComplex, videoMap, audioMap } = buildStreamInjectFiltergraph(project, resolved);
  const args: string[] = [
    '-y',
    '-hide_banner',
    '-loglevel', 'error',
    ...inputs,
    '-filter_complex', filterComplex,
    '-map', videoMap,
  ];
  if (audioMap) {
    args.push('-map', audioMap, '-c:a', 'aac', '-b:a', '160k');
  }
  args.push('-t', String(project.durationSec));
  if (resolved.videoEncoder === 'libx264') {
    args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p');
  } else {
    args.push('-c:v', 'mpeg4', '-q:v', '5', '-pix_fmt', 'yuv420p');
  }
  args.push('-movflags', '+faststart', resolved.outputPath);
  return { args, filterComplex };
}
