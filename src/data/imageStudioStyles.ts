import type {
  ImageAspectRatioPreset,
  ImageIntentProfileId,
  ImagePerformancePresetId,
  ImageStudioConfigState,
  ImageStyleCategory,
  ImageVisualStyle,
  ModelLaneKind,
} from '../types/imageStudio';

import {
  DEFAULT_VISUAL_STYLE_ID,
  SHARED_VISUAL_STYLES,
  VISUAL_STYLE_CATEGORIES,
  VISUAL_STYLE_CATEGORY_META,
  buildVisualStylePrompt,
} from './visualStyles';

export {
  DEFAULT_VISUAL_STYLE_ID,
  SHARED_VISUAL_STYLES,
  VISUAL_STYLE_CATEGORIES,
  VISUAL_STYLE_CATEGORY_META,
  buildVisualStylePrompt,
};

export const IMAGE_STYLE_CATEGORIES: ReadonlyArray<{ id: ImageStyleCategory | 'all'; label: string }> = [
  { id: 'all', label: `All (${SHARED_VISUAL_STYLES.length})` },
  ...VISUAL_STYLE_CATEGORIES.map((category) => ({
    id: category,
    label: category.toUpperCase(),
  })),
];

export const IMAGE_PERFORMANCE_PRESETS: ReadonlyArray<{
  id: ImagePerformancePresetId;
  label: string;
  steps: number;
  cfg: number;
  sampler: string;
  scheduler: string;
  hint: string;
}> = [
  {
    id: 'quality',
    label: 'Quality',
    steps: 25,
    cfg: 6.5,
    sampler: 'dpmpp_2m_sde',
    scheduler: 'karras',
    hint: '25 steps · Full detail & crisp prompt fidelity on RTX 3070 Ti',
  },
  {
    id: 'speed',
    label: 'Speed',
    steps: 12,
    cfg: 5.5,
    sampler: 'dpmpp_2m',
    scheduler: 'karras',
    hint: '12 steps · Fast balanced drafts',
  },
  {
    id: 'extreme_speed',
    label: 'Extreme Speed',
    steps: 8,
    cfg: 2.5,
    sampler: 'dpmpp_sde',
    scheduler: 'sgm_uniform',
    hint: '8 steps · LCM / Turbo / Hyper agile workflow',
  },
  {
    id: 'lightning',
    label: 'Lightning',
    steps: 4,
    cfg: 1.8,
    sampler: 'dpmpp_sde',
    scheduler: 'karras',
    hint: '4 steps · RealVisXL / SDXL Lightning ultra-fast',
  },
  {
    id: 'hyper_sd',
    label: 'Hyper-SD',
    steps: 6,
    cfg: 2.0,
    sampler: 'euler',
    scheduler: 'sgm_uniform',
    hint: '6 steps · Hyper-SD LoRA/checkpoint profile',
  },
];

export const IMAGE_INTENT_PROFILES: ReadonlyArray<{
  id: ImageIntentProfileId;
  label: string;
  promptSuffix: string;
  negativeAdd: string;
  hint: string;
}> = [
  {
    id: 'photoreal',
    label: 'Photoreal',
    promptSuffix: '',
    negativeAdd: '',
    hint: 'Preserves your exact prompt verbatim with zero injected buzzwords',
  },
  {
    id: 'transparent_cutout',
    label: 'Transparent Cutout',
    promptSuffix: 'isolated single centered subject on solid pure white studio background, clean silhouette, no cast shadow',
    negativeAdd: 'cluttered background, scenery, checkerboard, watermark, text, shadow gradient',
    hint: 'Isolated on uniform backdrop for instant 1-click flat Background Removal',
  },
  {
    id: 'watermark_logo',
    label: 'Watermark Logo',
    promptSuffix: 'clean minimalist vector emblem logo mark, bold sharp geometry, flat solid background, crisp edges',
    negativeAdd: 'photographic noise, messy textures, blurry edges, multi-panel collage',
    hint: 'Crisp emblem/badge artwork ready for overlays and HUD corner branding',
  },
  {
    id: 'reference_edit',
    label: 'Reference Edit (img2img)',
    promptSuffix: '',
    negativeAdd: '',
    hint: 'Uses balanced denoising (~0.55) to transform an uploaded reference/inpaint image',
  },
];

export const IMAGE_ASPECT_RATIOS: ReadonlyArray<ImageAspectRatioPreset> = [
  { id: '1024x1024', label: '1024 × 1024 (1:1 SDXL)', width: 1024, height: 1024, ratioTag: '1:1' },
  { id: '1152x896', label: '1152 × 896 (9:7 Landscape)', width: 1152, height: 896, ratioTag: '9:7' },
  { id: '896x1152', label: '896 × 1152 (7:9 Portrait)', width: 896, height: 1152, ratioTag: '7:9' },
  { id: '1216x832', label: '1216 × 832 (3:2 Photo)', width: 1216, height: 832, ratioTag: '3:2' },
  { id: '832x1216', label: '832 × 1216 (2:3 Poster)', width: 832, height: 1216, ratioTag: '2:3' },
  { id: '1344x768', label: '1344 × 768 (16:9 Cinema)', width: 1344, height: 768, ratioTag: '16:9' },
  { id: '768x1344', label: '768 × 1344 (9:16 Vertical)', width: 768, height: 1344, ratioTag: '9:16' },
  { id: '1536x640', label: '1536 × 640 (21:9 Ultra-Wide)', width: 1536, height: 640, ratioTag: '21:9' },
  { id: '640x1536', label: '640 × 1536 (9:21 Tower)', width: 640, height: 1536, ratioTag: '9:21' },
  { id: '1024x600', label: '1024 × 600 (Case LCD Wide)', width: 1024, height: 600, ratioTag: '17:10' },
  { id: '1408x640', label: '1408 × 640 (Header Banner)', width: 1408, height: 640, ratioTag: '11:5' },
  { id: '896x512', label: '896 × 512 (Fast Widescreen)', width: 896, height: 512, ratioTag: '7:4' },
  { id: '768x512', label: '768 × 512 (3:2 Fast SD)', width: 768, height: 512, ratioTag: '3:2' },
  { id: '512x512', label: '512 × 512 (1:1 Quick Draft)', width: 512, height: 512, ratioTag: '1:1' },
];

// Shared 175-style visual library (single source of truth with GIF Maker)
export const IMAGE_STUDIO_STYLES: ReadonlyArray<ImageVisualStyle> = SHARED_VISUAL_STYLES;

export const DEFAULT_IMAGE_STUDIO_CONFIG: ImageStudioConfigState = {
  performancePreset: 'quality',
  aspectRatioId: '1024x1024',
  customDimensions: false,
  width: 1024,
  height: 1024,
  imageNumber: 1,
  randomSeed: true,
  seed: 424242,
  negativePrompt: '',
  prePurgeVram: true,
  intentProfile: 'photoreal',
  selectedStyleIds: [],
  modelLane: 'checkpoint',
  checkpoint: '',
  unet: '',
  weightDtype: 'fp8_e4m3fn',
  clip1: '',
  clip2: '',
  dualClipType: 'flux',
  vae: '',
  autoTuneModel: true,
  loraSlots: [
    { id: 'lora-1', enabled: false, name: '', weight: 0.75 },
    { id: 'lora-2', enabled: false, name: '', weight: 0.65 },
  ],
  cfg: 6.5,
  steps: 25,
  sampler: 'dpmpp_2m_sde',
  scheduler: 'karras',
  denoise: 1.0,
  sharpening: 0,
  fluxGuidance: 3.5,
  varyUpscaleMode: 'disabled',
  enhancementOrder: 'after',
  inpaintMethod: 'default',
};

export function detectOptimalImageModelPatch(params: {
  modelName: string;
  lane: ModelLaneKind;
  samplers: string[];
  schedulers: string[];
  clips: string[];
  vaes: string[];
}): Partial<ImageStudioConfigState> {
  const lower = params.modelName.toLowerCase();
  const pick = (preferred: string[], available: string[], fallback: string) => {
    for (const cand of preferred) {
      const hit = available.find((x) => x.toLowerCase() === cand.toLowerCase());
      if (hit) return hit;
    }
    return fallback;
  };
  const findContains = (needle: string[], available: string[]) =>
    available.find((item) => needle.some((n) => item.toLowerCase().includes(n))) ?? '';

  if (lower.includes('flux')) {
    const isSchnell = lower.includes('schnell');
    const isGguf = params.lane === 'gguf' || lower.endsWith('.gguf');
    const patch: Partial<ImageStudioConfigState> = {
      modelLane: isGguf ? 'gguf' : 'unet',
      weightDtype: isGguf ? 'default' : 'fp8_e4m3fn',
      dualClipType: 'flux',
      performancePreset: isSchnell ? 'lightning' : 'speed',
      steps: isSchnell ? 4 : 16,
      cfg: 1.0,
      fluxGuidance: isSchnell ? 1.0 : 3.5,
      sampler: pick(['euler', 'dpmpp_2m'], params.samplers, 'euler'),
      scheduler: pick(['beta', 'simple', 'sgm_uniform'], params.schedulers, 'beta'),
    };
    const clipL = findContains(['clip_l', 'clipl'], params.clips);
    const t5 = findContains(['t5xxl', 't5'], params.clips);
    if (clipL) patch.clip1 = clipL;
    if (t5) patch.clip2 = t5;
    const ae = findContains(['ae.safetensors', 'flux'], params.vaes);
    if (ae) patch.vae = ae;
    return patch;
  }

  if (lower.includes('lightning') || lower.includes('turbo')) {
    return {
      performancePreset: 'lightning',
      steps: 6,
      cfg: 2.0,
      sampler: pick(['dpmpp_sde', 'dpmpp_2m_sde', 'euler_ancestral'], params.samplers, 'dpmpp_sde'),
      scheduler: pick(['karras', 'sgm_uniform', 'normal'], params.schedulers, 'karras'),
      vae: findContains(['sdxl_vae', 'sdxl'], params.vaes),
    };
  }

  if (lower.includes('hyper')) {
    return {
      performancePreset: 'hyper_sd',
      steps: 8,
      cfg: 2.5,
      sampler: pick(['euler', 'dpmpp_sde'], params.samplers, 'euler'),
      scheduler: pick(['sgm_uniform', 'karras'], params.schedulers, 'sgm_uniform'),
    };
  }

  if (
    lower.includes('sd15') ||
    lower.includes('sd1.5') ||
    lower.includes('v1-5') ||
    lower.includes('dreamshaper_8') ||
    lower.includes('realisticvision')
  ) {
    return {
      performancePreset: 'quality',
      steps: 22,
      cfg: 6.5,
      sampler: pick(['dpmpp_2m', 'dpmpp_2m_sde', 'euler_ancestral'], params.samplers, 'dpmpp_2m'),
      scheduler: pick(['karras', 'normal'], params.schedulers, 'karras'),
    };
  }

  // SDXL default (Juggernaut-XL, RealVisXL, Illustrious, Pony, etc.) — prompt-accurate RTX 3070 Ti target
  return {
    performancePreset: 'quality',
    steps: 25,
    cfg: 6.5,
    sampler: pick(['dpmpp_2m_sde', 'dpmpp_2m', 'euler'], params.samplers, 'dpmpp_2m_sde'),
    scheduler: pick(['karras', 'sgm_uniform', 'normal'], params.schedulers, 'karras'),
    vae: findContains(['sdxl_vae', 'sdxl'], params.vaes),
  };
}
