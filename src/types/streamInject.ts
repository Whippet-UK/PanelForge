export type StreamInjectAspect = '16:9' | '9:16';

export type StreamInjectMotionPreset = 'none' | 'spring' | 'bounce' | 'drift' | 'pulse' | 'float' | 'orbit';

export type StreamInjectBackgroundTheme =
  | 'solid'
  | 'kinetic-dark-radial'
  | 'spotlight'
  | 'linear-diagonal'
  | 'cyber-horizon';

export type StreamInjectPhysicsFxTag =
  // Optical & Light
  | 'volumetric_glow'
  | 'anamorphic_flare'
  | 'god_rays'
  | 'caustics'
  // Distortion & Warping
  | 'shockwave'
  | 'wave_line'
  | 'heat_haze'
  | 'liquid_flow'
  | 'pinch_bulge'
  | 'fisheye_wide'
  | 'vortex_swirl'
  | 'kaleidoscope'
  // Retro, Glitch & Stylization
  | 'crt_scanlines'
  | 'vhs_tracking'
  | 'pixelate'
  | 'bayer_dither'
  | 'halftone_dots'
  | 'datamosh'
  | 'edge_glow'
  | 'duotone_cyber'
  | 'film_grain'
  | 'motion_trails'
  | 'posterize'
  | 'solarize'
  | 'emboss_relief'
  | 'dissolve_burn'
  | 'vignette_pulse'
  | 'color_invert'
  | 'page_curl';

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
  track: 'background' | 'media' | 'pip' | 'text' | 'audio';
  kind: 'solid' | 'image' | 'video' | 'audio' | 'pip-window' | 'profile-circle' | 'text';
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
  /** Kinetic typography styling */
  strokeColor?: string;
  strokeWidthPx?: number;
  glowColor?: string;
  glowBlurPx?: number;
  trackingPx?: number;
  /** Optional timeline placement in seconds (defaults to 0..project.durationSec) */
  startSec?: number;
  endSec?: number;
  /** Optional source media in-point offset in seconds (video/audio) */
  inPointSec?: number;
  /** Probed source file duration in seconds when known */
  sourceDurationSec?: number;
  /** Optional per-layer audio gain (0..2, default 1) */
  audioGain?: number;
  /** Mute this layer's audio in preview and export without losing its gain setting */
  muted?: boolean;
  /** Media scaling mode shared by preview and FFmpeg export (default: 'contain') */
  fitMode?: 'contain' | 'cover';
  /** Whether the linked source file includes an audio track */
  hasAudio?: boolean;
  /** Safe upload metadata for display */
  mediaMimeType?: string;
  originalFileName?: string;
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
  primaryMuted?: boolean;
  primaryOffsetSec?: number;
  bgmTrack?: StreamInjectAssetRef;
  bgmVolume: number;
  bgmMuted?: boolean;
  bgmOffsetSec?: number;
  autoDucking: {
    enabled: boolean;
    threshold: number;
    ratio: number;
    releaseMs: number;
  };
}

export interface StreamInjectCanvasConfig {
  theme: StreamInjectBackgroundTheme;
  centerGlowColor: string;
  outerEdgeColor: string;
  overlayCyberGrid: boolean;
}

export interface StreamInjectVfxConfig {
  glitchFlicker: boolean;
  screenShake: boolean;
  volumetricBloom: boolean;
  chromaticAberration: boolean;
  physicsFx?: StreamInjectPhysicsFxTag[];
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
  presetId?: string;
  canvas?: StreamInjectCanvasConfig;
  vfx?: StreamInjectVfxConfig;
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

export interface StreamInjectMediaMetadata {
  mediaFamily: 'image' | 'video' | 'audio';
  mimeType: string;
  extension: string;
  sizeBytes: number;
  durationSec: number | null;
  width: number | null;
  height: number | null;
  hasAudio: boolean;
  hasVideo: boolean;
}

export interface StreamInjectUploadLayerDefaults {
  kind: 'image' | 'video' | 'audio';
  track: 'media' | 'audio';
  startSec: number;
  endSec: number;
  inPointSec: number;
  sourceDurationSec?: number;
  audioGain: number;
  hasAudio: boolean;
  mediaMimeType: string;
  originalFileName: string;
}
