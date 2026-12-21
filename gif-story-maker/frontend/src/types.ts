export type LoopMode = 'infinite' | 'ping_pong' | 'once';
export type AspectRatioPreset = '16:9' | '9:16' | '1:1';
export type MotionPreset = 'none' | 'slow_zoom_in' | 'pan_left' | 'pan_right' | 'handheld_shake' | 'parallax';
export type CaptionStyle = 'typewriter' | 'pop_in' | 'slide_up' | 'glitch';
export type PaletteMode = 'global' | 'per_scene';
export type DitherMode = 'floyd_steinberg' | 'ordered' | 'none';
export type TransitionType = 'cut' | 'crossfade' | 'ease_loop';
export type ExportFormat = 'gif' | 'webp' | 'apng' | 'mp4' | 'webm' | 'mov' | 'whatsapp' | 'avif' | 'jxl';

export interface FfmpegFormatCapability {
  supported: boolean;
  encoder?: string | null;
  reason?: string | null;
}

export interface MediaAnalysisResult {
  filename: string;
  extension: string;
  codec: string;
  pixel_format: string;
  width: number;
  height: number;
  aspect_ratio: string;
  fps: number | null;
  duration_sec: number;
  frame_count: number | null;
  frame_count_source: 'container' | 'counted' | 'estimated' | 'unavailable';
  size_bytes: number;
  bitrate_kbps: number | null;
  has_alpha: boolean;
  has_audio: boolean;
  is_animated: boolean;
  warnings: string[];
  recommended_format: ExportFormat;
  recommended_reason: string;
}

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
  seed_mode?: 'random' | 'fixed';
  use_previous_frame?: boolean;
  ref_image_url: string;
  fps_override: number | null;
  transition_type: TransitionType;
  transition_sec: number;
  reversed: boolean;
  ai_provider: string;
  trim_start_frame?: number;
  trim_end_frame?: number;
  meme_text?: string;
  meme_size?: number;
  meme_stroke?: number;
  meme_x_pct?: number;
  meme_y_pct?: number;
  rife_multiplier?: number;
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
  settings_json?: {
    loop_count?: number;
    duration_mode?: 'loop' | 'continuous';
    target_duration_sec?: number;
    export_panel_ids?: string[];
    generation_mode?: 'single' | 'sequential';
    auto_generate_scenes?: boolean;
    style_ids?: string[];
  };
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
  capabilities?: Record<string, FfmpegFormatCapability>;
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

export type StillLoaderMode = 'auto' | 'checkpoint' | 'unet';
export type VideoEngineMode = 'auto' | 'ltxv' | 'wan_i2v' | 'wan_t2v' | 'none';
export type VideoLoaderMode = 'auto' | 'checkpoint' | 'unet';

export interface ComfyUiCatalog {
  ok: boolean;
  online: boolean;
  comfyui_url: string;
  checkpoints: string[];
  unets: string[];
  gguf_unets: string[];
  weight_dtypes: string[];
  clips: string[];
  gguf_clips: string[];
  clip_types: string[];
  dual_clip_types: string[];
  vaes: string[];
  loras: string[];
  clip_visions: string[];
  samplers: string[];
  schedulers: string[];
  rife_models: string[];
  capabilities: {
    unet_loader: boolean;
    unet_gguf: boolean;
    dual_clip: boolean;
    clip_gguf: boolean;
    ltxv: boolean;
    wan_i2v: boolean;
    wan_t2v: boolean;
    clip_vision: boolean;
    lora: boolean;
    rife_vfi: boolean;
  };
}

export interface ComfySystemStats {
  ok: boolean;
  comfy_online: boolean;
  gpu_name: string | null;
  vram_total_mb: number | null;
  vram_free_mb: number | null;
  vram_used_mb: number | null;
  ram_total_mb: number | null;
  ram_free_mb: number | null;
  gpu_temp_c: number | null;
}

export interface ComfyUiGenerationSettings {
  still_loader: StillLoaderMode;
  still_checkpoint: string;
  still_unet: string;
  still_weight_dtype: string;
  still_clip: string;
  still_clip2: string;
  still_clip_type: string;
  still_vae: string;
  still_lora: string;
  still_lora_strength: number;
  still_sampler: string;
  still_scheduler: string;
  still_steps: number;
  still_cfg: number;
  still_shift: number;
  still_negative_prompt: string;
  style_prompt?: string;

  video_engine: VideoEngineMode;
  video_loader: VideoLoaderMode;
  video_checkpoint: string;
  video_unet: string;
  video_weight_dtype: string;
  video_clip: string;
  video_clip_type: string;
  video_vae: string;
  video_clip_vision: string;
  video_lora: string;
  video_lora_strength: number;
  video_sampler: string;
  video_scheduler: string;
  video_steps: number;
  video_cfg: number;
  video_shift: number;
  video_use_distilled_sigmas: boolean;
  video_seconds: number;
  video_fps: number;
  video_long_side: number;
  video_strength: number;
  video_negative_prompt: string;

  pre_purge_vram: boolean;
  thermal_limit_c: number;
  video_rife_multiplier: 1 | 2 | 4;
  video_rife_model: string;
  i2v_use_final_frame: boolean;
  i2v_strength: number;
  i2v_noise: number;
  keep_character: boolean;
  keep_environment: boolean;
  keep_camera: boolean;
}

