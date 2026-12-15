export type LoopMode = 'infinite' | 'ping_pong' | 'once';
export type AspectRatioPreset = '16:9' | '9:16' | '1:1';
export type MotionPreset = 'none' | 'slow_zoom_in' | 'pan_left' | 'pan_right' | 'handheld_shake' | 'parallax';
export type CaptionStyle = 'typewriter' | 'pop_in' | 'slide_up' | 'glitch';
export type PaletteMode = 'global' | 'per_scene';
export type DitherMode = 'floyd_steinberg' | 'ordered' | 'none';
export type TransitionType = 'cut' | 'crossfade' | 'ease_loop';
export type ExportFormat = 'gif' | 'webp' | 'apng' | 'mp4' | 'webm';

export interface StoryChapter {
  id: string;
  project_id?: string;
  title: string;
  sort_order: number;
  collapsed: boolean;
  batch_fps: number | null;
  batch_filter: string;
}

export interface StoryPanel {
  id: string;
  project_id?: string;
  chapter_id: string | null;
  sort_order: number;
  title: string;
  prompt: string;
  media_type: 'image' | 'video' | 'gif';
  source_path: string;
  source_url: string;
  proxy_url: string;
  first_frame_url: string;
  last_frame_url: string;
  duration_sec: number;
  start_offset_sec: number;
  speed: number;
  motion_preset: MotionPreset;
  caption_text: string;
  caption_style: CaptionStyle;
  seed: number;
  ref_image_url: string;
  fps_override: number | null;
  transition_type: TransitionType;
  transition_sec: number;
  reversed: boolean;
  ai_provider: string;
}

export interface ProjectSnapshotSummary {
  id: string;
  project_id: string;
  label: string;
  created_at: number;
}

export interface RenderJob {
  id: string;
  project_id: string;
  status: 'queued' | 'rendering' | 'paused' | 'completed' | 'cancelled' | 'failed';
  format: ExportFormat;
  progress_pct: number;
  current_frame: number;
  total_frames: number;
  eta_sec: number | null;
  preview_frame_url: string;
  output_url: string;
  output_bytes: number;
  target_size_mb: number | null;
  error_message: string;
  paused: boolean;
  cancelled: boolean;
  created_at: number;
  updated_at: number;
}

export interface StoryProject {
  id: string;
  title: string;
  aspect_ratio: AspectRatioPreset;
  width: number;
  height: number;
  global_fps: number;
  frame_delay_ms: number;
  speed: number;
  loop_mode: LoopMode;
  palette_size: number;
  palette_mode: PaletteMode;
  dither_mode: DitherMode;
  lossy_level: number;
  transition_default: TransitionType;
  loop_seam_blend: boolean;
  seed: number;
  lock_seed: boolean;
  lock_character: boolean;
  ref_image_url: string;
  chapters: StoryChapter[];
  panels: StoryPanel[];
  snapshots: ProjectSnapshotSummary[];
  render_jobs: RenderJob[];
  created_at: number;
  updated_at: number;
}

export interface ProjectSummary {
  id: string;
  title: string;
  panel_count: number;
  total_duration_sec: number;
  updated_at: number;
}

export interface LocalAiHealth {
  comfyui_url: string;
  comfyui_online: boolean;
  comfyui_error?: string | null;
  hf_cache_dir?: string | null;
  local_diffusers_model?: string | null;
  diffusers_available: boolean;
  pillow_available: boolean;
  active_provider: string;
}

export interface BackendHealth {
  ok: boolean;
  ffmpeg: string;
  storage_dir: string;
  ai: LocalAiHealth;
}

export interface CompressionPreviewResult {
  raw_url: string;
  quantized_url: string;
  raw_bytes: number;
  quantized_frame_bytes: number;
}

export interface TargetSizePlan {
  recommended_format: ExportFormat;
  format_advisory: string | null;
  width: number;
  height: number;
  fps: number;
  palette_size: number;
  video_kbps: number | null;
  estimated_mb: number;
}
