import type {
  GpuVramTier,
  VideoGenerationSettings,
  VideoOffloadMode,
  VideoPresetCell,
  VideoPresetLevel,
  WanModelSpec,
  WanVaeFile,
} from '../types/videoStudio.ts';

export const GPU_VRAM_TIERS: readonly GpuVramTier[] = [8, 12, 16, 24, 32] as const;
export const VIDEO_PRESET_LEVELS: readonly VideoPresetLevel[] = ['minimum', 'medium', 'maximum'] as const;

export const DEFAULT_GPU_VRAM_TIER: GpuVramTier = 8;
export const DEFAULT_VIDEO_PRESET_LEVEL: VideoPresetLevel = 'maximum';

/** Required Wan text encoder — never substitute FLUX t5xxl_fp8_e4m3fn.safetensors. */
export const WAN_TEXT_ENCODER = 'umt5_xxl_fp8_e4m3fn_scaled.safetensors' as const;
export const FORBIDDEN_FLUX_TEXT_ENCODER = 't5xxl_fp8_e4m3fn.safetensors' as const;

export const WAN_VAE_21: WanVaeFile = 'wan_2.1_vae.safetensors';
export const WAN_VAE_22: WanVaeFile = 'wan2.2_vae.safetensors';

export const WAN_MODEL_ROOT = 'C:\\Gina_AI\\ComfyUI_windows_portable\\ComfyUI\\models';

/** Exact active local Wan model inventory (LTX is intentionally excluded as retired). */
export const WAN_MODEL_INVENTORY: Record<string, WanModelSpec> = {
  'Wan2_1-T2V-1_3B_fp8_e4m3fn.safetensors': {
    filename: 'Wan2_1-T2V-1_3B_fp8_e4m3fn.safetensors',
    folder: 'unet',
    loaderNode: 'UNETLoader',
    pairedVae: WAN_VAE_21,
    textEncoder: WAN_TEXT_ENCODER,
    label: 'Wan 2.1 T2V 1.3B (FP8)',
    mode: 't2v',
    isGguf: false,
    weightDtype: 'fp8_e4m3fn',
    notes: 'Fastest low-VRAM text-to-video model. Pairs strictly with wan_2.1_vae.safetensors.',
  },
  'Wan2.2-TI2V-5B-Q4_K_M.gguf': {
    filename: 'Wan2.2-TI2V-5B-Q4_K_M.gguf',
    folder: 'unet',
    loaderNode: 'UnetLoaderGGUF',
    pairedVae: WAN_VAE_22,
    textEncoder: WAN_TEXT_ENCODER,
    label: 'Wan 2.2 TI2V 5B (Q4_K_M GGUF)',
    mode: 'ti2v',
    isGguf: true,
    notes: 'Text/Image-to-Video hybrid; requires ComfyUI-GGUF UnetLoaderGGUF and pairs strictly with wan2.2_vae.safetensors.',
  },
  'wan2.1-i2v-14b-480p-Q4_K_M.gguf': {
    filename: 'wan2.1-i2v-14b-480p-Q4_K_M.gguf',
    folder: 'unet',
    loaderNode: 'UnetLoaderGGUF',
    pairedVae: WAN_VAE_21,
    textEncoder: WAN_TEXT_ENCODER,
    label: 'Wan 2.1 I2V 14B 480p (Q4_K_M GGUF)',
    mode: 'i2v',
    isGguf: true,
    maxRecommendedWidth: 832,
    maxRecommendedHeight: 480,
    notes: 'High-quality 480p image-to-video; cap output at 832×480; requires UnetLoaderGGUF and pairs strictly with wan_2.1_vae.safetensors.',
  },
  'wan2.1_t2v_1.3B_bf16.safetensors': {
    filename: 'wan2.1_t2v_1.3B_bf16.safetensors',
    folder: 'diffusion_models',
    loaderNode: 'UNETLoader',
    pairedVae: WAN_VAE_21,
    textEncoder: WAN_TEXT_ENCODER,
    label: 'Wan 2.1 T2V 1.3B (BF16)',
    mode: 't2v',
    isGguf: false,
    weightDtype: 'default',
    notes: 'Higher-precision 1.3B diffusion model. Pairs strictly with wan_2.1_vae.safetensors.',
  },
  'wan2.1_vace_1.3B_fp16.safetensors': {
    filename: 'wan2.1_vace_1.3B_fp16.safetensors',
    folder: 'checkpoints',
    loaderNode: 'CheckpointLoaderSimple',
    pairedVae: WAN_VAE_21,
    textEncoder: WAN_TEXT_ENCODER,
    label: 'Wan 2.1 VACE 1.3B (FP16 Checkpoint)',
    mode: 'vace',
    isGguf: false,
    notes: 'VACE control and editing checkpoint in models/checkpoints/. Pairs strictly with wan_2.1_vae.safetensors.',
  },
};

export const WAN_MODEL_FILENAMES = Object.keys(WAN_MODEL_INVENTORY);

export const OFFLOAD_MODE_LABELS: Record<VideoOffloadMode, string> = {
  'aggressive-sequential': 'Aggressive sequential low-VRAM offload + UMT5 on CPU',
  'sequential-lowvram': 'Sequential low-VRAM offload + UMT5 on CPU',
  'partial-block-swap': 'Partial block swap (WanVideoBlockSwap when available, else --lowvram fallback) + UMT5 on CPU',
  'whole-model-offload': 'Whole-model offload',
  'text-encoder-only': 'Offload UMT5 text encoder only',
  none: 'No offloading (full VRAM residency)',
};

export const VIDEO_PRESET_MATRIX: Record<GpuVramTier, Record<VideoPresetLevel, VideoPresetCell>> = {
  8: {
    minimum: {
      vramGb: 8,
      level: 'minimum',
      label: 'Minimum (Fast Draft)',
      description: 'Fastest safe draft on 8 GB VRAM using FP8 1.3B, CPU UMT5, sequential offload, and tiled VAE decode.',
      width: 640,
      height: 384,
      fps: 16,
      frames: 33,
      framesRangeMin: 33,
      framesSliderMax: 49,
      defaultModel: 'Wan2_1-T2V-1_3B_fp8_e4m3fn.safetensors',
      defaultVae: WAN_VAE_21,
      textEncoder: WAN_TEXT_ENCODER,
      alternativeModels: [],
      offloadMode: 'sequential-lowvram',
      offloadLabel: OFFLOAD_MODE_LABELS['sequential-lowvram'],
      umt5OnCpu: true,
      tiledVaeDecode: true,
      tileSize: 256,
      multiSegmentEnabled: false,
      defaultSegments: 1,
      defaultSteps: 16,
      defaultCfg: 6.0,
      comfyLaunchFlags: ['--fp8_e4m3fn-text-enc', '--disable-xformers', '--lowvram'],
    },
    medium: {
      vramGb: 8,
      level: 'medium',
      label: 'Medium (Balanced)',
      description: 'Balanced 480p 4-second clip on 8 GB VRAM using BF16 T2V (or Wan 2.2 TI2V 5B GGUF with wan2.2_vae).',
      width: 832,
      height: 480,
      fps: 16,
      frames: 65,
      framesRangeMin: 65,
      framesSliderMax: 81,
      defaultModel: 'wan2.1_t2v_1.3B_bf16.safetensors',
      defaultVae: WAN_VAE_21,
      textEncoder: WAN_TEXT_ENCODER,
      alternativeModels: [
        { modelFile: 'Wan2.2-TI2V-5B-Q4_K_M.gguf', pairedVae: WAN_VAE_22, label: 'Wan 2.2 TI2V 5B (GGUF + wan2.2_vae)', mode: 'ti2v' },
        { modelFile: 'wan2.1_vace_1.3B_fp16.safetensors', pairedVae: WAN_VAE_21, label: 'Wan 2.1 VACE 1.3B (Control/Edit)', mode: 'vace' },
      ],
      offloadMode: 'sequential-lowvram',
      offloadLabel: OFFLOAD_MODE_LABELS['sequential-lowvram'],
      umt5OnCpu: true,
      tiledVaeDecode: true,
      tileSize: 256,
      multiSegmentEnabled: false,
      defaultSegments: 1,
      defaultSteps: 20,
      defaultCfg: 6.0,
      comfyLaunchFlags: ['--fp8_e4m3fn-text-enc', '--disable-xformers', '--lowvram'],
    },
    maximum: {
      vramGb: 8,
      level: 'maximum',
      label: 'Maximum (Max Safe Length)',
      description: 'Default 8 GB profile: 81–97 frames (~5.0–6.0s single-pass) with aggressive offload, tiled VAE decode, and multi-segment FFmpeg continuation.',
      width: 832,
      height: 480,
      fps: 16,
      frames: 81,
      framesRangeMin: 81,
      framesSliderMax: 97,
      defaultModel: 'Wan2_1-T2V-1_3B_fp8_e4m3fn.safetensors',
      defaultVae: WAN_VAE_21,
      textEncoder: WAN_TEXT_ENCODER,
      alternativeModels: [
        { modelFile: 'wan2.1-i2v-14b-480p-Q4_K_M.gguf', pairedVae: WAN_VAE_21, label: 'Wan 2.1 I2V 14B 480p (max 832×480)', mode: 'i2v', maxRecommendedWidth: 832, maxRecommendedHeight: 480 },
        { modelFile: 'Wan2.2-TI2V-5B-Q4_K_M.gguf', pairedVae: WAN_VAE_22, label: 'Wan 2.2 TI2V 5B (GGUF + wan2.2_vae)', mode: 'ti2v' },
      ],
      offloadMode: 'aggressive-sequential',
      offloadLabel: OFFLOAD_MODE_LABELS['aggressive-sequential'],
      umt5OnCpu: true,
      tiledVaeDecode: true,
      tileSize: 256,
      multiSegmentEnabled: true,
      defaultSegments: 2,
      defaultSteps: 24,
      defaultCfg: 6.0,
      comfyLaunchFlags: ['--fp8_e4m3fn-text-enc', '--disable-xformers', '--lowvram'],
    },
  },
  12: {
    minimum: {
      vramGb: 12,
      level: 'minimum',
      label: 'Minimum (Fast Draft)',
      description: 'Fast 480p 3-second pass on 12 GB VRAM with CPU UMT5 and tiled VAE decode.',
      width: 832,
      height: 480,
      fps: 16,
      frames: 49,
      framesRangeMin: 49,
      framesSliderMax: 65,
      defaultModel: 'Wan2_1-T2V-1_3B_fp8_e4m3fn.safetensors',
      defaultVae: WAN_VAE_21,
      textEncoder: WAN_TEXT_ENCODER,
      alternativeModels: [],
      offloadMode: 'sequential-lowvram',
      offloadLabel: OFFLOAD_MODE_LABELS['sequential-lowvram'],
      umt5OnCpu: true,
      tiledVaeDecode: true,
      tileSize: 384,
      multiSegmentEnabled: false,
      defaultSegments: 1,
      defaultSteps: 20,
      defaultCfg: 6.0,
      comfyLaunchFlags: ['--fp8_e4m3fn-text-enc', '--disable-xformers', '--lowvram'],
    },
    medium: {
      vramGb: 12,
      level: 'medium',
      label: 'Medium (Balanced)',
      description: '5-second 480p pass with partial block swap using Wan 2.2 TI2V 5B or Wan 2.1 I2V 14B GGUF.',
      width: 832,
      height: 480,
      fps: 16,
      frames: 81,
      framesRangeMin: 81,
      framesSliderMax: 97,
      defaultModel: 'Wan2.2-TI2V-5B-Q4_K_M.gguf',
      defaultVae: WAN_VAE_22,
      textEncoder: WAN_TEXT_ENCODER,
      alternativeModels: [
        { modelFile: 'wan2.1-i2v-14b-480p-Q4_K_M.gguf', pairedVae: WAN_VAE_21, label: 'Wan 2.1 I2V 14B 480p (max 832×480)', mode: 'i2v', maxRecommendedWidth: 832, maxRecommendedHeight: 480 },
      ],
      offloadMode: 'partial-block-swap',
      offloadLabel: OFFLOAD_MODE_LABELS['partial-block-swap'],
      umt5OnCpu: true,
      tiledVaeDecode: true,
      tileSize: 384,
      multiSegmentEnabled: false,
      defaultSegments: 1,
      defaultSteps: 24,
      defaultCfg: 6.0,
      comfyLaunchFlags: ['--fp8_e4m3fn-text-enc', '--disable-xformers', '--lowvram'],
    },
    maximum: {
      vramGb: 12,
      level: 'maximum',
      label: 'Maximum (Max Safe Length)',
      description: '960×544 113–129 frames (~7.0–8.0s) with partial block swap, CPU UMT5, and tiled VAE decode.',
      width: 960,
      height: 544,
      fps: 16,
      frames: 113,
      framesRangeMin: 113,
      framesSliderMax: 129,
      defaultModel: 'Wan2.2-TI2V-5B-Q4_K_M.gguf',
      defaultVae: WAN_VAE_22,
      textEncoder: WAN_TEXT_ENCODER,
      alternativeModels: [
        { modelFile: 'wan2.1_t2v_1.3B_bf16.safetensors', pairedVae: WAN_VAE_21, label: 'Wan 2.1 T2V 1.3B (BF16)', mode: 't2v' },
      ],
      offloadMode: 'partial-block-swap',
      offloadLabel: OFFLOAD_MODE_LABELS['partial-block-swap'],
      umt5OnCpu: true,
      tiledVaeDecode: true,
      tileSize: 384,
      multiSegmentEnabled: true,
      defaultSegments: 2,
      defaultSteps: 28,
      defaultCfg: 6.0,
      comfyLaunchFlags: ['--fp8_e4m3fn-text-enc', '--disable-xformers', '--lowvram'],
    },
  },
  16: {
    minimum: {
      vramGb: 16,
      level: 'minimum',
      label: 'Minimum (Fast Draft)',
      description: '480p 24 fps 3-second clip with whole-model offload on 16 GB VRAM.',
      width: 832,
      height: 480,
      fps: 24,
      frames: 73,
      framesRangeMin: 73,
      framesSliderMax: 97,
      defaultModel: 'Wan2.2-TI2V-5B-Q4_K_M.gguf',
      defaultVae: WAN_VAE_22,
      textEncoder: WAN_TEXT_ENCODER,
      alternativeModels: [],
      offloadMode: 'whole-model-offload',
      offloadLabel: OFFLOAD_MODE_LABELS['whole-model-offload'],
      umt5OnCpu: true,
      tiledVaeDecode: false,
      tileSize: 512,
      multiSegmentEnabled: false,
      defaultSegments: 1,
      defaultSteps: 22,
      defaultCfg: 6.0,
      comfyLaunchFlags: ['--fp8_e4m3fn-text-enc', '--disable-xformers'],
    },
    medium: {
      vramGb: 16,
      level: 'medium',
      label: 'Medium (Balanced)',
      description: '720p (1280×704) 24 fps 6-second pass with whole-model offload and tiled VAE decode.',
      width: 1280,
      height: 704,
      fps: 24,
      frames: 145,
      framesRangeMin: 145,
      framesSliderMax: 169,
      defaultModel: 'Wan2.2-TI2V-5B-Q4_K_M.gguf',
      defaultVae: WAN_VAE_22,
      textEncoder: WAN_TEXT_ENCODER,
      alternativeModels: [],
      offloadMode: 'whole-model-offload',
      offloadLabel: OFFLOAD_MODE_LABELS['whole-model-offload'],
      umt5OnCpu: true,
      tiledVaeDecode: true,
      tileSize: 512,
      multiSegmentEnabled: false,
      defaultSegments: 1,
      defaultSteps: 26,
      defaultCfg: 6.0,
      comfyLaunchFlags: ['--fp8_e4m3fn-text-enc', '--disable-xformers'],
    },
    maximum: {
      vramGb: 16,
      level: 'maximum',
      label: 'Maximum (Max Safe Length)',
      description: '720p (1280×704) 24 fps 10-second clip with whole-model offload and tiled VAE (or 832×480 with Wan 2.1 I2V 14B).',
      width: 1280,
      height: 704,
      fps: 24,
      frames: 241,
      framesRangeMin: 241,
      framesSliderMax: 241,
      defaultModel: 'Wan2.2-TI2V-5B-Q4_K_M.gguf',
      defaultVae: WAN_VAE_22,
      textEncoder: WAN_TEXT_ENCODER,
      alternativeModels: [
        { modelFile: 'wan2.1_t2v_1.3B_bf16.safetensors', pairedVae: WAN_VAE_21, label: 'Wan 2.1 T2V 1.3B (BF16)', mode: 't2v' },
        {
          modelFile: 'wan2.1-i2v-14b-480p-Q4_K_M.gguf',
          pairedVae: WAN_VAE_21,
          label: 'Wan 2.1 I2V 14B 480p (recommended 832×480)',
          mode: 'i2v',
          maxRecommendedWidth: 832,
          maxRecommendedHeight: 480,
        },
      ],
      offloadMode: 'whole-model-offload',
      offloadLabel: OFFLOAD_MODE_LABELS['whole-model-offload'],
      umt5OnCpu: true,
      tiledVaeDecode: true,
      tileSize: 512,
      multiSegmentEnabled: false,
      defaultSegments: 1,
      defaultSteps: 28,
      defaultCfg: 6.0,
      comfyLaunchFlags: ['--fp8_e4m3fn-text-enc', '--disable-xformers'],
    },
  },
  24: {
    minimum: {
      vramGb: 24,
      level: 'minimum',
      label: 'Minimum (Fast Draft)',
      description: '720p 24 fps 5-second pass offloading UMT5 text encoder only.',
      width: 1280,
      height: 704,
      fps: 24,
      frames: 121,
      framesRangeMin: 121,
      framesSliderMax: 169,
      defaultModel: 'Wan2.2-TI2V-5B-Q4_K_M.gguf',
      defaultVae: WAN_VAE_22,
      textEncoder: WAN_TEXT_ENCODER,
      alternativeModels: [],
      offloadMode: 'text-encoder-only',
      offloadLabel: OFFLOAD_MODE_LABELS['text-encoder-only'],
      umt5OnCpu: true,
      tiledVaeDecode: false,
      tileSize: 512,
      multiSegmentEnabled: false,
      defaultSegments: 1,
      defaultSteps: 24,
      defaultCfg: 6.0,
      comfyLaunchFlags: ['--fp8_e4m3fn-text-enc', '--disable-xformers', '--highvram'],
    },
    medium: {
      vramGb: 24,
      level: 'medium',
      label: 'Medium (Balanced)',
      description: '720p 24 fps 10-second pass using Wan 2.2 TI2V 5B; the 480p Wan 2.1 I2V alternative is resolution-capped.',
      width: 1280,
      height: 704,
      fps: 24,
      frames: 241,
      framesRangeMin: 241,
      framesSliderMax: 289,
      defaultModel: 'Wan2.2-TI2V-5B-Q4_K_M.gguf',
      defaultVae: WAN_VAE_22,
      textEncoder: WAN_TEXT_ENCODER,
      alternativeModels: [
        { modelFile: 'wan2.1-i2v-14b-480p-Q4_K_M.gguf', pairedVae: WAN_VAE_21, label: 'Wan 2.1 I2V 14B 480p (max 832×480)', mode: 'i2v', maxRecommendedWidth: 832, maxRecommendedHeight: 480 },
      ],
      offloadMode: 'text-encoder-only',
      offloadLabel: OFFLOAD_MODE_LABELS['text-encoder-only'],
      umt5OnCpu: true,
      tiledVaeDecode: false,
      tileSize: 512,
      multiSegmentEnabled: false,
      defaultSegments: 1,
      defaultSteps: 28,
      defaultCfg: 6.0,
      comfyLaunchFlags: ['--fp8_e4m3fn-text-enc', '--disable-xformers', '--highvram'],
    },
    maximum: {
      vramGb: 24,
      level: 'maximum',
      label: 'Maximum (Max Safe Length)',
      description: '720p 24 fps 15-second pass using Wan 2.2 TI2V 5B with the diffusion model resident in VRAM and UMT5 offloaded only.',
      width: 1280,
      height: 704,
      fps: 24,
      frames: 361,
      framesRangeMin: 361,
      framesSliderMax: 361,
      defaultModel: 'Wan2.2-TI2V-5B-Q4_K_M.gguf',
      defaultVae: WAN_VAE_22,
      textEncoder: WAN_TEXT_ENCODER,
      alternativeModels: [
        { modelFile: 'wan2.1-i2v-14b-480p-Q4_K_M.gguf', pairedVae: WAN_VAE_21, label: 'Wan 2.1 I2V 14B 480p (max 832×480)', mode: 'i2v', maxRecommendedWidth: 832, maxRecommendedHeight: 480 },
      ],
      offloadMode: 'text-encoder-only',
      offloadLabel: OFFLOAD_MODE_LABELS['text-encoder-only'],
      umt5OnCpu: true,
      tiledVaeDecode: false,
      tileSize: 512,
      multiSegmentEnabled: false,
      defaultSegments: 1,
      defaultSteps: 30,
      defaultCfg: 6.0,
      comfyLaunchFlags: ['--fp8_e4m3fn-text-enc', '--disable-xformers', '--highvram'],
    },
  },
  32: {
    minimum: {
      vramGb: 32,
      level: 'minimum',
      label: 'Minimum (Fast Draft)',
      description: '720p 24 fps 7-second pass with any Wan model and no offloading.',
      width: 1280,
      height: 704,
      fps: 24,
      frames: 169,
      framesRangeMin: 169,
      framesSliderMax: 241,
      defaultModel: 'Wan2.2-TI2V-5B-Q4_K_M.gguf',
      defaultVae: WAN_VAE_22,
      textEncoder: WAN_TEXT_ENCODER,
      alternativeModels: [
        { modelFile: 'wan2.1-i2v-14b-480p-Q4_K_M.gguf', pairedVae: WAN_VAE_21, label: 'Wan 2.1 I2V 14B 480p (GGUF I2V)', mode: 'i2v' },
        { modelFile: 'wan2.1_t2v_1.3B_bf16.safetensors', pairedVae: WAN_VAE_21, label: 'Wan 2.1 T2V 1.3B (BF16)', mode: 't2v' },
        { modelFile: 'Wan2_1-T2V-1_3B_fp8_e4m3fn.safetensors', pairedVae: WAN_VAE_21, label: 'Wan 2.1 T2V 1.3B (FP8)', mode: 't2v' },
        { modelFile: 'wan2.1_vace_1.3B_fp16.safetensors', pairedVae: WAN_VAE_21, label: 'Wan 2.1 VACE 1.3B (Checkpoint)', mode: 'vace' },
      ],
      offloadMode: 'none',
      offloadLabel: OFFLOAD_MODE_LABELS.none,
      umt5OnCpu: false,
      tiledVaeDecode: false,
      tileSize: 512,
      multiSegmentEnabled: false,
      defaultSegments: 1,
      defaultSteps: 26,
      defaultCfg: 6.0,
      comfyLaunchFlags: ['--fp8_e4m3fn-text-enc', '--disable-xformers', '--gpu-only'],
    },
    medium: {
      vramGb: 32,
      level: 'medium',
      label: 'Medium (Balanced)',
      description: '720p 24 fps 13-second pass with any Wan model and no offloading.',
      width: 1280,
      height: 704,
      fps: 24,
      frames: 313,
      framesRangeMin: 313,
      framesSliderMax: 361,
      defaultModel: 'Wan2.2-TI2V-5B-Q4_K_M.gguf',
      defaultVae: WAN_VAE_22,
      textEncoder: WAN_TEXT_ENCODER,
      alternativeModels: [
        { modelFile: 'wan2.1-i2v-14b-480p-Q4_K_M.gguf', pairedVae: WAN_VAE_21, label: 'Wan 2.1 I2V 14B 480p (GGUF I2V)', mode: 'i2v' },
        { modelFile: 'wan2.1_t2v_1.3B_bf16.safetensors', pairedVae: WAN_VAE_21, label: 'Wan 2.1 T2V 1.3B (BF16)', mode: 't2v' },
        { modelFile: 'Wan2_1-T2V-1_3B_fp8_e4m3fn.safetensors', pairedVae: WAN_VAE_21, label: 'Wan 2.1 T2V 1.3B (FP8)', mode: 't2v' },
        { modelFile: 'wan2.1_vace_1.3B_fp16.safetensors', pairedVae: WAN_VAE_21, label: 'Wan 2.1 VACE 1.3B (Checkpoint)', mode: 'vace' },
      ],
      offloadMode: 'none',
      offloadLabel: OFFLOAD_MODE_LABELS.none,
      umt5OnCpu: false,
      tiledVaeDecode: false,
      tileSize: 512,
      multiSegmentEnabled: false,
      defaultSegments: 1,
      defaultSteps: 30,
      defaultCfg: 6.0,
      comfyLaunchFlags: ['--fp8_e4m3fn-text-enc', '--disable-xformers', '--gpu-only'],
    },
    maximum: {
      vramGb: 32,
      level: 'maximum',
      label: 'Maximum (Max Safe Length)',
      description: '720p 24 fps 481+ frames (~20.0s+) with any Wan model and full VRAM residency (no offloading).',
      width: 1280,
      height: 704,
      fps: 24,
      frames: 481,
      framesRangeMin: 481,
      framesSliderMax: 601,
      defaultModel: 'Wan2.2-TI2V-5B-Q4_K_M.gguf',
      defaultVae: WAN_VAE_22,
      textEncoder: WAN_TEXT_ENCODER,
      alternativeModels: [
        { modelFile: 'wan2.1-i2v-14b-480p-Q4_K_M.gguf', pairedVae: WAN_VAE_21, label: 'Wan 2.1 I2V 14B 480p (GGUF I2V)', mode: 'i2v' },
        { modelFile: 'wan2.1_t2v_1.3B_bf16.safetensors', pairedVae: WAN_VAE_21, label: 'Wan 2.1 T2V 1.3B (BF16)', mode: 't2v' },
        { modelFile: 'Wan2_1-T2V-1_3B_fp8_e4m3fn.safetensors', pairedVae: WAN_VAE_21, label: 'Wan 2.1 T2V 1.3B (FP8)', mode: 't2v' },
        { modelFile: 'wan2.1_vace_1.3B_fp16.safetensors', pairedVae: WAN_VAE_21, label: 'Wan 2.1 VACE 1.3B (Checkpoint)', mode: 'vace' },
      ],
      offloadMode: 'none',
      offloadLabel: OFFLOAD_MODE_LABELS.none,
      umt5OnCpu: false,
      tiledVaeDecode: false,
      tileSize: 512,
      multiSegmentEnabled: false,
      defaultSegments: 1,
      defaultSteps: 32,
      defaultCfg: 6.0,
      comfyLaunchFlags: ['--fp8_e4m3fn-text-enc', '--disable-xformers', '--gpu-only'],
    },
  },
};

export function getVideoPresetCell(
  vramTier: GpuVramTier = DEFAULT_GPU_VRAM_TIER,
  level: VideoPresetLevel = DEFAULT_VIDEO_PRESET_LEVEL,
): VideoPresetCell {
  return VIDEO_PRESET_MATRIX[vramTier][level];
}

export function isValidWanFrameCount(frames: number): boolean {
  return Number.isInteger(frames) && frames >= 5 && (frames - 1) % 4 === 0;
}

export function snapToWanFrameCount(frames: number, min = 5, max = 601): number {
  const safeMin = Math.max(5, Math.floor((min - 1) / 4) * 4 + 1);
  const safeMax = Math.max(safeMin, Math.floor((max - 1) / 4) * 4 + 1);
  const clamped = Math.max(safeMin, Math.min(safeMax, Math.round(Number.isFinite(frames) ? frames : safeMin)));
  const n = Math.round((clamped - 1) / 4);
  return Math.max(safeMin, Math.min(safeMax, n * 4 + 1));
}

export function snapToResolutionMultiple(value: number, multiple = 32, min = 256, max = 1920): number {
  const safe = Number.isFinite(value) ? value : min;
  const clamped = Math.max(min, Math.min(max, safe));
  return Math.max(min, Math.min(max, Math.round(clamped / multiple) * multiple));
}

export function resolveWanModelSpec(modelFile: string): WanModelSpec | null {
  const base = modelFile.trim().replace(/\\/g, '/').split('/').pop() || '';
  return Object.prototype.hasOwnProperty.call(WAN_MODEL_INVENTORY, base)
    ? WAN_MODEL_INVENTORY[base]
    : null;
}

export function resolvePairedVae(modelFile: string): WanVaeFile {
  const spec = resolveWanModelSpec(modelFile);
  if (spec) return spec.pairedVae;
  return /wan2\.2|wan2_2/i.test(modelFile) ? WAN_VAE_22 : WAN_VAE_21;
}

export function buildSettingsFromPreset(
  vramTier: GpuVramTier = DEFAULT_GPU_VRAM_TIER,
  presetLevel: VideoPresetLevel = DEFAULT_VIDEO_PRESET_LEVEL,
  existingPrompt?: { prompt?: string; negativePrompt?: string; seed?: number },
): VideoGenerationSettings {
  const cell = getVideoPresetCell(vramTier, presetLevel);
  const spec = resolveWanModelSpec(cell.defaultModel);
  return {
    vramTier,
    presetLevel,
    width: cell.width,
    height: cell.height,
    fps: cell.fps,
    frames: cell.frames,
    modelFile: cell.defaultModel,
    vaeFile: cell.defaultVae,
    textEncoder: WAN_TEXT_ENCODER,
    offloadMode: cell.offloadMode,
    blocksToSwap: cell.offloadMode === 'partial-block-swap' ? 20 : 0,
    umt5OnCpu: cell.umt5OnCpu,
    tiledVaeDecode: cell.tiledVaeDecode,
    tileSize: cell.tileSize,
    multiSegmentEnabled: cell.multiSegmentEnabled,
    segments: cell.defaultSegments,
    segmentPrompts: [],
    seedMode: 'increment',
    steps: cell.defaultSteps,
    cfg: cell.defaultCfg,
    seed: existingPrompt?.seed ?? -1,
    mode: spec?.mode ?? 't2v',
    prompt: existingPrompt?.prompt ?? '',
    negativePrompt: existingPrompt?.negativePrompt ?? 'low quality, blurry, watermark, distorted anatomy, flickering',
  };
}

/** Returns true if any tuned preset parameter was manually overridden by the user. */
export function detectIsCustomPreset(settings: VideoGenerationSettings): boolean {
  const cell = getVideoPresetCell(settings.vramTier, settings.presetLevel);
  const expectedBlocks = cell.offloadMode === 'partial-block-swap' ? 20 : 0;
  return (
    settings.width !== cell.width ||
    settings.height !== cell.height ||
    settings.fps !== cell.fps ||
    settings.frames !== cell.frames ||
    settings.modelFile !== cell.defaultModel ||
    settings.vaeFile !== cell.defaultVae ||
    settings.textEncoder !== cell.textEncoder ||
    settings.offloadMode !== cell.offloadMode ||
    (settings.offloadMode === 'partial-block-swap' && typeof settings.blocksToSwap === 'number' && settings.blocksToSwap !== expectedBlocks) ||
    settings.umt5OnCpu !== cell.umt5OnCpu ||
    settings.tiledVaeDecode !== cell.tiledVaeDecode ||
    settings.multiSegmentEnabled !== cell.multiSegmentEnabled ||
    settings.segments !== cell.defaultSegments
  );
}

/** Maps a measured GPU VRAM capacity (MiB) to the safest matching tier without exceeding actual VRAM. */
export function detectMatchingVramTier(vramTotalMb: number | null | undefined): GpuVramTier | null {
  if (typeof vramTotalMb !== 'number' || !Number.isFinite(vramTotalMb) || vramTotalMb <= 0) return null;
  const gb = vramTotalMb / 1024;
  if (gb >= 30) return 32;
  if (gb >= 22) return 24;
  if (gb >= 14.5) return 16;
  if (gb >= 10.5) return 12;
  return 8;
}

export function isLowSystemRamForTier(vramTier: GpuVramTier, ramTotalBytes: number): boolean {
  if (!Number.isFinite(ramTotalBytes) || ramTotalBytes <= 0) return false;
  if (vramTier !== 8 && vramTier !== 12) return false;
  // Slightly under 32 GiB (e.g. 31.2 GiB reported usable) counts as 32 GB hardware; flag genuine < 30 GiB systems.
  return ramTotalBytes / (1024 ** 3) < 30;
}

export function estimateClipDurationSec(frames: number, fps: number, segments = 1): number {
  const safeFps = Math.max(1, Number.isFinite(fps) ? fps : 16);
  const safeSegs = Math.max(1, Math.min(12, Math.floor(Number.isFinite(segments) ? segments : 1)));
  const singleSec = Math.max(0, (frames - 1) / safeFps);
  return Number((singleSec * safeSegs).toFixed(1));
}

export function formatVideoPresetKey(tier: GpuVramTier, level: VideoPresetLevel): string {
  return `${tier}gb-${level}`;
}
