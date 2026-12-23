/**
 * Unified MasterProject JSON Schema (Part 3 — Phase 1).
 *
 * Coordinates multi-segment video packaging and assembly across procedural
 * StreamInject segments and zero-copy disk video clips without duplicating
 * large video files into browser memory or server upload directories.
 */
import type { StreamInjectProject } from './streamInject';

export type MasterTransitionType =
  | 'cut'
  | 'crossfade'
  | 'dip_to_black'
  | 'dip_to_white'
  | 'wipe_left'
  | 'wipe_right';

export interface MasterTransition {
  type: MasterTransitionType;
  durationSec: number;
}

export interface MasterVideoSegmentConfig {
  /** Absolute local path on the host workstation (zero-copy reference) */
  path: string;
  trimStartSec: number;
  trimEndSec?: number;
  /** Linear clip volume multiplier (0..2, default 1.0) */
  volume: number;
  muted?: boolean;
  /** Optional cached ffprobe metadata for UI & pre-flight clamping */
  sourceDurationSec?: number;
}

export interface MasterSegment {
  id: string;
  label: string;
  type: 'procedural' | 'video_file';
  transitionOut: MasterTransition;
  proceduralConfig?: StreamInjectProject;
  videoConfig?: MasterVideoSegmentConfig;
}

export type MasterOverlayAnchor = 'segment_start' | 'segment_end';
export type MasterPlaybackMode = 'once' | 'loop' | 'freeze_last';

export interface MasterOverlayDespillConfig {
  enabled: boolean;
  keyColorHex: string;
  similarity: number;
  blend: number;
  despillStrength: number;
}

export interface MasterOverlay {
  id: string;
  label: string;
  /** Target segment ID, or 'global' to span across the full assembled timeline */
  targetSegmentId: string | 'global';
  anchorTo: MasterOverlayAnchor;
  offsetSec: number;
  durationSec?: number;
  /** Zero-copy local path to image/video overlay */
  path: string;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
  volume?: number;
  muted?: boolean;
  fadeInSec?: number;
  fadeOutSec?: number;
  playbackMode?: MasterPlaybackMode;
  despill?: MasterOverlayDespillConfig;
}

export interface MasterSubtitleStyle {
  fontName?: string;
  fontSize?: number;
  primaryColorHex?: string;
  outlineColorHex?: string;
  marginBottomPx?: number;
}

export interface MasterSubtitle {
  id: string;
  targetSegmentId: string | 'global';
  /** Zero-copy local path to .srt / .vtt / .ass file */
  path: string;
  enabled: boolean;
  style?: MasterSubtitleStyle;
}

export interface MasterAudioTrack {
  id: string;
  label?: string;
  targetSegmentId: string | 'global';
  /** Zero-copy local path to audio file */
  path: string;
  startSec: number;
  volume: number;
  muted?: boolean;
  fadeInSec: number;
  fadeOutSec: number;
  autoDuck: boolean;
}

export interface MasterProjectSettings {
  width: number;
  height: number;
  fps: number;
  /** Target integrated loudness in LUFS (e.g., -14 for YouTube, -16 for broadcast) */
  loudnessTargetLufs: number;
}

export interface MasterProject {
  schemaVersion: 1;
  id: string;
  name: string;
  projectSettings: MasterProjectSettings;
  segments: MasterSegment[];
  overlays: MasterOverlay[];
  subtitles: MasterSubtitle[];
  audioTracks: MasterAudioTrack[];
  updatedAt: string;
}

export interface ShowPackageVideoSlot {
  segmentId: string;
  label: string;
  defaultVolume: number;
  transitionOut: MasterTransition;
}

/**
 * Reusable Show Package Template storing project framing, procedural segments,
 * overlays, audio mix rules, and empty video slots (no concrete video paths).
 */
export interface ShowPackageTemplate {
  schemaVersion: 1;
  templateId: string;
  name: string;
  projectSettings: MasterProjectSettings;
  videoSlots: ShowPackageVideoSlot[];
  segments: Array<Omit<MasterSegment, 'videoConfig'> & { videoSlot?: boolean }>;
  overlays: MasterOverlay[];
  subtitles: Array<Omit<MasterSubtitle, 'path'> & { path: '' }>;
  audioTracks: MasterAudioTrack[];
  createdAt: string;
}

export interface ProbedMasterMedia {
  path: string;
  sizeBytes: number;
  durationSec: number | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  codecName: string | null;
  container: string | null;
  hasAudio: boolean;
  hasVideo: boolean;
  /** False for containers/codecs HTML5 <video> often fails to play natively (e.g., .mkv, HEVC, ProRes, AVI) */
  browserCompatible: boolean;
  compatibilityNote?: string;
}

export interface MasterAssemblyEvent {
  timestamp: string;
  stage: string;
  severity: 'info' | 'success' | 'warn' | 'error';
  message: string;
  progress?: number;
}

export interface MasterAssemblyJob {
  id: string;
  projectId: string;
  projectName: string;
  status: 'running' | 'completed' | 'failed' | 'cancelled';
  progress: number;
  createdAt: string;
  finishedAt?: string;
  durationMs?: number;
  outputFileName?: string;
  outputSizeBytes?: number;
  error?: string;
  events: MasterAssemblyEvent[];
}
