export type GpuVramTier = 8 | 12 | 16 | 24 | 32;

export type VideoPresetLevel = 'minimum' | 'medium' | 'maximum';

export type WanModelFolder = 'unet' | 'diffusion_models' | 'checkpoints';

export type WanLoaderNode = 'UNETLoader' | 'UnetLoaderGGUF' | 'CheckpointLoaderSimple';

export type WanTaskMode = 't2v' | 'i2v' | 'ti2v' | 'vace';

export type WanVaeFile = 'wan_2.1_vae.safetensors' | 'wan2.2_vae.safetensors';

export type VideoOffloadMode =
  | 'aggressive-sequential'
  | 'sequential-lowvram'
  | 'partial-block-swap'
  | 'whole-model-offload'
  | 'text-encoder-only'
  | 'none';

export interface WanModelSpec {
  filename: string;
  folder: WanModelFolder;
  loaderNode: WanLoaderNode;
  pairedVae: WanVaeFile;
  textEncoder: 'umt5_xxl_fp8_e4m3fn_scaled.safetensors';
  label: string;
  mode: WanTaskMode;
  isGguf: boolean;
  weightDtype?: 'default' | 'fp8_e4m3fn' | 'fp8_e4m3fn_fast' | 'fp8_e5m2';
  /** Model-specific maximum safe generation dimensions, when narrower than the preset tier. */
  maxRecommendedWidth?: number;
  maxRecommendedHeight?: number;
  notes: string;
}

export interface VideoModelVariantOption {
  modelFile: string;
  pairedVae: WanVaeFile;
  label: string;
  mode: WanTaskMode;
  maxRecommendedWidth?: number;
  maxRecommendedHeight?: number;
}

export interface VideoPresetCell {
  vramGb: GpuVramTier;
  level: VideoPresetLevel;
  label: string;
  description: string;
  width: number;
  height: number;
  fps: number;
  /** Default single-pass Wan frame count (4n + 1). */
  frames: number;
  /** Minimum recommended single-pass frame count for the range badge (4n + 1). */
  framesRangeMin: number;
  /** Maximum safe single-pass frame count for slider ceiling (4n + 1). */
  framesSliderMax: number;
  /** Optional slider ceiling override beyond single-pass range when user opts into longer single-pass tests. */
  defaultModel: string;
  defaultVae: WanVaeFile;
  textEncoder: 'umt5_xxl_fp8_e4m3fn_scaled.safetensors';
  alternativeModels: VideoModelVariantOption[];
  offloadMode: VideoOffloadMode;
  offloadLabel: string;
  umt5OnCpu: boolean;
  tiledVaeDecode: boolean;
  tileSize: number;
  multiSegmentEnabled: boolean;
  defaultSegments: number;
  defaultSteps: number;
  defaultCfg: number;
  comfyLaunchFlags: string[];
}

export type VideoSeedMode = 'increment' | 'fixed' | 'random';

export type VideoWorkflowEngine = 'native-comfy' | 'wan-video-wrapper';

export interface VideoGenerationSettings {
  vramTier: GpuVramTier;
  presetLevel: VideoPresetLevel;
  width: number;
  height: number;
  fps: number;
  frames: number;
  modelFile: string;
  vaeFile: WanVaeFile;
  textEncoder: string;
  offloadMode: VideoOffloadMode;
  /** Explicit transformer block-swap count (0-40). Applied when ComfyUI-WanVideoWrapper nodes are available. */
  blocksToSwap?: number;
  umt5OnCpu: boolean;
  tiledVaeDecode: boolean;
  tileSize: number;
  multiSegmentEnabled: boolean;
  segments: number;
  /** Optional per-segment continuation prompt overrides (index matches segment index). */
  segmentPrompts?: string[];
  seedMode?: VideoSeedMode;
  steps: number;
  cfg: number;
  seed: number;
  mode: WanTaskMode;
  prompt: string;
  negativePrompt: string;
}

export interface ComfyWorkflowNode {
  class_type: string;
  inputs: Record<string, unknown>;
  _meta?: { title: string };
}

export type ComfyWorkflowGraph = Record<string, ComfyWorkflowNode>;

export interface AdaptedComfyWorkflowResult {
  ok: boolean;
  workflow: ComfyWorkflowGraph;
  workflowEngine: VideoWorkflowEngine;
  loaderNode: WanLoaderNode;
  modelFile: string;
  vaeFile: WanVaeFile;
  textEncoder: string;
  tiledVaeDecode: boolean;
  umt5OnCpu: boolean;
  offloadMode: VideoOffloadMode;
  blockSwapApplied: boolean;
  blockSwapCount: number;
  launchFlags: string[];
  warnings: string[];
  errors: string[];
}

export interface VideoGpuDetection {
  measuredAt: string;
  gpuName: string | null;
  vramTotalMb: number | null;
  vramFreeMb: number | null;
  source: 'nvidia-smi' | 'comfyui' | 'unavailable';
  recommendedTier: GpuVramTier | null;
  ramTotalBytes: number;
  ramFreeBytes: number;
  ramTotalGb: number;
  lowRamWarningFor8And12Gb: boolean;
  note: string;
}

export interface VideoComfyCapabilities {
  online: boolean;
  comfyuiUrl: string;
  error?: string;
  nodes: {
    unetLoader: boolean;
    unetGguf: boolean;
    checkpointLoader: boolean;
    clipLoader: boolean;
    clipTextEncode: boolean;
    kSampler: boolean;
    vaeLoader: boolean;
    vaeDecode: boolean;
    vaeDecodeTiled: boolean;
    wanImageToVideo: boolean;
    emptyHunyuanLatentVideo: boolean;
    loadImage: boolean;
    vhsVideoCombine: boolean;
    saveAnimatedWebp: boolean;
    wanVideoModelLoader: boolean;
    wanVideoBlockSwap: boolean;
    wanVideoTextEncode: boolean;
    wanVideoVaeLoader: boolean;
    wanVideoEmptyEmbeds: boolean;
    wanVideoI2vEncode: boolean;
    wanVideoSampler: boolean;
    wanVideoDecode: boolean;
  };
  installedModels: {
    unets: string[];
    ggufUnets: string[];
    checkpoints: string[];
    textEncoders: string[];
    vaes: string[];
  };
  ffmpegAvailable: boolean;
  ffmpegVersion: string | null;
  ffprobeAvailable: boolean;
}

export interface VideoSegmentInfo {
  index: number;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  promptId?: string;
  promptUsed?: string;
  seedUsed?: number;
  outputFile?: string;
  outputUrl?: string;
  lastFrameFile?: string;
  lastFrameUrl?: string;
  error?: string;
}

export interface VideoRenderJob {
  id: string;
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  settings: VideoGenerationSettings;
  segments: VideoSegmentInfo[];
  finalOutputFile?: string;
  finalOutputUrl?: string;
  finalOutputBytes?: number;
  durationSec?: number;
  finalOutputDurationSource?: 'ffprobe' | 'estimated';
  outputAssetRef?: { assetId: string; version: number };
  error?: string;
  events: Array<{ time: string; level: 'info' | 'warn' | 'error' | 'success'; message: string }>;
}
