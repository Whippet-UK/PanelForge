import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import type { Express, Request, Response } from 'express';
import type {
  AdaptedComfyWorkflowResult,
  ComfyWorkflowGraph,
  GpuVramTier,
  VideoComfyCapabilities,
  VideoGenerationSettings,
  VideoGpuDetection,
  VideoPresetLevel,
  VideoRenderJob,
  VideoSeedMode,
  VideoSegmentInfo,
  WanLoaderNode,
} from '../../src/types/videoStudio.ts';
import {
  DEFAULT_GPU_VRAM_TIER,
  DEFAULT_VIDEO_PRESET_LEVEL,
  FORBIDDEN_FLUX_TEXT_ENCODER,
  GPU_VRAM_TIERS,
  VIDEO_PRESET_LEVELS,
  VIDEO_PRESET_MATRIX,
  WAN_MODEL_INVENTORY,
  WAN_TEXT_ENCODER,
  buildSettingsFromPreset,
  detectMatchingVramTier,
  getVideoPresetCell,
  isLowSystemRamForTier,
  isValidWanFrameCount,
  resolvePairedVae,
  resolveWanModelSpec,
  snapToResolutionMultiple,
  snapToWanFrameCount,
} from '../../src/utils/videoStudioPresets.ts';
import { registerCreativeAssetFile, resolveCreativeAssetFile } from './creative-asset-services.ts';

const execFileAsync = promisify(execFile);

export interface VideoStudioServiceOptions {
  isLocalRequest: (req: Request) => boolean;
  appendDebugLog?: (
    subsystem: 'GIF Story / ComfyUI' | 'FFmpeg Export' | 'Server',
    severity: 'info' | 'warn' | 'error',
    message: string,
    detail?: string,
  ) => void;
}

export interface AdaptWorkflowOptions {
  settings: VideoGenerationSettings;
  startImageFile?: string | null;
  segmentIndex?: number;
  seedOverride?: number;
  availableNodes?: Partial<VideoComfyCapabilities['nodes']>;
  /** Preview-only hint allowing offline inspection of the WanVideoWrapper block-swap graph. Never set blindly for live jobs. */
  preferWanVideoWrapper?: boolean;
}

const DEFAULT_OUTPUT_DIR = path.resolve(process.cwd(), 'storage', 'video-studio', 'outputs');

function resolveOutputDir(): string {
  const override = process.env.PANELFORGE_VIDEO_STUDIO_DIR?.trim();
  return override ? path.resolve(override) : DEFAULT_OUTPUT_DIR;
}

export async function verifyVideoOutputFile(filePath: string): Promise<{ sizeBytes: number }> {
  const stat = await fs.promises.stat(filePath);
  if (!stat.isFile() || stat.size <= 0) {
    throw new Error(`Video output is missing or empty: ${path.basename(filePath)}`);
  }
  return { sizeBytes: stat.size };
}

function isRelativeOutside(baseDir: string, candidatePath: string): boolean {
  const rel = path.relative(path.resolve(baseDir), path.resolve(candidatePath));
  return rel.startsWith('..') || path.isAbsolute(rel);
}

function resolveComfyUrl(): string {
  return (process.env.COMFYUI_URL || 'http://127.0.0.1:8188').replace(/\/$/, '');
}

function resolveFfmpegBin(): string {
  return (process.env.FFMPEG_BIN || 'ffmpeg').trim() || 'ffmpeg';
}

function resolveFfprobeBin(): string {
  return (process.env.FFPROBE_BIN || 'ffprobe').trim() || 'ffprobe';
}

function sanitizeFilename(input: string): string {
  return input.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.+/g, '.').slice(0, 120);
}

export function decodeVideoStartFrameDataUrl(value: unknown): { buffer: Buffer; mimeType: string; extension: string } {
  if (typeof value !== 'string') throw new Error('Start frame must be supplied as an image data URL.');
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) throw new Error('Start frame must be a PNG, JPEG or WebP image.');
  const mimeType = `image/${match[1]}`;
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > 12 * 1024 * 1024) throw new Error('Start frame must be non-empty and no larger than 12 MB.');
  const isPng = mimeType === 'image/png' && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const isJpeg = mimeType === 'image/jpeg' && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isWebp = mimeType === 'image/webp' && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP';
  if (!isPng && !isJpeg && !isWebp) throw new Error('Start frame image signature does not match its declared file type.');
  return { buffer, mimeType, extension: match[1] === 'jpeg' ? 'jpg' : match[1] };
}

function normalizeTier(value: unknown): GpuVramTier {
  const n = Number(value);
  return (GPU_VRAM_TIERS as readonly number[]).includes(n)
    ? (n as GpuVramTier)
    : DEFAULT_GPU_VRAM_TIER;
}

function normalizeLevel(value: unknown): VideoPresetLevel {
  const s = String(value || '').toLowerCase();
  return (VIDEO_PRESET_LEVELS as readonly string[]).includes(s)
    ? (s as VideoPresetLevel)
    : DEFAULT_VIDEO_PRESET_LEVEL;
}

/** Resolve an image-conditioned model for continuation. T2V-only and VACE sources switch to Wan 2.2 TI2V. */
export function resolveVideoComfyLaunchFlags(settings: VideoGenerationSettings): string[] {
  // Preserve the user's proven Gina ComfyUI baseline. The selected offload profile
  // adds only a memory-mode flag; UMT5 placement and tiled decode are workflow-level settings.
  const flags = ['--fp8_e4m3fn-text-enc', '--disable-xformers'];
  switch (settings.offloadMode) {
    case 'aggressive-sequential':
    case 'sequential-lowvram':
    case 'partial-block-swap':
      flags.push('--lowvram');
      break;
    case 'whole-model-offload':
      break;
    case 'text-encoder-only':
      flags.push('--highvram');
      break;
    case 'none':
      flags.push('--gpu-only');
      break;
  }
  return flags;
}

export function buildVideoContinuationSettings(settings: VideoGenerationSettings): VideoGenerationSettings {
  const sourceSpec = resolveWanModelSpec(settings.modelFile);
  const continuationModel = !sourceSpec || sourceSpec.mode === 't2v' || sourceSpec.mode === 'vace'
    ? 'Wan2.2-TI2V-5B-Q4_K_M.gguf'
    : settings.modelFile;
  return {
    ...settings,
    modelFile: continuationModel,
    vaeFile: resolvePairedVae(continuationModel),
    mode: resolveWanModelSpec(continuationModel)?.mode ?? 'ti2v',
  };
}

export function sanitizeVideoSettings(raw: unknown): VideoGenerationSettings {
  const input = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const tier = normalizeTier(input.vramTier);
  const level = normalizeLevel(input.presetLevel);
  const base = buildSettingsFromPreset(tier, level);
  const cell = getVideoPresetCell(tier, level);

  const requestedModel = typeof input.modelFile === 'string' && input.modelFile.trim()
    ? input.modelFile.trim().replace(/\\/g, '/').split('/').pop() || base.modelFile
    : base.modelFile;

  // Reject retired LTX filenames outright inside Video Studio presets/jobs.
  const modelFile = /ltx/i.test(requestedModel) ? base.modelFile : requestedModel;
  const spec = resolveWanModelSpec(modelFile);
  const pairedVae = resolvePairedVae(modelFile);

  const widthCeiling = spec?.maxRecommendedWidth ?? 1920;
  const heightCeiling = spec?.maxRecommendedHeight ?? 1088;
  const width = snapToResolutionMultiple(Number(input.width ?? base.width), 32, 256, widthCeiling);
  const height = snapToResolutionMultiple(Number(input.height ?? base.height), 32, 256, heightCeiling);
  const fps = Math.max(8, Math.min(60, Math.round(Number(input.fps ?? base.fps) || base.fps)));
  // The server and UI enforce the same selected-preset single-pass frame ceiling.
  const maxFrames = cell.framesSliderMax;
  const frames = snapToWanFrameCount(Number(input.frames ?? base.frames), 5, maxFrames);
  const segments = Math.max(1, Math.min(8, Math.floor(Number(input.segments ?? base.segments) || 1)));
  const multiSegmentEnabled = typeof input.multiSegmentEnabled === 'boolean'
    ? input.multiSegmentEnabled
    : base.multiSegmentEnabled;

  const allowedOffloads = new Set([
    'aggressive-sequential',
    'sequential-lowvram',
    'partial-block-swap',
    'whole-model-offload',
    'text-encoder-only',
    'none',
  ]);
  const offloadMode = typeof input.offloadMode === 'string' && allowedOffloads.has(input.offloadMode)
    ? (input.offloadMode as VideoGenerationSettings['offloadMode'])
    : base.offloadMode;

  const textEncoderRaw = typeof input.textEncoder === 'string' ? input.textEncoder.trim() : WAN_TEXT_ENCODER;
  const textEncoder = !textEncoderRaw || textEncoderRaw.toLowerCase() === FORBIDDEN_FLUX_TEXT_ENCODER.toLowerCase()
    ? WAN_TEXT_ENCODER
    : textEncoderRaw;

  const rawBlocks = Number(input.blocksToSwap ?? base.blocksToSwap ?? 0);
  const blocksToSwap = offloadMode === 'partial-block-swap'
    ? Math.max(0, Math.min(40, Number.isFinite(rawBlocks) ? Math.round(rawBlocks) : 20))
    : 0;
  const rawSegPrompts = Array.isArray(input.segmentPrompts) ? input.segmentPrompts : [];
  const segmentPrompts = rawSegPrompts
    .slice(0, 8)
    .map((entry) => (typeof entry === 'string' ? entry.trim().slice(0, 4000) : ''));
  const seedModeRaw = typeof input.seedMode === 'string' ? input.seedMode : 'increment';
  const seedMode: VideoSeedMode = seedModeRaw === 'fixed' || seedModeRaw === 'random' ? seedModeRaw : 'increment';

  return {
    vramTier: tier,
    presetLevel: level,
    width,
    height,
    fps,
    frames,
    modelFile,
    vaeFile: pairedVae,
    textEncoder,
    offloadMode,
    blocksToSwap,
    umt5OnCpu: offloadMode === 'text-encoder-only' ? true : offloadMode === 'none' ? false : (typeof input.umt5OnCpu === 'boolean' ? input.umt5OnCpu : base.umt5OnCpu),
    tiledVaeDecode: typeof input.tiledVaeDecode === 'boolean' ? input.tiledVaeDecode : base.tiledVaeDecode,
    tileSize: Math.max(128, Math.min(1024, Math.round(Number(input.tileSize ?? base.tileSize) / 64) * 64 || base.tileSize)),
    multiSegmentEnabled,
    segments: multiSegmentEnabled ? segments : 1,
    segmentPrompts,
    seedMode,
    steps: Math.max(4, Math.min(60, Math.round(Number(input.steps ?? base.steps) || base.steps))),
    cfg: Math.max(1, Math.min(15, Number((Number(input.cfg ?? base.cfg) || base.cfg).toFixed(1)))),
    seed: Number.isInteger(Number(input.seed)) ? Number(input.seed) : -1,
    mode: spec?.mode ?? (input.mode === 'i2v' || input.mode === 'ti2v' || input.mode === 'vace' ? input.mode : 't2v'),
    prompt: typeof input.prompt === 'string' ? input.prompt.trim().slice(0, 4000) : '',
    negativePrompt: typeof input.negativePrompt === 'string'
      ? input.negativePrompt.trim().slice(0, 2000)
      : base.negativePrompt,
  };
}

/**
 * Pure ComfyUI API workflow builder & adapter for Phase 19 Wan models.
 * Dynamically routes .gguf -> UnetLoaderGGUF, .safetensors -> UNETLoader,
 * VACE checkpoints -> CheckpointLoaderSimple, enforces UMT5 text encoder
 * and matching Wan VAE, and wires VAEDecodeTiled + I2V last-frame chaining.
 */
export function adaptWorkflowForComfySession(options: AdaptWorkflowOptions): AdaptedComfyWorkflowResult {
  const settings = sanitizeVideoSettings(options.settings);
  const warnings: string[] = [];
  const errors: string[] = [];
  const cell = getVideoPresetCell(settings.vramTier, settings.presetLevel);
  const spec = resolveWanModelSpec(settings.modelFile);

  if (options.settings.textEncoder && options.settings.textEncoder.toLowerCase().includes(FORBIDDEN_FLUX_TEXT_ENCODER.toLowerCase())) {
    warnings.push(`Blocked FLUX text encoder (${FORBIDDEN_FLUX_TEXT_ENCODER}) — enforced ${WAN_TEXT_ENCODER} for Wan compatibility.`);
  }
  if (/ltx/i.test(options.settings.modelFile || '')) {
    warnings.push(`Retired LTX model reference ignored — routed to ${settings.modelFile}.`);
  }

  const isGguf = /\.gguf$/i.test(settings.modelFile);
  const loaderNode: WanLoaderNode = spec
    ? spec.loaderNode
    : isGguf
      ? 'UnetLoaderGGUF'
      : 'UNETLoader';

  const expectedVae = resolvePairedVae(settings.modelFile);
  const vaeFile = settings.vaeFile === expectedVae ? settings.vaeFile : expectedVae;
  if (options.settings.vaeFile && options.settings.vaeFile !== expectedVae) {
    warnings.push(`Corrected VAE pairing from ${options.settings.vaeFile} to ${expectedVae} for ${settings.modelFile}.`);
  }

  const hasStartImage = Boolean(options.startImageFile && options.startImageFile.trim());
  const useI2v = hasStartImage || settings.mode === 'i2v';
  const requestedBlocks = settings.offloadMode === 'partial-block-swap'
    ? Math.max(0, Math.min(40, Math.round(settings.blocksToSwap ?? 20)))
    : 0;
  const wrapperNodes = options.availableNodes;
  const wrapperAvailable = Boolean(
    wrapperNodes?.wanVideoModelLoader === true &&
    wrapperNodes?.wanVideoBlockSwap === true &&
    wrapperNodes?.wanVideoTextEncode === true &&
    wrapperNodes?.wanVideoVaeLoader === true &&
    wrapperNodes?.wanVideoSampler === true &&
    wrapperNodes?.wanVideoDecode === true &&
    (useI2v ? wrapperNodes?.wanVideoI2vEncode === true : wrapperNodes?.wanVideoEmptyEmbeds === true),
  );
  const useWanVideoWrapperBlockSwap = settings.offloadMode === 'partial-block-swap'
    && requestedBlocks > 0
    && settings.mode !== 'vace'
    && (wrapperAvailable || options.preferWanVideoWrapper === true);

  if (useWanVideoWrapperBlockSwap) {
    if (useI2v && options.availableNodes?.loadImage === false) {
      errors.push('ComfyUI LoadImage node is not available for WanVideoWrapper I2V start frames.');
    }
    if (options.availableNodes?.vhsVideoCombine === false && options.availableNodes?.saveAnimatedWebp === false) {
      errors.push('Neither VHS_VideoCombine nor SaveAnimatedWEBP is available for output encoding.');
    }

    const seed = typeof options.seedOverride === 'number' && options.seedOverride >= 0
      ? Math.floor(options.seedOverride)
      : settings.seed >= 0
        ? Math.floor(settings.seed)
        : Math.floor(Math.random() * 2_000_000_000);
    const segTag = typeof options.segmentIndex === 'number' ? `_seg${String(options.segmentIndex + 1).padStart(2, '0')}` : '';
    const outputPrefix = `panelforge_wan_${settings.vramTier}gb_${settings.presetLevel}${segTag}_bs${requestedBlocks}`;
    const workflow: ComfyWorkflowGraph = {
      '11': {
        class_type: 'WanVideoBlockSwap',
        inputs: {
          blocks_to_swap: requestedBlocks,
          offload_img_emb: false,
          offload_txt_emb: false,
          use_non_blocking: true,
        },
        _meta: { title: `Wan Explicit Block Swap (${requestedBlocks} blocks)` },
      },
      '1': {
        class_type: 'WanVideoModelLoader',
        inputs: {
          model: settings.modelFile,
          base_precision: spec?.weightDtype === 'fp8_e4m3fn' ? 'fp8_e4m3fn' : 'fp16_fast',
          quantization: 'disabled',
          load_device: 'offload_device',
          attention_mode: 'sdpa',
          block_swap_args: ['11', 0],
        },
        _meta: { title: 'WanVideoWrapper Model Loader (Block Swap)' },
      },
      '2': {
        class_type: 'WanVideoTextEncode',
        inputs: {
          positive_prompt: settings.prompt || 'Cinematic wide shot, smooth natural camera motion, sharp detail',
          negative_prompt: settings.negativePrompt,
          t5: WAN_TEXT_ENCODER,
          force_offload: settings.umt5OnCpu,
        },
        _meta: { title: 'UMT5 XXL FP8 Scaled Text Encode (WanVideoWrapper)' },
      },
      '3': {
        class_type: 'WanVideoVAELoader',
        inputs: {
          model_name: vaeFile,
          precision: 'bf16',
        },
        _meta: { title: `Paired Wan VAE (${vaeFile})` },
      },
    };

    if (useI2v) {
      workflow['6'] = {
        class_type: 'LoadImage',
        inputs: { image: hasStartImage ? options.startImageFile!.trim() : 'start_frame.png' },
        _meta: { title: hasStartImage && (options.segmentIndex ?? 0) > 0 ? 'Previous Segment Last Frame' : 'Start Frame Image (I2V / TI2V)' },
      };
      workflow['7'] = {
        class_type: 'WanVideoImageToVideoEncode',
        inputs: {
          vae: ['3', 0],
          start_image: ['6', 0],
          width: settings.width,
          height: settings.height,
          num_frames: settings.frames,
          noise_aug_strength: 0.0,
          start_latent_strength: 1.0,
          end_latent_strength: 1.0,
          force_offload: true,
        },
        _meta: { title: 'WanVideoWrapper I2V Encode' },
      };
    } else {
      workflow['7'] = {
        class_type: 'WanVideoEmptyEmbeds',
        inputs: {
          width: settings.width,
          height: settings.height,
          num_frames: settings.frames,
        },
        _meta: { title: 'WanVideoWrapper Empty Embeds (4n+1 frames)' },
      };
    }

    workflow['8'] = {
      class_type: 'WanVideoSampler',
      inputs: {
        model: ['1', 0],
        image_embeds: ['7', 0],
        text_embeds: ['2', 0],
        steps: settings.steps,
        cfg: settings.cfg,
        shift: 5.0,
        seed,
        force_offload: true,
        scheduler: 'unipc',
        riflex_freq_index: 0,
      },
      _meta: { title: `WanVideoWrapper Sampler (${settings.vramTier} GB · ${requestedBlocks} blocks swapped)` },
    };

    workflow['9'] = {
      class_type: 'WanVideoDecode',
      inputs: {
        vae: ['3', 0],
        samples: ['8', 0],
        enable_vae_tiling: settings.tiledVaeDecode,
        tile_x: settings.tileSize,
        tile_y: settings.tileSize,
        tile_stride_x: Math.max(64, Math.floor(settings.tileSize / 2)),
        tile_stride_y: Math.max(64, Math.floor(settings.tileSize / 2)),
      },
      _meta: { title: settings.tiledVaeDecode ? 'Tiled WanVideoWrapper VAE Decode' : 'WanVideoWrapper VAE Decode' },
    };

    if (options.availableNodes?.vhsVideoCombine === false) {
      workflow['10'] = {
        class_type: 'SaveAnimatedWEBP',
        inputs: {
          images: ['9', 0],
          filename_prefix: outputPrefix,
          fps: settings.fps,
          lossless: false,
          quality: 90,
          method: 'default',
        },
        _meta: { title: 'Save Animated Output' },
      };
    } else {
      workflow['10'] = {
        class_type: 'VHS_VideoCombine',
        inputs: {
          images: ['9', 0],
          frame_rate: settings.fps,
          loop_count: 0,
          filename_prefix: outputPrefix,
          format: 'video/h264-mp4',
          pix_fmt: 'yuv420p',
          crf: 19,
          save_output: true,
          pingpong: false,
        },
        _meta: { title: 'Video Combine (H.264 MP4)' },
      };
    }

    if (!wrapperAvailable && options.preferWanVideoWrapper) {
      warnings.push('Previewing WanVideoWrapper block-swap graph offline. Live renders require ComfyUI-WanVideoWrapper nodes to be installed and reported by ComfyUI.');
    }

    return {
      ok: errors.length === 0,
      workflow,
      workflowEngine: 'wan-video-wrapper',
      loaderNode,
      modelFile: settings.modelFile,
      vaeFile,
      textEncoder: WAN_TEXT_ENCODER,
      tiledVaeDecode: settings.tiledVaeDecode,
      umt5OnCpu: settings.umt5OnCpu,
      offloadMode: settings.offloadMode,
      blockSwapApplied: true,
      blockSwapCount: requestedBlocks,
      launchFlags: resolveVideoComfyLaunchFlags(settings),
      warnings,
      errors,
    };
  }

  if (loaderNode === 'UnetLoaderGGUF' && options.availableNodes?.unetGguf === false) errors.push('ComfyUI-GGUF (UnetLoaderGGUF) is not reported by the connected ComfyUI server.');
  if (loaderNode === 'UNETLoader' && options.availableNodes?.unetLoader === false) errors.push('ComfyUI UNETLoader node is not reported by the connected server.');
  if (loaderNode === 'CheckpointLoaderSimple' && options.availableNodes?.checkpointLoader === false) errors.push('ComfyUI CheckpointLoaderSimple node is not reported by the connected server.');
  if (options.availableNodes?.clipLoader === false) errors.push('ComfyUI CLIPLoader node is not available for UMT5.');
  if (options.availableNodes?.clipTextEncode === false) errors.push('ComfyUI CLIPTextEncode node is not available.');
  if (options.availableNodes?.vaeLoader === false) errors.push('ComfyUI VAELoader node is not available.');
  if (options.availableNodes?.kSampler === false) errors.push('ComfyUI KSampler node is not available.');
  if (!isValidWanFrameCount(settings.frames)) {
    warnings.push(`Snapped frame count to valid 4n+1 value (${settings.frames}).`);
  }
  if (settings.width % 32 !== 0 || settings.height % 32 !== 0) {
    warnings.push('Resolution snapped to a multiple of 32 for Wan latent compatibility.');
  }
  if (settings.vramTier <= 12 && settings.modelFile === 'wan2.1-i2v-14b-480p-Q4_K_M.gguf' && settings.width > 832) {
    warnings.push('wan2.1-i2v-14b-480p-Q4_K_M.gguf is tuned for 832×480 on 8–12 GB GPUs; higher width increases OOM risk.');
  }
  if (settings.mode === 'vace' && !hasStartImage) {
    warnings.push('Wan 2.1 VACE 1.3B is running in base checkpoint T2V mode because no control video or mask node is attached.');
  }

  const seed = typeof options.seedOverride === 'number' && options.seedOverride >= 0
    ? Math.floor(options.seedOverride)
    : settings.seed >= 0
      ? Math.floor(settings.seed)
      : Math.floor(Math.random() * 2_000_000_000);

  const workflow: ComfyWorkflowGraph = {};

  if (loaderNode === 'UnetLoaderGGUF') {
    workflow['1'] = {
      class_type: 'UnetLoaderGGUF',
      inputs: { unet_name: settings.modelFile },
      _meta: { title: 'Wan GGUF Diffusion Model Loader' },
    };
  } else if (loaderNode === 'CheckpointLoaderSimple') {
    workflow['1'] = {
      class_type: 'CheckpointLoaderSimple',
      inputs: { ckpt_name: settings.modelFile },
      _meta: { title: 'Wan VACE Checkpoint Loader' },
    };
  } else {
    workflow['1'] = {
      class_type: 'UNETLoader',
      inputs: {
        unet_name: settings.modelFile,
        weight_dtype: spec?.weightDtype ?? 'default',
      },
      _meta: { title: 'Wan UNet / Diffusion Model Loader' },
    };
  }

  workflow['2'] = {
    class_type: 'CLIPLoader',
    inputs: {
      clip_name: WAN_TEXT_ENCODER,
      type: 'wan',
      ...(settings.umt5OnCpu ? { device: 'cpu' } : {}),
    },
    _meta: { title: 'UMT5 XXL FP8 Scaled Text Encoder (Wan)' },
  };

  workflow['3'] = {
    class_type: 'VAELoader',
    inputs: { vae_name: vaeFile },
    _meta: { title: `Paired Wan VAE (${vaeFile})` },
  };

  workflow['4'] = {
    class_type: 'CLIPTextEncode',
    inputs: { text: settings.prompt || 'Cinematic wide shot, smooth natural camera motion, sharp detail', clip: ['2', 0] },
    _meta: { title: 'Positive Prompt (Wan)' },
  };

  workflow['5'] = {
    class_type: 'CLIPTextEncode',
    inputs: { text: settings.negativePrompt, clip: ['2', 0] },
    _meta: { title: 'Negative Prompt (Wan)' },
  };

  if (useI2v && options.availableNodes?.wanImageToVideo === false) errors.push('ComfyUI WanImageToVideo node is not available for I2V/TI2V generation or continuation.');
  if (useI2v && options.availableNodes?.loadImage === false) errors.push('ComfyUI LoadImage node is not available for I2V/TI2V start frames.');
  if (!useI2v && options.availableNodes?.emptyHunyuanLatentVideo === false) errors.push('ComfyUI EmptyHunyuanLatentVideo node is not available for Wan T2V.');
  if (settings.offloadMode === 'partial-block-swap') {
    warnings.push('The generic UNET/GGUF workflow does not expose an explicit block-swap count. Install ComfyUI-WanVideoWrapper (WanVideoBlockSwap, WanVideoModelLoader, WanVideoTextEncode, WanVideoVAELoader, WanVideoSampler, WanVideoDecode) to enable explicit block swapping; falling back to --lowvram.');
  }
  if (settings.tiledVaeDecode && options.availableNodes?.vaeDecodeTiled === false) errors.push('ComfyUI VAEDecodeTiled node is not available for the selected low-VRAM preset.');
  if (!settings.tiledVaeDecode && options.availableNodes?.vaeDecode === false) errors.push('ComfyUI VAEDecode node is not available.');
  if (options.availableNodes?.vhsVideoCombine === false && options.availableNodes?.saveAnimatedWebp === false) errors.push('Neither VHS_VideoCombine nor SaveAnimatedWEBP is available for output encoding.');

  if (useI2v) {
    workflow['6'] = {
      class_type: 'LoadImage',
      inputs: { image: hasStartImage ? options.startImageFile!.trim() : 'start_frame.png' },
      _meta: { title: hasStartImage && (options.segmentIndex ?? 0) > 0 ? 'Previous Segment Last Frame' : 'Start Frame Image (I2V / TI2V)' },
    };
    workflow['7'] = {
      class_type: 'WanImageToVideo',
      inputs: {
        positive: ['4', 0],
        negative: ['5', 0],
        vae: ['3', 0],
        start_image: ['6', 0],
        width: settings.width,
        height: settings.height,
        length: settings.frames,
        batch_size: 1,
      },
      _meta: { title: 'Wan Image-to-Video Latent' },
    };
  } else {
    workflow['7'] = {
      class_type: 'EmptyHunyuanLatentVideo',
      inputs: {
        width: settings.width,
        height: settings.height,
        length: settings.frames,
        batch_size: 1,
      },
      _meta: { title: 'Wan Text-to-Video Latent (4n+1 frames)' },
    };
  }

  workflow['8'] = {
    class_type: 'KSampler',
    inputs: {
      model: ['1', 0],
      positive: useI2v ? ['7', 0] : ['4', 0],
      negative: useI2v ? ['7', 1] : ['5', 0],
      latent_image: useI2v ? ['7', 2] : ['7', 0],
      seed,
      steps: settings.steps,
      cfg: settings.cfg,
      sampler_name: 'uni_pc',
      scheduler: 'simple',
      denoise: 1.0,
    },
    _meta: { title: `Wan KSampler (${settings.vramTier} GB · ${settings.presetLevel})` },
  };

  if (settings.tiledVaeDecode) {
    workflow['9'] = {
      class_type: 'VAEDecodeTiled',
      inputs: {
        samples: ['8', 0],
        vae: ['3', 0],
        tile_size: settings.tileSize,
        overlap: 64,
        temporal_size: Math.min(64, Math.max(8, settings.frames)),
        temporal_overlap: 8,
      },
      _meta: { title: 'Tiled Wan VAE Decode (Low-VRAM Safe)' },
    };
  } else {
    workflow['9'] = {
      class_type: 'VAEDecode',
      inputs: { samples: ['8', 0], vae: ['3', 0] },
      _meta: { title: 'Standard Wan VAE Decode' },
    };
  }

  const segTag = typeof options.segmentIndex === 'number' ? `_seg${String(options.segmentIndex + 1).padStart(2, '0')}` : '';
  const outputPrefix = `panelforge_wan_${settings.vramTier}gb_${settings.presetLevel}${segTag}`;

  if (options.availableNodes?.vhsVideoCombine === false) {
    workflow['10'] = {
      class_type: 'SaveAnimatedWEBP',
      inputs: {
        images: ['9', 0],
        filename_prefix: outputPrefix,
        fps: settings.fps,
        lossless: false,
        quality: 90,
        method: 'default',
      },
      _meta: { title: 'Save Animated Output' },
    };
  } else {
    workflow['10'] = {
      class_type: 'VHS_VideoCombine',
      inputs: {
        images: ['9', 0],
        frame_rate: settings.fps,
        loop_count: 0,
        filename_prefix: outputPrefix,
        format: 'video/h264-mp4',
        pix_fmt: 'yuv420p',
        crf: 19,
        save_output: true,
        pingpong: false,
      },
      _meta: { title: 'Video Combine (H.264 MP4)' },
    };
  }

  return {
    ok: errors.length === 0,
    workflow,
    workflowEngine: 'native-comfy',
    loaderNode,
    modelFile: settings.modelFile,
    vaeFile,
    textEncoder: WAN_TEXT_ENCODER,
    tiledVaeDecode: settings.tiledVaeDecode,
    umt5OnCpu: settings.umt5OnCpu,
    offloadMode: settings.offloadMode,
    blockSwapApplied: false,
    blockSwapCount: 0,
    launchFlags: resolveVideoComfyLaunchFlags(settings),
    warnings,
    errors,
  };
}

/** Extracts the last decoded frame of a video segment to PNG for I2V/TI2V continuation chaining. */
export async function extractLastFramePng(inputVideoPath: string, outputPngPath: string): Promise<void> {
  await fs.promises.mkdir(path.dirname(outputPngPath), { recursive: true });
  await execFileAsync(resolveFfmpegBin(), [
    '-y',
    '-sseof', '-0.1',
    '-i', inputVideoPath,
    '-frames:v', '1',
    '-update', '1',
    '-q:v', '2',
    outputPngPath,
  ], { timeout: 60_000 });
  const stat = await fs.promises.stat(outputPngPath);
  if (!stat.isFile() || stat.size === 0) {
    throw new Error('FFmpeg did not produce a non-empty last-frame PNG.');
  }
}

/** Non-destructively muxes a video MP4 with an audio track into a new MP4 file via FFmpeg. */
export async function muxVideoWithAudio(options: {
  videoPath: string;
  audioPath: string;
  outputMp4Path: string;
  volumeDb?: number;
  loopAudio?: boolean;
  trimToVideo?: boolean;
}): Promise<void> {
  const volumeDb = Number.isFinite(options.volumeDb)
    ? Math.max(-36, Math.min(12, Number(options.volumeDb)))
    : 0;
  const loopAudio = options.loopAudio === true;
  const trimToVideo = options.trimToVideo !== false;
  await fs.promises.mkdir(path.dirname(options.outputMp4Path), { recursive: true });

  const args: string[] = ['-y', '-i', options.videoPath];
  if (loopAudio) {
    args.push('-stream_loop', '-1');
  }
  args.push('-i', options.audioPath);
  args.push('-map', '0:v:0', '-map', '1:a:0');
  if (volumeDb !== 0) {
    args.push('-af', `volume=${volumeDb.toFixed(1)}dB`);
  }
  args.push('-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k');
  if (trimToVideo) {
    args.push('-shortest');
  }
  args.push('-movflags', '+faststart', options.outputMp4Path);
  await execFileAsync(resolveFfmpegBin(), args, { timeout: 120_000 });
}

/** Concatenates sequential video segments into a single MP4 via FFmpeg concat demuxer (re-encodes cleanly on copy mismatch). */
export async function concatVideoSegments(segmentPaths: string[], outputMp4Path: string): Promise<void> {
  if (segmentPaths.length === 0) {
    throw new Error('No video segments provided for concatenation.');
  }
  await fs.promises.mkdir(path.dirname(outputMp4Path), { recursive: true });
  if (segmentPaths.length === 1) {
    await fs.promises.copyFile(segmentPaths[0], outputMp4Path);
    return;
  }

  const listPath = path.join(os.tmpdir(), `pf-wan-concat-${crypto.randomUUID()}.txt`);
  const listContent = segmentPaths
    .map((p) => `file '${path.resolve(p).replace(/\\/g, '/').replace(/'/g, "'\\''")}'`)
    .join('\n');
  await fs.promises.writeFile(listPath, `${listContent}\n`, 'utf8');

  try {
    try {
      await execFileAsync(resolveFfmpegBin(), [
        '-y',
        '-f', 'concat',
        '-safe', '0',
        '-i', listPath,
        '-c', 'copy',
        outputMp4Path,
      ], { timeout: 120_000 });
    } catch {
      await execFileAsync(resolveFfmpegBin(), [
        '-y',
        '-f', 'concat',
        '-safe', '0',
        '-i', listPath,
        '-c:v', 'libx264',
        '-pix_fmt', 'yuv420p',
        '-preset', 'medium',
        '-crf', '20',
        '-movflags', '+faststart',
        outputMp4Path,
      ], { timeout: 300_000 });
    }
  } finally {
    await fs.promises.rm(listPath, { force: true }).catch(() => undefined);
  }
}

/** Detects real GPU VRAM via nvidia-smi (or ComfyUI /system_stats fallback) and real system RAM. */
export async function detectVideoHostHardware(
  selectedTier: GpuVramTier = DEFAULT_GPU_VRAM_TIER,
): Promise<VideoGpuDetection> {
  const ramTotalBytes = os.totalmem();
  const ramFreeBytes = os.freemem();
  const ramTotalGb = Number((ramTotalBytes / (1024 ** 3)).toFixed(1));
  const lowRamWarningFor8And12Gb = isLowSystemRamForTier(selectedTier, ramTotalBytes);

  let gpuName: string | null = null;
  let vramTotalMb: number | null = null;
  let vramFreeMb: number | null = null;
  let source: VideoGpuDetection['source'] = 'unavailable';

  // 1) Preferred authoritative probe: nvidia-smi
  try {
    const { stdout } = await execFileAsync(
      'nvidia-smi',
      ['--query-gpu=name,memory.total,memory.free', '--format=csv,noheader,nounits'],
      { timeout: 3500 },
    );
    const firstLine = stdout.split(/\r?\n/).map((l) => l.trim()).find(Boolean);
    if (firstLine) {
      const [namePart, totalPart, freePart] = firstLine.split(',').map((s) => s.trim());
      const total = Number(totalPart);
      const free = Number(freePart);
      if (Number.isFinite(total) && total > 0) {
        gpuName = namePart || null;
        vramTotalMb = Math.round(total);
        vramFreeMb = Number.isFinite(free) && free >= 0 ? Math.round(free) : null;
        source = 'nvidia-smi';
      }
    }
  } catch {
    // nvidia-smi unavailable on this host; fall back to ComfyUI /system_stats.
  }

  // 2) Fallback authoritative probe: running ComfyUI /system_stats
  if (source === 'unavailable') {
    try {
      const resp = await fetch(`${resolveComfyUrl()}/system_stats`, { signal: AbortSignal.timeout(1500) });
      if (resp.ok) {
        const stats = (await resp.json()) as {
          devices?: Array<{ name?: string; vram_total?: number; vram_free?: number }>;
        };
        const dev = Array.isArray(stats?.devices) ? stats.devices[0] : null;
        if (dev && typeof dev.vram_total === 'number' && dev.vram_total > 0) {
          gpuName = typeof dev.name === 'string' ? dev.name : null;
          vramTotalMb = Math.round(dev.vram_total / (1024 * 1024));
          vramFreeMb = typeof dev.vram_free === 'number' ? Math.round(dev.vram_free / (1024 * 1024)) : null;
          source = 'comfyui';
        }
      }
    } catch {
      // ComfyUI offline.
    }
  }

  const recommendedTier = detectMatchingVramTier(vramTotalMb);
  const note = source === 'nvidia-smi'
    ? 'Measured live via nvidia-smi. Default 8 GB tier is never overridden automatically.'
    : source === 'comfyui'
      ? 'Measured live via ComfyUI /system_stats. Default 8 GB tier is never overridden automatically.'
      : 'No live NVIDIA GPU telemetry available on this host (nvidia-smi and ComfyUI offline). Keeping safe 8 GB default.';

  return {
    measuredAt: new Date().toISOString(),
    gpuName,
    vramTotalMb,
    vramFreeMb,
    source,
    recommendedTier,
    ramTotalBytes,
    ramFreeBytes,
    ramTotalGb,
    lowRamWarningFor8And12Gb,
    note,
  };
}

async function probeVideoDurationSec(filePath: string): Promise<number | null> {
  try {
    const { stdout } = await execFileAsync(resolveFfprobeBin(), [
      '-v', 'error',
      '-show_entries', 'format=duration',
      '-of', 'default=noprint_wrappers=1:nokey=1',
      filePath,
    ], { timeout: 5000 });
    const value = Number(stdout.trim());
    return Number.isFinite(value) && value > 0 ? Number(value.toFixed(2)) : null;
  } catch {
    return null;
  }
}

async function probeFfmpegCapabilities(): Promise<{
  ffmpegAvailable: boolean;
  ffmpegVersion: string | null;
  ffprobeAvailable: boolean;
}> {
  let ffmpegAvailable = false;
  let ffmpegVersion: string | null = null;
  let ffprobeAvailable = false;
  try {
    const { stdout } = await execFileAsync(resolveFfmpegBin(), ['-version'], { timeout: 3000 });
    ffmpegAvailable = true;
    ffmpegVersion = stdout.split(/\r?\n/)[0]?.trim() || 'ffmpeg';
  } catch {
    ffmpegAvailable = false;
  }
  try {
    await execFileAsync(resolveFfprobeBin(), ['-version'], { timeout: 3000 });
    ffprobeAvailable = true;
  } catch {
    ffprobeAvailable = false;
  }
  return { ffmpegAvailable, ffmpegVersion, ffprobeAvailable };
}

async function inspectComfyCapabilities(): Promise<VideoComfyCapabilities> {
  const comfyuiUrl = resolveComfyUrl();
  const ff = await probeFfmpegCapabilities();
  const emptyCaps: VideoComfyCapabilities = {
    online: false,
    comfyuiUrl,
    nodes: {
      unetLoader: false,
      unetGguf: false,
      checkpointLoader: false,
      clipLoader: false,
      clipTextEncode: false,
      kSampler: false,
      vaeLoader: false,
      vaeDecode: false,
      vaeDecodeTiled: false,
      wanImageToVideo: false,
      emptyHunyuanLatentVideo: false,
      loadImage: false,
      vhsVideoCombine: false,
      saveAnimatedWebp: false,
      wanVideoModelLoader: false,
      wanVideoBlockSwap: false,
      wanVideoTextEncode: false,
      wanVideoVaeLoader: false,
      wanVideoEmptyEmbeds: false,
      wanVideoI2vEncode: false,
      wanVideoSampler: false,
      wanVideoDecode: false,
    },
    installedModels: { unets: [], ggufUnets: [], checkpoints: [], textEncoders: [], vaes: [] },
    ...ff,
  };

  try {
    const ping = await fetch(`${comfyuiUrl}/system_stats`, { signal: AbortSignal.timeout(1500) });
    if (!ping.ok) {
      return { ...emptyCaps, error: `ComfyUI returned HTTP ${ping.status}.` };
    }
  } catch {
    return { ...emptyCaps, error: 'ComfyUI is offline at ' + comfyuiUrl };
  }

  const nodeNames = [
    'UNETLoader',
    'UnetLoaderGGUF',
    'CheckpointLoaderSimple',
    'CLIPLoader',
    'CLIPTextEncode',
    'KSampler',
    'VAELoader',
    'VAEDecode',
    'VAEDecodeTiled',
    'WanImageToVideo',
    'EmptyHunyuanLatentVideo',
    'LoadImage',
    'VHS_VideoCombine',
    'SaveAnimatedWEBP',
    'WanVideoModelLoader',
    'WanVideoBlockSwap',
    'WanVideoTextEncode',
    'WanVideoVAELoader',
    'WanVideoEmptyEmbeds',
    'WanVideoImageToVideoEncode',
    'WanVideoSampler',
    'WanVideoDecode',
  ];

  const infos: Record<string, any> = {};
  await Promise.all(
    nodeNames.map(async (name) => {
      try {
        const resp = await fetch(`${comfyuiUrl}/object_info/${encodeURIComponent(name)}`, {
          signal: AbortSignal.timeout(3000),
        });
        if (!resp.ok) return;
        const json = (await resp.json()) as Record<string, unknown>;
        infos[name] = json?.[name] ?? null;
      } catch {
        infos[name] = null;
      }
    }),
  );

  const choices = (node: string, field: string): string[] => {
    const spec = infos[node]?.input?.required?.[field] ?? infos[node]?.input?.optional?.[field];
    return Array.isArray(spec) && Array.isArray(spec[0]) ? spec[0].map(String) : [];
  };

  return {
    online: true,
    comfyuiUrl,
    nodes: {
      unetLoader: Boolean(infos.UNETLoader),
      unetGguf: Boolean(infos.UnetLoaderGGUF),
      checkpointLoader: Boolean(infos.CheckpointLoaderSimple),
      clipLoader: Boolean(infos.CLIPLoader),
      clipTextEncode: Boolean(infos.CLIPTextEncode),
      kSampler: Boolean(infos.KSampler),
      vaeLoader: Boolean(infos.VAELoader),
      vaeDecode: Boolean(infos.VAEDecode),
      vaeDecodeTiled: Boolean(infos.VAEDecodeTiled),
      wanImageToVideo: Boolean(infos.WanImageToVideo),
      emptyHunyuanLatentVideo: Boolean(infos.EmptyHunyuanLatentVideo),
      loadImage: Boolean(infos.LoadImage),
      vhsVideoCombine: Boolean(infos.VHS_VideoCombine),
      saveAnimatedWebp: Boolean(infos.SaveAnimatedWEBP),
      wanVideoModelLoader: Boolean(infos.WanVideoModelLoader),
      wanVideoBlockSwap: Boolean(infos.WanVideoBlockSwap),
      wanVideoTextEncode: Boolean(infos.WanVideoTextEncode),
      wanVideoVaeLoader: Boolean(infos.WanVideoVAELoader),
      wanVideoEmptyEmbeds: Boolean(infos.WanVideoEmptyEmbeds),
      wanVideoI2vEncode: Boolean(infos.WanVideoImageToVideoEncode),
      wanVideoSampler: Boolean(infos.WanVideoSampler),
      wanVideoDecode: Boolean(infos.WanVideoDecode),
    },
    installedModels: {
      unets: choices('UNETLoader', 'unet_name').filter((n) => !/ltx/i.test(n)),
      ggufUnets: choices('UnetLoaderGGUF', 'unet_name').filter((n) => !/ltx/i.test(n)),
      checkpoints: choices('CheckpointLoaderSimple', 'ckpt_name').filter((n) => !/ltx/i.test(n)),
      textEncoders: choices('CLIPLoader', 'clip_name'),
      vaes: choices('VAELoader', 'vae_name'),
    },
    ...ff,
  };
}

export function registerVideoStudioServices(app: Express, options: VideoStudioServiceOptions): void {
  const jobs = new Map<string, VideoRenderJob>();
  const cancelFlags = new Set<string>();

  const guard = (req: Request, res: Response): boolean => {
    if (!options.isLocalRequest(req)) {
      res.status(403).json({ error: 'Video Studio endpoints are restricted to localhost.' });
      return false;
    }
    return true;
  };

  const logEvent = (job: VideoRenderJob, level: 'info' | 'warn' | 'error' | 'success', message: string) => {
    job.events.push({ time: new Date().toISOString(), level, message });
    if (job.events.length > 100) job.events.shift();
    options.appendDebugLog?.(
      'GIF Story / ComfyUI',
      level === 'error' ? 'error' : level === 'warn' ? 'warn' : 'info',
      `[Video Studio] ${message}`,
    );
  };

  app.get('/api/video-studio/presets', (req, res) => {
    if (!guard(req, res)) return;
    res.json({
      defaultVramTier: DEFAULT_GPU_VRAM_TIER,
      defaultPresetLevel: DEFAULT_VIDEO_PRESET_LEVEL,
      tiers: GPU_VRAM_TIERS,
      levels: VIDEO_PRESET_LEVELS,
      models: WAN_MODEL_INVENTORY,
      textEncoder: WAN_TEXT_ENCODER,
      matrix: VIDEO_PRESET_MATRIX,
    });
  });

  app.get('/api/video-studio/status', async (req, res) => {
    if (!guard(req, res)) return;
    const caps = await inspectComfyCapabilities();
    res.json(caps);
  });

  app.post('/api/video-studio/detect-gpu', async (req, res) => {
    if (!guard(req, res)) return;
    const tier = normalizeTier(req.body?.selectedTier);
    const detection = await detectVideoHostHardware(tier);
    res.json(detection);
  });

  app.post('/api/video-studio/start-frame', async (req, res) => {
    if (!guard(req, res)) return;
    try {
      const decoded = decodeVideoStartFrameDataUrl(req.body?.dataUrl);
      const filename = `panelforge_start_${crypto.randomUUID()}.${decoded.extension}`;
      const form = new FormData();
      const uploadBuffer = new ArrayBuffer(decoded.buffer.byteLength);
      new Uint8Array(uploadBuffer).set(decoded.buffer);
      form.append('image', new Blob([uploadBuffer], { type: decoded.mimeType }), filename);
      form.append('overwrite', 'true');
      const upload = await fetch(`${resolveComfyUrl()}/upload/image`, { method: 'POST', body: form, signal: AbortSignal.timeout(20_000) });
      if (!upload.ok) return res.status(503).json({ error: `ComfyUI start-frame upload failed (HTTP ${upload.status}).` });
      const result = await upload.json() as { name?: string };
      return res.json({ ok: true, name: result.name || filename });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to upload start frame to ComfyUI.';
      return res.status(400).json({ error: message });
    }
  });

  app.post('/api/video-studio/preview-workflow', (req, res) => {
    if (!guard(req, res)) return;
    const settings = sanitizeVideoSettings(req.body?.settings);
    const startImageFile = typeof req.body?.startImageFile === 'string' ? req.body.startImageFile : null;
    const segmentIndex = Number.isInteger(Number(req.body?.segmentIndex)) ? Number(req.body.segmentIndex) : 0;
    const preferWanVideoWrapper = req.body?.engine === 'wan-video-wrapper';
    const adapted = adaptWorkflowForComfySession({ settings, startImageFile, segmentIndex, preferWanVideoWrapper });
    res.json(adapted);
  });

  app.get('/api/video-studio/jobs', (req, res) => {
    if (!guard(req, res)) return;
    const list = Array.from(jobs.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ jobs: list.slice(0, 30) });
  });

  app.post('/api/video-studio/jobs/:jobId/cancel', async (req, res) => {
    if (!guard(req, res)) return;
    const job = jobs.get(req.params.jobId);
    if (!job) return res.status(404).json({ error: 'Job not found.' });
    cancelFlags.add(job.id);
    if (job.status === 'running' || job.status === 'queued') {
      job.status = 'cancelled';
      job.finishedAt = new Date().toISOString();
      logEvent(job, 'warn', 'Cancellation requested — sending /interrupt to ComfyUI.');
      await fetch(`${resolveComfyUrl()}/interrupt`, { method: 'POST', signal: AbortSignal.timeout(2000) }).catch(() => undefined);
    }
    return res.json({ ok: true, job });
  });

  app.get('/api/video-studio/outputs/:fileName', async (req, res) => {
    if (!guard(req, res)) return;
    const outDir = resolveOutputDir();
    const safeName = sanitizeFilename(req.params.fileName);
    const target = path.resolve(outDir, safeName);
    if (isRelativeOutside(outDir, target)) {
      return res.status(400).json({ error: 'Invalid output filename.' });
    }
    try {
      await fs.promises.access(target);
      if (req.query.download === '1') {
        res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
      }
      return res.sendFile(target);
    } catch {
      return res.status(404).json({ error: 'Output file not found.' });
    }
  });

  app.post('/api/video-studio/mux-audio', async (req, res) => {
    if (!guard(req, res)) return;
    const videoFileName = typeof req.body?.videoFileName === 'string' ? req.body.videoFileName.trim() : '';
    const audioAssetId = typeof req.body?.audioAssetId === 'string' ? req.body.audioAssetId.trim() : '';
    const audioAssetVersion = Number(req.body?.audioAssetVersion);
    const volumeDb = req.body?.volumeDb !== undefined ? Number(req.body.volumeDb) : 0;
    const loopAudio = req.body?.loopAudio === true;
    const trimToVideo = req.body?.trimToVideo !== false;
    const videoAssetId = typeof req.body?.videoAssetId === 'string' ? req.body.videoAssetId.trim() : '';
    const videoAssetVersion = Number(req.body?.videoAssetVersion);

    if (!videoFileName || !audioAssetId || !Number.isSafeInteger(audioAssetVersion) || audioAssetVersion < 1) {
      return res.status(400).json({ error: 'Provide videoFileName, audioAssetId, and a positive integer audioAssetVersion.' });
    }

    const outDir = resolveOutputDir();
    const safeVideoName = sanitizeFilename(videoFileName);
    const videoPath = path.resolve(outDir, safeVideoName);
    if (isRelativeOutside(outDir, videoPath)) {
      return res.status(400).json({ error: 'Invalid video output filename.' });
    }

    try {
      await fs.promises.access(videoPath, fs.constants.R_OK);
    } catch {
      return res.status(404).json({ error: `Video output file not found: ${safeVideoName}.` });
    }

    const mediaCaps = await probeFfmpegCapabilities();
    if (!mediaCaps.ffmpegAvailable) {
      return res.status(503).json({ error: 'FFmpeg is unavailable on this PC. Install FFmpeg or configure FFMPEG_BIN to mux audio.' });
    }

    let resolvedAudio: Awaited<ReturnType<typeof resolveCreativeAssetFile>>;
    try {
      resolvedAudio = await resolveCreativeAssetFile(audioAssetId, audioAssetVersion);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to resolve audio asset.';
      return res.status(404).json({ error: msg });
    }
    if (resolvedAudio.record.mediaFamily !== 'audio' && resolvedAudio.record.mediaFamily !== 'music') {
      return res.status(400).json({ error: `Selected asset is ${resolvedAudio.record.mediaFamily}; only audio or music assets can be muxed.` });
    }

    const baseName = path.basename(safeVideoName, path.extname(safeVideoName)).slice(0, 48);
    const muxFileName = `${baseName}_audio_${Date.now().toString(36)}.mp4`;
    const muxPath = path.resolve(outDir, muxFileName);
    if (isRelativeOutside(outDir, muxPath)) {
      return res.status(400).json({ error: 'Invalid mux output path.' });
    }

    try {
      await muxVideoWithAudio({
        videoPath,
        audioPath: resolvedAudio.filePath,
        outputMp4Path: muxPath,
        volumeDb,
        loopAudio,
        trimToVideo,
      });
      const verified = await verifyVideoOutputFile(muxPath);
      const durationSec = mediaCaps.ffprobeAvailable ? await probeVideoDurationSec(muxPath) : null;
      const inheritedStatus = resolvedAudio.record.licensing?.status === 'non-commercial-only'
        ? 'non-commercial-only'
        : 'unverified';
      const inheritedWarning = resolvedAudio.record.licensing?.status === 'non-commercial-only'
        ? 'Audio source is marked non-commercial-only; this muxed video inherits that restriction.'
        : 'Derived muxed video combines Wan video and pinned audio; review both source licences before commercial use.';
      const parentRef = videoAssetId && Number.isSafeInteger(videoAssetVersion) && videoAssetVersion >= 1
        ? { assetId: videoAssetId, version: videoAssetVersion }
        : { assetId: resolvedAudio.record.assetId, version: resolvedAudio.record.version };
      const registered = await registerCreativeAssetFile(muxPath, outDir, {
        name: `${baseName} + ${resolvedAudio.record.name.slice(0, 40)}`,
        mediaFamily: 'video',
        origin: 'derived',
        parent: parentRef,
        source: {
          studio: 'video-studio',
          operation: 'mux-audio',
        },
        technical: durationSec !== null ? { durationMs: Math.round(durationSec * 1000) } : undefined,
        licensing: {
          status: inheritedStatus,
          warning: inheritedWarning,
        },
        originalFileName: muxFileName,
      });
      return res.json({
        ok: true,
        fileName: muxFileName,
        outputUrl: `/api/video-studio/outputs/${encodeURIComponent(muxFileName)}`,
        bytes: verified.sizeBytes,
        durationSec,
        durationSource: durationSec !== null ? 'ffprobe' : null,
        outputAssetRef: { assetId: registered.assetId, version: registered.version },
        audioAssetRef: { assetId: resolvedAudio.record.assetId, version: resolvedAudio.record.version },
        licenseStatus: inheritedStatus,
        licenseWarning: inheritedWarning,
      });
    } catch (err) {
      await fs.promises.unlink(muxPath).catch(() => undefined);
      const msg = err instanceof Error ? err.message : 'FFmpeg audio muxing failed.';
      return res.status(500).json({ error: msg });
    }
  });

  app.post('/api/video-studio/jobs', async (req, res) => {
    if (!guard(req, res)) return;
    const settings = sanitizeVideoSettings(req.body?.settings);
    if (!settings.prompt) {
      return res.status(400).json({ error: 'Enter a video prompt before starting generation.' });
    }

    const caps = await inspectComfyCapabilities();
    if (!caps.online) {
      return res.status(503).json({
        error: `ComfyUI is offline (${caps.comfyuiUrl}). Start ComfyUI with the matching VRAM launcher flags before generating.`,
        capabilities: caps,
      });
    }

    const startImageName = typeof req.body?.startImageName === 'string' ? sanitizeFilename(req.body.startImageName) : null;
    const selectedModelSpec = resolveWanModelSpec(settings.modelFile);
    if (selectedModelSpec?.mode === 'i2v' && !startImageName) return res.status(400).json({ error: 'The selected Wan I2V model requires an uploaded start frame.' });
    if (startImageName && selectedModelSpec?.mode === 't2v') return res.status(400).json({ error: 'T2V-only models cannot consume a start image. Select Wan 2.2 TI2V or Wan 2.1 I2V.' });
    const adaptedCheck = adaptWorkflowForComfySession({ settings, startImageFile: startImageName, availableNodes: caps.nodes });
    if (!adaptedCheck.ok) return res.status(400).json({ error: adaptedCheck.errors.join(' '), warnings: adaptedCheck.warnings });
    const installedFor = (spec: ReturnType<typeof resolveWanModelSpec>): string[] => !spec ? [] : spec.loaderNode === 'UnetLoaderGGUF' ? caps.installedModels.ggufUnets : spec.loaderNode === 'CheckpointLoaderSimple' ? caps.installedModels.checkpoints : caps.installedModels.unets;
    const missingAssets = (spec: ReturnType<typeof resolveWanModelSpec>, vae: string): string[] => {
      const missing: string[] = [];
      const models = installedFor(spec);
      if (spec && models.length > 0 && !models.includes(spec.filename)) missing.push(spec.filename);
      if (caps.installedModels.textEncoders.length > 0 && !caps.installedModels.textEncoders.includes(WAN_TEXT_ENCODER)) missing.push(WAN_TEXT_ENCODER);
      if (caps.installedModels.vaes.length > 0 && !caps.installedModels.vaes.includes(vae)) missing.push(vae);
      return missing;
    };
    const initialMissing = missingAssets(selectedModelSpec, settings.vaeFile);
    if (initialMissing.length > 0) return res.status(400).json({ error: `ComfyUI does not report these required Wan files: ${initialMissing.join(', ')}.` });
    const totalSegments = settings.multiSegmentEnabled ? settings.segments : 1;
    if (totalSegments > 1) {
      const continuationSettings = buildVideoContinuationSettings(settings);
      const continuation = adaptWorkflowForComfySession({ settings: continuationSettings, startImageFile: '__panelforge_continuation_preflight__.png', segmentIndex: 1, availableNodes: caps.nodes });
      if (!continuation.ok) return res.status(400).json({ error: continuation.errors.join(' '), warnings: continuation.warnings });
      const continuationMissing = missingAssets(resolveWanModelSpec(continuationSettings.modelFile), continuationSettings.vaeFile);
      if (continuationMissing.length > 0) return res.status(400).json({ error: `Multi-segment continuation is unavailable; ComfyUI does not report: ${continuationMissing.join(', ')}.` });
      if (!caps.ffmpegAvailable) return res.status(400).json({ error: 'FFmpeg is required for multi-segment last-frame continuation and final MP4 concatenation.' });
    }

    const jobId = `vid-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const segments: VideoSegmentInfo[] = Array.from({ length: totalSegments }, (_, i) => ({
      index: i,
      status: 'pending',
    }));

    const job: VideoRenderJob = {
      id: jobId,
      createdAt: new Date().toISOString(),
      status: 'queued',
      settings,
      segments,
      events: [],
    };
    jobs.set(jobId, job);
    logEvent(job, 'info', `Queued ${settings.vramTier} GB / ${settings.presetLevel} (${settings.width}×${settings.height}, ${settings.fps} fps, ${settings.frames}f × ${totalSegments} segment${totalSegments > 1 ? 's' : ''}).`);

    // Execute sequentially in background so the UI polls truthful progress & supports cancel.
    void (async () => {
      const outDir = resolveOutputDir();
      await fs.promises.mkdir(outDir, { recursive: true });
      const comfyUrl = resolveComfyUrl();
      const segmentPaths: string[] = [];
      let currentStartImage: string | null = startImageName;

      job.status = 'running';
      job.startedAt = new Date().toISOString();

      try {
        for (let i = 0; i < segments.length; i += 1) {
          if (cancelFlags.has(job.id)) {
            segments[i].status = 'cancelled';
            break;
          }
          const seg = segments[i];
          seg.status = 'running';
          const segSeed = settings.seed < 0 || settings.seedMode === 'random'
            ? Math.floor(Math.random() * 2_000_000_000)
            : settings.seedMode === 'fixed'
              ? settings.seed
              : settings.seed + i;
          const segPrompt = settings.segmentPrompts?.[i]?.trim() || settings.prompt;
          seg.seedUsed = segSeed;
          seg.promptUsed = segPrompt;
          const baseSegSettings = i > 0 ? buildVideoContinuationSettings(settings) : settings;
          const segmentSettings: VideoGenerationSettings = { ...baseSegSettings, prompt: segPrompt };
          const adapted = adaptWorkflowForComfySession({ settings: segmentSettings, startImageFile: currentStartImage, segmentIndex: i, seedOverride: segSeed, availableNodes: caps.nodes });
          if (!adapted.ok) throw new Error(adapted.errors.join(' '));
          const engineTag = adapted.blockSwapApplied ? `WanVideoWrapper (${adapted.blockSwapCount} blocks swapped)` : adapted.loaderNode;
          logEvent(job, 'info', `Segment ${i + 1}/${segments.length}: dispatching ${engineTag} (${adapted.modelFile} + ${adapted.vaeFile}, seed ${segSeed}).`);

          const submit = await fetch(`${comfyUrl}/prompt`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt: adapted.workflow }),
            signal: AbortSignal.timeout(15_000),
          });
          if (!submit.ok) {
            throw new Error(`ComfyUI /prompt returned HTTP ${submit.status}`);
          }
          const submitJson = (await submit.json()) as { prompt_id?: string };
          const promptId = submitJson.prompt_id;
          if (!promptId) throw new Error('ComfyUI did not return a prompt_id.');
          seg.promptId = promptId;

          // Poll /history/{promptId} until complete or cancelled
          let outputFile: { filename: string; subfolder?: string; type?: string } | null = null;
          const deadline = Date.now() + 20 * 60 * 1000;
          while (Date.now() < deadline) {
            if (cancelFlags.has(job.id)) {
              seg.status = 'cancelled';
              throw new Error('Job cancelled by user.');
            }
            await new Promise((r) => setTimeout(r, 1500));
            const histResp = await fetch(`${comfyUrl}/history/${encodeURIComponent(promptId)}`, {
              signal: AbortSignal.timeout(5000),
            });
            if (!histResp.ok) continue;
            const histJson = (await histResp.json()) as Record<string, any>;
            const entry = histJson?.[promptId];
            if (!entry) continue;
            if (entry.status?.status_str === 'error') {
              throw new Error('ComfyUI reported an execution error.');
            }
            const outputs = entry.outputs || {};
            for (const nodeOut of Object.values(outputs) as any[]) {
              const items = nodeOut?.gifs || nodeOut?.videos || nodeOut?.images;
              if (Array.isArray(items) && items.length > 0 && items[0]?.filename) {
                outputFile = items[0];
                break;
              }
            }
            if (outputFile) break;
          }

          if (!outputFile) throw new Error(`Timed out waiting for ComfyUI output on segment ${i + 1}.`);

          const qs = new URLSearchParams({
            filename: outputFile.filename,
            subfolder: outputFile.subfolder || '',
            type: outputFile.type || 'output',
          });
          const dlResp = await fetch(`${comfyUrl}/view?${qs.toString()}`, { signal: AbortSignal.timeout(30_000) });
          if (!dlResp.ok) throw new Error(`Failed downloading segment output (${dlResp.status}).`);
          const buf = Buffer.from(await dlResp.arrayBuffer());
          const ext = path.extname(outputFile.filename) || '.mp4';
          const localSegName = `${jobId}_seg${String(i + 1).padStart(2, '0')}${ext}`;
          const localSegPath = path.join(outDir, localSegName);
          await fs.promises.writeFile(localSegPath, buf);
          seg.outputFile = localSegName;
          seg.outputUrl = `/api/video-studio/outputs/${encodeURIComponent(localSegName)}`;
          seg.status = 'completed';
          segmentPaths.push(localSegPath);
          logEvent(job, 'success', `Segment ${i + 1}/${segments.length} saved (${localSegName}).`);

          // If another segment follows, extract the last frame via FFmpeg and upload it to ComfyUI /upload/image.
          if (i < segments.length - 1) {
            if (!caps.ffmpegAvailable) {
              throw new Error('FFmpeg is required for multi-segment last-frame continuation chaining.');
            }
            const frameName = `${jobId}_last_${i + 1}.png`;
            const framePath = path.join(outDir, frameName);
            await extractLastFramePng(localSegPath, framePath);
            seg.lastFrameFile = frameName;
            seg.lastFrameUrl = `/api/video-studio/outputs/${encodeURIComponent(frameName)}`;
            const frameBytes = await fs.promises.readFile(framePath);
            const form = new FormData();
            form.append('image', new Blob([frameBytes], { type: 'image/png' }), frameName);
            form.append('overwrite', 'true');
            const upResp = await fetch(`${comfyUrl}/upload/image`, {
              method: 'POST',
              body: form,
              signal: AbortSignal.timeout(15_000),
            });
            if (!upResp.ok) throw new Error(`Failed uploading continuation frame (${upResp.status}).`);
            const upJson = (await upResp.json()) as { name?: string };
            currentStartImage = upJson.name || frameName;
            logEvent(job, 'info', `Extracted last frame (${frameName}) and handed off for I2V continuation.`);
          }
        }

        if (!cancelFlags.has(job.id) && segmentPaths.length > 0) {
          const finalName = `${jobId}_final.mp4`;
          const finalPath = path.join(outDir, finalName);
          if (segmentPaths.length > 1 && caps.ffmpegAvailable) {
            await concatVideoSegments(segmentPaths, finalPath);
            job.finalOutputFile = finalName;
            job.finalOutputUrl = `/api/video-studio/outputs/${encodeURIComponent(finalName)}`;
            logEvent(job, 'success', `Concatenated ${segmentPaths.length} segments via FFmpeg → ${finalName}.`);
          } else {
            const firstSeg = path.basename(segmentPaths[0]);
            job.finalOutputFile = firstSeg;
            job.finalOutputUrl = `/api/video-studio/outputs/${encodeURIComponent(firstSeg)}`;
          }
          const outputPath = path.join(outDir, job.finalOutputFile || '');
          const verifiedOutput = await verifyVideoOutputFile(outputPath);
          job.finalOutputBytes = verifiedOutput.sizeBytes;
          const probedDuration = caps.ffprobeAvailable ? await probeVideoDurationSec(outputPath) : null;
          if (probedDuration !== null) {
            job.durationSec = probedDuration;
            job.finalOutputDurationSource = 'ffprobe';
          } else {
            job.durationSec = Number((((settings.frames - 1) / settings.fps) * segmentPaths.length).toFixed(1));
            job.finalOutputDurationSource = 'estimated';
          }
          logEvent(job, 'success', `Verified saved video output (${verifiedOutput.sizeBytes.toLocaleString()} bytes, ${job.durationSec}s ${job.finalOutputDurationSource}).`);
          try {
            const registered = await registerCreativeAssetFile(outputPath, outDir, {
              name: `${settings.prompt.trim().slice(0, 60) || 'Wan Video Render'} (${job.id.slice(0, 8)})`,
              mediaFamily: 'video',
              origin: 'generated',
              source: {
                studio: 'video-studio',
                jobId: job.id,
                operation: settings.mode,
              },
              technical: {
                width: settings.width,
                height: settings.height,
                frameRate: settings.fps,
                durationMs: Math.round((job.durationSec ?? 0) * 1000),
              },
              licensing: {
                status: 'unverified',
                engineId: 'wan-comfyui',
                warning: 'Review Wan model and source frame licences before commercial use.',
              },
              originalFileName: job.finalOutputFile || path.basename(outputPath),
            });
            job.outputAssetRef = { assetId: registered.assetId, version: registered.version };
            logEvent(job, 'success', `Registered output in Creative Asset Library (${registered.assetId.slice(0, 8)}…@v${registered.version}).`);
          } catch (regErr) {
            const regMsg = regErr instanceof Error ? regErr.message : 'Unable to register output in Creative Asset Library.';
            logEvent(job, 'warn', `Asset registration skipped: ${regMsg}`);
          }
          job.status = 'completed';
          job.finishedAt = new Date().toISOString();
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Video generation failed.';
        if (cancelFlags.has(job.id)) {
          job.status = 'cancelled';
        } else {
          job.status = 'failed';
          job.error = message;
          logEvent(job, 'error', message);
        }
        job.finishedAt = new Date().toISOString();
      } finally {
        cancelFlags.delete(job.id);
      }
    })();

    return res.status(202).json({ ok: true, job });
  });
}
