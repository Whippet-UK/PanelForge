export type StreamInjectAspect = '16:9' | '9:16';

export type StreamInjectMotionPreset = 'none' | 'spring' | 'drift' | 'pulse' | 'float' | 'orbit';

export type StreamInjectTrackKind =
  | 'background'
  | 'media'
  | 'pip'
  | 'text'
  | 'captions'
  | 'audio';

export type StreamInjectWatermarkCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export interface StreamInjectAssetRef {
  assetId: string;
  version: number;
  name?: string;
}

export interface StreamInjectLayer {
  id: string;
  track: 'background' | 'media' | 'pip' | 'text';
  kind: 'solid' | 'image' | 'video' | 'audio' | 'pip-window' | 'profile-circle' | 'text';
  /** Project timeline interval in seconds; media is inactive outside this range. */
  startSec?: number;
  endSec?: number;
  /** Source media in-point in seconds. */
  sourceStartSec?: number;
  /** Audio layer gain (0..2). */
  volume?: number;
  label: string;
  visible: boolean;
  /** Normalized 0..1 position of layer center on the canvas */
  x: number;
  y: number;
  /** Normalized 0..1 width/height relative to canvas dimensions */
  width: number;
  height: number;
  opacity: number;
  zIndex: number;
  /** Visual styling */
  color: string;
  backgroundColor?: string;
  text?: string;
  fontSize?: number;
  /** Optional pinned exact-version Creative Asset Registry reference */
  assetRef?: StreamInjectAssetRef;
  /** Keyframe-free physics motion */
  motion: {
    preset: StreamInjectMotionPreset;
    amplitude: number;
    frequencyHz: number;
  };
  /** Optional chroma-key removal for green/blue screen media */
  chromaKey?: {
    enabled: boolean;
    colorHex: string;
    similarity: number;
    blend: number;
  };
  /** Optional pulsing ring for profile circles */
  pulseRing?: {
    enabled: boolean;
    colorHex: string;
    thicknessPx: number;
  };
}

export interface StreamInjectCaptionCue {
  id: string;
  startSec: number;
  endSec: number;
  text: string;
}

export interface StreamInjectWatermarkConfig {
  enabled: boolean;
  text: string;
  corner: StreamInjectWatermarkCorner;
  opacity: number;
  fontSize: number;
}

export interface StreamInjectAudioConfig {
  primaryTrack?: StreamInjectAssetRef;
  primaryVolume: number;
  bgmTrack?: StreamInjectAssetRef;
  bgmVolume: number;
  autoDucking: {
    enabled: boolean;
    threshold: number;
    ratio: number;
    releaseMs: number;
  };
}

export interface StreamInjectProject {
  id: string;
  name: string;
  aspect: StreamInjectAspect;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  backgroundColor: string;
  layers: StreamInjectLayer[];
  captions: StreamInjectCaptionCue[];
  watermark: StreamInjectWatermarkConfig;
  audio: StreamInjectAudioConfig;
  updatedAt: string;
}

export interface StreamInjectCapabilities {
  checkedAt: string;
  ffmpegAvailable: boolean;
  ffmpegVersion: string | null;
  ffprobeAvailable: boolean;
  encoders: {
    libx264: boolean;
    mpeg4: boolean;
    aac: boolean;
  };
  filters: {
    colorkey: boolean;
    drawtext: boolean;
    subtitles: boolean;
    sidechaincompress: boolean;
    overlay: boolean;
  };
  notes: string[];
}

export interface StreamInjectRenderJob {
  id: string;
  projectId: string;
  projectName: string;
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  durationMs?: number;
  outputFileName?: string;
  outputSizeBytes?: number;
  registeredAsset?: { assetId: string; version: number };
  encoderUsed?: string;
  error?: string;
  filtergraphPreview?: string;
}

export interface StreamInjectEvent {
  id: string;
  timestamp: string;
  severity: 'info' | 'success' | 'warn' | 'error';
  stage: string;
  message: string;
  detail?: string;
}
