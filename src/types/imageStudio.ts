export type ImageSettingsTab = 'setting' | 'style' | 'model' | 'advanced';

export type ImagePerformancePresetId =
  | 'quality'
  | 'speed'
  | 'extreme_speed'
  | 'lightning'
  | 'hyper_sd';

export type ImageIntentProfileId =
  | 'photoreal'
  | 'transparent_cutout'
  | 'watermark_logo'
  | 'reference_edit';

export type ImageStyleCategory =
  | 'traditional'
  | 'core'
  | 'photo'
  | 'digital'
  | 'classic'
  | 'alternative'
  | 'medium'
  | 'material'
  | 'photography'
  | 'lighting'
  | 'color';

export interface ImageVisualStyle {
  id: string;
  name: string;
  category: ImageStyleCategory;
  prompt: string;
  negative?: string;
}

export interface ImageAspectRatioPreset {
  id: string;
  label: string;
  width: number;
  height: number;
  ratioTag: string;
}

export type ReferenceSlotMode = 'ImagePrompt' | 'FaceSwap' | 'PyraCanny' | 'CPDS';

export interface ReferenceSlotConfig {
  id: number;
  enabled: boolean;
  mode: ReferenceSlotMode;
  imageDataUrl: string | null;
  label: string;
  weight: number;
  stopAt: number;
}

export type VaryUpscaleMode =
  | 'disabled'
  | 'vary_subtle'
  | 'vary_strong'
  | 'upscale_1_5x'
  | 'upscale_2x'
  | 'upscale_fast_2x';

export type EnhancementOrder = 'before' | 'after';

export type InpaintMethod = 'default' | 'improve_detail' | 'modify_content';
export type MaskOverlayColor = 'magenta' | 'red' | 'cyan';

export interface LoraStackSlot {
  id: string;
  enabled: boolean;
  name: string;
  weight: number;
}

export type ModelLaneKind = 'checkpoint' | 'unet' | 'gguf';

export interface ImageStudioCatalog {
  ok: boolean;
  online: boolean;
  comfyuiUrl: string;
  checkpoints: string[];
  unets: string[];
  ggufUnets: string[];
  weightDtypes: string[];
  clips: string[];
  ggufClips: string[];
  vaes: string[];
  loras: string[];
  controlnets: string[];
  ipadapters: string[];
  clipVisions: string[];
  upscalers: string[];
  samplers: string[];
  schedulers: string[];
  jinkyModels: Array<{
    fileName: string;
    path: string;
    sizeBytes: number;
    hasMmprojMatch: boolean;
  }>;
  jinkyActiveModel: string | null;
  jinkyReady: boolean;
  jinkyMmprojPath: string | null;
  capabilities: {
    unetLoader: boolean;
    unetGguf: boolean;
    dualClip: boolean;
    clipGguf: boolean;
    lora: boolean;
    controlnet: boolean;
    ipadapter: boolean;
    reactor: boolean;
    upscaler: boolean;
    canny: boolean;
    depth: boolean;
    sharpen: boolean;
    fluxGuidance: boolean;
  };
}

export interface VramTelemetrySample {
  id: string;
  timestampMs: number;
  label: string;
  vramUsedMb: number | null;
  vramTotalMb: number | null;
  gpuTempC: number | null;
}

export interface GeneratedImageAsset {
  id: string;
  dataUrl: string;
  prompt: string;
  negativePrompt: string;
  seed: number;
  width: number;
  height: number;
  steps: number;
  cfg: number;
  sampler: string;
  scheduler: string;
  modelName: string;
  elapsedSec: number;
  iterPerSec: number | null;
  vramPeakMb: number | null;
  createdAt: number;
}

export interface ImageStudioLiveLog {
  seq: number;
  t: number;
  source: 'service' | 'comfy' | 'graph' | 'vision';
  level: 'info' | 'warn' | 'error' | 'success';
  text: string;
}

export interface ImageStudioLiveState {
  comfyOnline: boolean;
  comfyWs: boolean;
  comfyUrl: string;
  run: {
    active: boolean;
    cancelling: boolean;
    promptId: string | null;
    stageLabel: string;
    nodeLabel: string;
    step: number;
    steps: number;
    iterPerSec: number | null;
    secPerIter: number | null;
    stepEtaSec: number | null;
    startedAt: number | null;
    finishedAt: number | null;
    error: string | null;
    oomDetected: boolean;
    oomDetail: string | null;
  };
  vram: {
    gpuName: string | null;
    vramTotalMb: number | null;
    vramUsedMb: number | null;
    vramFreeMb: number | null;
    gpuTempC: number | null;
  };
}

export interface ImageStudioConfigState {
  performancePreset: ImagePerformancePresetId;
  aspectRatioId: string;
  customDimensions: boolean;
  width: number;
  height: number;
  imageNumber: number;
  randomSeed: boolean;
  seed: number;
  negativePrompt: string;
  prePurgeVram: boolean;
  intentProfile: ImageIntentProfileId;
  selectedStyleIds: string[];
  modelLane: ModelLaneKind;
  checkpoint: string;
  unet: string;
  weightDtype: string;
  clip1: string;
  clip2: string;
  dualClipType: string;
  vae: string;
  autoTuneModel: boolean;
  loraSlots: LoraStackSlot[];
  cfg: number;
  steps: number;
  sampler: string;
  scheduler: string;
  denoise: number;
  sharpening: number;
  fluxGuidance: number;
  varyUpscaleMode: VaryUpscaleMode;
  enhancementOrder: EnhancementOrder;
  inpaintMethod: InpaintMethod;
}
