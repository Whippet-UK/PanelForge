export type StreamInjectAspect = '16:9' | '9:16';

export type StreamInjectMotionPreset = 'none' | 'spring' | 'bounce' | 'drift' | 'pulse' | 'float' | 'orbit';

export type StreamInjectBackgroundTheme =
  | 'solid'
  | 'kinetic-dark-radial'
  | 'spotlight'
  | 'linear-diagonal'
  | 'cyber-horizon';

export type StreamInjectPhysicsFxTag =
  // Optical & Light (11)
  | 'volumetric_glow'
  | 'chromatic_aberration'
  | 'anamorphic_flare'
  | 'god_rays'
  | 'caustics'
  | 'phosphor_persistence'
  | 'temporal_rgb_echo'
  | 'anamorphic_streak'
  | 'tilt_shift_bokeh'
  | 'prism_dispersion'
  | 'iridescence'
  // Distortion & Warp (15)
  | 'screen_shake'
  | 'shockwave'
  | 'wave_line'
  | 'heat_haze'
  | 'liquid_flow'
  | 'pinch_bulge'
  | 'fisheye_wide'
  | 'vortex_swirl'
  | 'kaleidoscope'
  | 'slit_scan'
  | 'optical_flow_warp'
  | 'tape_roll'
  | 'radial_lens'
  | 'droste_zoom'
  | 'voronoi_shatter'
  // Retro & Glitch (13)
  | 'glitch_flicker'
  | 'crt_scanlines'
  | 'vhs_tracking'
  | 'pixelate'
  | 'bayer_dither'
  | 'halftone_dots'
  | 'datamosh'
  | 'bitstream_datamosh'
  | 'motion_vectors'
  | 'chroma_subsampling'
  | 'jpeg_dct_blocks'
  | 'ascii_braille'
  | 'temporal_echo_stutter'
  // Stylize & Motion (18)
  | 'edge_glow'
  | 'duotone_cyber'
  | 'dissolve_burn'
  | 'motion_trails'
  | 'film_grain'
  | 'vignette_pulse'
  | 'posterize'
  | 'solarize'
  | 'emboss_relief'
  | 'color_invert'
  | 'page_curl'
  | 'kuwahara_oil'
  | 'temporal_median'
  | 'sobel_kirsch'
  | 'bitplane_slicing'
  | 'motion_amplify'
  | 'blue_noise_dither'
  | 'reaction_diffusion_edge';

export type StreamInjectIntroEffect =
  | 'none'
  | 'z_fly_in'
  | 'slam_shake'
  | 'rgb_split'
  | 'light_sweep'
  | 'slit_reveal'
  | 'tracking_expand'
  | 'god_rays'
  | 'vhs_sync'
  | 'perspective_tilt'
  | 'shockwave';

export type StreamInjectIntroEasing = 'easeOutExpo' | 'easeOutCubic' | 'easeInExpo' | 'linear';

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
  /** Optional modular Cinematic Intro Effect preset for typography/overlay layers */
  introEffect?: StreamInjectIntroEffect;
  introDurationMs?: number;
  introIntensity?: number;
  introEasing?: StreamInjectIntroEasing;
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

export type StreamInjectSimulationTag =
  | 'water_buoyancy'
  | 'verlet_cloth'
  | 'metaballs'
  | 'pixel_sorting'
  | 'ripple_tank'
  | 'gray_scott'
  | 'falling_sand'
  | 'particle_boids'
  | 'eulerian_fluid'
  | 'pressurized_jelly';

export interface StreamInjectSimSettings {
  enabled: StreamInjectSimulationTag[];
  /** Global intensity multiplier (0.2..2.0, default 1.0) */
  intensity: number;
  /** Global simulation speed multiplier (0.25..2.5, default 1.0) */
  speed: number;
  /** Accent hex color for water, cloth, metaballs, fluid, and jelly */
  colorHex: string;
  /** Water height fraction measured from the bottom edge (0.15..0.65, default 0.28) */
  waterLevel: number;
  /** Cloth simulation layout */
  clothPinMode: 'banner' | 'ropes' | 'both';
  /** Number of SDF metaballs (3..10, default 6) */
  metaballCount: number;
  /** Pixel sorting scan axis */
  pixelSortDirection: 'vertical' | 'horizontal';
  /** Lower luminance threshold for pixel sorting spans (0.15..0.90, default 0.45) */
  pixelSortThreshold: number;
  /** Modulate physics/pixel-buffer parameters using real FFT audio bands from linked audio track */
  audioReactive?: boolean;
  /** Audio-reactive sensitivity multiplier (0.2..2.5, default 1.0) */
  audioReactiveGain?: number;
}

export interface StreamInjectVfxConfig {
  /** Legacy core booleans retained only for backward-compatible project loading; normalized into physicsFx */
  glitchFlicker?: boolean;
  screenShake?: boolean;
  volumetricBloom?: boolean;
  chromaticAberration?: boolean;
  physicsFx?: StreamInjectPhysicsFxTag[];
  simulations?: StreamInjectSimSettings;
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
