import React from 'react';
import { ModelLicenseNotice } from '../../../../src/components/common/ModelLicenseNotice';
import { AlertTriangle, Check, Cpu, Film, Gauge, Image as ImageIcon, RefreshCw, RotateCcw, Sparkles, X } from 'lucide-react';
import type {
  ComfySystemStats,
  ComfyUiCatalog,
  ComfyUiGenerationSettings,
  StillLoaderMode,
  VideoEngineMode,
  VideoLoaderMode,
} from '../types';

export const COMFY_SETTINGS_STORAGE_KEY = 'panelforge.gifstory.comfy-settings.v1';

export const DEFAULT_COMFY_SETTINGS: ComfyUiGenerationSettings = {
  still_loader: 'auto',
  still_checkpoint: '',
  still_unet: '',
  still_weight_dtype: 'default',
  still_clip: '',
  still_clip2: '',
  still_clip_type: 'sdxl',
  still_vae: '',
  still_lora: '',
  still_lora_strength: 0.85,
  still_sampler: 'dpmpp_2m_sde',
  still_scheduler: 'karras',
  still_steps: 24,
  still_cfg: 6.5,
  still_shift: 0,
  still_negative_prompt: 'blurry, watermark, low quality, deformed',

  video_engine: 'auto',
  video_loader: 'auto',
  video_checkpoint: '',
  video_unet: '',
  video_weight_dtype: 'default',
  video_clip: '',
  video_clip_type: 'ltxv',
  video_vae: '',
  video_clip_vision: '',
  video_lora: '',
  video_lora_strength: 0.85,
  video_sampler: 'euler',
  video_scheduler: 'normal',
  video_steps: 8,
  video_cfg: 1.0,
  video_shift: 0,
  video_use_distilled_sigmas: true,
  video_seconds: 3,
  video_fps: 24,
  video_long_side: 768,
  video_strength: 1.0,
  video_negative_prompt: 'worst quality, inconsistent motion, blurry, jittery, distorted, deformed, watermark, text, static, frozen',

  pre_purge_vram: true,
  thermal_limit_c: 82,
  video_rife_multiplier: 1,
  video_rife_model: '',
  i2v_use_final_frame: false,
  i2v_strength: 0.8,
  i2v_noise: 0.1,
  keep_character: true,
  keep_environment: true,
  keep_camera: false,
};

export function loadStoredComfySettings(): ComfyUiGenerationSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_COMFY_SETTINGS };
  try {
    const raw = window.localStorage.getItem(COMFY_SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_COMFY_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<ComfyUiGenerationSettings>;
    return { ...DEFAULT_COMFY_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_COMFY_SETTINGS };
  }
}

export function shortModelName(name: string): string {
  if (!name) return '';
  const base = name.split(/[/\\]/).pop() || name;
  return base.replace(/\.(safetensors|ckpt|gguf|pt|pth|bin)$/i, '');
}

export function formatComfySummary(settings: ComfyUiGenerationSettings): string {
  const stillName =
    settings.still_loader === 'unet'
      ? shortModelName(settings.still_unet) || 'Auto UNET'
      : shortModelName(settings.still_checkpoint) || (settings.still_unet ? shortModelName(settings.still_unet) : 'Auto Still');
  const videoTag =
    settings.video_engine === 'none'
      ? 'Still Only'
      : settings.video_engine === 'wan_i2v'
        ? `Wan I2V${settings.video_unet ? `: ${shortModelName(settings.video_unet)}` : ''}`
        : settings.video_engine === 'wan_t2v'
          ? `Wan T2V${settings.video_unet ? `: ${shortModelName(settings.video_unet)}` : ''}`
          : settings.video_engine === 'ltxv'
            ? `LTX-Video${settings.video_checkpoint ? `: ${shortModelName(settings.video_checkpoint)}` : ''}`
            : 'Auto LTX';
  return settings.video_engine === 'wan_t2v' ? videoTag : `${stillName} · ${videoTag}`;
}

function pickBestMatch(items: string[], ...patterns: string[]): string {
  for (const pat of patterns) {
    const re = new RegExp(pat, 'i');
    const hit = items.find((item) => re.test(item));
    if (hit) return hit;
  }
  return '';
}

function pickAvailable(pool: string[], ...candidates: string[]): string {
  for (const cand of candidates) {
    if (pool.includes(cand)) return cand;
  }
  return candidates[0] || pool[0] || '';
}

function detectOptimalStillPatch(
  modelName: string,
  isUnet: boolean,
  samplers: string[],
  schedulers: string[],
  isConstrainedGpu: boolean,
): Partial<ComfyUiGenerationSettings> {
  const lower = (modelName || '').toLowerCase();
  if (/flux/i.test(lower)) {
    const isSchnell = /schnell/i.test(lower);
    const patch: Partial<ComfyUiGenerationSettings> = {
      still_clip_type: 'flux',
      still_sampler: pickAvailable(samplers, 'euler'),
      still_scheduler: pickAvailable(schedulers, isSchnell ? 'simple' : 'beta', 'simple', 'normal'),
      still_steps: isSchnell ? 4 : 16,
      still_cfg: isSchnell ? 1.0 : 3.5,
      still_shift: isSchnell ? 0 : 1.15,
    };
    if (isUnet && !lower.endsWith('.gguf') && isConstrainedGpu) {
      patch.still_weight_dtype = 'fp8_e4m3fn';
    } else if (lower.endsWith('.gguf')) {
      patch.still_weight_dtype = 'default';
    }
    return patch;
  }

  if (/lightning|turbo|lcm|dmd2/i.test(lower)) {
    return {
      still_clip_type: 'sdxl',
      still_sampler: pickAvailable(samplers, 'dpmpp_sde', 'euler_ancestral', 'euler'),
      still_scheduler: pickAvailable(schedulers, 'karras', 'sgm_uniform', 'normal'),
      still_steps: 6,
      still_cfg: 2.0,
      still_shift: 0,
    };
  }

  if (/hyper/i.test(lower)) {
    return {
      still_clip_type: 'sdxl',
      still_sampler: pickAvailable(samplers, 'dpmpp_sde', 'euler'),
      still_scheduler: pickAvailable(schedulers, 'sgm_uniform', 'karras', 'normal'),
      still_steps: 8,
      still_cfg: 2.5,
      still_shift: 0,
    };
  }

  if (/juggernaut|realvis|pony|illustrious|sdxl|xl/i.test(lower) || !lower) {
    return {
      still_clip_type: 'sdxl',
      still_sampler: pickAvailable(samplers, 'dpmpp_2m_sde', 'dpmpp_2m', 'euler'),
      still_scheduler: pickAvailable(schedulers, 'karras', 'normal'),
      still_steps: 24,
      still_cfg: 6.5,
      still_shift: 0,
    };
  }

  // SD 1.5 / DreamShaper / Classic 1.x
  return {
    still_clip_type: 'stable_diffusion',
    still_sampler: pickAvailable(samplers, 'dpmpp_2m', 'dpmpp_2m_sde', 'euler_ancestral', 'euler'),
    still_scheduler: pickAvailable(schedulers, 'karras', 'normal'),
    still_steps: 22,
    still_cfg: 6.5,
    still_shift: 0,
  };
}

interface ComfyModelsModalProps {
  open: boolean;
  onClose: () => void;
  settings: ComfyUiGenerationSettings;
  onChange: (next: ComfyUiGenerationSettings) => void;
  catalog: ComfyUiCatalog | null;
  stats?: ComfySystemStats | null;
  loading: boolean;
  onRefresh: () => void;
}

export const ComfyModelsModal: React.FC<ComfyModelsModalProps> = ({
  open,
  onClose,
  settings,
  onChange,
  catalog,
  stats,
  loading,
  onRefresh,
}) => {
  const [autoTuneOnModelSelect, setAutoTuneOnModelSelect] = React.useState(true);

  if (!open) return null;

  const update = (patch: Partial<ComfyUiGenerationSettings>) => {
    onChange({ ...settings, ...patch });
  };

  const allCheckpoints = catalog?.checkpoints ?? [];
  const allUnets = [...new Set([...(catalog?.unets ?? []), ...(catalog?.gguf_unets ?? [])])];
  const allClips = [...new Set([...(catalog?.clips ?? []), ...(catalog?.gguf_clips ?? [])])];
  const allVaes = catalog?.vaes ?? [];
  const allLoras = catalog?.loras ?? [];
  const allClipVisions = catalog?.clip_visions ?? [];
  const samplers = catalog?.samplers?.length
    ? catalog.samplers
    : ['dpmpp_2m_sde', 'dpmpp_2m', 'dpmpp_sde', 'euler', 'euler_ancestral', 'uni_pc', 'res_multistep'];
  const schedulers = catalog?.schedulers?.length
    ? catalog.schedulers
    : ['karras', 'normal', 'exponential', 'simple', 'beta', 'sgm_uniform'];
  const weightDtypes = catalog?.weight_dtypes?.length ? catalog.weight_dtypes : ['default', 'fp8_e4m3fn', 'fp8_e4m3fn_fast', 'fp8_e5m2'];
  const clipTypes = settings.still_clip2
    ? (catalog?.dual_clip_types?.length ? catalog.dual_clip_types : ['flux', 'sdxl', 'sd3', 'hunyuan_video', 'wan'])
    : (catalog?.clip_types?.length ? catalog.clip_types : ['sdxl', 'stable_diffusion', 'sd3', 'flux', 'wan', 'ltxv', 'hunyuan_video', 'qwen_image']);
  const videoClipTypes = catalog?.clip_types?.length
    ? catalog.clip_types
    : ['ltxv', 'wan', 'hunyuan_video', 'sdxl', 'stable_diffusion', 'flux'];

  const vramTotalMb = stats?.vram_total_mb ?? null;
  const isConstrainedGpu = vramTotalMb === null || vramTotalMb <= 10240;

  const applyPreset = (preset: 'sd_ltx' | 'sd_still' | 'flux' | 'wan_i2v' | 'wan_t2v') => {
    if (preset === 'sd_ltx') {
      const ckpt = pickBestMatch(allCheckpoints, 'realvis.*lightning|juggernaut|realvis|pony|illustrious|sdxl|xl', 'dreamshaper|epic|v1-5|sd');
      const ltxCkpt = pickBestMatch(allCheckpoints, 'ltx');
      const ltxClip = pickBestMatch(allClips, 't5xxl.*fp8|t5xxl.*q[345]', 't5xxl');
      const stillTuning = detectOptimalStillPatch(ckpt || settings.still_checkpoint, false, samplers, schedulers, isConstrainedGpu);
      update({
        ...DEFAULT_COMFY_SETTINGS,
        ...stillTuning,
        still_loader: 'checkpoint',
        still_checkpoint: ckpt || settings.still_checkpoint,
        video_engine: 'ltxv',
        video_loader: ltxCkpt ? 'checkpoint' : 'auto',
        video_checkpoint: ltxCkpt,
        video_clip: ltxClip,
        video_clip_type: 'ltxv',
        video_steps: 8,
        video_cfg: 1.0,
        video_use_distilled_sigmas: true,
        video_fps: 24,
        video_seconds: 3,
        video_long_side: 768,
        pre_purge_vram: true,
      });
    } else if (preset === 'sd_still') {
      const ckpt = pickBestMatch(allCheckpoints, 'juggernaut|realvis|pony|illustrious|sdxl|xl', 'dreamshaper|epic|v1-5|sd');
      const stillTuning = detectOptimalStillPatch(ckpt || settings.still_checkpoint, false, samplers, schedulers, isConstrainedGpu);
      update({
        still_loader: 'checkpoint',
        still_checkpoint: ckpt || settings.still_checkpoint,
        still_unet: '',
        still_clip: '',
        still_clip2: '',
        still_vae: '',
        ...stillTuning,
        video_engine: 'none',
        pre_purge_vram: true,
      });
    } else if (preset === 'flux') {
      const fluxUnet = isConstrainedGpu
        ? pickBestMatch(allUnets, 'flux.*(?:q4|q5|gguf|fp8)', 'flux')
        : pickBestMatch(allUnets, 'flux');
      const clip1 = pickBestMatch(allClips, 'clip_l');
      const clip2 = isConstrainedGpu
        ? pickBestMatch(allClips, 't5xxl.*(?:fp8|q3|q4|q5)', 't5xxl')
        : pickBestMatch(allClips, 't5xxl');
      const fluxVae = pickBestMatch(allVaes, 'ae\\.safetensors|flux');
      const fluxTuning = detectOptimalStillPatch(fluxUnet || 'flux1-dev', true, samplers, schedulers, isConstrainedGpu);
      update({
        still_loader: 'unet',
        still_checkpoint: '',
        still_unet: fluxUnet || settings.still_unet,
        still_clip: clip1,
        still_clip2: clip2,
        still_vae: fluxVae,
        ...fluxTuning,
        pre_purge_vram: true,
      });
    } else if (preset === 'wan_i2v') {
      const wanUnet = isConstrainedGpu
        ? pickBestMatch(allUnets, 'wan.*(?:1[._-]?3b|5b).*i2v', 'wan.*i2v.*(?:q3|q4|fp8)', 'wan.*i2v', 'wan')
        : pickBestMatch(allUnets, 'wan.*i2v', 'wan2\\.[12].*i2v', 'wan');
      const wanClip = isConstrainedGpu
        ? pickBestMatch(allClips, 'umt5.*(?:fp8|q3|q4|q5)', 'umt5', 't5xxl.*fp8', 't5xxl')
        : pickBestMatch(allClips, 'umt5', 't5xxl');
      const wanVae = pickBestMatch(allVaes, 'wan_2\\.1|wan.*vae', 'wan');
      const wanCv = pickBestMatch(allClipVisions, 'clip_vision_h', 'clip_vision');
      const speedLora = pickBestMatch(allLoras, 'wan.*(?:lightx2v|causvid|turbo|distill|4step|8step)');
      update({
        video_engine: 'wan_i2v',
        video_loader: 'unet',
        video_checkpoint: '',
        video_unet: wanUnet || settings.video_unet,
        video_weight_dtype: wanUnet.toLowerCase().endsWith('.gguf') ? 'default' : 'fp8_e4m3fn',
        video_clip: wanClip,
        video_clip_type: 'wan',
        video_vae: wanVae,
        video_clip_vision: wanCv,
        video_lora: speedLora || settings.video_lora,
        video_lora_strength: speedLora ? 1.0 : settings.video_lora_strength,
        video_sampler: pickAvailable(samplers, 'uni_pc', 'euler'),
        video_scheduler: pickAvailable(schedulers, 'simple', 'normal'),
        video_steps: speedLora ? 8 : isConstrainedGpu ? 12 : 20,
        video_cfg: speedLora ? 1.0 : 5.0,
        video_shift: 8.0,
        video_use_distilled_sigmas: false,
        video_fps: 16,
        video_seconds: isConstrainedGpu ? 2 : 3,
        video_long_side: isConstrainedGpu ? 512 : 720,
        pre_purge_vram: true,
      });
    } else if (preset === 'wan_t2v') {
      const wanUnet = isConstrainedGpu
        ? pickBestMatch(allUnets, 'wan.*(?:1[._-]?3b|5b).*t2v', 'wan.*(?:1[._-]?3b|5b)', 'wan.*t2v.*(?:q3|q4|fp8)', 'wan.*t2v', 'wan')
        : pickBestMatch(allUnets, 'wan.*t2v', 'wan2\\.[12].*t2v', 'wan');
      const wanClip = isConstrainedGpu
        ? pickBestMatch(allClips, 'umt5.*(?:fp8|q3|q4|q5)', 'umt5', 't5xxl.*fp8', 't5xxl')
        : pickBestMatch(allClips, 'umt5', 't5xxl');
      const wanVae = pickBestMatch(allVaes, 'wan_2\\.1|wan.*vae', 'wan');
      const speedLora = pickBestMatch(allLoras, 'wan.*(?:lightx2v|causvid|turbo|distill|4step|8step)');
      update({
        video_engine: 'wan_t2v',
        video_loader: 'unet',
        video_checkpoint: '',
        video_unet: wanUnet || settings.video_unet,
        video_weight_dtype: wanUnet.toLowerCase().endsWith('.gguf') ? 'default' : 'fp8_e4m3fn',
        video_clip: wanClip,
        video_clip_type: 'wan',
        video_vae: wanVae,
        video_lora: speedLora || settings.video_lora,
        video_lora_strength: speedLora ? 1.0 : settings.video_lora_strength,
        video_sampler: pickAvailable(samplers, 'uni_pc', 'euler'),
        video_scheduler: pickAvailable(schedulers, 'simple', 'normal'),
        video_steps: speedLora ? 8 : isConstrainedGpu ? 12 : 20,
        video_cfg: speedLora ? 1.0 : 5.0,
        video_shift: 8.0,
        video_use_distilled_sigmas: false,
        video_fps: 16,
        video_seconds: isConstrainedGpu ? 2 : 3,
        video_long_side: isConstrainedGpu ? 512 : 720,
        pre_purge_vram: true,
      });
    }
  };

  const optimizeFor8Gb = () => {
    const activeStill = settings.still_loader === 'unet' ? settings.still_unet : settings.still_checkpoint || settings.still_unet;
    const stillTuning = detectOptimalStillPatch(
      activeStill,
      settings.still_loader === 'unet' || (!settings.still_checkpoint && Boolean(settings.still_unet)),
      samplers,
      schedulers,
      isConstrainedGpu,
    );
    const patch: Partial<ComfyUiGenerationSettings> = {
      ...stillTuning,
      pre_purge_vram: true,
    };
    if (settings.still_loader === 'unet' && settings.still_unet && !settings.still_unet.toLowerCase().endsWith('.gguf')) {
      patch.still_weight_dtype = 'fp8_e4m3fn';
    }
    if (settings.video_engine === 'wan_i2v' || settings.video_engine === 'wan_t2v') {
      if (settings.video_unet && !settings.video_unet.toLowerCase().endsWith('.gguf')) {
        patch.video_weight_dtype = 'fp8_e4m3fn';
      }
      if (settings.video_engine === 'wan_t2v' && /14b/i.test(settings.video_unet)) {
        const smallerT2v = pickBestMatch(allUnets, 'wan.*(?:1[._-]?3b|5b).*t2v', 'wan.*(?:1[._-]?3b|5b)');
        if (smallerT2v) patch.video_unet = smallerT2v;
      }
      const speedLora = settings.video_lora || pickBestMatch(allLoras, 'wan.*(?:lightx2v|causvid|turbo|distill|4step|8step)');
      if (speedLora && !settings.video_lora) {
        patch.video_lora = speedLora;
        patch.video_lora_strength = 1.0;
      }
      patch.video_sampler = pickAvailable(samplers, 'uni_pc', 'euler');
      patch.video_scheduler = pickAvailable(schedulers, 'simple', 'normal');
      patch.video_shift = settings.video_shift > 0 ? settings.video_shift : 8.0;
      patch.video_long_side = Math.min(settings.video_long_side || 720, 512);
      patch.video_seconds = Math.min(settings.video_seconds || 3, 2);
      patch.video_fps = 16;
      patch.video_steps = speedLora ? 8 : 12;
      patch.video_cfg = speedLora ? 1.0 : 5.0;
    } else if (settings.video_engine === 'ltxv' || settings.video_engine === 'auto') {
      patch.video_sampler = pickAvailable(samplers, 'euler');
      patch.video_scheduler = pickAvailable(schedulers, 'normal');
      patch.video_long_side = Math.min(settings.video_long_side || 768, 768);
      patch.video_seconds = Math.min(settings.video_seconds || 3, 3);
      patch.video_fps = 24;
      patch.video_steps = 8;
      patch.video_cfg = 1.0;
      patch.video_use_distilled_sigmas = true;
    }
    update(patch);
  };

  const activeVideoModel = settings.video_loader === 'checkpoint' ? settings.video_checkpoint : settings.video_unet || settings.video_checkpoint;
  const activeStillModel = settings.still_loader === 'unet' ? settings.still_unet : settings.still_checkpoint || settings.still_unet;
  const has14bWan = settings.video_engine !== 'none' && /14b/i.test(activeVideoModel);
  const hasUnquantizedUnet =
    (settings.still_loader === 'unet' && settings.still_unet && !settings.still_unet.toLowerCase().endsWith('.gguf') && settings.still_weight_dtype === 'default') ||
    (settings.video_engine !== 'none' && settings.video_loader === 'unet' && settings.video_unet && !settings.video_unet.toLowerCase().endsWith('.gguf') && settings.video_weight_dtype === 'default');
  const hasHeavyWanSampling =
    (settings.video_engine === 'wan_i2v' || settings.video_engine === 'wan_t2v') &&
    (settings.video_long_side > 576 || settings.video_seconds > 2.5 || settings.video_steps > 14);
  const needs8GbTuning = isConstrainedGpu && (has14bWan || hasUnquantizedUnet || hasHeavyWanSampling || !settings.pre_purge_vram);

  const capList: Array<{ label: string; enabled: boolean }> = [
    { label: 'UNET', enabled: Boolean(catalog?.capabilities.unet_loader) },
    { label: 'GGUF', enabled: Boolean(catalog?.capabilities.unet_gguf || catalog?.capabilities.clip_gguf) },
    { label: 'Dual CLIP', enabled: Boolean(catalog?.capabilities.dual_clip) },
    { label: 'LTX-Video', enabled: Boolean(catalog?.capabilities.ltxv) },
    { label: 'Wan I2V', enabled: Boolean(catalog?.capabilities.wan_i2v) },
    { label: 'Wan T2V', enabled: Boolean(catalog?.capabilities.wan_t2v) },
    { label: 'CLIP Vision', enabled: Boolean(catalog?.capabilities.clip_vision) },
    { label: 'LoRA', enabled: Boolean(catalog?.capabilities.lora) },
    { label: 'RIFE VFI', enabled: Boolean(catalog?.capabilities.rife_vfi) },
  ];

  const isWan = settings.video_engine === 'wan_i2v' || settings.video_engine === 'wan_t2v';
  const isLtx = settings.video_engine === 'auto' || settings.video_engine === 'ltxv';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-slate-800 bg-[#0F131C] text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-[#131823] px-5 py-3.5 shrink-0">
          <div className="flex items-center gap-3">
            <Cpu className="h-4 w-4 text-amber-400" />
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                ComfyUI Models, Encoders, VAE &amp; Video Engine Settings
              </h2>
              <p className="text-[11px] text-slate-400">
                {catalog?.online
                  ? `Connected to ${catalog.comfyui_url} · ${allCheckpoints.length} checkpoints, ${allUnets.length} UNET/GGUF, ${allClips.length} CLIP, ${allVaes.length} VAE`
                  : 'ComfyUI offline — start GIF Story Services to populate live checkpoints, UNETs, CLIP encoders, and VAEs.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded border border-slate-700 bg-[#181F2D] px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-cyan-400' : 'text-amber-400'}`} />
              <span>{loading ? 'Scanning...' : 'Refresh from ComfyUI'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close ComfyUI settings"
              className="rounded border border-slate-800 bg-[#151A25] p-1.5 text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Presets & Node Capabilities Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-[#0C1018] px-5 py-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
              <Sparkles className="h-3 w-3 text-amber-400" />
              Quick Presets:
            </span>
            <button
              type="button"
              onClick={() => applyPreset('sd_ltx')}
              className="rounded border border-slate-700 bg-[#151A25] px-2 py-1 text-[11px] text-slate-200 hover:border-amber-500/60 hover:text-amber-200"
            >
              SD / SDXL + LTX-Video
            </button>
            <button
              type="button"
              onClick={() => applyPreset('sd_still')}
              className="rounded border border-slate-700 bg-[#151A25] px-2 py-1 text-[11px] text-slate-200 hover:border-amber-500/60 hover:text-amber-200"
            >
              SD / SDXL (Still Only)
            </button>
            <button
              type="button"
              onClick={() => applyPreset('flux')}
              className="rounded border border-slate-700 bg-[#151A25] px-2 py-1 text-[11px] text-slate-200 hover:border-amber-500/60 hover:text-amber-200"
            >
              Flux / UNET + Dual CLIP
            </button>
            <button
              type="button"
              onClick={() => applyPreset('wan_i2v')}
              className="rounded border border-slate-700 bg-[#151A25] px-2 py-1 text-[11px] text-slate-200 hover:border-cyan-500/60 hover:text-cyan-200"
            >
              Wan 2.1 / 2.2 I2V
            </button>
            <button
              type="button"
              onClick={() => applyPreset('wan_t2v')}
              className="rounded border border-slate-700 bg-[#151A25] px-2 py-1 text-[11px] text-slate-200 hover:border-cyan-500/60 hover:text-cyan-200"
            >
              Wan 2.1 / 2.2 T2V
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {capList.map((cap) => (
              <span
                key={cap.label}
                className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                  cap.enabled
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                    : 'border-slate-800 bg-slate-900/60 text-slate-500'
                }`}
              >
                {cap.label}
              </span>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <ModelLicenseNotice models={[
            { name: activeStillModel, role: 'Still checkpoint / UNET' },
            ...(settings.still_lora ? [{ name: settings.still_lora, role: 'Still LoRA' }] : []),
            ...(settings.still_clip ? [{ name: settings.still_clip, role: 'Still CLIP encoder' }] : []),
            ...(settings.still_clip2 ? [{ name: settings.still_clip2, role: 'Second CLIP encoder' }] : []),
            ...(settings.still_vae ? [{ name: settings.still_vae, role: 'Still VAE' }] : []),
            ...(settings.video_engine !== 'none' && activeVideoModel ? [{ name: activeVideoModel, role: 'Video checkpoint / UNET' }] : []),
            ...(settings.video_engine !== 'none' && settings.video_lora ? [{ name: settings.video_lora, role: 'Video LoRA' }] : []),
            ...(settings.video_engine !== 'none' && settings.video_clip ? [{ name: settings.video_clip, role: 'Video text encoder' }] : []),
            ...(settings.video_engine !== 'none' && settings.video_vae ? [{ name: settings.video_vae, role: 'Video VAE' }] : []),
          ]} />
          {/* GPU VRAM Fit & Speed Advisory */}
          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs ${
              has14bWan && isConstrainedGpu
                ? 'border-amber-500/45 bg-amber-500/10 text-amber-100'
                : needs8GbTuning
                  ? 'border-cyan-500/35 bg-cyan-500/10 text-cyan-100'
                  : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-100'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              {has14bWan && isConstrainedGpu ? (
                <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
              ) : (
                <Gauge className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
              )}
              <div className="space-y-0.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2 font-medium">
                  <span>
                    {stats?.gpu_name && vramTotalMb
                      ? `${stats.gpu_name} · ${(vramTotalMb / 1024).toFixed(1)} GB VRAM`
                      : 'GPU VRAM Profile (8 GB Guard Active)'}
                  </span>
                  <span className="font-mono text-[10px] opacity-80">
                    ({activeStillModel ? shortModelName(activeStillModel) : 'Auto Still'}
                    {settings.video_engine !== 'none'
                      ? ` -> ${activeVideoModel ? shortModelName(activeVideoModel) : settings.video_engine}`
                      : ''}
                    )
                  </span>
                </div>
                <p className="text-[11px] opacity-90 leading-relaxed">
                  {has14bWan && isConstrainedGpu
                    ? '14B Wan models (~11 GB+) exceed 8 GB VRAM and stream gigabytes over system RAM every step (causing multi-minute slowdowns). For fast renders, use LTX-Video 2B or Wan 1.3B, or click Optimize for 8 GB to drop to 512px / 2s / 10 steps and enable inter-stage VRAM purging.'
                    : hasUnquantizedUnet && isConstrainedGpu
                      ? 'Selected non-GGUF UNET uses full default dtype on <=10 GB VRAM. Switch Weight Dtype to fp8_e4m3fn or click Optimize for 8 GB to prevent heavy RAM offloading.'
                      : hasHeavyWanSampling && isConstrainedGpu
                        ? 'Current Wan resolution/seconds/steps may spill VRAM on an 8 GB card. Clicking Optimize for 8 GB tunes 512px · 2s · 16fps · 10 steps for much faster sampling.'
                        : 'Selected models & inter-stage VRAM purging are tuned for fast on-GPU execution with minimal system RAM offload.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <label className="inline-flex items-center gap-1.5 text-[11px] opacity-90 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoTuneOnModelSelect}
                  onChange={(e) => setAutoTuneOnModelSelect(e.target.checked)}
                  className="accent-amber-400"
                />
                <span>Auto-tune on model switch</span>
              </label>
              <button
                type="button"
                onClick={optimizeFor8Gb}
                className="inline-flex items-center gap-1.5 rounded border border-amber-400/50 bg-amber-500/20 px-3 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/30"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Tune All for RTX 3070 Ti (8 GB)</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Column 1: Still Image Generation */}
          <section
            className={`space-y-3.5 rounded-lg border border-slate-800 bg-[#121722] p-4 ${
              settings.video_engine === 'wan_t2v' ? 'opacity-65' : ''
            }`}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <div className="flex items-center gap-2">
                <ImageIcon className="h-4 w-4 text-amber-400" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                  Stage 1 · Still Image Model (SD / SDXL / Flux / Diffusion)
                </h3>
              </div>
              {settings.video_engine === 'wan_t2v' && (
                <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] text-cyan-200">
                  Bypassed in Wan T2V
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <label className="space-y-1">
                <span className="text-slate-400">Loader Node</span>
                <select
                  value={settings.still_loader}
                  onChange={(e) => update({ still_loader: e.target.value as StillLoaderMode })}
                  className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-slate-100"
                >
                  <option value="auto">Auto (Checkpoint or UNET)</option>
                  <option value="checkpoint">Checkpoint (All-in-One)</option>
                  <option value="unet">UNET / GGUF Diffusion Model</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-slate-400">CLIP Type</span>
                <select
                  value={settings.still_clip_type}
                  onChange={(e) => update({ still_clip_type: e.target.value })}
                  className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-slate-100"
                >
                  {clipTypes.map((ct) => (
                    <option key={ct} value={ct}>
                      {ct}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {settings.still_loader !== 'unet' && (
              <label className="block space-y-1 text-xs">
                <span className="text-slate-400">Checkpoint (SD1.5 / SDXL / Pony / Illustrious / AIO)</span>
                <select
                  value={settings.still_checkpoint}
                  onChange={(e) => {
                    const nextCkpt = e.target.value;
                    if (autoTuneOnModelSelect) {
                      update({
                        still_checkpoint: nextCkpt,
                        ...detectOptimalStillPatch(nextCkpt, false, samplers, schedulers, isConstrainedGpu),
                      });
                    } else {
                      update({ still_checkpoint: nextCkpt });
                    }
                  }}
                  className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-slate-100"
                >
                  <option value="">Auto-pick (non-video checkpoint)</option>
                  {allCheckpoints.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {settings.still_loader !== 'checkpoint' && (
              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <label className="col-span-2 space-y-1">
                  <span className="text-slate-400">Diffusion Model / UNET (.safetensors / .gguf)</span>
                  <select
                    value={settings.still_unet}
                    onChange={(e) => {
                      const nextUnet = e.target.value;
                      if (autoTuneOnModelSelect && nextUnet) {
                        update({
                          still_unet: nextUnet,
                          ...detectOptimalStillPatch(nextUnet, true, samplers, schedulers, isConstrainedGpu),
                        });
                      } else {
                        update({ still_unet: nextUnet });
                      }
                    }}
                    className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-slate-100"
                  >
                    <option value="">None / Use Checkpoint</option>
                    {allUnets.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-slate-400">Weight Dtype</span>
                  <select
                    value={settings.still_weight_dtype}
                    onChange={(e) => update({ still_weight_dtype: e.target.value })}
                    className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-slate-100"
                  >
                    {weightDtypes.map((dt) => (
                      <option key={dt} value={dt}>
                        {dt}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <label className="space-y-1">
                <span className="text-slate-400">Text Encoder / CLIP 1</span>
                <select
                  value={settings.still_clip}
                  onChange={(e) => update({ still_clip: e.target.value })}
                  className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-slate-100"
                >
                  <option value="">Auto / Checkpoint Embedded</option>
                  {allClips.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-slate-400">Dual CLIP 2 (Optional: T5XXL)</span>
                <select
                  value={settings.still_clip2}
                  onChange={(e) => update({ still_clip2: e.target.value })}
                  className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-slate-100"
                >
                  <option value="">None (Single CLIP)</option>
                  {allClips.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-xs">
              <label className="space-y-1">
                <span className="text-slate-400">VAE</span>
                <select
                  value={settings.still_vae}
                  onChange={(e) => update({ still_vae: e.target.value })}
                  className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-slate-100"
                >
                  <option value="">Auto / Embedded</option>
                  {allVaes.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-slate-400">LoRA (Optional)</span>
                <select
                  value={settings.still_lora}
                  onChange={(e) => update({ still_lora: e.target.value })}
                  className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-slate-100"
                >
                  <option value="">None</option>
                  {allLoras.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-slate-400">LoRA Strength</span>
                <input
                  type="number"
                  min={-2}
                  max={2}
                  step={0.05}
                  value={settings.still_lora_strength}
                  onChange={(e) => update({ still_lora_strength: Number(e.target.value) || 0.85 })}
                  className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 font-mono tabular-nums text-slate-100"
                />
              </label>
            </div>

            <div className="grid grid-cols-5 gap-2 text-xs">
              <label className="col-span-2 space-y-1">
                <span className="text-slate-400">Sampler</span>
                <select
                  value={settings.still_sampler}
                  onChange={(e) => update({ still_sampler: e.target.value })}
                  className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-slate-100"
                >
                  {samplers.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>

              <label className="col-span-1 space-y-1">
                <span className="text-slate-400">Scheduler</span>
                <select
                  value={settings.still_scheduler}
                  onChange={(e) => update({ still_scheduler: e.target.value })}
                  className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-slate-100"
                >
                  {schedulers.map((sc) => (
                    <option key={sc} value={sc}>
                      {sc}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-slate-400">Steps</span>
                <input
                  type="number"
                  min={1}
                  max={80}
                  value={settings.still_steps}
                  onChange={(e) => update({ still_steps: Math.max(1, Math.min(80, Number(e.target.value) || 16)) })}
                  className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 font-mono tabular-nums text-slate-100"
                />
              </label>

              <label className="space-y-1">
                <span className="text-slate-400">CFG</span>
                <input
                  type="number"
                  min={0.5}
                  max={20}
                  step={0.5}
                  value={settings.still_cfg}
                  onChange={(e) => update({ still_cfg: Math.max(0.5, Math.min(20, Number(e.target.value) || 6.5)) })}
                  className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 font-mono tabular-nums text-slate-100"
                />
              </label>
            </div>

            <div className="grid grid-cols-4 gap-2 text-xs">
              <label className="space-y-1">
                <span className="text-slate-400">Shift (SD3/Flow)</span>
                <input
                  type="number"
                  min={0}
                  max={20}
                  step={0.5}
                  value={settings.still_shift}
                  onChange={(e) => update({ still_shift: Math.max(0, Number(e.target.value) || 0) })}
                  className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 font-mono tabular-nums text-slate-100"
                />
              </label>

              <label className="col-span-3 space-y-1">
                <span className="text-slate-400">Still Negative Prompt</span>
                <input
                  type="text"
                  value={settings.still_negative_prompt}
                  onChange={(e) => update({ still_negative_prompt: e.target.value })}
                  className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-slate-100"
                />
              </label>
            </div>

            <div className="space-y-2.5 border-t border-slate-800 pt-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold uppercase tracking-wider text-slate-300">
                  Hardware Guard &amp; VRAM Governor
                </span>
                <span className="text-[10px] text-slate-500">CUDA OOM Auto-Purge Active</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5 items-center">
                <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.pre_purge_vram}
                    onChange={(e) => update({ pre_purge_vram: e.target.checked })}
                    className="accent-amber-500"
                  />
                  <span>Pre-Purge VRAM Before Run</span>
                </label>
                <label className="flex items-center justify-between gap-2">
                  <span className="text-slate-400 whitespace-nowrap">Thermal Limit (°C)</span>
                  <input
                    type="number"
                    min={0}
                    max={95}
                    value={settings.thermal_limit_c}
                    onChange={(e) => update({ thermal_limit_c: Math.max(0, Math.min(95, Number(e.target.value) || 0)) })}
                    title="0 disables thermal pause; pauses generation briefly when GPU reaches this temperature"
                    className="w-20 rounded border border-slate-700 bg-[#0B0D12] px-2 py-1 font-mono tabular-nums text-slate-100"
                  />
                </label>
              </div>
            </div>
          </section>

          {/* Column 2: Video / Animation Generation */}
          <section className="space-y-3.5 rounded-lg border border-slate-800 bg-[#121722] p-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <div className="flex items-center gap-2">
                <Film className="h-4 w-4 text-cyan-400" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                  Stage 2 · Video / Animation (LTX-Video · Wan 2.1 / 2.2)
                </h3>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <label className="space-y-1">
                <span className="text-slate-400">Video Engine</span>
                <select
                  value={settings.video_engine}
                  onChange={(e) => {
                    const nextEngine = e.target.value as VideoEngineMode;
                    const nextPatch: Partial<ComfyUiGenerationSettings> = { video_engine: nextEngine };
                    if (nextEngine === 'wan_i2v' || nextEngine === 'wan_t2v') {
                      if (settings.video_clip_type === 'ltxv') nextPatch.video_clip_type = 'wan';
                      if (settings.video_shift === 0) nextPatch.video_shift = 8.0;
                    } else if (nextEngine === 'ltxv' || nextEngine === 'auto') {
                      if (settings.video_clip_type === 'wan') nextPatch.video_clip_type = 'ltxv';
                    }
                    update(nextPatch);
                  }}
                  className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-slate-100"
                >
                  <option value="auto">Auto (LTX-Video I2V)</option>
                  <option value="ltxv">LTX-Video (Image-to-Video)</option>
                  <option value="wan_i2v">Wan 2.1 / 2.2 (Image-to-Video)</option>
                  <option value="wan_t2v">Wan 2.1 / 2.2 (Text-to-Video Direct)</option>
                  <option value="none">Off (Still Image Only)</option>
                </select>
              </label>

              {settings.video_engine !== 'none' && (
                <label className="space-y-1">
                  <span className="text-slate-400">Video Loader Node</span>
                  <select
                    value={settings.video_loader}
                    onChange={(e) => update({ video_loader: e.target.value as VideoLoaderMode })}
                    className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-slate-100"
                  >
                    <option value="auto">Auto ({isWan ? 'UNET' : 'Checkpoint or UNET'})</option>
                    <option value="checkpoint">Checkpoint (All-in-One)</option>
                    <option value="unet">UNET / GGUF Diffusion Model</option>
                  </select>
                </label>
              )}
            </div>

            {settings.video_engine !== 'none' ? (
              <>
                {settings.video_loader !== 'unet' && (
                  <label className="block space-y-1 text-xs">
                    <span className="text-slate-400">Video Checkpoint (e.g. ltxv-2b-distilled)</span>
                    <select
                      value={settings.video_checkpoint}
                      onChange={(e) => update({ video_checkpoint: e.target.value })}
                      className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-slate-100"
                    >
                      <option value="">Auto-pick matching checkpoint</option>
                      {allCheckpoints.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {settings.video_loader !== 'checkpoint' && (
                  <div className="grid grid-cols-3 gap-2.5 text-xs">
                    <label className="col-span-2 space-y-1">
                      <span className="text-slate-400">Video UNET / GGUF (Wan 2.1 / 2.2 / LTX)</span>
                      <select
                        value={settings.video_unet}
                        onChange={(e) => update({ video_unet: e.target.value })}
                        className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-slate-100"
                      >
                        <option value="">Auto-pick matching UNET</option>
                        {allUnets.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="space-y-1">
                      <span className="text-slate-400">Weight Dtype</span>
                      <select
                        value={settings.video_weight_dtype}
                        onChange={(e) => update({ video_weight_dtype: e.target.value })}
                        className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-slate-100"
                      >
                        {weightDtypes.map((dt) => (
                          <option key={dt} value={dt}>
                            {dt}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2.5 text-xs">
                  <label className="col-span-2 space-y-1">
                    <span className="text-slate-400">Video Text Encoder (T5XXL / UMT5XXL / GGUF)</span>
                    <select
                      value={settings.video_clip}
                      onChange={(e) => update({ video_clip: e.target.value })}
                      className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-slate-100"
                    >
                      <option value="">Auto-pick ({isWan ? 'umt5' : 't5xxl'})</option>
                      {allClips.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-slate-400">CLIP Type</span>
                    <select
                      value={settings.video_clip_type}
                      onChange={(e) => update({ video_clip_type: e.target.value })}
                      className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-slate-100"
                    >
                      {videoClipTypes.map((ct) => (
                        <option key={ct} value={ct}>
                          {ct}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-3 gap-2.5 text-xs">
                  <label className="space-y-1">
                    <span className="text-slate-400">Video VAE</span>
                    <select
                      value={settings.video_vae}
                      onChange={(e) => update({ video_vae: e.target.value })}
                      className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-slate-100"
                    >
                      <option value="">Auto / Checkpoint VAE</option>
                      {allVaes.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-slate-400">Video LoRA</span>
                    <select
                      value={settings.video_lora}
                      onChange={(e) => update({ video_lora: e.target.value })}
                      className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-slate-100"
                    >
                      <option value="">None</option>
                      {allLoras.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-slate-400">LoRA Strength</span>
                    <input
                      type="number"
                      min={-2}
                      max={2}
                      step={0.05}
                      value={settings.video_lora_strength}
                      onChange={(e) => update({ video_lora_strength: Number(e.target.value) || 0.85 })}
                      className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 font-mono tabular-nums text-slate-100"
                    />
                  </label>
                </div>

                {settings.video_engine === 'wan_i2v' && (
                  <label className="block space-y-1 text-xs">
                    <span className="text-slate-400">CLIP Vision (Wan 2.1 I2V e.g. clip_vision_h.safetensors)</span>
                    <select
                      value={settings.video_clip_vision}
                      onChange={(e) => update({ video_clip_vision: e.target.value })}
                      className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-slate-100"
                    >
                      <option value="">Auto-pick / Not required (Wan 2.2)</option>
                      {allClipVisions.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <div className="grid grid-cols-5 gap-2 text-xs">
                  <label className="col-span-2 space-y-1">
                    <span className="text-slate-400">Sampler</span>
                    <select
                      value={settings.video_sampler}
                      onChange={(e) => update({ video_sampler: e.target.value })}
                      className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-slate-100"
                    >
                      {samplers.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-slate-400">Scheduler</span>
                    <select
                      value={settings.video_scheduler}
                      onChange={(e) => update({ video_scheduler: e.target.value })}
                      className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-slate-100"
                    >
                      {schedulers.map((sc) => (
                        <option key={sc} value={sc}>
                          {sc}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-slate-400">Steps</span>
                    <input
                      type="number"
                      min={4}
                      max={60}
                      value={settings.video_steps}
                      onChange={(e) => update({ video_steps: Math.max(4, Math.min(60, Number(e.target.value) || 8)) })}
                      className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 font-mono tabular-nums text-slate-100"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="text-slate-400">CFG</span>
                    <input
                      type="number"
                      min={0.5}
                      max={15}
                      step={0.5}
                      value={settings.video_cfg}
                      onChange={(e) => update({ video_cfg: Math.max(0.5, Math.min(15, Number(e.target.value) || 1)) })}
                      className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 font-mono tabular-nums text-slate-100"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-5 gap-2 text-xs">
                  <label className="space-y-1">
                    <span className="text-slate-400">Seconds</span>
                    <input
                      type="number"
                      min={1}
                      max={5}
                      step={0.5}
                      value={settings.video_seconds}
                      onChange={(e) => update({ video_seconds: Math.max(1, Math.min(5, Number(e.target.value) || 3)) })}
                      className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 font-mono tabular-nums text-slate-100"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="text-slate-400">FPS</span>
                    <input
                      type="number"
                      min={8}
                      max={30}
                      value={settings.video_fps}
                      onChange={(e) => update({ video_fps: Math.max(8, Math.min(30, Number(e.target.value) || 24)) })}
                      className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 font-mono tabular-nums text-slate-100"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="text-slate-400">Long Edge</span>
                    <input
                      type="number"
                      min={256}
                      max={1280}
                      step={32}
                      value={settings.video_long_side}
                      onChange={(e) => update({ video_long_side: Math.max(256, Math.min(1280, Number(e.target.value) || 768)) })}
                      className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 font-mono tabular-nums text-slate-100"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="text-slate-400">Shift</span>
                    <input
                      type="number"
                      min={0}
                      max={20}
                      step={0.5}
                      value={settings.video_shift}
                      onChange={(e) => update({ video_shift: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 font-mono tabular-nums text-slate-100"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="text-slate-400">{isLtx ? 'I2V Strength' : 'Den / Info'}</span>
                    <input
                      type="number"
                      min={0.1}
                      max={1}
                      step={0.05}
                      disabled={!isLtx}
                      value={settings.video_strength}
                      onChange={(e) => update({ video_strength: Math.max(0.1, Math.min(1, Number(e.target.value) || 1)) })}
                      className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 font-mono tabular-nums text-slate-100 disabled:opacity-45"
                    />
                  </label>
                </div>

                {isLtx && (
                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer pt-0.5">
                    <input
                      type="checkbox"
                      checked={settings.video_use_distilled_sigmas}
                      onChange={(e) => update({ video_use_distilled_sigmas: e.target.checked })}
                      className="accent-cyan-400"
                    />
                    <span>Use 8-step LTX-Video Distilled Sigmas schedule (when Steps = 8)</span>
                  </label>
                )}

                <label className="block space-y-1 text-xs">
                  <span className="text-slate-400">Video Negative Prompt</span>
                  <input
                    type="text"
                    value={settings.video_negative_prompt}
                    onChange={(e) => update({ video_negative_prompt: e.target.value })}
                    className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-slate-100"
                  />
                </label>

                {/* RIFE Optical Flow Interpolation */}
                <div className="space-y-2 border-t border-slate-800 pt-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold uppercase tracking-wider text-slate-300">
                      RIFE Optical Flow Interpolation
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {catalog?.capabilities.rife_vfi ? 'Comfy RIFE Node' : 'FFmpeg Minterpolate Fallback'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="flex items-center gap-1">
                      {([1, 2, 4] as const).map((mult) => (
                        <button
                          key={mult}
                          type="button"
                          onClick={() => update({ video_rife_multiplier: mult })}
                          className={`flex-1 rounded border px-2 py-1.5 font-mono text-[11px] font-medium ${
                            settings.video_rife_multiplier === mult
                              ? 'border-cyan-500/60 bg-cyan-500/20 text-cyan-200'
                              : 'border-slate-700 bg-[#0B0D12] text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {mult === 1 ? 'Off' : `${mult}x`}
                        </button>
                      ))}
                    </div>
                    <label className="col-span-2 space-y-1">
                      <select
                        value={settings.video_rife_model}
                        onChange={(e) => update({ video_rife_model: e.target.value })}
                        aria-label="RIFE checkpoint model"
                        className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-slate-100"
                      >
                        <option value="">Auto RIFE Model (rife47 / rife49)</option>
                        {(catalog?.rife_models ?? []).map((rm) => (
                          <option key={rm} value={rm}>
                            {rm}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>

                {/* Sequential Story I2V Continuity */}
                <div className="space-y-2 border-t border-slate-800 pt-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold uppercase tracking-wider text-slate-300">
                      Sequential Story I2V Continuity
                    </span>
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-cyan-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.i2v_use_final_frame}
                        onChange={(e) => update({ i2v_use_final_frame: e.target.checked })}
                        className="accent-cyan-400"
                      />
                      <span>Chain from Previous Final Frame</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-slate-400">
                        <span>Anchor Strength</span>
                        <span className="font-mono tabular-nums text-slate-200">
                          {settings.i2v_strength.toFixed(2)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.5}
                        max={1}
                        step={0.05}
                        value={settings.i2v_strength}
                        onChange={(e) => update({ i2v_strength: Number(e.target.value) })}
                        className="w-full accent-cyan-400"
                      />
                      <div className="flex items-center gap-1">
                        {[
                          { val: 0.75, label: '0.75 Flex' },
                          { val: 0.8, label: '0.80 Optimal' },
                          { val: 0.85, label: '0.85 Strict' },
                        ].map((preset) => (
                          <button
                            key={preset.val}
                            type="button"
                            onClick={() => update({ i2v_strength: preset.val })}
                            className={`flex-1 rounded border px-1.5 py-0.5 text-[10px] ${
                              Math.abs(settings.i2v_strength - preset.val) < 0.01
                                ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-200'
                                : 'border-slate-800 bg-[#0B0D12] text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-slate-400">
                        <span>Continuity Motion Noise</span>
                        <span className="font-mono tabular-nums text-slate-200">
                          {settings.i2v_noise.toFixed(2)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={0.5}
                        step={0.02}
                        value={settings.i2v_noise}
                        onChange={(e) => update({ i2v_noise: Number(e.target.value) })}
                        className="w-full accent-cyan-400"
                      />
                      <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px] text-slate-300">
                        <label className="inline-flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={settings.keep_character}
                            onChange={(e) => update({ keep_character: e.target.checked })}
                            className="accent-cyan-400"
                          />
                          <span>Keep Char</span>
                        </label>
                        <label className="inline-flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={settings.keep_environment}
                            onChange={(e) => update({ keep_environment: e.target.checked })}
                            className="accent-cyan-400"
                          />
                          <span>Keep Env</span>
                        </label>
                        <label className="inline-flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={settings.keep_camera}
                            onChange={(e) => update({ keep_camera: e.target.checked })}
                            className="accent-cyan-400"
                          />
                          <span>Keep Cam</span>
                        </label>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="rounded border border-dashed border-slate-800 bg-[#0B0D12] p-5 text-xs text-slate-400">
                Video animation is turned off. Panels will render fast as Stage 1 still images using your selected checkpoint/UNET, CLIP, VAE, and sampler settings.
              </div>
            )}
          </section>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-800 bg-[#131823] px-5 py-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              const activeCkpt = settings.still_loader === 'unet' ? settings.still_unet : settings.still_checkpoint;
              onChange({
                ...DEFAULT_COMFY_SETTINGS,
                ...(activeCkpt ? detectOptimalStillPatch(activeCkpt, settings.still_loader === 'unet', samplers, schedulers, isConstrainedGpu) : {}),
              });
            }}
            className="inline-flex items-center gap-1.5 rounded border border-slate-700 bg-[#151A25] px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset to RTX 3070 Ti Optimal</span>
          </button>

          <div className="flex items-center gap-3 text-xs">
            <span className="hidden sm:inline text-slate-400">
              Active: <span className="text-slate-200 font-medium">{formatComfySummary(settings)}</span>
            </span>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded bg-amber-500 hover:bg-amber-400 px-4 py-1.5 text-xs font-semibold text-slate-950"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Done</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
