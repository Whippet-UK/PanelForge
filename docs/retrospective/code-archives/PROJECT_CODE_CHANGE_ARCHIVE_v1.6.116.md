# Exact Source Archive — v1.6.116

This archive preserves the complete current contents of every created or modified source, Help, and project-record file in the v1.6.116 runtime model licence warning batch. The changelog and archive files are self-referential record files and are excluded from their own snapshots.


## src/utils/modelLicensing.ts

```tsx
export type ModelLicenseStatus = 'commercial-permitted' | 'non-commercial-only' | 'restrictions-apply' | 'unverified';

export interface ModelLicenseAssessment {
  status: ModelLicenseStatus;
  label: string;
  summary: string;
  licence: string;
  sourceUrl: string;
  assessedArtefact: string;
}

const UNVERIFIED: ModelLicenseAssessment = {
  status: 'unverified',
  label: 'Unverified — do not assume permission',
  summary: 'The exact model file, revision and associated assets have not been verified. Commercial permission is not established. Check the model card and licence for this exact artefact before commercial use or redistribution.',
  licence: 'Not verified',
  sourceUrl: 'https://github.com/Whippet-UK/PanelForge/blob/main/MODEL_AND_ENGINE_LICENSES.md',
  assessedArtefact: 'Exact file and revision not yet identified',
};

const VERIFIED: Record<string, ModelLicenseAssessment> = {
  'suno/bark': {
    status: 'commercial-permitted',
    label: 'Commercial permitted · MIT',
    summary: 'The identified Bark project is MIT-licensed. Preserve the required copyright and licence notices, and verify separate terms for any specific release or associated asset.',
    licence: 'MIT',
    sourceUrl: 'https://github.com/suno-ai/bark',
    assessedArtefact: 'Suno Bark project; exact downloaded release must still be checked',
  },
  'coqui/xtts-v2': {
    status: 'non-commercial-only',
    label: 'Non-commercial only · CPML',
    summary: 'The identified XTTS v2 model is governed by CPML terms that restrict commercial use, including outputs as stated in those terms.',
    licence: 'CPML',
    sourceUrl: 'https://huggingface.co/coqui/XTTS-v2/blob/main/LICENSE.txt',
    assessedArtefact: 'Coqui XTTS v2 model weights',
  },
};

function canonicalModelKey(value: string): string {
  return value.trim().replace(/\\/g, '/').replace(/\.(safetensors|ckpt|gguf|pt|pth|bin|onnx)$/i, '').toLowerCase();
}

/** Exact, deliberately conservative lookup. Unknown filenames never inherit a family-level licence. */
export function assessModelLicence(modelName: string): ModelLicenseAssessment {
  if (!modelName.trim()) return UNVERIFIED;
  const key = canonicalModelKey(modelName);
  if (key === 'suno/bark' || key === 'bark') return VERIFIED['suno/bark'];
  if (key === 'coqui/xtts-v2' || key === 'xtts-v2') return VERIFIED['coqui/xtts-v2'];
  return UNVERIFIED;
}
```

## src/components/common/ModelLicenseNotice.tsx

```tsx
import React from 'react';
import { assessModelLicence } from '../../utils/modelLicensing';

export interface ModelLicenseNoticeItem { name: string; role: string; }
interface ModelLicenseNoticeProps { models: ModelLicenseNoticeItem[]; compact?: boolean; }

const statusTone: Record<string, string> = {
  'commercial-permitted': 'border-emerald-800 bg-emerald-950/30 text-emerald-200',
  'non-commercial-only': 'border-red-800 bg-red-950/35 text-red-200',
  'restrictions-apply': 'border-amber-800 bg-amber-950/30 text-amber-200',
  unverified: 'border-amber-800 bg-amber-950/30 text-amber-200',
};

export const ModelLicenseNotice: React.FC<ModelLicenseNoticeProps> = ({ models, compact = false }) => {
  const selected = models.filter((item) => item.name.trim());
  if (!selected.length) return null;
  const assessments = selected.map((item) => ({ ...item, assessment: assessModelLicence(item.name) }));
  const hasUnverified = assessments.some((item) => item.assessment.status === 'unverified');
  const hasNonCommercial = assessments.some((item) => item.assessment.status === 'non-commercial-only');
  return (
    <section className={`rounded-lg border p-3 space-y-2 ${hasNonCommercial ? statusTone['non-commercial-only'] : statusTone.unverified}`} aria-label="Model licence status">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="text-xs">Model licence &amp; commercial-use check</strong>
        <span className="text-[10px] font-semibold uppercase tracking-wide">{hasNonCommercial ? 'Non-commercial restriction found' : hasUnverified ? 'Review required' : 'Licence record'}</span>
      </div>
      <p className="text-xs leading-relaxed">{hasNonCommercial ? 'At least one selected artefact is marked non-commercial only. Do not use it for commercial work unless you have separate written permission.' : 'Do not assume commercial permission from a model family or filename. Check each exact model, adapter, encoder, VAE and asset before commercial use or redistribution.'}</p>
      <div className={compact ? 'space-y-1' : 'grid gap-2 sm:grid-cols-2'}>
        {assessments.map(({ name, role, assessment }) => (
          <div key={`${role}:${name}`} className="rounded border border-current/20 bg-black/10 p-2">
            <div className="flex flex-wrap items-center justify-between gap-1"><span className="text-[10px] uppercase tracking-wide opacity-75">{role}</span><span className="text-[10px] font-semibold">{assessment.label}</span></div>
            <p className="mt-1 break-all text-xs font-medium">{name}</p>
            <p className="mt-1 text-[11px] leading-relaxed opacity-90">{assessment.summary}</p>
            <p className="mt-1 text-[10px] opacity-75">Licence: {assessment.licence} · {assessment.assessedArtefact}</p>
            <a className="mt-1 inline-block text-[10px] underline underline-offset-2" href={assessment.sourceUrl} target="_blank" rel="noreferrer">{assessment.status === 'unverified' ? 'Open project licence register' : 'Open licence source'}</a>
          </div>
        ))}
      </div>
      <p className="text-[10px] opacity-80">A status is informational, not a licence grant. Code, weights, datasets, voices, LoRAs, fonts and generated outputs may have separate terms.</p>
    </section>
  );
};
```

## src/components/imageStudio/ImageSettingsTabs.tsx

```tsx
import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Layers,
  Lock,
  Plus,
  Search,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import {
  IMAGE_ASPECT_RATIOS,
  IMAGE_INTENT_PROFILES,
  IMAGE_PERFORMANCE_PRESETS,
  IMAGE_STUDIO_STYLES,
  IMAGE_STYLE_CATEGORIES,
  detectOptimalImageModelPatch,
} from '../../data/imageStudioStyles';
import { ModelLicenseNotice } from '../common/ModelLicenseNotice';
import type {
  ImageSettingsTab,
  ImageStudioCatalog,
  ImageStudioConfigState,
  ImageStyleCategory,
  ModelLaneKind,
} from '../../types/imageStudio';

interface ImageSettingsTabsProps {
  config: ImageStudioConfigState;
  catalog: ImageStudioCatalog | null;
  onPatchConfig: (patch: Partial<ImageStudioConfigState>) => void;
}

const FALLBACK_SAMPLERS = [
  'dpmpp_2m_sde',
  'dpmpp_2m',
  'dpmpp_sde',
  'euler',
  'euler_ancestral',
  'uni_pc',
  'lcm',
];

const FALLBACK_SCHEDULERS = ['karras', 'beta', 'simple', 'sgm_uniform', 'normal', 'ddim_uniform'];

const FALLBACK_WEIGHT_DTYPES = ['default', 'fp8_e4m3fn', 'fp8_e5m2', 'fp16'];

function snap8(val: number): number {
  const clamped = Math.max(256, Math.min(2048, Math.round(val)));
  return Math.max(256, Math.round(clamped / 8) * 8);
}

export const ImageSettingsTabs: React.FC<ImageSettingsTabsProps> = ({
  config,
  catalog,
  onPatchConfig,
}) => {
  const [activeTab, setActiveTab] = useState<ImageSettingsTab>('setting');
  const [styleSearch, setStyleSearch] = useState('');
  const [styleCategory, setStyleCategory] = useState<ImageStyleCategory | 'all'>('all');
  const [seedCopied, setSeedCopied] = useState(false);

  const samplers = catalog?.samplers?.length ? catalog.samplers : FALLBACK_SAMPLERS;
  const schedulers = catalog?.schedulers?.length ? catalog.schedulers : FALLBACK_SCHEDULERS;
  const weightDtypes = catalog?.weightDtypes?.length ? catalog.weightDtypes : FALLBACK_WEIGHT_DTYPES;
  const allUnets = useMemo(() => {
    if (config.modelLane === 'gguf') {
      return catalog?.ggufUnets?.length ? catalog.ggufUnets : catalog?.unets ?? [];
    }
    return catalog?.unets?.length ? catalog.unets : catalog?.ggufUnets ?? [];
  }, [catalog, config.modelLane]);

  const allClips = useMemo(() => {
    const merged = [...(catalog?.clips ?? []), ...(catalog?.ggufClips ?? [])];
    return Array.from(new Set(merged));
  }, [catalog]);

  const filteredStyles = useMemo(() => {
    const q = styleSearch.trim().toLowerCase();
    return IMAGE_STUDIO_STYLES.filter((s) => {
      if (styleCategory !== 'all' && s.category !== styleCategory) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.prompt.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
      );
    });
  }, [styleCategory, styleSearch]);

  const activePresetMeta =
    IMAGE_PERFORMANCE_PRESETS.find((p) => p.id === config.performancePreset) ?? IMAGE_PERFORMANCE_PRESETS[0];
  const activeIntentMeta =
    IMAGE_INTENT_PROFILES.find((p) => p.id === config.intentProfile) ?? IMAGE_INTENT_PROFILES[0];

  const handleModelSelection = (modelName: string, lane: ModelLaneKind) => {
    const patch: Partial<ImageStudioConfigState> =
      lane === 'checkpoint' ? { checkpoint: modelName, modelLane: lane } : { unet: modelName, modelLane: lane };

    if (config.autoTuneModel && modelName) {
      const optimal = detectOptimalImageModelPatch({
        modelName,
        lane,
        samplers,
        schedulers,
        clips: allClips,
        vaes: catalog?.vaes ?? [],
      });
      Object.assign(patch, optimal);
    }
    onPatchConfig(patch);
  };

  const handleCopySeed = () => {
    navigator.clipboard?.writeText(String(config.seed)).catch(() => undefined);
    setSeedCopied(true);
    window.setTimeout(() => setSeedCopied(false), 1200);
  };

  const handleToggleStyle = (id: string) => {
    const exists = config.selectedStyleIds.includes(id);
    const next = exists
      ? config.selectedStyleIds.filter((s) => s !== id)
      : [...config.selectedStyleIds, id];
    onPatchConfig({ selectedStyleIds: next });
  };

  const handleAddLoraSlot = () => {
    if (config.loraSlots.length >= 4) return;
    onPatchConfig({
      loraSlots: [
        ...config.loraSlots,
        {
          id: `lora-${Date.now()}`,
          enabled: true,
          name: catalog?.loras?.[0] ?? '',
          weight: 0.75,
        },
      ],
    });
  };

  const handleUpdateLoraSlot = (index: number, patch: Partial<ImageStudioConfigState['loraSlots'][number]>) => {
    const next = config.loraSlots.map((slot, i) => (i === index ? { ...slot, ...patch } : slot));
    onPatchConfig({ loraSlots: next });
  };

  const handleRemoveLoraSlot = (index: number) => {
    onPatchConfig({ loraSlots: config.loraSlots.filter((_, i) => i !== index) });
  };

  const tabs: ReadonlyArray<{ id: ImageSettingsTab; label: string; badge?: string }> = [
    { id: 'setting', label: 'Setting' },
    {
      id: 'style',
      label: 'Style',
      badge: config.selectedStyleIds.length > 0 ? String(config.selectedStyleIds.length) : undefined,
    },
    { id: 'model', label: 'Model' },
    { id: 'advanced', label: 'Advanced' },
  ];

  return (
    <div className="flex flex-col rounded-lg border border-slate-800 bg-[#11151C] overflow-hidden">
      {/* 4-Tab Header Bar */}
      <div className="flex items-center justify-between border-b border-slate-800 bg-[#0D1017] px-3 py-2 gap-2">
        <div className="flex items-center gap-1" role="tablist" aria-label="Image Studio settings">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-red-600/15 text-red-200 border border-red-500/40'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 border border-transparent'
                }`}
              >
                <span>{tab.label}</span>
                {tab.badge && (
                  <span className="text-[10px] font-semibold text-red-300 tabular-nums">({tab.badge})</span>
                )}
              </button>
            );
          })}
        </div>

        <span className="hidden sm:inline text-[11px] text-slate-400 tabular-nums">
          {config.width}×{config.height} · {config.steps} steps · CFG {config.cfg}
        </span>
      </div>

      {/* Tab Body */}
      <div className="p-3.5 space-y-3.5">
        {activeTab === 'setting' && (
          <>
            {/* Performance Presets */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Performance Preset
                </span>
                <span className="text-[11px] text-slate-400">{activePresetMeta.hint}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                {IMAGE_PERFORMANCE_PRESETS.map((preset) => {
                  const active = config.performancePreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        const modelName = config.modelLane === 'checkpoint' ? config.checkpoint : config.unet;
                        const isFlux = /flux/i.test(modelName);
                        onPatchConfig({
                          performancePreset: preset.id,
                          steps: preset.steps,
                          cfg: isFlux ? 1.0 : preset.cfg,
                          sampler: samplers.includes(preset.sampler) ? preset.sampler : config.sampler,
                          scheduler: schedulers.includes(preset.scheduler) ? preset.scheduler : config.scheduler,
                        });
                      }}
                      className={`rounded-md border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-red-500/60 bg-red-600/15 text-slate-100'
                          : 'border-slate-800 bg-[#0A0C10] text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="text-xs font-semibold">{preset.label}</div>
                      <div className="text-[10px] text-slate-400 tabular-nums">{preset.steps} steps</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Aspect Ratio & Custom W/H + Batch */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-7 space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Aspect Ratio (14 Presets)
                  </label>
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.customDimensions}
                      onChange={(e) => onPatchConfig({ customDimensions: e.target.checked })}
                      className="rounded border-slate-700 bg-[#0A0C10] text-red-600 focus:ring-red-500"
                    />
                    <span>Custom W×H</span>
                  </label>
                </div>

                {!config.customDimensions ? (
                  <select
                    value={config.aspectRatioId}
                    onChange={(e) => {
                      const preset = IMAGE_ASPECT_RATIOS.find((r) => r.id === e.target.value);
                      if (preset) {
                        onPatchConfig({
                          aspectRatioId: preset.id,
                          width: preset.width,
                          height: preset.height,
                        });
                      }
                    }}
                    className="w-full rounded-md border border-slate-700 bg-[#0A0C10] px-2.5 py-2 text-xs text-slate-100 focus:border-red-500 focus:outline-none"
                  >
                    {IMAGE_ASPECT_RATIOS.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex items-center gap-2 rounded-md border border-slate-700 bg-[#0A0C10] px-2.5 py-1.5 text-xs">
                      <span className="text-slate-400">W</span>
                      <input
                        type="number"
                        step={8}
                        min={256}
                        max={2048}
                        value={config.width}
                        onChange={(e) => onPatchConfig({ width: snap8(Number(e.target.value) || 512) })}
                        className="w-full bg-transparent text-slate-100 tabular-nums focus:outline-none"
                      />
                    </label>
                    <label className="flex items-center gap-2 rounded-md border border-slate-700 bg-[#0A0C10] px-2.5 py-1.5 text-xs">
                      <span className="text-slate-400">H</span>
                      <input
                        type="number"
                        step={8}
                        min={256}
                        max={2048}
                        value={config.height}
                        onChange={(e) => onPatchConfig({ height: snap8(Number(e.target.value) || 512) })}
                        className="w-full bg-transparent text-slate-100 tabular-nums focus:outline-none"
                      />
                    </label>
                  </div>
                )}
              </div>

              <div className="md:col-span-2 space-y-1.5">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Image Number
                </label>
                <select
                  value={config.imageNumber}
                  onChange={(e) => onPatchConfig({ imageNumber: Math.max(1, Math.min(4, Number(e.target.value))) })}
                  className="w-full rounded-md border border-slate-700 bg-[#0A0C10] px-2.5 py-2 text-xs text-slate-100 tabular-nums focus:border-red-500 focus:outline-none"
                >
                  {[1, 2, 3, 4].map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? 'Image' : 'Images'}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Seed</span>
                  <button
                    type="button"
                    onClick={() => onPatchConfig({ randomSeed: !config.randomSeed })}
                    className="flex items-center gap-1 text-[11px] text-slate-300 hover:text-red-300 cursor-pointer"
                  >
                    {config.randomSeed ? <Shuffle className="w-3 h-3" /> : <Lock className="w-3 h-3 text-red-400" />}
                    <span>{config.randomSeed ? 'Random' : 'Locked'}</span>
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    disabled={config.randomSeed}
                    value={config.seed}
                    onChange={(e) => onPatchConfig({ seed: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
                    className="w-full rounded-md border border-slate-700 bg-[#0A0C10] px-2.5 py-2 text-xs text-slate-100 tabular-nums disabled:opacity-50 focus:border-red-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleCopySeed}
                    title="Copy current seed"
                    className="rounded-md border border-slate-700 bg-[#0A0C10] p-2 text-slate-300 hover:bg-slate-800 cursor-pointer"
                  >
                    {seedCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>

            {/* Negative Prompt + Pre-purge */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Negative Prompt
                </label>
                <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.prePurgeVram}
                    onChange={(e) => onPatchConfig({ prePurgeVram: e.target.checked })}
                    className="rounded border-slate-700 bg-[#0A0C10] text-red-600 focus:ring-red-500"
                  />
                  <span>Pre-queue VRAM Purge (8 GB Safe)</span>
                </label>
              </div>
              <textarea
                rows={2}
                value={config.negativePrompt}
                onChange={(e) => onPatchConfig({ negativePrompt: e.target.value })}
                placeholder="Optional terms to avoid (blank preserves pure Flux/SDXL prompt adherence)..."
                className="w-full rounded-md border border-slate-700 bg-[#0A0C10] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-red-500 focus:outline-none resize-y"
              />
            </div>
          </>
        )}

        {activeTab === 'style' && (
          <>
            {/* Image Intent Profiles */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Image Intent Profile
                </span>
                <span className="text-[11px] text-slate-400">{activeIntentMeta.hint}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {IMAGE_INTENT_PROFILES.map((profile) => {
                  const active = config.intentProfile === profile.id;
                  return (
                    <button
                      key={profile.id}
                      type="button"
                      onClick={() => {
                        const patch: Partial<ImageStudioConfigState> = { intentProfile: profile.id };
                        if (profile.id === 'reference_edit' && config.denoise > 0.72) {
                          patch.denoise = 0.55;
                        } else if (profile.id !== 'reference_edit' && config.denoise < 0.7) {
                          patch.denoise = 1.0;
                        }
                        onPatchConfig(patch);
                      }}
                      className={`rounded-md border px-2.5 py-2 text-left text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-red-500/60 bg-red-600/15 text-slate-100'
                          : 'border-slate-800 bg-[#0A0C10] text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {profile.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Search + Category Filters */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-48">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={styleSearch}
                  onChange={(e) => setStyleSearch(e.target.value)}
                  placeholder="Search 109 visual styles..."
                  className="w-full rounded-md border border-slate-700 bg-[#0A0C10] pl-8 pr-7 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-red-500 focus:outline-none"
                />
                {styleSearch && (
                  <button
                    type="button"
                    onClick={() => setStyleSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              {config.selectedStyleIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => onPatchConfig({ selectedStyleIds: [] })}
                  className="rounded-md border border-slate-700 bg-[#0A0C10] px-2.5 py-1.5 text-xs text-slate-300 hover:border-red-500/50 hover:text-red-200 cursor-pointer"
                >
                  Clear ({config.selectedStyleIds.length})
                </button>
              )}
            </div>

            {/* 11 Category Tabs */}
            <div className="flex flex-wrap gap-1">
              {IMAGE_STYLE_CATEGORIES.map((cat) => {
                const active = styleCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setStyleCategory(cat.id)}
                    className={`rounded border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'border-red-500/60 bg-red-600/15 text-red-200'
                        : 'border-slate-800 bg-[#0A0C10] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            {/* 109 Visual Styles Grid */}
            <div className="max-h-56 overflow-y-auto pr-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
              {filteredStyles.map((style) => {
                const selected = config.selectedStyleIds.includes(style.id);
                return (
                  <button
                    key={style.id}
                    type="button"
                    onClick={() => handleToggleStyle(style.id)}
                    className={`rounded-md border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-red-500/70 bg-red-600/15 text-slate-100'
                        : 'border-slate-800 bg-[#0A0C10] text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium truncate">{style.name}</span>
                      <span className="text-[10px] uppercase tracking-wider text-slate-500 shrink-0">
                        {style.category}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-400 truncate">{style.prompt}</div>
                  </button>
                );
              })}
              {filteredStyles.length === 0 && (
                <div className="col-span-full py-6 text-center text-xs text-slate-500">
                  No visual styles matched &ldquo;{styleSearch}&rdquo;.
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === 'model' && (
          <>
            {/* Lane + Auto-tune */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-md border border-slate-800 bg-[#0A0C10] p-0.5">
                {(['checkpoint', 'unet', 'gguf'] as const).map((lane) => {
                  const active = config.modelLane === lane;
                  return (
                    <button
                      key={lane}
                      type="button"
                      onClick={() => {
                        const defaultName =
                          lane === 'checkpoint'
                            ? config.checkpoint || catalog?.checkpoints?.[0] || ''
                            : config.unet || (lane === 'gguf' ? catalog?.ggufUnets?.[0] : catalog?.unets?.[0]) || '';
                        handleModelSelection(defaultName, lane);
                      }}
                      className={`rounded px-2.5 py-1 text-xs font-medium uppercase tracking-wide transition-colors cursor-pointer ${
                        active ? 'bg-red-600/20 text-red-200 border border-red-500/40' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {lane === 'checkpoint' ? 'Checkpoint (SDXL)' : lane === 'unet' ? 'UNET (FLUX/SD3)' : 'GGUF (Q4_K_M)'}
                    </button>
                  );
                })}
              </div>

              <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.autoTuneModel}
                  onChange={(e) => onPatchConfig({ autoTuneModel: e.target.checked })}
                  className="rounded border-slate-700 bg-[#0A0C10] text-red-600 focus:ring-red-500"
                />
                <span>Auto-tune RTX 3070 Ti (8 GB) on model switch</span>
              </label>
            </div>

            {/* Model Picker */}
            {config.modelLane === 'checkpoint' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    ComfyUI Checkpoint
                  </label>
                  <select
                    value={config.checkpoint}
                    onChange={(e) => handleModelSelection(e.target.value, 'checkpoint')}
                    className="w-full rounded-md border border-slate-700 bg-[#0A0C10] px-2.5 py-2 text-xs text-slate-100 focus:border-red-500 focus:outline-none"
                  >
                    {!catalog?.checkpoints?.length && <option value="">No checkpoints detected (start ComfyUI)</option>}
                    {(catalog?.checkpoints ?? []).map((ckpt) => (
                      <option key={ckpt} value={ckpt}>
                        {ckpt}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    VAE Override
                  </label>
                  <select
                    value={config.vae}
                    onChange={(e) => onPatchConfig({ vae: e.target.value })}
                    className="w-full rounded-md border border-slate-700 bg-[#0A0C10] px-2.5 py-2 text-xs text-slate-100 focus:border-red-500 focus:outline-none"
                  >
                    <option value="">Checkpoint Baked-In VAE</option>
                    {(catalog?.vaes ?? []).map((vae) => (
                      <option key={vae} value={vae}>
                        {vae}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {config.modelLane === 'gguf' ? 'GGUF Diffusion Model' : 'UNET Diffusion Model'}
                  </label>
                  <select
                    value={config.unet}
                    onChange={(e) => handleModelSelection(e.target.value, config.modelLane)}
                    className="w-full rounded-md border border-slate-700 bg-[#0A0C10] px-2.5 py-2 text-xs text-slate-100 focus:border-red-500 focus:outline-none"
                  >
                    {!allUnets.length && <option value="">No UNET/GGUF models found</option>}
                    {allUnets.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>

                {config.modelLane === 'unet' && (
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Weight Dtype
                    </label>
                    <select
                      value={config.weightDtype}
                      onChange={(e) => onPatchConfig({ weightDtype: e.target.value })}
                      className="w-full rounded-md border border-slate-700 bg-[#0A0C10] px-2.5 py-2 text-xs text-slate-100 focus:border-red-500 focus:outline-none"
                    >
                      {weightDtypes.map((dt) => (
                        <option key={dt} value={dt}>
                          {dt}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    DualCLIP Type
                  </label>
                  <select
                    value={config.dualClipType}
                    onChange={(e) => onPatchConfig({ dualClipType: e.target.value })}
                    className="w-full rounded-md border border-slate-700 bg-[#0A0C10] px-2.5 py-2 text-xs text-slate-100 focus:border-red-500 focus:outline-none"
                  >
                    {['flux', 'sdxl', 'sd3', 'lumina2'].map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    CLIP 1 (e.g., clip_l)
                  </label>
                  <select
                    value={config.clip1}
                    onChange={(e) => onPatchConfig({ clip1: e.target.value })}
                    className="w-full rounded-md border border-slate-700 bg-[#0A0C10] px-2.5 py-2 text-xs text-slate-100 focus:border-red-500 focus:outline-none"
                  >
                    <option value="">Auto / None</option>
                    {allClips.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    CLIP 2 (e.g., t5xxl Q4_K_M)
                  </label>
                  <select
                    value={config.clip2}
                    onChange={(e) => onPatchConfig({ clip2: e.target.value })}
                    className="w-full rounded-md border border-slate-700 bg-[#0A0C10] px-2.5 py-2 text-xs text-slate-100 focus:border-red-500 focus:outline-none"
                  >
                    <option value="">Single CLIP Only</option>
                    {allClips.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    VAE
                  </label>
                  <select
                    value={config.vae}
                    onChange={(e) => onPatchConfig({ vae: e.target.value })}
                    className="w-full rounded-md border border-slate-700 bg-[#0A0C10] px-2.5 py-2 text-xs text-slate-100 focus:border-red-500 focus:outline-none"
                  >
                    <option value="">Auto First VAE</option>
                    {(catalog?.vaes ?? []).map((vae) => (
                      <option key={vae} value={vae}>
                        {vae}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <ModelLicenseNotice
              models={[
                { name: config.modelLane === 'checkpoint' ? config.checkpoint : config.unet, role: config.modelLane === 'checkpoint' ? 'Checkpoint' : config.modelLane === 'gguf' ? 'GGUF diffusion model' : 'UNET diffusion model' },
                ...config.loraSlots.filter((slot) => slot.enabled && slot.name).map((slot) => ({ name: slot.name, role: 'Active LoRA' })),
                ...(config.clip1 ? [{ name: config.clip1, role: 'CLIP encoder 1' }] : []),
                ...(config.clip2 ? [{ name: config.clip2, role: 'CLIP encoder 2' }] : []),
                ...(config.vae ? [{ name: config.vae, role: 'VAE' }] : []),
              ]}
              compact
            />

            {/* Multi-LoRA Stack */}
            <div className="space-y-2 rounded-md border border-slate-800 bg-[#0A0C10] p-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-200">
                  <Layers className="w-3.5 h-3.5 text-red-400" />
                  <span>Multi-LoRA Stack ({config.loraSlots.filter((l) => l.enabled && l.name).length} active)</span>
                </div>
                <button
                  type="button"
                  disabled={config.loraSlots.length >= 4}
                  onClick={handleAddLoraSlot}
                  className="flex items-center gap-1 rounded border border-slate-700 bg-[#11151C] px-2 py-1 text-[11px] text-slate-200 hover:border-red-500/50 disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add LoRA</span>
                </button>
              </div>

              <div className="space-y-1.5">
                {config.loraSlots.map((slot, idx) => (
                  <div key={slot.id} className="flex flex-wrap items-center gap-2">
                    <input
                      type="checkbox"
                      checked={slot.enabled}
                      onChange={(e) => handleUpdateLoraSlot(idx, { enabled: e.target.checked })}
                      className="rounded border-slate-700 bg-[#11151C] text-red-600 focus:ring-red-500"
                    />
                    <select
                      value={slot.name}
                      onChange={(e) => handleUpdateLoraSlot(idx, { name: e.target.value })}
                      className="flex-1 min-w-44 rounded border border-slate-700 bg-[#11151C] px-2 py-1 text-xs text-slate-100 focus:border-red-500 focus:outline-none"
                    >
                      <option value="">Select LoRA file...</option>
                      {(catalog?.loras ?? []).map((lora) => (
                        <option key={lora} value={lora}>
                          {lora}
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-300 tabular-nums">
                      <input
                        type="range"
                        min={-2}
                        max={2}
                        step={0.05}
                        value={slot.weight}
                        onChange={(e) => handleUpdateLoraSlot(idx, { weight: Number(e.target.value) })}
                        className="w-24 accent-red-500"
                      />
                      <span className="w-10 text-right">{slot.weight.toFixed(2)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveLoraSlot(idx)}
                      title="Remove LoRA slot"
                      className="rounded border border-slate-800 p-1 text-slate-400 hover:text-red-300 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
                {config.loraSlots.length === 0 && (
                  <p className="text-[11px] text-slate-500">No LoRA slots configured.</p>
                )}
              </div>
            </div>

            {/* Installed Local GGUF Vision / Prompt Assistants */}
            <div className="rounded-md border border-slate-800 bg-[#0A0C10] px-3 py-2 text-[11px] text-slate-400 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-red-400 shrink-0" />
                <span>
                  Local Vision Describe:{' '}
                  <strong className="text-slate-200 font-medium">
                    {catalog?.jinkyReady
                      ? `${catalog.jinkyActiveModel ?? 'Running'}${catalog.jinkyMmprojPath ? ' (+ mmproj ready)' : ' (no mmproj)'}`
                      : 'Jinky Offline — start a vision GGUF in Jinky tab'}
                  </strong>
                </span>
              </div>
              <span className="tabular-nums text-slate-500">
                {catalog?.jinkyModels?.length ?? 0} local GGUF models ·{' '}
                {catalog?.jinkyModels?.filter((m) => m.hasMmprojMatch).length ?? 0} vision-capable
              </span>
            </div>
          </>
        )}

        {activeTab === 'advanced' && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="space-y-1">
                <div className="flex justify-between text-[11px] text-slate-400 tabular-nums">
                  <span className="font-semibold uppercase tracking-wider">Steps</span>
                  <span className="text-slate-200">{config.steps}</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={80}
                  step={1}
                  value={config.steps}
                  onChange={(e) => onPatchConfig({ steps: Number(e.target.value) })}
                  className="w-full accent-red-500"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[11px] text-slate-400 tabular-nums">
                  <span className="font-semibold uppercase tracking-wider">CFG Scale</span>
                  <span className="text-slate-200">{config.cfg.toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={20}
                  step={0.5}
                  value={config.cfg}
                  onChange={(e) => onPatchConfig({ cfg: Number(e.target.value) })}
                  className="w-full accent-red-500"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[11px] text-slate-400 tabular-nums">
                  <span className="font-semibold uppercase tracking-wider">Denoise</span>
                  <span className="text-slate-200">{config.denoise.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.05}
                  max={1}
                  step={0.05}
                  value={config.denoise}
                  onChange={(e) => onPatchConfig({ denoise: Number(e.target.value) })}
                  className="w-full accent-red-500"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[11px] text-slate-400 tabular-nums">
                  <span className="font-semibold uppercase tracking-wider">Sharpening</span>
                  <span className="text-slate-200">{config.sharpening.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={config.sharpening}
                  onChange={(e) => onPatchConfig({ sharpening: Number(e.target.value) })}
                  className="w-full accent-red-500"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Sampler
                </label>
                <select
                  value={config.sampler}
                  onChange={(e) => onPatchConfig({ sampler: e.target.value })}
                  className="w-full rounded-md border border-slate-700 bg-[#0A0C10] px-2.5 py-2 text-xs text-slate-100 focus:border-red-500 focus:outline-none"
                >
                  {samplers.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Scheduler
                </label>
                <select
                  value={config.scheduler}
                  onChange={(e) => onPatchConfig({ scheduler: e.target.value })}
                  className="w-full rounded-md border border-slate-700 bg-[#0A0C10] px-2.5 py-2 text-xs text-slate-100 focus:border-red-500 focus:outline-none"
                >
                  {schedulers.map((sc) => (
                    <option key={sc} value={sc}>
                      {sc}
                    </option>
                  ))}
                </select>
              </div>

              <label className="space-y-1">
                <div className="flex justify-between text-[11px] text-slate-400 tabular-nums">
                  <span className="font-semibold uppercase tracking-wider">FLUX Guidance</span>
                  <span className="text-slate-200">{config.fluxGuidance.toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={10}
                  step={0.5}
                  value={config.fluxGuidance}
                  onChange={(e) => onPatchConfig({ fluxGuidance: Number(e.target.value) })}
                  className="w-full accent-red-500"
                />
              </label>
            </div>

            {/* ComfyUI Node Capabilities Matrix */}
            <div className="rounded-md border border-slate-800 bg-[#0A0C10] p-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-red-400" />
                  ComfyUI Node Capabilities
                </span>
                <span>{catalog?.online ? catalog.comfyuiUrl : 'ComfyUI Offline'}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-1.5 text-[11px]">
                {(
                  [
                    ['GGUF UNET', catalog?.capabilities.unetGguf],
                    ['DualCLIP', catalog?.capabilities.dualClip],
                    ['LoRA', catalog?.capabilities.lora],
                    ['ControlNet', catalog?.capabilities.controlnet],
                    ['IP-Adapter', catalog?.capabilities.ipadapter],
                    ['ReActor Swap', catalog?.capabilities.reactor],
                    ['Upscaler', catalog?.capabilities.upscaler],
                    ['Canny', catalog?.capabilities.canny],
                    ['Sharpen', catalog?.capabilities.sharpen],
                    ['FluxGuidance', catalog?.capabilities.fluxGuidance],
                  ] as const
                ).map(([label, available]) => (
                  <div
                    key={label}
                    className={`flex items-center justify-between rounded border px-2 py-1 ${
                      available
                        ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-200'
                        : 'border-slate-800 bg-[#11151C] text-slate-500'
                    }`}
                  >
                    <span className="truncate">{label}</span>
                    {available ? <Unlock className="w-3 h-3 shrink-0" /> : <X className="w-3 h-3 shrink-0" />}
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

```

## src/components/musicStudio/MusicStudioWorkspace.tsx

```tsx
import { useCallback, useEffect, useRef, useState } from 'react';
import { LiveActivityLogPanel } from '../common/LiveActivityLogPanel';
import { ModelLicenseNotice } from '../common/ModelLicenseNotice';
import { pushWorkspaceActivity, setWorkspaceActiveRun } from '../../utils/liveActivityLog';

const modes = ['Text to Song', 'Sound Effects', 'Stem Separator', 'AI Lyrics Generator', 'Song Cover', 'Extend', 'Edit', 'Track Library'] as const;
type Mode = typeof modes[number];
type EngineModel = 'facebook/musicgen-small' | 'facebook/musicgen-medium' | 'facebook/audiogen-medium';
interface AceStepStatus {
  connected: boolean; apiUrl: string; checkedAt: string; error?: string;
  health?: { status: string; version: string | null; modelsInitialized: boolean; llmInitialized: boolean; loadedModel: string | null; loadedLmModel: string | null };
  inventory?: { defaultModel: string | null; models: Array<{ name: string; isDefault: boolean; isLoaded: boolean; supportedTaskTypes: string[] }>; lmModels: Array<{ name: string; isLoaded: boolean }>; loadedLmModel: string | null; llmInitialized: boolean } | null;
  inventoryError?: string | null;
}
interface EngineInventory {
  models: Array<{ id: EngineModel; localPath: string | null; available: boolean }>;
  demucs: { checkpointPresent: boolean; checkpointPath: string };
  activeJobId: string | null;
}
interface MusicJob {
  id: string; action: 'generate' | 'separate' | 'ace-step'; canCancel?: boolean; state: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  createdAt: string; startedAt: string | null; finishedAt: string | null; stage: string; progress: number | null;
  logs: string[]; outputFiles: Array<{ name: string; url: string }>; error: string | null;
}
interface Track { name: string; url: string; path?: string; source: 'import' | 'generated' | 'stem'; }

const genrePresets = ['Pop', 'Rock', 'Alternative Rock', 'Indie', 'Synthwave', 'Electronic', 'EDM', 'House', 'Techno', 'Ambient', 'Cinematic', 'Orchestral', 'Hip-Hop', 'Trap', 'R&B', 'Soul', 'Funk', 'Jazz', 'Blues', 'Country', 'Folk', 'Metal', 'Reggae', 'Classical'] as const;
const moodPresets = ['Uplifting', 'Euphoric', 'Hopeful', 'Triumphant', 'Relaxed', 'Dreamy', 'Melancholic', 'Nostalgic', 'Dark', 'Mysterious', 'Tense', 'Aggressive', 'Romantic', 'Playful', 'Reflective', 'Epic'] as const;
const vocalPresets = ['Female Pop Lead', 'Male Pop Lead', 'Female Soul Lead', 'Male Soul Lead', 'Female Rock Lead', 'Male Rock Lead', 'Soft Female Vocal', 'Soft Male Vocal', 'Powerful Female Vocal', 'Powerful Male Vocal', 'Choir', 'Rap / Spoken Vocal'] as const;
const tempoPresets = ['60 BPM', '75 BPM', '90 BPM', '100 BPM', '110 BPM', '120 BPM', '130 BPM', '140 BPM'] as const;

const modelLabels: Record<EngineModel, string> = {
  'facebook/musicgen-small': 'MusicGen Small · fastest / lowest memory',
  'facebook/musicgen-medium': 'MusicGen Medium · CPU-routed on 8 GB VRAM',
  'facebook/audiogen-medium': 'AudioGen Medium · CPU-routed on 8 GB VRAM',
};

async function readError(response: Response): Promise<string> {
  const body = await response.json().catch(() => ({}));
  return typeof body.error === 'string' ? body.error : `Request failed (HTTP ${response.status}).`;
}

export function MusicStudioWorkspace() {
  const [mode, setMode] = useState<Mode>('Text to Song');
  const [textToSongMode, setTextToSongMode] = useState<'Basic' | 'Expert'>('Basic');
  const [engine, setEngine] = useState<'Automatic' | 'ACE-Step' | 'AudioCraft'>('Automatic');
  const [model, setModel] = useState<EngineModel>('facebook/musicgen-small');
  const [prompt, setPrompt] = useState('');
  const [lyrics, setLyrics] = useState('');
  const [instrumental, setInstrumental] = useState(false);
  const [vocalType, setVocalType] = useState('Surprise Me');
  const [vocalLanguage, setVocalLanguage] = useState('en');
  const [lyricTheme, setLyricTheme] = useState('');
  const [writingLyrics, setWritingLyrics] = useState(false);
  const [style, setStyle] = useState('');
  const [mood, setMood] = useState('');
  const [tempo, setTempo] = useState('');
  const [negative, setNegative] = useState('');
  const [duration, setDuration] = useState(20);
  const [guidance, setGuidance] = useState(3);
  const [temperature, setTemperature] = useState(1);
  const [coverStrength, setCoverStrength] = useState(0.8);
  const [editStart, setEditStart] = useState(10);
  const [editEnd, setEditEnd] = useState(20);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [selectedTrack, setSelectedTrack] = useState('');
  const [status, setStatus] = useState<AceStepStatus | null>(null);
  const [inventory, setInventory] = useState<EngineInventory | null>(null);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [job, setJob] = useState<MusicJob | null>(null);
  const [notice, setNotice] = useState('');
  const checkingRef = useRef(false);
  const lastConnectionState = useRef<boolean | null>(null);
  const lastInventorySignature = useRef<string>('');
  const jobRef = useRef<MusicJob | null>(null);

  const refreshStatus = useCallback(async (manual = false) => {
    if (checkingRef.current) return;
    checkingRef.current = true;
    setChecking(true);
    const showRun = manual || lastConnectionState.current === null;
    if (showRun) setWorkspaceActiveRun('musicstudio', {
      active: true, stepLabel: 'Checking local music engines and model inventory', startedAt: Date.now(),
      steps: [{ id: 'ace', label: 'Check ACE-Step API', status: 'active' }, { id: 'models', label: 'Inspect local AudioCraft and Demucs assets', status: 'pending' }],
    });
    try {
      const [aceResponse, engineResponse] = await Promise.all([
        fetch('/api/music-studio/status', { cache: 'no-store' }),
        fetch('/api/music-studio/engines', { cache: 'no-store' }),
      ]);
      const ace = await aceResponse.json() as AceStepStatus;
      const local = await engineResponse.json() as EngineInventory;
      setStatus(ace);
      setInventory(local);
      if (ace.connected && lastConnectionState.current !== true) {
        pushWorkspaceActivity({ scope: 'musicstudio', title: 'ACE-Step API connected', detail: `Read-only connection to ${ace.apiUrl}; no models were loaded or downloaded.`, tone: 'success', source: 'ACE-Step' });
      } else if (!ace.connected && lastConnectionState.current !== false) {
        pushWorkspaceActivity({ scope: 'musicstudio', title: 'ACE-Step API unavailable', detail: ace.error || 'Local API did not respond.', tone: 'warn', source: 'PanelForge' });
      }
      lastConnectionState.current = ace.connected;
      const inventorySignature = JSON.stringify({
        models: local.models.map(item => [item.id, item.available]),
        demucs: local.demucs.checkpointPresent,
      });
      if (manual || inventorySignature !== lastInventorySignature.current) {
        pushWorkspaceActivity({
          scope: 'musicstudio', title: 'Local engine inventory updated',
          detail: `${local.models.filter(item => item.available).length}/${local.models.length} AudioCraft models found; Demucs checkpoint ${local.demucs.checkpointPresent ? 'found' : 'not detected'}.`,
          tone: 'normal', source: 'Music Studio',
        });
      }
      lastInventorySignature.current = inventorySignature;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Music engine inspection failed.';
      setNotice(message);
    } finally {
      checkingRef.current = false; setChecking(false);
      if (showRun) setWorkspaceActiveRun('musicstudio', { active: false, stepLabel: 'Engine inspection finished', startedAt: null });
    }
  }, []);

  const refreshTracks = useCallback(async () => {
    try {
      const response = await fetch('/api/music-studio/tracks', { cache: 'no-store' });
      if (!response.ok) throw new Error(await readError(response));
      const result = await response.json() as { tracks: Track[] };
      setTracks(result.tracks);
      setSelectedTrack(current => result.tracks.some(track => track.url === current) ? current : result.tracks[0]?.url || '');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not load the local track library.');
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
    void refreshTracks();
    const timer = window.setInterval(() => { void refreshStatus(); }, 20000);
    return () => { window.clearInterval(timer); setWorkspaceActiveRun('musicstudio', { active: false, stepLabel: '', startedAt: null }); };
  }, [refreshStatus, refreshTracks]);

  const addTrack = useCallback((track: Track) => {
    setTracks(previous => [track, ...previous.filter(item => item.url !== track.url)]);
    setSelectedTrack(track.url);
  }, []);

  const importTracks = useCallback(async (files: FileList | null) => {
    if (!files) return;
    for (const file of Array.from(files)) {
      if (!/\.(wav|mp3|flac|ogg|m4a)$/i.test(file.name) && !file.type.startsWith('audio/')) continue;
      if (file.size > 18 * 1024 * 1024) { setNotice(`${file.name} exceeds the 18 MB session import limit.`); continue; }
      try {
        const data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not read audio file.'));
          reader.onerror = () => reject(new Error('Could not read audio file.'));
          reader.readAsDataURL(file);
        });
        const response = await fetch('/api/music-studio/import', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: file.name, data }),
        });
        if (!response.ok) throw new Error(await readError(response));
        const saved = await response.json() as { name: string; path: string };
        addTrack({ name: saved.name, path: saved.path, url: '/api/music-studio/tracks/file?path=' + encodeURIComponent(saved.path), source: 'import' });
        pushWorkspaceActivity({ scope: 'musicstudio', title: `Imported ${saved.name}`, detail: 'Audio copied into the local Music Studio imports folder for this project.', source: 'Track Library' });
      } catch (error) {
        setNotice(error instanceof Error ? error.message : 'Audio import failed.');
      }
    }
  }, [addTrack]);

  const pollJob = useCallback(async (id: string) => {
    let finished = false;
    while (!finished) {
      await new Promise(resolve => window.setTimeout(resolve, 1200));
      const response = await fetch(`/api/music-studio/jobs/${id}`, { cache: 'no-store' });
      if (!response.ok) throw new Error(await readError(response));
      const next = await response.json() as MusicJob;
      jobRef.current = next;
      setJob(next);
      const active = next.state === 'running' || next.state === 'queued';
      setWorkspaceActiveRun('musicstudio', {
        active, stepLabel: next.stage, startedAt: next.startedAt ? new Date(next.startedAt).getTime() : Date.now(),
        steps: [{ id: 'worker', label: next.action === 'separate' ? 'Separate vocals and instrumental' : next.action === 'ace-step' ? 'Run ACE-Step audio task' : 'Generate audio with local model', status: active ? 'active' : next.state === 'completed' ? 'done' : next.state === 'failed' ? 'error' : 'skipped', detail: next.error || undefined }],
      });
      finished = !active;
    }
    const finalJob = jobRef.current;
    if (finalJob?.state === 'completed') {
      for (const output of finalJob.outputFiles) addTrack({ name: output.name, url: output.url, source: finalJob.action === 'separate' ? 'stem' : 'generated' });
      pushWorkspaceActivity({ scope: 'musicstudio', title: 'Music job completed', detail: finalJob.outputFiles.map(file => file.name).join(', '), tone: 'success', source: 'Music Studio' });
    } else {
      pushWorkspaceActivity({ scope: 'musicstudio', title: `Music job ${finalJob?.state || 'ended'}`, detail: finalJob?.error || finalJob?.stage || 'No output was produced.', tone: finalJob?.state === 'cancelled' ? 'warn' : 'error', source: 'Music Studio' });
    }
    await refreshTracks();
    await refreshStatus();
  }, [addTrack, refreshStatus, refreshTracks]);

  const startGeneration = useCallback(async () => {
    setNotice('');
    if (mode === 'Stem Separator') {
      const track = tracks.find(item => item.url === selectedTrack);
      if (!track?.path) { setNotice('Select a track from the persistent local library.'); return; }
      if (!inventory?.demucs.checkpointPresent) { setNotice('Demucs checkpoint was not detected in the local Torch cache. No download will be attempted.'); return; }
      setBusy(true);
      try {
        const response = await fetch('/api/music-studio/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'separate', inputPath: track.path }) });
        if (!response.ok) throw new Error(await readError(response));
        const created = await response.json() as MusicJob;
        setJob(created); jobRef.current = created;
        pushWorkspaceActivity({ scope: 'musicstudio', title: 'Demucs stem separation started', detail: track.name, source: 'Demucs' });
        await pollJob(created.id);
      } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not start stem separation.'); }
      finally { setBusy(false); }
      return;
    }
    if (mode === 'Song Cover' || mode === 'Extend' || mode === 'Edit') {
      const source = tracks.find(item => item.url === selectedTrack && item.path);
      if (!source?.path) { setNotice('Import and select a source track in the Track Library first.'); return; }
      if (!status?.connected) { setNotice('ACE-Step is not connected. Start the existing local API and refresh engine status.'); return; }
      if (mode === 'Edit' && editEnd <= editStart) { setNotice('Edit end time must be greater than its start time.'); return; }
      const operation = mode === 'Song Cover' ? 'cover' : mode === 'Extend' ? 'complete' : 'repaint';
      setBusy(true);
      try {
        const response = await fetch('/api/music-studio/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'ace-step', operation, sourcePath: source.path, prompt, style, mood, tempo, negative, duration, vocalLanguage, coverStrength, editStart, editEnd }) });
        if (!response.ok) throw new Error(await readError(response));
        const created = await response.json() as MusicJob;
        setJob(created); jobRef.current = created;
        pushWorkspaceActivity({ scope: 'musicstudio', title: 'ACE-Step ' + mode.toLowerCase() + ' started', detail: 'Source: ' + source.name + (mode === 'Edit' ? ' · replace ' + editStart + 's–' + editEnd + 's' : ''), source: 'ACE-Step' });
        await pollJob(created.id);
      } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not start ' + mode.toLowerCase() + '.'); }
      finally { setBusy(false); }
      return;
    }
    const useAceStep = mode === 'Text to Song' && !instrumental && (engine === 'ACE-Step' || (engine === 'Automatic' && Boolean(lyrics.trim())));
    const promptText = prompt.trim() || (useAceStep ? lyricTheme.trim() || style.trim() || mood.trim() || 'Original song' : '');
    if (!promptText) { setNotice('Enter a prompt before generating audio.'); return; }
    if (mode === 'Text to Song' && !instrumental && engine === 'ACE-Step' && !lyrics.trim()) {
      setNotice('ACE-Step singing requires lyrics. Enter lyrics or switch Engine to Automatic/AudioCraft for an instrumental.'); return;
    }
    if (useAceStep && !status?.connected) {
      setNotice('ACE-Step is not connected. Start the existing local ACE-Step API and refresh engine status.'); return;
    }
    if (mode === 'Text to Song' && !useAceStep && lyrics.trim()) {
      setNotice('MusicGen creates instrumental audio and does not sing supplied lyrics. Choose Automatic or ACE-Step to use the singing engine.'); return;
    }

    const chosenModel = mode === 'Sound Effects' ? 'facebook/audiogen-medium' : model;
    if (!useAceStep && !inventory?.models.some(item => item.id === chosenModel && item.available)) {
      setNotice(`The local weights for ${chosenModel} were not found. Downloads are disabled.`); return;
    }
    setBusy(true);
    try {
      const requestBody = useAceStep
        ? { action: 'ace-step', prompt: promptText, lyrics, style, mood, tempo, negative, duration, vocalLanguage, vocalType: vocalType === 'Surprise Me' ? '' : vocalType }
        : { action: 'generate', model: chosenModel, prompt, style, mood, tempo, negative, duration, guidance, temperature };
      const response = await fetch('/api/music-studio/jobs', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(requestBody),
      });
      if (!response.ok) throw new Error(await readError(response));
      const created = await response.json() as MusicJob;
      setJob(created); jobRef.current = created;
      pushWorkspaceActivity({
        scope: 'musicstudio',
        title: useAceStep ? 'ACE-Step singing task started' : `${chosenModel.includes('audiogen') ? 'AudioGen' : 'MusicGen'} job started`,
        detail: useAceStep ? `${duration}s · lyrics submitted to local ACE-Step API` : `${duration}s · ${chosenModel}`,
        source: useAceStep ? 'ACE-Step' : 'Music Studio',
      });
      await pollJob(created.id);
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not start audio generation.'); }
    finally { setBusy(false); }
  }, [duration, editEnd, editStart, engine, guidance, instrumental, inventory, lyrics, lyricTheme, mode, model, mood, negative, pollJob, prompt, selectedTrack, status?.connected, style, temperature, tempo, tracks, vocalLanguage, vocalType, coverStrength]);

  const cancelJob = async () => {
    if (!job || job.state !== 'running' || job.canCancel === false) return;
    const response = await fetch(`/api/music-studio/jobs/${job.id}/cancel`, { method: 'POST' });
    if (!response.ok) { setNotice(await readError(response)); return; }
    const cancelled = await response.json() as MusicJob;
    setJob(cancelled); jobRef.current = cancelled;
    setWorkspaceActiveRun('musicstudio', { active: false, stepLabel: 'Cancelled by user', startedAt: null });
    pushWorkspaceActivity({ scope: 'musicstudio', title: 'Music job cancelled', detail: job.id, tone: 'warn', source: 'Music Studio' });
    setBusy(false);
  };


  const generateLyrics = useCallback(async () => {
    setNotice('');
    if (!lyricTheme.trim()) { setNotice('Enter a theme or story for the lyrics.'); return; }
    setWritingLyrics(true);
    try {
      const response = await fetch('/api/music-studio/lyrics', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ theme: lyricTheme, style, mood, language: vocalLanguage }),
      });
      if (!response.ok) throw new Error(await readError(response));
      const result = await response.json() as { ok: boolean; lyrics: string; model: string; language: string };
      if (!result.ok || !result.lyrics?.trim()) throw new Error('The local Jinky model returned no usable lyrics.');
      setLyrics(result.lyrics);
      pushWorkspaceActivity({
        scope: 'musicstudio', title: 'Original lyrics generated with local Jinky',
        detail: `Model: ${result.model} · Language: ${result.language}`, tone: 'success', source: 'Jinky',
      });
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Local lyric generation failed.');
      pushWorkspaceActivity({ scope: 'musicstudio', title: 'Local lyric generation failed', detail: error instanceof Error ? error.message : 'Unknown error', tone: 'error', source: 'Jinky' });
    } finally { setWritingLyrics(false); }
  }, [lyricTheme, mood, style, vocalLanguage]);

  const modeInfo: Record<Mode, string> = {
    'Text to Song': 'Choose from 24 genre, 16 mood, 12 vocal-style and 8 tempo presets. Use Instrumental to route directly to MusicGen, or add lyrics to use the connected ACE-Step singing API.',
    'Sound Effects': 'Generate sound effects and ambience with AudioGen Medium using the CPU profile on the 8 GB GPU system.',
    'Stem Separator': 'Split an imported track into vocals and instrumental stems using an already-cached Demucs checkpoint.',
    'AI Lyrics Generator': 'Generate original lyrics with your configured local Jinky model, edit them, then send them to Text to Song for ACE-Step singing.',
    'Song Cover': 'Use ACE-Step cover mode to create a new arrangement from an imported source track. Adjust cover strength to control source influence.',
    Extend: 'Use ACE-Step complete mode to continue an imported track. The selected source audio is sent as reference audio.',
    Edit: 'Use ACE-Step repaint mode to regenerate only a selected time range of an imported track while retaining the surrounding audio.',
    'Track Library': 'Import, audition and select local audio files. Imported tracks, generated WAVs and stems are loaded from persistent project storage and can be reused as source audio.',
  };
  const wantsAceStep = mode === 'Text to Song' && !instrumental && (engine === 'ACE-Step' || (engine === 'Automatic' && Boolean(lyrics.trim())));
  const canRun = !busy && (mode === 'Stem Separator'
    ? Boolean(inventory?.demucs.checkpointPresent && tracks.some(item => item.url === selectedTrack && item.path))
    : mode === 'Text to Song'
      ? Boolean(prompt.trim() || (!instrumental && lyrics.trim())) && (wantsAceStep
        ? Boolean(status?.connected && lyrics.trim())
        : !lyrics.trim() && (engine === 'AudioCraft' || engine === 'Automatic') && Boolean(inventory?.models.some(item => item.id === model && item.available)))
      : mode === 'Sound Effects' && Boolean(prompt.trim()) && Boolean(inventory?.models.some(item => item.id === 'facebook/audiogen-medium' && item.available))
        || ['Song Cover', 'Extend', 'Edit'].includes(mode) && Boolean(status?.connected && tracks.some(item => item.url === selectedTrack && item.path)) && (mode !== 'Edit' || editEnd > editStart));

  return <section className="h-full overflow-auto p-6 space-y-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="text-2xl font-bold">Music Studio</h1><p className="text-sm text-slate-400">Phase 20 · Local music generation, source-audio editing, sound effects and stem separation</p></div>
      <button type="button" onClick={() => void refreshStatus(true)} disabled={checking} className="rounded border border-slate-700 bg-slate-800 px-3 py-2 text-sm hover:bg-slate-700 disabled:opacity-60">{checking ? 'Scanning…' : 'Refresh engines'}</button>
    </div>

    <div className="grid gap-3 lg:grid-cols-2">
      <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-4 space-y-2">
        <div className="flex justify-between gap-2"><h2 className="font-semibold">ACE-Step 1.5 · Local audio engine</h2><span className={status?.connected ? 'text-emerald-300' : 'text-amber-300'}>{status?.connected ? 'API connected' : 'Offline'}</span></div>
        <p className="text-xs text-slate-400">{status?.apiUrl || 'http://127.0.0.1:8001'} · {status?.health?.version || 'Version unavailable'}</p>
        <p className="text-sm text-slate-300">ACE-Step uses the local asynchronous release_task/query_result API for singing, covers, continuation and region repaint. Source-audio modes use tracks from the persistent library. The current API does not expose task cancellation.</p>
        {status?.error && <p className="text-xs text-amber-300">{status.error}</p>}
        {status?.inventory && <p className="text-xs text-slate-400">{status.inventory.models.length} DiT models · {status.inventory.lmModels.length} language models · loaded: {status.health?.loadedModel || 'none reported'}</p>}
      </div>
      <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-4 space-y-2">
        <h2 className="font-semibold">AudioCraft & Demucs · Offline inventory</h2>
        <div className="space-y-1">{inventory?.models.map(item => <div key={item.id} className="flex justify-between gap-3 text-xs"><span>{modelLabels[item.id]}</span><span className={item.available ? 'text-emerald-300' : 'text-amber-300'}>{item.available ? 'Local weights found' : 'Not found'}</span></div>)}</div>
        <p className="text-xs text-slate-400">Demucs checkpoint: {inventory?.demucs.checkpointPresent ? 'Detected' : 'Not detected'} · heavy jobs are run sequentially.</p>
        <p className="text-xs text-slate-500">Offline mode is enforced. Missing packages or weights are reported; nothing is downloaded automatically.</p>
      </div>
    </div>

    <div className="flex flex-wrap gap-2">{modes.map(item => <button key={item} type="button" onClick={() => { setMode(item); pushWorkspaceActivity({ scope: 'musicstudio', title: `Selected ${item}`, source: 'Music Studio' }); }} className={`rounded px-3 py-2 text-sm ${mode === item ? 'bg-red-700' : 'bg-slate-800 hover:bg-slate-700'}`}>{item}</button>)}</div>

    <div className="rounded-xl border border-slate-700 p-4 space-y-3">
      <div><h2 className="text-lg font-semibold">{mode}</h2><p className="mt-1 text-sm text-slate-400">{modeInfo[mode]}</p></div>
      {(mode === 'Text to Song' || mode === 'Sound Effects') && <>
        {mode === 'Text to Song' && <div className="flex items-center gap-2"><span className="text-sm text-slate-400">Workspace</span><button type="button" aria-pressed={textToSongMode === 'Basic'} onClick={() => { setTextToSongMode('Basic'); setEngine('Automatic'); }} className={`rounded px-3 py-1.5 text-sm ${textToSongMode === 'Basic' ? 'bg-red-700' : 'bg-slate-800'}`}>Basic</button><button type="button" aria-pressed={textToSongMode === 'Expert'} onClick={() => setTextToSongMode('Expert')} className={`rounded px-3 py-1.5 text-sm ${textToSongMode === 'Expert' ? 'bg-red-700' : 'bg-slate-800'}`}>Expert</button></div>}
        {mode === 'Sound Effects' ? <p className="text-sm">Engine: AudioGen Medium (CPU-routed on the 8 GB profile)</p> : textToSongMode === 'Expert' && <label className="block text-sm">Engine
          <select className="mt-1 block rounded bg-slate-800 p-2" value={engine} onChange={event => setEngine(event.target.value as typeof engine)}>
            <option value="Automatic">Automatic · lyrics → ACE-Step; instrumental → MusicGen</option>
            <option value="ACE-Step">ACE-Step 1.5 · singing</option>
            <option value="AudioCraft">AudioCraft · instrumental MusicGen</option>
          </select>
        </label>}
        {mode === 'Text to Song' && textToSongMode === 'Expert' && engine !== 'ACE-Step' && !lyrics.trim() && <label className="block text-sm">MusicGen model<select className="mt-1 block rounded bg-slate-800 p-2" value={model} onChange={event => setModel(event.target.value as EngineModel)}>{(['facebook/musicgen-small', 'facebook/musicgen-medium'] as EngineModel[]).map(id => <option key={id} value={id}>{modelLabels[id]}{inventory?.models.find(item => item.id === id)?.available ? ' · available' : ' · missing'}</option>)}</select></label>}
        {mode === 'Sound Effects' && <p className="text-sm text-slate-300">AudioGen Medium · CPU profile on 8 GB VRAM · {inventory?.models.find(item => item.id === 'facebook/audiogen-medium')?.available ? 'weights detected' : 'weights missing'}</p>}
        <label className="block text-sm">Prompt<textarea className="mt-1 block w-full rounded border border-slate-700 bg-slate-950 p-3" rows={3} value={prompt} onChange={event => setPrompt(event.target.value)} placeholder={mode === 'Sound Effects' ? 'e.g. distant thunder rolling across a mountain valley' : 'Describe the song, genre, arrangement and sound…'} /></label>
        {mode === 'Text to Song' && lyrics.trim() && engine === 'AudioCraft' && <p className="text-sm text-amber-300">MusicGen is instrumental-only. Switch Engine to Automatic or ACE-Step to sing these lyrics.</p>}
        {mode === 'Text to Song' && lyrics.trim() && engine === 'Automatic' && !status?.connected && <p className="text-sm text-amber-300">Lyrics detected. Automatic routing requires the local ACE-Step API to be connected.</p>}
        {mode === 'Text to Song' && textToSongMode === 'Expert' && engine === 'ACE-Step' && !lyrics.trim() && <p className="text-sm text-amber-300">Add lyrics to enable ACE-Step singing, or choose Automatic for an instrumental.</p>}
        {mode === 'Text to Song' && <div className="space-y-3">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={instrumental} onChange={event => { setInstrumental(event.target.checked); if (event.target.checked) { setLyrics(''); setEngine('Automatic'); } }} /> Instrumental only · bypass vocals and route to MusicGen</label>
          {!instrumental && <div className="space-y-2">
            <label className="block text-sm">Lyrics (optional · lyrics route to ACE-Step singing)<textarea className="mt-1 block w-full rounded border border-slate-700 bg-slate-950 p-3" rows={6} value={lyrics} onChange={event => setLyrics(event.target.value)} placeholder="[Verse 1]\nWrite your lyrics here…\n\n[Chorus]\nYour chorus…" /></label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm">Vocal style<select className="mt-1 block w-full rounded bg-slate-800 p-2" value={vocalType} onChange={event => setVocalType(event.target.value)}><option value="Surprise Me">Surprise Me</option>{vocalPresets.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
              <label className="block text-sm">Vocal language<select className="mt-1 block w-full rounded bg-slate-800 p-2" value={vocalLanguage} onChange={event => setVocalLanguage(event.target.value)}><option value="en">English</option><option value="zh">Chinese</option><option value="ja">Japanese</option><option value="ko">Korean</option><option value="es">Spanish</option><option value="fr">French</option><option value="de">German</option><option value="it">Italian</option><option value="pt">Portuguese</option><option value="ru">Russian</option></select></label>
            </div>
          </div>}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">Genre · 24 presets<select className="mt-1 block w-full rounded bg-slate-800 p-2" value={style} onChange={event => setStyle(event.target.value)}><option value="">Choose genre…</option>{genrePresets.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
            <label className="block text-sm">Mood · 16 presets<select className="mt-1 block w-full rounded bg-slate-800 p-2" value={mood} onChange={event => setMood(event.target.value)}><option value="">Choose mood…</option>{moodPresets.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
            <label className="block text-sm">Tempo · 8 presets<select className="mt-1 block w-full rounded bg-slate-800 p-2" value={tempo} onChange={event => setTempo(event.target.value)}><option value="">Choose tempo…</option>{tempoPresets.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
            {textToSongMode === 'Expert' && <label className="block text-sm">Avoid / negative style<input className="mt-1 block w-full rounded bg-slate-950 p-2" value={negative} onChange={event => setNegative(event.target.value)} placeholder="e.g. distortion, crowd noise" /></label>}
          </div>
        </div>}
        <div className={`grid gap-3 ${textToSongMode === 'Expert' ? 'sm:grid-cols-3' : 'sm:grid-cols-1'}`}><label className="text-sm">Duration · {duration}s<input type="range" min="5" max="60" step="5" value={duration} onChange={event => setDuration(Number(event.target.value))} className="mt-2 block w-full" /></label>{textToSongMode === 'Expert' && <><label className="text-sm">Guidance · {guidance.toFixed(1)}<input type="range" min="1" max="10" step="0.5" value={guidance} onChange={event => setGuidance(Number(event.target.value))} className="mt-2 block w-full" /></label><label className="text-sm">Temperature · {temperature.toFixed(1)}<input type="range" min="0.1" max="2" step="0.1" value={temperature} onChange={event => setTemperature(Number(event.target.value))} className="mt-2 block w-full" /></label></>}</div>
      </>}
      {mode === 'Stem Separator' && <label className="block text-sm">Source track<select className="mt-1 block w-full rounded bg-slate-800 p-2" value={selectedTrack} onChange={event => setSelectedTrack(event.target.value)}><option value="">Select an imported track…</option>{tracks.filter(item => item.path).map(item => <option key={item.url} value={item.url}>{item.name}</option>)}</select></label>}
      {mode === 'Track Library' && <p className="text-sm text-slate-400">Import WAV, MP3, FLAC, OGG or M4A audio (maximum 18 MB per file). Imported and generated audio and stems are listed from persistent local project storage and remain available after reopening Music Studio.</p>}
      {mode === 'AI Lyrics Generator' && <div className="space-y-3">
        <p className="text-sm text-slate-400">Writes original lyrics using the currently configured local Jinky model. Jinky must already be running and Ready; no external API or cloud model is used.</p>
        <label className="block text-sm">Theme / story<input className="mt-1 block w-full rounded border border-slate-700 bg-slate-950 p-2" value={lyricTheme} onChange={event => setLyricTheme(event.target.value)} placeholder="e.g. a lonely astronaut sending a final message home" /></label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">Style / genre<input className="mt-1 block w-full rounded bg-slate-950 p-2" value={style} onChange={event => setStyle(event.target.value)} placeholder="synthwave, rock, folk…" /></label>
          <label className="block text-sm">Mood<input className="mt-1 block w-full rounded bg-slate-950 p-2" value={mood} onChange={event => setMood(event.target.value)} placeholder="hopeful, melancholic…" /></label>
        </div>
        <label className="block text-sm">Language<select className="mt-1 block rounded bg-slate-800 p-2" value={vocalLanguage} onChange={event => setVocalLanguage(event.target.value)}><option value="en">English</option><option value="zh">Chinese</option><option value="ja">Japanese</option><option value="ko">Korean</option><option value="es">Spanish</option><option value="fr">French</option><option value="de">German</option><option value="it">Italian</option><option value="pt">Portuguese</option><option value="ru">Russian</option></select></label>
        <button type="button" onClick={() => void generateLyrics()} disabled={writingLyrics || !lyricTheme.trim()} className="rounded bg-slate-700 px-4 py-2 text-sm font-semibold hover:bg-slate-600 disabled:opacity-50">{writingLyrics ? 'Writing lyrics with Jinky…' : 'Generate Lyrics'}</button>
        {lyrics && <div className="space-y-2"><label className="block text-sm">Generated lyrics (editable)<textarea className="mt-1 block w-full rounded border border-slate-700 bg-slate-950 p-3" rows={12} value={lyrics} onChange={event => setLyrics(event.target.value)} /></label><button type="button" onClick={() => { if (!prompt.trim()) setPrompt(lyricTheme); setMode('Text to Song'); setEngine('Automatic'); pushWorkspaceActivity({ scope: 'musicstudio', title: 'Lyrics sent to Text to Song', source: 'Music Studio' }); }} className="rounded bg-red-700 px-4 py-2 text-sm font-semibold">Use Lyrics in Text to Song</button></div>}
      </div>}
      {(mode === 'Song Cover' || mode === 'Extend' || mode === 'Edit') && <div className="space-y-3 rounded-lg border border-slate-800 bg-slate-950/50 p-3">
        <p className="text-sm text-slate-300">ACE-Step 1.5 source-audio task. Import a track into the Track Library, then select it here. The source file is passed to the local ACE-Step API; no external path or cloud service is used.</p>
        <label className="block text-sm">Source track<select className="mt-1 block w-full rounded bg-slate-800 p-2" value={selectedTrack} onChange={event => setSelectedTrack(event.target.value)}><option value="">Select an imported track…</option>{tracks.filter(item => item.path).map(item => <option key={item.url} value={item.url}>{item.name}</option>)}</select></label>
        {mode === 'Song Cover' && <label className="block text-sm">Cover strength · {coverStrength.toFixed(2)}<input type="range" min="0" max="1" step="0.05" value={coverStrength} onChange={event => setCoverStrength(Number(event.target.value))} className="mt-2 block w-full" /><span className="text-xs text-slate-500">Lower values allow more stylistic freedom; higher values retain more source influence.</span></label>}
        {mode === 'Extend' && <label className="block text-sm">Continuation duration · {duration}s<input type="range" min="10" max="60" step="5" value={duration} onChange={event => setDuration(Number(event.target.value))} className="mt-2 block w-full" /></label>}
        {mode === 'Edit' && <div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm">Replace from (seconds)<input type="number" min="0" step="0.5" value={editStart} onChange={event => setEditStart(Number(event.target.value))} className="mt-1 block w-full rounded bg-slate-950 p-2" /></label><label className="block text-sm">Replace until (seconds)<input type="number" min="0" step="0.5" value={editEnd} onChange={event => setEditEnd(Number(event.target.value))} className="mt-1 block w-full rounded bg-slate-950 p-2" /></label></div>}
        <label className="block text-sm">Musical direction / instruction<textarea className="mt-1 block w-full rounded border border-slate-700 bg-slate-950 p-3" rows={3} value={prompt} onChange={event => setPrompt(event.target.value)} placeholder="Describe the desired style, arrangement or replacement section…" /></label>
        {!status?.connected && <p className="text-xs text-amber-300">ACE-Step API is offline. Start the local API and refresh engines before running this task.</p>}
      </div>}
      {(mode === 'Text to Song' || mode === 'Sound Effects' || mode === 'Stem Separator' || mode === 'Song Cover' || mode === 'Extend' || mode === 'Edit') && (
        <ModelLicenseNotice models={[{
          name: mode === 'Sound Effects'
            ? 'facebook/audiogen-medium'
            : mode === 'Stem Separator'
              ? inventory?.demucs.checkpointPath || 'Demucs checkpoint (exact file not reported)'
              : engine === 'AudioCraft' || (engine === 'Automatic' && instrumental)
                ? model
                : status?.health?.loadedModel || status?.inventory?.defaultModel || 'ACE-Step model (exact checkpoint not reported)',
          role: mode === 'Sound Effects' ? 'AudioGen model' : mode === 'Stem Separator' ? 'Demucs checkpoint' : engine === 'AudioCraft' || (engine === 'Automatic' && instrumental) ? 'MusicGen model' : 'ACE-Step model / weights',
        }]} compact />
      )}
      {notice && <p role="alert" className="rounded border border-amber-800 bg-amber-950/40 p-3 text-sm text-amber-200">{notice}</p>}
      {(mode === 'Text to Song' || mode === 'Sound Effects' || mode === 'Stem Separator' || mode === 'Song Cover' || mode === 'Extend' || mode === 'Edit') && <button type="button" onClick={() => void startGeneration()} disabled={!canRun} className="rounded bg-red-700 px-4 py-2 text-sm font-semibold hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-40">{busy ? 'Processing…' : mode === 'Stem Separator' ? 'Separate Stems' : mode === 'Sound Effects' ? 'Generate Sound Effect' : mode === 'Song Cover' ? 'Create Song Cover' : mode === 'Extend' ? 'Extend Track' : mode === 'Edit' ? 'Regenerate Selected Region' : wantsAceStep ? 'Generate Singing Track' : 'Generate Instrumental'}</button>}
    </div>

    {job && <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-semibold">Current Job</h2><p className="text-xs text-slate-400">{job.id}</p></div><span className="text-sm">{job.state.toUpperCase()}</span></div>
      <p className="text-sm text-slate-300">{job.stage}</p>
      {job.progress !== null && <div className="h-2 overflow-hidden rounded bg-slate-800"><div className="h-full bg-red-600" style={{ width: `${job.progress}%` }} /></div>}
      {job.state === 'running' && job.canCancel !== false && <button type="button" onClick={() => void cancelJob()} className="rounded border border-red-800 px-3 py-1.5 text-sm text-red-300">Cancel job</button>}
      {job.state === 'running' && job.canCancel === false && <p className="text-xs text-amber-300">ACE-Step task cancellation is not exposed by the local API; the task will finish or time out.</p>}
      {job.error && <p className="text-sm text-red-300">{job.error}</p>}
      <div className="max-h-40 overflow-auto rounded bg-black/30 p-2 font-mono text-xs text-slate-400">{job.logs.length ? job.logs.map((line, index) => <p key={index}>{line}</p>) : <p>Waiting for worker output…</p>}</div>
    </div>}

    <div className="rounded-xl border border-slate-700 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2"><h2 className="text-lg font-semibold">Track Library</h2><label className="cursor-pointer rounded bg-slate-800 px-3 py-2 text-sm hover:bg-slate-700">Import audio<input type="file" accept="audio/*,.flac" multiple className="hidden" onChange={event => { void importTracks(event.target.files); event.target.value = ''; }} /></label></div>
      {tracks.length === 0 && <p className="text-sm text-slate-500">No audio imported or generated in the local Music Studio library yet.</p>}
      {tracks.map(track => <div key={track.url} className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-800 p-3"><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{track.name}</p><p className="text-xs text-slate-500">{track.source}</p><audio controls preload="metadata" src={track.url} className="mt-2 w-full" /></div><button type="button" onClick={() => setSelectedTrack(track.url)} className={`rounded px-3 py-1.5 text-xs ${selectedTrack === track.url ? 'bg-red-700' : 'bg-slate-800'}`}>{selectedTrack === track.url ? 'Selected' : 'Select'}</button><a href={track.url} download={track.name} className="text-xs text-sky-300 underline">Save</a></div>)}
    </div>

    <LiveActivityLogPanel scope="musicstudio" />
  </section>;
}

```

## gif-story-maker/frontend/src/components/ComfyModelsModal.tsx

```tsx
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

```

## src/data/featureCatalog.ts

```tsx
export type FeatureCatalogSection =
  | 'Workspaces'
  | 'Widgets & Bezels'
  | 'Sensor Categories'
  | 'Jinky Modes & Roles'
  | 'Slash Commands'
  | 'API Routes'
  | 'Scripts & Tools'
  | 'Troubleshooting';

export interface FeatureCatalogEntry {
  id: string;
  section: FeatureCatalogSection;
  name: string;
  whatItIs: string;
  whatItDoes: string;
  howToUseIt: string;
  example: string;
}

export const FEATURE_CATALOG_SECTIONS: readonly FeatureCatalogSection[] = [
  'Workspaces',
  'Widgets & Bezels',
  'Sensor Categories',
  'Jinky Modes & Roles',
  'Slash Commands',
  'API Routes',
  'Scripts & Tools',
  'Troubleshooting',
];

export const FEATURE_CATALOG_ENTRIES: FeatureCatalogEntry[] = [
  // Workspaces
  {
    id: 'ws-designer',
    section: 'Workspaces',
    name: 'Sensor Panel -> Designer',
    whatItIs: 'Drag-and-drop canvas editor inside the Sensor Panel tab for PC hardware sensor panels with Telemetry Pods & Full Workspace Backup.',
    whatItDoes: 'Lets you compose multi-widget dashboards sized for QHD/FHD monitors or secondary USB/HDMI LCD screens, drop 1-click grouped Telemetry Pods & panel themes, bind live sensors, configure units/thresholds, save templates to IndexedDB, and export/restore .panelforge-workspace.json bundles.',
    howToUseIt: 'Open Sensor Panel -> Designer, pick a template, theme preset, or resolution, drop widgets, Quick Adds, or Telemetry Pods from the left sidebar, and use Backup Workspace / Restore Workspace in Templates.',
    example: 'Pick 1920x480 8.8" Case Bar, drop a CPU Core Pod, and click Backup Workspace to save templates, packs, fonts, bridge mappings & alert rules.',
  },
  {
    id: 'ws-display',
    section: 'Workspaces',
    name: 'Display Window (Multi-Page Auto-Cycle)',
    whatItIs: 'Dedicated borderless popup window synced to Designer templates with hover Page Cycler HUD.',
    whatItDoes: 'Renders the active template independently in a separate window (with its own LHM/RTSS polling loops), pins via Windows SetWindowPos, applies live SensorThresholdRule alert rims, and lets you switch or auto-cycle pages every 10s–60s.',
    howToUseIt: 'Click "Open Display Window" in the top bar, hover the top-left corner for Prev/Next/Cycle/Interval controls (or press Left/Right arrow keys), and toggle Always on Top.',
    example: 'Enable 20s Cycle in Display Window to alternate between CPU/GPU Telemetry and Storage/Network pages on a case LCD.',
  },
  {
    id: 'ws-sensors',
    section: 'Workspaces',
    name: 'Sensor Panel -> Sensors & Live Threshold Alerts',
    whatItIs: 'Live tabular telemetry monitor inside the Sensor Panel tab with Warning/Critical Threshold Alert Rules and CSV exporter.',
    whatItDoes: 'Shows live current, min, max, average, unit, source provenance, and update timestamp for every sensor reported by LHM and RTSS/PresentMon, and highlights breached widgets with crisp alert rims.',
    howToUseIt: 'Open Sensor Panel -> Sensors, filter by category, switch network units (KB/s, Mbps, MB/s), or expand Live Threshold Alert Rules to set Warn Above/Below and Crit Above/Below bounds.',
    example: 'Set cpu.package_temp Warn >= 80°C and Crit >= 90°C so Designer & Display Window widgets flag hot runs automatically.',
  },
  {
    id: 'ws-gauges',
    section: 'Workspaces',
    name: 'Sensor Panel -> Gauge Studio (100-State Maker)',
    whatItIs: '100-state animated gauge pack browser, custom matrix generator, and image-sequence/sprite-sheet slicer inside Sensor Panel.',
    whatItDoes: 'Generates 100 SVG matrix variations (5 geometries x 5 indicators x 2 scales x 2 themes, defaulting to transparent backgrounds) or converts 101 custom PNG frames / sprite sheets into Designer gauges.',
    howToUseIt: 'Open Sensor Panel -> Gauge Studio, select any pack to test states 0–100, customize Matrix geometry/cluster mode/background, or import a PNG sprite sheet and click Use in Designer.',
    example: 'Choose 270° Arc + Gradient + Traffic-Light + Transparent canvas and click Save & Use in Designer.',
  },
  {
    id: 'ws-vector',
    section: 'Workspaces',
    name: 'Sensor Panel -> Vector & Textures + Jinkymark Render Studio',
    whatItIs: 'Three-tab panel asset creation suite inside Sensor Panel: Parametric Vector Bezels, Jinkymark Render Studio (SD WebUI Forge), and Procedural Raster Textures.',
    whatItDoes: 'Exports precision SVG/CSS/React/Vue/Python/DXF bezels, runs local SDXL/SD1.5 generation (txt2img, img2img inpainting, ControlNet image prompts, InsightFace ReActor) via SD WebUI Forge, and extracts transparent PNG decals with Cutout & Add Layer. Check each checkpoint, VAE, LoRA, ControlNet extension and asset licence in MODEL_AND_ENGINE_LICENSES.md before use.',
    howToUseIt: 'Open Sensor Panel -> Vector & Textures to adjust bezel notches/ticks and bake 101-state packs, or open Jinkymark Render Studio after launching Forge with --api and click Cutout & Add Layer (Tol) to place transparent sprites.',
    example: 'Ping http://127.0.0.1:7860 in Render Studio, generate an emblem, and click Cutout & Add Layer to place it cleanly without background box edges.',
  },
  {
    id: 'ws-image-studio',
    section: 'Workspaces',
    name: 'Image Studio (ComfyUI + Local Vision)',
    whatItIs: 'Top-level ComfyUI diffusion studio with 4-Tab Settings, 109 visual styles, Inpainting, 4-Slot References, Describe Image, Flat BG Remover, and VRAM History Graph.',
    whatItDoes: 'Runs SDXL checkpoints, FLUX UNET, and GGUF models tuned for RTX 3070 Ti (8 GB) with Quality/Speed/Extreme Speed/Lightning/Hyper-SD presets, 14 aspect ratios, Multi-LoRA stack, PyraCanny/CPDS/IP-Adapter/FaceSwap references, live WS previews + measured it/s, CUDA OOM guard, and Jinky Vision auto-prompting. The Model tab shows per-file licence status for the selected checkpoint/UNET/GGUF, active LoRAs, CLIP encoders and VAE; unknown files remain Unverified and are not commercially cleared. Check MODEL_AND_ENGINE_LICENSES.md before use.',
    howToUseIt: 'Open Image Studio in the top bar, start ComfyUI, enter a prompt, pick a Checkpoint/UNET/GGUF model, optionally paint an Inpaint mask or stage References, and click Generate Image.',
    example: 'Describe an uploaded photo via Qwen2.5-VL/Qwen3.5/Gemma Vision, apply a Photoreal or Transparent Cutout profile, and run BG Remover to place a cutout layer in Designer.',
  },
  {
    id: 'ws-fonts',
    section: 'Workspaces',
    name: 'Sensor Panel -> Font Studio',
    whatItIs: 'Curated Google Fonts and custom TTF/OTF/WOFF2 font manager inside Sensor Panel.',
    whatItDoes: 'Loads telemetry display and monospace fonts into both the Designer and the popup Display Window.',
    howToUseIt: 'Open Sensor Panel -> Font Studio, toggle fonts Active in Designer, or upload a local .ttf/.otf/.woff2 file stored in IndexedDB.',
    example: 'Activate Orbitron or Chakra Petch and select it in a Designer Sensor Value widget.',
  },
  {
    id: 'ws-bridge',
    section: 'Workspaces',
    name: 'Sensor Panel -> PC Bridge',
    whatItIs: 'Hardware telemetry and frame-rate source configuration screen inside Sensor Panel.',
    whatItDoes: 'Configures LibreHardwareMonitor HTTP relay/WebSocket polling, custom sensor label mappings (including gpu.vram_used & gpu.vram_free), and switches live FPS/frame-time capture between RTSS Shared Memory and PresentMon 2.6.1.',
    howToUseIt: 'Open Sensor Panel -> PC Bridge, ensure LHM Remote Web Server runs on port 8085 and RTSS runs in the tray; inspect mapped sensors or switch to PresentMon + select a process PID.',
    example: 'Keep LHM relay at /api/telemetry/librehardwaremonitor and select RTSS (auto foreground 3D app).',
  },
  {
    id: 'ws-jinky',
    section: 'Workspaces',
    name: 'Jinky Local AI Workspace',
    whatItIs: 'Local llama.cpp (GGUF) coding, Q&A, web research, and slash-scraper workspace running strictly on your PC.',
    whatItDoes: 'Manages llama-server.exe lifecycle with per-launch n_ctx/GPU layers/threads/--flash-attn/--mmproj vision projector selection, switches local GGUFs, tracks /slots context occupancy, runs unified diff previews/applies with SHA-256 verification, and executes Tavily/slash probes. Check the exact GGUF model card and licence in MODEL_AND_ENGINE_LICENSES.md.',
    howToUseIt: 'Expand Launch Profile & Vision (--mmproj), select a GGUF model, click Start Jinky, choose Intent & Role, optionally attach workspace files or enable Web Search, and review diffs before Apply.',
    example: 'Select 8192 context + Flash Attention, start Jinky, attach src/App.tsx, run a Plan then Prepare patch.',
  },
  {
    id: 'ws-gifstory',
    section: 'Workspaces',
    name: 'GIF Story Maker (ComfyUI + FFmpeg)',
    whatItIs: 'AI storyboard, keyframe, Wan 2.1 I2V animation, RIFE interpolation, and FFmpeg GIF/MP4/APNG export studio.',
    whatItDoes: 'Generates keyframe stills, animates shots via ComfyUI Wan 2.1 I2V with measured it/s + ETA tracking, runs optional RIFE 2x/4x optical flow smoothing, splits scene cuts, and renders timeline panels to GIF/MP4/APNG with live Action Feed logs. The ComfyUI model settings modal displays licence status for selected still/video checkpoints, UNETs, LoRAs, CLIP encoders and VAEs; unknown files remain Unverified. Check every model, adapter, font and soundtrack licence in MODEL_AND_ENGINE_LICENSES.md and OUTPUT_AND_CONTENT_RIGHTS.md.',
    howToUseIt: 'Open GIF Story in the top navigation bar, start ComfyUI, enter prompts or script beats, track measured it/s in Monitor & Live Action Feed, and click Queue Render to export.',
    example: 'Generate a Final Frame I2V storyboard beat, inspect live it/s + ETA during Wan I2V sampling, and export a target-MB GIF or muxed MP4.',
  },
  {
    id: 'ws-debug-log',
    section: 'Workspaces',
    name: 'Unified Debug Log Bar',
    whatItIs: 'Bottom-docked diagnostics console pinned across all Jinkymark Studio views.',
    whatItDoes: 'Streams redacted backend ring-buffer events (500 entries + logs/panelforge-debug.log) and browser errors for LHM, RTSS/PresentMon FPS, SD WebUI Forge, Jinky, GIF Story / ComfyUI, FFmpeg Export, Slash Scraper, and Workspace Patch.',
    howToUseIt: 'Click Expand to filter by subsystem/severity or search text; click Copy Errors Only for fast bug reports or Export Support Bundle for full redacted diagnostics.',
    example: 'Filter by Warn/Error or GIF Story / ComfyUI after a render issue, then click Copy Errors Only.',
  },

  {
    id: 'ws-music-studio',
    section: 'Workspaces',
    name: 'Music Studio (ACE-Step + AudioCraft + Demucs)',
    whatItIs: 'Local-first music creation workspace with ACE-Step singing and source-audio tasks, AudioCraft instrumentals, AudioGen sound effects (CPU-routed on the 8 GB profile), Demucs stem separation, persistent track library, and guided musical presets.',
    whatItDoes: 'Reads ACE-Step 1.5 health/model inventory without starting it and submits singing, cover, continuation and region-repaint tasks through its local release_task/query_result API; uses imported source audio for cover/complete/repaint, with cover strength and repaint time-range controls; discovers cached MusicGen/AudioGen weights; runs one AudioCraft or Demucs worker at a time; imports audio into project storage; reloads imported tracks, generated WAVs and stems from persistent local storage after reopening; makes stored outputs reusable as source audio; streams real worker logs and exposes generated WAV/stem outputs. Text to Song includes Basic and Expert workspaces, 24 genre, 16 mood, 12 vocal-style and 8 tempo presets plus an Instrumental-only route to MusicGen. Basic keeps the common prompt and duration controls compact; Expert exposes engine/model selection, vocal detail, negative style, guidance and temperature. Missing packages or weights never trigger downloads. The workspace shows licence status for the active ACE-Step, MusicGen or AudioGen model; exact artefacts not yet audited remain Unverified. Check ACE-Step, MusicGen/AudioGen and Demucs model/weight licences in MODEL_AND_ENGINE_LICENSES.md and source-audio rights in OUTPUT_AND_CONTENT_RIGHTS.md.',
    howToUseIt: 'Open Music Studio and refresh engine inventory. In Text to Song, choose a genre, mood, vocal style and tempo preset, or enable Instrumental only to bypass vocals and use MusicGen. Use Sound Effects or Stem Separator as appropriate. For Song Cover, Extend or Edit, import a source track in Track Library, select it in the chosen mode, set the cover strength or edit time range, enter a musical direction and start the ACE-Step task. AI Lyrics Generator uses the configured local Jinky model. Monitor the current job and Live Action Feed. ACE-Step must already be running; no models are started or downloaded automatically.',
    example: 'Import a WAV, select it in Song Cover and create a new arrangement with ACE-Step; or choose Edit and replace only the 30–45 second region. MusicGen Small instrumentals and cached Demucs stem separation remain available.'
  },
  // Widgets & Bezels
  {
    id: 'wg-gauges',
    section: 'Widgets & Bezels',
    name: 'Gauges (100-State, Radial, Multi-Ring HUD)',
    whatItIs: 'Circular and linear sensor dials bound to live hardware metrics.',
    whatItDoes: 'Maps min/max/warning/critical ranges to 101 discrete image states (custom_gauge), dynamic SVG sweeps (radial_gauge), or 3 nested concentric rings (multi_ring).',
    howToUseIt: 'Bind primary (and secondary/tertiary for Multi-Ring) sensors in the Inspector and choose transparent or colored backgrounds.',
    example: 'Multi-Ring HUD tracking GPU Load (outer), VRAM % (middle), and GPU Core Temp (inner).',
  },
  {
    id: 'wg-readouts',
    section: 'Widgets & Bezels',
    name: 'Readouts, Bars & Time (Sensor Value, Progress Bar, Date & Time, Drive SMART)',
    whatItIs: 'Numeric, bar, clock, and drive-health telemetry blocks.',
    whatItDoes: 'Displays live values with per-widget precision, unit conversions (°C/°F, MHz/GHz, KB/s/Mbps/MB/s, GB/MB), threshold warning tints, or local Windows date/time.',
    howToUseIt: 'Add from Add Widgets or Named Sensor Quick Adds and adjust decimals, unit conversion, and label overrides.',
    example: 'Use Named Quick Add "GPU VRAM Used" with GB/MB switcher.',
  },
  {
    id: 'wg-charts',
    section: 'Widgets & Bezels',
    name: 'History Graph & Bar Histogram',
    whatItIs: 'Time-series line/area/bar charts and column histograms.',
    whatItDoes: 'Plots timestamped history over selectable windows (15s–300s) in horizontal or vertical orientation with optional smoothing, grid ticks, warning/critical bands, and up to 2 comparison sensors.',
    howToUseIt: 'Place a History Graph, choose style (Line/Area/Bar), duration, and optional Compare Sensor #2/#3.',
    example: 'Plot GPU FPS over 60s with a comparison trace for GPU Package Power.',
  },
  {
    id: 'wg-frames',
    section: 'Widgets & Bezels',
    name: 'Structural Bezels, Frames & Trim (panel_box, label_plate, hardware_icon, image)',
    whatItIs: 'Procedural chassis plates, chamfered borders, neon rails, dial bezels, corner brackets, hex frames, riveted plates, angled header bars, and custom decals.',
    whatItDoes: 'Frames widget clusters with crisp metallic/carbon/LED accents and lets you replace preset images without losing coordinates or layering.',
    howToUseIt: 'Open Bezels, Frames & Trim in Add Widgets, place frames at low z-index behind gauges, and customize chamfer, fasteners, and rim thickness.',
    example: 'Place a Double-Rim LED Frame around CPU gauges with Transparent Center enabled.',
  },

  // Sensor Categories
  {
    id: 'sc-all',
    section: 'Sensor Categories',
    name: 'CPU, GPU, Memory, Cooling, Power, Storage & Network Categories',
    whatItIs: 'Ten structured telemetry groups normalizing LHM and frame-capture metrics.',
    whatItDoes: 'Separates built-in canonical IDs (e.g. cpu.package_temp, gpu.vram_used, gpu.fps, net.down_mbps) from dynamically discovered hardware-specific lhm.* IDs while hiding missing sensors as Unavailable.',
    howToUseIt: 'Browse in the Sensors page or Designer sensor dropdown; LHM must have Remote Web Server enabled on port 8085.',
    example: 'gpu.vram_used and gpu.vram_free map to LHM GPU Memory Used / Free (MB->GB conversion automatic).',
  },

  // Jinky Modes & Roles
  {
    id: 'jk-intents',
    section: 'Jinky Modes & Roles',
    name: 'Task Intents (Question · Explanation · Research · Plan · Build)',
    whatItIs: 'Deterministic prompt-routing modes governing system rules, search tools, and diff behavior.',
    whatItDoes: 'Keeps simple Q&A fast and lightweight, attaches live Tavily search results in Research mode, enforces plan-only output in Plan mode, and gates unified diff patching in Build mode.',
    howToUseIt: 'Pick the Intent matching your goal; Jinky remembers recent prompts and auto-adjusts token overhead.',
    example: 'Use Build + Plan first on attached files, then click Prepare patch to request a git unified diff.',
  },
  {
    id: 'jk-roles',
    section: 'Jinky Modes & Roles',
    name: 'Specialist Role Profiles (Analyst · Planner · Explorer · Frontend · Backend · Implementer · Verifier/Reviewer)',
    whatItIs: 'Focused system perspectives for a single loaded GGUF model.',
    whatItDoes: 'Shapes Jinky’s focus—from Verifier/Reviewer (strict execution trace + PF-007 symmetric bug verdict) to Implementer (clean unified diff generation).',
    howToUseIt: 'Leave on Analyst for general help, switch to Verifier/Reviewer to audit snippets without hallucinated bugs, or Implementer when preparing a patch.',
    example: 'Attach server.ts lines 1–120 with Verifier/Reviewer to trace edge cases.',
  },

  // Slash Commands
  {
    id: 'sl-deals',
    section: 'Slash Commands',
    name: '/deals · /sold · /compare (eBay UK & Shopping Comparison)',
    whatItIs: 'Isolated headless Edge/Chrome Playwright slash commands in scraper.ts.',
    whatItDoes: '/deals finds eBay UK ending-soonest landed GBP listings; /sold computes average/median/min/max GBP sold prices; /compare tabulates 2–3 product URLs via JSON-LD.',
    howToUseIt: 'Type / in Jinky prompt to open autocomplete and append search keywords or URLs.',
    example: '/deals rtx 3070 ti --max 350 --auction',
  },
  {
    id: 'sl-extract',
    section: 'Slash Commands',
    name: '/scrape · /table · /docs · /releases · /lhm · /fps · /forge · /help-scrape (/?)',
    whatItIs: 'SSRF-guarded page extraction, GitHub Releases Atom fetcher, and 0-token local telemetry/Forge slash probes.',
    whatItDoes: 'Extracts clean schema.org/body text (/scrape), Markdown tables (/table), technical docs (/docs), GitHub Atom releases (/releases), or directly queries live LHM (:8085), RTSS/PresentMon FPS, SD WebUI Forge (:7860), and the cheat sheet (/?) using 0 LLM tokens unless --ask is supplied.',
    howToUseIt: 'Type /lhm [filter], /fps, or /forge even while Jinky is stopped, or append --ask <question> for Jinky to analyze live telemetry.',
    example: '/lhm gpu --ask why are GPU clocks lower than usual?',
  },

  // API Routes
  {
    id: 'api-telemetry',
    section: 'API Routes',
    name: 'Telemetry & Display Routes (/api/health, /api/telemetry/*, /api/display/topmost)',
    whatItIs: 'Local Express endpoints feeding live hardware sensors and window pinning.',
    whatItDoes: 'Relays LHM port 8085 JSON with real OS CPU deltas, queries RTSSSharedMemoryV2, controls PresentMon processes, and pins Jinkymark Studio Display windows.',
    howToUseIt: 'Polled automatically by App.tsx and FullscreenDisplay.tsx (localhost-restricted for hardware/process actions).',
    example: 'GET http://127.0.0.1:3000/api/telemetry/fps/status',
  },
  {
    id: 'api-ai-debug',
    section: 'API Routes',
    name: 'Jinky, Image Studio, GIF Story, Forge & Debug Routes (/api/jinky/*, /api/image-studio/*, /api/gif-story/*, /api/local-sd/*, /api/debug/*)',
    whatItIs: 'Local backend endpoints for llama-server management, ComfyUI Image Studio workflows/VRAM/Vision describe, GIF Story orchestration, workspace patching, Forge txt2img/progress proxy, and redacted debug logs.',
    whatItDoes: 'Spawns/monitors llama-server.exe, runs ComfyUI Image Studio & GIF Story + FFmpeg renders with live SSE state & measured it/s, validates git patches with SHA-256 locks, proxies SD WebUI Forge generation/progress, and exports redacted support bundles.',
    howToUseIt: 'All Jinky, Image Studio, Workspace Patch, GIF Story local control, and Debug routes operate locally and never expose .env keys to the browser.',
    example: 'GET http://127.0.0.1:3000/api/debug/support-bundle?download=1',
  },

  // Scripts & Tools
  {
    id: 'sc-launchers',
    section: 'Scripts & Tools',
    name: 'Install-PanelForge.bat & Start-PanelForge.bat',
    whatItIs: 'Windows setup and startup launchers for Jinkymark Studio + SD WebUI Forge.',
    whatItDoes: 'Verifies Node/Git/Python, installs npm dependencies (checking every package.json entry), repairs Forge Python venv constraints (numpy==1.26.4, protobuf==4.25.3, scikit-image==0.22.0), launches Forge + Jinkymark Studio, and opens the browser once HTTP 200 is ready.',
    howToUseIt: 'Run Install-PanelForge.bat once on a new PC, then double-click Start-PanelForge.bat for daily launches.',
    example: 'Double-click C:\\PanelForge\\Start-PanelForge.bat.',
  },
  {
    id: 'sc-voice',
    section: 'Scripts & Tools',
    name: 'tools/jinky_voice_chat.py & tools/PresentMon/PresentMon-2.6.1-x64.exe',
    whatItIs: 'Optional offline CPU voice chat script for Jinky and portable PresentMon fallback binary.',
    whatItDoes: 'jinky_voice_chat.py connects faster-whisper (CPU int8) + kokoro-onnx (CPU) to llama-server.exe with USE_MIC toggle while reserving 100% VRAM for the GGUF; PresentMon acts as ETW FPS fallback. Verify the exact Kokoro voice assets and Faster-Whisper model terms in MODEL_AND_ENGINE_LICENSES.md before redistribution or commercial use.',
    howToUseIt: 'Follow pip setup instructions in tools/jinky_voice_chat.py header or DEPENDENCIES_AND_DOWNLOADS.md.',
    example: 'python tools\\jinky_voice_chat.py',
  },

  // Troubleshooting
  {
    id: 'licensing-rights',
    section: 'Troubleshooting',
    name: 'Licensing, Commercial-Use Warnings & Output Rights',
    whatItIs: 'Project-wide reference for PanelForge source/documentation licences and all third-party model, engine, font, binary and asset terms.',
    whatItDoes: 'PanelForge source code is MIT and original documentation is CC BY 4.0. Third-party models and assets keep separate licences. Non-commercial-only and unverified models must be clearly identified before download or activation. Generated outputs can have independent restrictions.',
    howToUseIt: 'Read LICENSE, LICENSES/DOCUMENTATION-LICENSE.md, MODEL_AND_ENGINE_LICENSES.md, THIRD_PARTY_NOTICES.md and OUTPUT_AND_CONTENT_RIGHTS.md before redistributing PanelForge, downloading a model or using generated media commercially. Unverified means commercial permission has not been established.',
    example: 'XTTS v2 is marked Non-commercial only under CPML; Bark is recorded as MIT-licensed. Always check the exact model revision and linked terms.'
  },
  {
    id: 'tr-lhm-rtss',
    section: 'Troubleshooting',
    name: 'LHM Unavailable / RTSS Shared Memory Inactive (0x0000DEAD)',
    whatItIs: 'Most common telemetry setup states on Windows.',
    whatItDoes: 'Explains why sensors show Unavailable when LHM HTTP server is stopped or why RTSS signature 0x0000DEAD occurs when another tool locks shared memory while RTSS is closed.',
    howToUseIt: 'In LHM: Options -> Remote Web Server -> Run (port 8085). For FPS: launch RivaTuner Statistics Server or MSI Afterburner and ensure Application detection level is Low/Medium.',
    example: 'Check Debug Log bar -> filter subsystem "LHM" or "RTSS/PresentMon FPS".',
  },
  {
    id: 'tr-jinky-search',
    section: 'Troubleshooting',
    name: 'Jinky Offline / Tavily HTTP 401 / Context Pressure Warnings',
    whatItIs: 'Common local LLM and web-search diagnostics.',
    whatItDoes: 'Guides fixing missing llama-server.exe paths, unquoted tvly-... keys in .env, Qwen3/Gemma 4 context fills on 4096-token slots, and git apply --check diff retries.',
    howToUseIt: 'Save .env (not .env.example) with TAVILY_API_KEY=tvly-..., use Last 6 chat history + line-range slices for long files, and click "Ask Jinky to fix diff formatting" on hunk mismatches.',
    example: 'Attach only lines 200–350 instead of a whole 2,800-line file when asking focused questions.',
  },
];

```

## MODEL_AND_ENGINE_LICENSES.md

```text
# Model and engine licence register

Updated: 2026-12-17 (v1.6.116 runtime warning implementation). This is a practical compliance register, not legal advice. A model's code package, model weights, tokenizer, VAE, LoRA, voice pack, dataset and generated output can have different terms. Assess the exact artefact and version actually downloaded or used.

## Status meanings

- **Commercial permitted** — the identified licence permits commercial use, subject to its conditions. This is not a blanket endorsement or a guarantee about output rights.
- **Non-commercial only** — the identified licence expressly limits use to non-commercial purposes. Do not use it for commercial work unless you obtain separate written permission or a different licence.
- **Restrictions apply** — additional obligations or limitations apply; read the linked terms before use.
- **Unverified — do not assume permission** — exact artefact/version or licence has not been verified. Do not redistribute it or rely on commercial permission until verified.

## Reviewed candidates and current integrations

| Feature / component | Code / model / artefact | Current status | Commercial-use assessment | Authoritative source / action |
|---|---|---|---|---|
| UnifiedAudioDeck candidate | Suno Bark software and model | Reviewed candidate; not integrated | **Commercial permitted under MIT**, subject to MIT notice and any separate terms for associated assets. Bark's practical generation and VRAM limits are documented in the roadmap. | [Official Bark repository](https://github.com/suno-ai/bark). Recheck the exact model release before acquisition. |
| UnifiedAudioDeck candidate | Coqui XTTS v2 model weights | Not integrated | **Non-commercial only under CPML**. The model licence restricts commercial use, including generated outputs as stated in the terms. Commercial use requires separate permission. | [XTTS v2 model licence](https://huggingface.co/coqui/XTTS-v2/blob/main/LICENSE.txt) · [CPML terms](https://coqui.ai/cpml.txt). |
| Jinky voice | Kokoro ONNX runtime, Kokoro model and voice pack | Existing local feature; exact artifact/licence/version audit pending | **Unverified** for the exact files currently configured. Do not infer the runtime package licence covers model weights or voice assets. | Verify the exact upstream repository, release, file hashes and notices before redistribution or commercial-use claims. |
| Jinky voice | Faster-Whisper package and Whisper model files | Existing local feature; exact artifact audit pending | **Unverified as a combined stack**. Package, CTranslate2 conversion and model artefacts must be assessed separately. | Verify exact package versions, model source and licence notices. |
| Music Studio | ACE-Step code, checkpoints and associated assets | Existing integration; exact release audit pending | **Unverified** until code, weights, vocoder and other downloaded assets are mapped to their own terms. | Record exact upstream URLs, revision IDs, hashes and licence files. |
| Music Studio | AudioCraft / MusicGen / AudioGen weights | Existing integration; exact checkpoint audit pending | **Unverified**. Do not assume the code licence grants commercial use of model weights or outputs. | Check the exact Meta model card and model-specific licence for each checkpoint. |
| Music Studio | Demucs package and pretrained separation weights | Existing integration; exact checkpoint audit pending | **Unverified** for the exact package and weights in use. | Check package licence and the selected pretrained model's terms separately. |
| Image Studio / GIF Story / Render Studio | ComfyUI, SD WebUI Forge, SD/SDXL/FLUX/Wan/LTX checkpoints, VAEs, LoRAs, ControlNet and extensions | Existing integrations; per-component audit pending | **Unverified per artefact**. Each checkpoint, adapter, extension and model family can have distinct restrictions. | Maintain a per-file model inventory with exact source, revision, hash and licence. Never infer from the UI or engine licence. |
| Jinky local LLM | Qwen/GGUF models and llama.cpp runtime | Existing integrations; exact model revision audit pending | **Unverified per model and quantisation source** until each model card and redistribution terms are checked. | Record upstream model card, revision, quantizer/source and licence. |
| Hardware telemetry | LibreHardwareMonitor, PresentMon, RTSS integrations | Existing integrations; component-level audit pending | **Unverified in this register**. This does not mean the projects are non-commercial; their exact versions and notices still need recording. | Add upstream repository, version, licence and attribution in the third-party audit. |

## Mandatory rules

1. Before offering a model for download, import, activation or generation, identify the exact model artefact and display its licence status.
2. A **Non-commercial only** model must show a persistent warning before activation and before any commercial-use workflow. Do not silently fall back to it.
3. An **Unverified** artefact must be labelled clearly and must not be presented as commercially cleared. Block automatic downloads/activation until the exact licence is verified or the user explicitly proceeds only where lawful and permitted; user acknowledgement cannot override a licence.
4. Separate software licence, weights licence, dataset/voice asset licence, output terms and redistribution rights.
5. Preserve attribution, notices, source links, version/revision, retrieval date and SHA-256 where available.
6. Re-check terms when the model revision, provider, download source or licence changes. Record the date checked.
7. Never promise that generated content is copyright-free, unique, cleared for a particular use, or safe from third-party claims.
8. Do not bundle or redistribute third-party model weights, voice packs, fonts, checkpoints or binaries unless their terms explicitly permit it.
9. A licence warning is informational; it does not grant permission or replace the original licence.
10. The project must keep local-first processing and explicit user control over voice samples and imported media.

## In-app warning requirements

The model picker, download/install flow, feature Help panel and generation confirmation must expose:
- licence name and SPDX identifier where one exists;
- status badge and plain-language commercial-use explanation;
- direct link to the authoritative licence and model card;
- exact model/version/revision being assessed;
- separate notes for model weights, code, assets and output terms;
- date last checked and a clear unverified warning.

The warning must be visible before download/activation, not only after generation. Keep the register and in-app metadata synchronised.


## Runtime status implementation — v1.6.116

PanelForge now has a conservative shared runtime lookup in `src/utils/modelLicensing.ts` and a reusable warning panel in `src/components/common/ModelLicenseNotice.tsx`.

- Image Studio's Model tab displays the selected checkpoint/UNET/GGUF, active LoRAs, CLIP encoders and VAE.
- GIF Story's ComfyUI model settings modal displays the selected still/video checkpoints or UNETs, LoRAs, CLIP encoders and VAEs.
- Music Studio displays the active AudioCraft MusicGen/AudioGen model or the ACE-Step model reported by its local inventory.
- The lookup recognises only the explicit Bark and XTTS v2 identifiers documented in the registry. Unknown filenames and variants default to **Unverified — do not assume permission**. A family name, filename fragment or engine name never establishes commercial permission.
- The current existing model files in these three workspaces remain Unverified because their exact revisions and hashes have not been audited. This UI is an early warning surface, not a completed per-file legal audit.

**Scope limitation:** v1.6.116 adds selection-time status display. It does not yet provide an exact local file-hash/revision resolver, download/import interception, a global commercial-use mode, or a mandatory generation acknowledgement gate. It does not claim that an unverified model is commercially permitted. These remain compliance follow-up work.
```

## BUILD_ROADMAP.md

```text
# Jinkymark Studio Build Roadmap

Updated: 2026-12-17 03:50 UTC

## How decisions work

Each work item has three choices: `[x] Yes` / `[ ] No` / `[ ] Maybe later`.

- No choice selected means **Undecided**. It authorizes no implementation, transfer, download, dependency install, or setting change.
- **Yes** means the item is approved for implementation in sequence. Normally each phase must be completed and verified before the next starts. For this build, the user explicitly asked to defer the full test pass until implementation is finished, so continue approved implementation work while leaving phases In Progress until final validation; record exact transfers/dependencies before any move or install.
- **No** excludes the item from the build.
- **Maybe later** records it as deferred.
- Items can be edited here. Keep the three choice boxes mutually exclusive.

You approved all seven planned phases on 2026-12-13. Phases 0–3 (including **Phase 2 — RTSS Shared Memory FPS/frame-time telemetry**, confirmed working by the user on 2026-12-14 in `v1.6.69`) are complete. Phase 4–6 implementation is complete and compiled; Phases 4–6 remain In Progress awaiting the user's final runtime test pass. Active maintenance continues under **Phase 7 — Project decision and transfer workflow** (`v1.6.70`–`v1.6.74` multi-GGUF support, Qwen3/Gemma4 thought parsing, isolated slash-command scraper, and launcher dependency hardening). On 2026-12-14, the user deferred **Phase 8** (`Maybe later`) and approved **Phases 9–15** plus **Suggestions S1–S6 (Phase 16)** after reviewing each item, with **Phase 9** starting implementation first. On 2026-12-16 (`v1.6.102`), the application branding became **Jinkymark Studio**, and in `v1.6.104` the render studio was renamed **Jinkymark Render Studio** alongside RTX 3070 Ti optimal support for all 8 installed local GGUFs. On 2026-12-16 (`v1.6.105`), the user approved **Phase 18 (Image Studio)** as a standalone top-level tab (implementation complete; Windows ComfyUI/llama.cpp runtime test pending), while **Phases 19–24** adapted from Gina_AI remain staged for 1-by-1 user exploration. `C:\Gina_AI` files remain untouched in place and are referenced read-only until explicit transfer approval is recorded.

## Goals and fixed requirements

- Use LibreHardwareMonitor (LHM) as the primary hardware sensor source; **Jinkymark Studio permanently excludes all AIDA64 ports, bridges, and features** because its native Sensor Panel app already serves that role.
- Do not fabricate sensor readings. Missing, unsupported, stale, or disconnected readings must be shown as unavailable/offline. No simulator fallback in the live display or sensor list.
- Do not simulate or present placeholder values as real anywhere in the sensor panel or future Jinky activity and metrics. Display unavailable until a real source reports the value/event.
- FPS and frame time must come from a real frame capture source, separate from LHM if needed.
- Keep the current designer and expand its chart, gauge, dial, and display options.
- Build a local coding assistant around the existing Qwen2.5-Coder model, able to inspect and edit files, and distinguish questions from requests to build.
- Show observable AI activity and truthful model/resource/token information. Never label an estimate as a measured value or imply that private model reasoning is visible when it is not.
- **Hardware-First Optimal Default Profiles (`v1.6.103`):** Every current and future model suite (including Phases 18–24) must ship out-of-the-box defaults tuned specifically for this PC (**RTX 3070 Ti 8 GB VRAM + Ryzen 5 5600X + 32 GB RAM**) prioritizing **prompt recognition/accuracy**, **output quality**, and **sampling speed** (e.g., verbatim prompts with no hidden style suffixes unless chosen, model-aware sampler/scheduler/CFG/step auto-tuning across SDXL, Lightning, FLUX Q4/FP8, LTX-Video, and Wan 2.1/2.2, plus Flash Attention + model-aware GPU offload & sampling for Qwen2.5-Coder, Qwen3, and Gemma 4).
- Deliver the work in small phases. Track decisions, changes, dependencies, transfers, and validation in project records.

## Hardware and local AI baseline found

- Project notes identify the PC as Ryzen 5 5600X and GeForce RTX 3070 Ti with 8 GB VRAM.
- Gina_AI has the requested `C:\Gina_AI\models\llm\qwen2.5-coder-7b-instruct-q5_k_m.gguf` model (5,444,831,232 bytes, present locally) and `C:\Gina_AI\tools\llama.cpp\llama-server.exe`.
- `C:\Gina_AI\docs\setup\LOCAL_LLM_SETUP.md` records 28 GPU layers, a 4096-token context, six CPU threads, and 9.2–10.7 tokens/second on the RTX 3070 Ti. Treat that as a Gina-reported result, not a benchmark I reproduced in PanelForge.
- Although Qwen2.5-Coder advertises up to 128K context, PanelForge should start with a modest configurable context (initial test target 4096) because model weights, KV cache, Windows graphics use, and other GPU workloads share the 8 GB VRAM. Measure before raising context or GPU layers. Leave VRAM headroom for the desktop and Jinkymark Render Studio.
- The GGUF and llama.cpp runtime are in Gina_AI already. Because disk space is limited, the first design should reference the existing model/runtime paths without duplicating them. Any future move or copy remains undecided and must be logged in `CROSS_PROJECT_TRANSFER_LEDGER.md`.

## Proposed phases

### Phase 0 — Real-data foundation

**Decision: Yes · Status: Complete (2026-12-13)**

**What:** Implemented a real-data-only mode. Live sensors, widgets, and the display accept only finite values from an active bridge. Startup, missing mappings, stale feeds, and disconnected sources show unavailable/offline states. Manual value injection and workload simulation controls were removed.

**Why:** The old telemetry engine generated workload values (including FPS), and both app and display used those values when bridge data was missing.

**Completion evidence:** `npm run lint` and `npm run build` pass. Code inspection confirms no simulator/manual feed remains in the live sensor path. A focused runtime smoke attempt was blocked before loading project code because Node failed `uv_os_get_passwd` with ENOMEM in this environment; real-hardware bridge validation is included in Phase 1.

### Phase 1 — LibreHardwareMonitor bridge and sensor catalog

**Decision: Yes · Status: Complete (2026-12-13)**

**What:** Make LHM the default bridge and discover sensors dynamically from the local LHM feed. Add stable PanelForge bindings, readable names, hardware grouping, filtering, unit selection/conversion, per-source timestamps, and per-sensor missing/stale states. Keep manual overrides out of the real live display.

**Why:** PanelForge already contains a `LibreHardwareMonitor` folder and describes LHM HTTP/JSON and WebSocket feeds, but its fixed sensor definitions and mapping do not cover all values cleanly. Dynamic discovery should surface whatever the installed LHM build and hardware actually report rather than promise every theoretical sensor exists on this PC.

**Files to move from Gina_AI:** None. PanelForge already has its own `LibreHardwareMonitor` runtime folder. Phase 1 will use that existing installation and PanelForge source files only. No dependency install is currently planned. If this changes, the exact source/destination paths and package will be recorded before transfer/install.

**Completion evidence:** The local relay returned HTTP 200 with a live LHM JSON payload. Live-payload validation confirmed CPU SVI2 voltage, GPU core voltage, GPU package power, GPU memory-junction temperature, motherboard fan tachometers, Ethernet 2 upload/download speeds and cumulative totals, and the +3.3 V rail map to real readings. Network values use the stable raw B/s field and convert to Mbps. The separate display visibly updates the pump and radiator widgets from real fan tachometer readings. The live feed does not expose coolant temperature, +12 V, +5 V, or FPS; numbered fan inputs have no semantic names in this motherboard feed. `npm run lint` and `npm run build` pass. FPS is handled in Phase 2.

**Source preference:** Use the existing local LHM copy and its local HTTP/JSON endpoint through PanelForge's same-PC server relay. If a stable, maintainable feed cannot be used, assess a small dedicated Windows bridge against the installed `LibreHardwareMonitorLib` before deciding to add or download anything. Do not copy Gina's AIDA64 telemetry bridge as the sensor source. No files were moved from Gina_AI; no dependencies were installed or downloaded.

### Phase 2 — Real FPS and frame-time provider

**Decision: Yes · Status: Complete (2026-12-14, `v1.6.69` — RTSS verified by user)**

**What:** Provide real application FPS (`gpu.fps`) and frame-time (`gpu.frametime`) metrics using **RivaTuner Statistics Server (`RTSSSharedMemoryV2`)** as the default live source on Windows (auto-following active hooked 3D processes or a selected hooked PID without ETW permissions, with a 3.5-second freshness check so paused/stopped apps stay `Unavailable`), while retaining the official **PresentMon 2.6.1 x64** portable console (with v2 `FrameTime` CSV support restored) as a selectable fallback source.

**Why:** LHM does not supply a game's real FPS. PresentMon 2.6.1 captures in `v1.6.25`–`v1.6.32` previously produced zero frame samples because `server.ts` looked only for PresentMon v1 column names (`MsBetweenDisplayChange`/`MsBetweenPresents`) instead of PresentMon 2.6.1's `FrameTime` column. Per user request on 2026-12-13 to resume Phase 2 and switch to RTSS, PanelForge now reads RTSS shared memory by default and also fixes PresentMon 2.6.1 `FrameTime` parsing.

**Completion evidence:** User verified `v1.6.69` locally on Windows (`C:\PanelForge`) and confirmed `"ok rtss is working."` on 2026-12-14. A real 3D game running alongside RTSS yields non-simulated FPS and frame-time values in PC Bridge, Sensors, Designer, and Display Window; when RTSS is closed or no 3D app is submitting fresh frames, PanelForge shows `Unavailable`.

**Dependency decision:** Zero new npm packages or bundled binaries added for RTSS support (reads user-installed Windows `RTSSSharedMemoryV2` via built-in Windows `.NET` `MemoryMappedFile`). Existing approved PresentMon 2.6.1 x64 binary remains at `tools/PresentMon/PresentMon-2.6.1-x64.exe` for fallback mode.

### Phase 8 — Dedicated provider for sensors absent from LHM

**Decision: Maybe later (`[ ] Yes` / `[ ] No` / `[x] Maybe later`) · Status: Deferred (2026-12-14)**

**What:** Research whether the user should build a separate, small local sensor provider/adapter for readings the installed LHM source does not report (currently coolant temperature, PSU +12 V/+5 V rails, and any other explicitly requested missing hardware readings). Compare project size and difficulty, confirm all required tools/dependencies are free, and provide step-by-step build instructions if the user chooses to proceed. First identify exact device/firmware interfaces and access constraints; use only readings actually exposed by hardware or its supported software API.

**Why:** The existing LHM feed does not expose every requested item on this PC. A separate provider may access a supported AIO or PSU interface, but it cannot create a physical sensor where none exists.

**Decision options:** `[ ] Yes` / `[ ] No` / `[x] Maybe later`. Deferred on 2026-12-14 by user request (`"phase 8 will be another date"`).

**Files/dependencies/transfers:** None selected. Keep current sensor integrations modular so a future provider can supplement or replace LHM without breaking widget bindings. Prefer linking to installed supported software; only add a local helper or dependency after confirming the free toolchain and exact device API, source, destination, and requirements, then getting phase approval. If the user builds an app, provide step-by-step instructions and help with all coding elements.

### Phase 3 — Designer and visualisation expansion

**Decision: Yes · Status: Complete (2026-12-13)**

**What:** Retain the existing template/widget designer and add more configurable visual options: vertical/horizontal graphs, line/area/bar history, orientation, range, duration, smoothing, labels, grid/ticks, warning bands, unit formatting, transparent surfaces, and multi-sensor comparisons where meaningful. Give the 100-state gauge factory a broad, categorized style catalog and an explicit transparent/opaque background choice that preserves alpha through preview and export. Use the inspected Gina_AI gauge work as a design reference only; implement native PanelForge styles and keep those source files unchanged. Ensure every displayed metric selects a real sensor binding and supports its relevant options.

**Why:** The current designer supports useful widget types, templates, and customization but needs more ways to view a dense set of live readings. Gina_AI's AIDA64 suite suggests feature areas (live bindings, gauge factory, 100-state export, telemetry pods, and canvas assembly) to evaluate; use those as inspiration and design a native PanelForge implementation rather than transplanting its AIDA64-specific UI.

**Completion evidence:** Graphs support horizontal and vertical layouts, line/area/bar styles, timestamp-based selectable history windows, visual smoothing, selectable sensor binding, optional threshold bands, axis labels, configurable grid divisions, and up to two additional real sensor traces normalized to each sensor's own range. Existing display unit conversion controls remain available to graph widgets. Templates save and reload complete `PanelTemplate` objects through IndexedDB, preserving graph settings and bindings. The native gauge matrix contains 100 variations across five geometries, five indicator styles, two scales, and two themes; it supports style-default, opaque, and transparent backgrounds. Transparent preview uses a checkerboard, and generated SVG gauge frames retain alpha when saved in a pack. `npm run lint` and `npm run build` pass.

**Completed work (2026-12-13):** Added multi-sensor graph comparisons and a three-mode gauge background choice (`Use style default`, `Opaque canvas`, or `Transparent`). All gauge frames remain native PanelForge SVG/data-URI assets; no Gina_AI files or dependencies were transferred.

### Phase 4 — Local Qwen inference service

**Decision: Yes · Status: In Progress (2026-12-13)**

**What:** Connect PanelForge to a local llama.cpp server using the existing Qwen2.5-Coder GGUF path; stream model output and collect usage/timing/resource metadata. Keep the service bound to localhost by default. Add model/context/offload controls only after a baseline memory and speed measurement.

**Why:** The model/runtime already exist under Gina_AI, avoiding a duplicate multi-gigabyte download. The reported 28-layer, 4K configuration is a useful starting point; full GPU offload or very long context is not assumed to fit alongside other desktop GPU work.

**Completion evidence:** PanelForge can check the local server/model status, send a prompt, stream the response, report actual runtime metrics available from the server, and recover clearly from server/model errors.

**Work started (2026-12-13):** Confirmed the existing Qwen GGUF (5,444,831,232 bytes) and llama.cpp server (version `0.1.1-dev`, build `10472`) in `C:\Gina_AI`. Added a localhost-only process controller/API and a minimal Jinky service workspace; the model is started only after an explicit user action. The workspace reports real process-to-ready elapsed time when a managed model reaches readiness. No files were copied from Gina_AI and no dependency was installed.

### Phase 5 — Prompt workspace and live activity panel

**Decision: Yes · Status: In Progress (2026-12-13)**

**What:** Build a dedicated prompt/chat page with streaming output, prompt history, clear/stop controls, scroll-follow that pauses when the user scrolls up, and a live activity/log panel. Show actual events such as request queued, intent selected, project scan, file read, model generation, tool call, command run, file diff, validation, and completion/failure. Show tokens in/out, tokens/second, time to first token, total latency, context capacity/usage if the runtime reports it, active model, GPU layers/context configuration, and last error.

**Why:** Gina_AI's legacy standalone streaming-chat HTML demonstrates a useful fixed-height streaming layout, scroll interruption detection, and a compact telemetry strip. Its current demo produces scripted text and hard-coded/simulated token-speed values; reuse interaction ideas only. In PanelForge, all fields must be connected to measured backend events and the assistant is named Jinky. Local inference has no per-token API bill; show `$0 API charge` for local inference, and separate any optional estimated electricity cost or cloud-provider cost from measured token counts.

**Reasoning transparency:** Show the model's visible streamed output and concise task/status summaries. Do not promise to reveal hidden chain-of-thought. For “researching,” show the actual search/source events; for “editing,” show the planned file, diff, and result.

**Completion evidence:** Each activity entry is timestamped and tied to a real request/tool event; validation output and status come from actual allowlisted project commands. No decorative fake tokens, fake costs, or fake background tasks.

**Work started (2026-12-13):** Replaced the single-prompt check with a persistent local conversation, in-card Clear conversation, per-message Remove, `Include chat history` fresh-turn toggle, recent prompt recall, Copy controls, stop controls, scroll-follow that pauses when the reader scrolls up, and a session activity panel driven by actual service/request events. Added a closable/adjustable **Live App Preview** split pane (`JinkyCodePreviewPanel`, side-docked or bottom-docked, drag-resizable width and height, Expand/Restore modal, Preview/Source tabs, Save `.html`) that auto-opens when Jinky outputs a standalone HTML/CSS/JS/SVG app, plus Tavily search/source activity events and clickable verified source links when `TAVILY_API_KEY` is configured. Activity also tracks patch draft, Git preflight, user approval, file update, and validation command events. Usage tokens and tokens/second are shown only when the runtime reports token usage; browser-measured request timing remains separate. Context usage is explicitly unavailable because the current stream does not report it. Final runtime testing on Windows is pending.

### Phase 6 — Task understanding and coding agents

**Decision: Yes · Status: In Progress — implementation complete; final runtime test pass pending (2026-12-13)**

**What:** Add explicit request routing for Q&A, explanation, research, plan-only, and build/edit tasks. Ask a short clarification when intent or target workspace is ambiguous. For build work, use controlled role profiles: request analyst/planner, repository explorer, frontend specialist, backend/sensor specialist, implementer, and verifier/reviewer. Start with one model and deterministic role prompts/tool permissions; do not assume that several agent names create more model capability.

**Why:** Qwen2.5-Coder 7B can generate and edit code, but reliable long multi-step autonomous work is more demanding than code completion. A deterministic host loop, scoped tools, checkpoints, and explicit validation make the system more dependable than asking the model to decide every action freely. Gina_AI has relevant examples in `AutonomousAgentEngine.ts`, `AgentToolSelector.ts`, `AgentToolCatalog.ts`, `AgentPromptPolicy.ts`, `AgentWorkspaceManager.ts`, `AgentContextManager.ts`, `AgentRunManager.ts`, `GinaAgentPanel.tsx`, and `AgentExecutionTrace.tsx`; review dependencies and compatibility before selecting files to transfer.

**Completion evidence:** Questions receive answers without file changes; build requests first identify a target and plan, then show scoped edits/diffs and validation. Destructive actions, installs, moves, and out-of-workspace writes require explicit user approval.

**Implementation completed (2026-12-13):** Added explicit/automatic `question`, `explanation`, `research`, `plan`, and `build` routing with deterministic single-model role prompts (`analyst`, `planner`, `repository-explorer`, `frontend-specialist`, `backend-sensor-specialist`, `implementer`, `verifier-reviewer`). Embedded strict coding/review rules (`JINKY_CODING_REVIEW_RULES`) and symmetric execution-trace/verdict verification (`JINKY_VERIFIER_REVIEW_FORMAT`), confirmed by user runtime tests for `PF-007` (`fetchWithRetry` zero-false-positive review and `getAverage` bug verdict/fix). Added optional server-side **Tavily** web search (`TAVILY_API_KEY` in `.env`) for `research` / Web Search requests with safe `http:`/`https:` source citation links (or a clear `.env` setup notice when unconfigured). Added standalone single-file HTML/SVG preview generation and auto-opening side/bottom **Live App Preview** pane (`v1.6.59`–`v1.6.60`). Added localhost-only project browser with credential/binary/symlink exclusions (`PF-006`), up to 5 files (12,000-char limit), SHA-256 checks, plan-before-patch guardrails, unified diff review (`git apply --check`), confirmation-gated patch apply, and allowlisted `npm run lint` / `npm run build` validator. `npm run lint` (`tsc --noEmit`) and `npm run build` (`vite build`) pass; final Windows end-to-end acceptance tests (workspace patch round-trip, Live App Preview side split/resize, and live Tavily search) remain pending.

### Phase 7 — Project decision and transfer workflow

**Decision: Yes · Status: In Progress — active phase (2026-12-13)**

**What:** Keep this roadmap editable and track each phase's status, rationale, dependencies/downloads, source paths, destination paths, and validation. A blank choice remains undecided. Record future Gina_AI file/model/runtime transfers in `CROSS_PROJECT_TRANSFER_LEDGER.md` before doing them, and update it after the operation.

**Why:** Work is large and must not consume disk or install dependencies before the relevant decision is made.

**Current Phase 7 work (2026-12-13):** Existing `CROSS_PROJECT_TRANSFER_LEDGER.md` and `DEPENDENCIES_AND_DOWNLOADS.md` confirm zero `C:\Gina_AI` files were transferred or modified and no new dependencies were installed across Phases 4–6 (`v1.6.35`–`v1.6.61`). `PHASE_DELIVERY_LOG.md` maps changelog entries to phase file lists and tracks the uncommitted GitHub upload batch. Next steps in Phase 7 are verifying the Windows local `git status --short --branch`, confirming `PF-008` launcher behavior (`Start-PanelForge.bat`), running the deferred Phase 4–6 user test pass, and preparing the manual GitHub upload.

### Phase 9 — Fix real context usage & KV cache reporting

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows verification pending (`v1.6.76`, 2026-12-14)**

**What:** Replace `"Not reported by runtime"` / `"Not reported by the current stream API"` in Jinky's metrics strip and Runtime Details card with real context-window occupancy derived from `llama-server.exe` (`/slots`, `/props` on Refresh and after each reply finishes) paired with measured `usage.prompt_tokens + usage.completion_tokens` against the active `n_ctx` ceiling (e.g., `1,420 / 4,096 (35%)`) plus a yellow/red high-usage warning badge above 80% / 92%. Keep `"Unavailable"` whenever the server is stopped or does not report usage.

**Implementation completed (`v1.6.76`):** Added `probeJinkyContextTelemetry()` (`/slots` + `/props` probing) and passive SSE `usage`/`timings` capture (`jinkyLastUsage`) in `server.ts`, plus real `used / n_ctx (%)` formatting, `>80%` amber / `>92%` red pressure badges, and automatic post-turn status refresh in `src/components/jinky/JinkyServiceWorkspace.tsx`. Windows `llama-server.exe` runtime verification remains pending.

**Why:** Right now `POST /api/jinky/chat` only enables `stream_options: { include_usage: true }`, which provides end-of-turn token counts without tracking how full the active `llama.cpp` context slot (`n_ctx`) is. Users on 4,096-token local models need truthful visibility before context silently truncates.

---

### Phase 10 — AI token/context savings & agent improvements

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows verification pending (`v1.6.77`, 2026-12-14)**

**What:** Maximize inference speed and cut token/context waste on local 4K–8K GGUFs while keeping the UI completely uncluttered (all secondary controls compact/collapsible):
- **Targeted line-range & plain-text file attachments:** Replace JSON-escaped full-file dumps (`JSON.stringify(workspaceContext)`) with clean plain-text code blocks and optional line-range slices inside the existing file panel, cutting attachment token overhead substantially before requesting full files for unified diff patching.
- **Smart history trimming & budget guard:** Cap `Include chat history` cleanly (default `Last 6` turns, selectable `4 / 6 / 12 / All`), auto-strip bulky `<think>` and raw `<untrusted_web_context>` dumps from older turns, and warn before sending when history + files approach `n_ctx`.
- **Slimmer prompts, reply-length control & diff retry:** Trim redundant coding/review boilerplate on non-coding questions while preserving `PF-007` review safety, add compact reply-length control (`Auto / Concise / Detailed`), improve model-aware routing + auto `Think: Off` hints, and allow a clean unified-diff retry when `git apply --check` rejects a formatting glitch.

**Implementation completed (`v1.6.77`):** Updated `server.ts` and `src/components/jinky/JinkyServiceWorkspace.tsx` (`JINKY_PROMPT_POLICY_VERSION` `v1.6.77`) with optional `startLine`/`endLine` slicing on `POST /api/jinky/workspace/read` and `attachedFiles`, plain-text `=== File: ... ===` and compact Tavily context formatting, task-scoped system prompt trimming preserving `PF-007` review rules, inline history window cap (`Last 4/6/12/All`), `<think>`/`<untrusted_web_context>` stripping on older turns, `Reply` length control (`Auto/Concise/Detailed`), non-coder patch hint, large-payload warning bar, and 1-click **"Ask Jinky to fix diff formatting"** recovery.

**Why:** Local 7B–9B models running in 8 GB VRAM with 4,096-token context fill up fast when full JSON file payloads, multi-turn history, and verbose system/thinking blocks stack together.

---

### Phase 11 — Live action feed & per-turn action history

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.80`, 2026-12-14)**

**What:** Upgrade Jinky's execution log into a **single unified, non-duplicated** Live Action Feed + compact Action History view (no duplicate side/inline log mirrors), auto-scrolling to the latest event while running (pausing if scrolled up) and remaining always accessible without clogging the workspace:
- **Live Action Feed:** Show measured turn timers (`Worked for X.Xs`, and `Thought for X.Xs` only when real `<think>` / `reasoning_content` streamed), live collapse/uncollapse at any moment, auto-collapse into the summary line upon completion, expandable grouped items (`Read N files`, `Searched web`, `Ran /command`, `Validated build`), and a live step checklist for multi-step build/patch flows.
- **Action History Summary Card:** Compact collapsible `Action history` card (`Edited N files >`, `Built >`, `Checked diff >`) expanding on click to show exact changed files and validation outcomes.

**Implementation completed (`v1.6.80`):** Replaced Jinky's reverse-ordered Activity list in `src/components/jinky/JinkyServiceWorkspace.tsx` with a single chronological, auto-scrolling **Live Action Feed** featuring live Collapse/Expand + optional `Auto-collapse`, expandable grouped entries (`Read N files`, `Searched web`, `Ran /command`, `Checked diff`, `Edited N files`, `Validated npm run lint/build`), a live Build step checklist, measured `Worked for X.Xs` and conditional `Thought for X.Xs` timers, and per-turn collapsible `Action history` cards inside Conversation turns with zero duplicate logs. Windows live `llama-server.exe` verification remains pending.

**Why:** Eliminates duplicated logs while keeping live step-by-step progress and compact post-turn action history crisp and scannable.

---

### Phase 12 — Unified debug log bar & support export

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.81`, 2026-12-14)**

**What:** Add a **fixed bottom-docked Debug Log bar/drawer** that stays pinned to the bottom of the viewport across page scrolls (collapsed to a slim 1-line bar when closed, expanding upward when opened) backed by a clearable, redacted backend ring buffer (~150–200 entries + capped `logs/panelforge-debug.log` on disk) covering `LHM`, `RTSS/PresentMon FPS`, `SD WebUI Forge`, `Jinky / llama-server`, `Slash Scraper`, `Workspace Patch`, and browser errors:
- Includes subsystem & severity (`Info`/`Warn`/`Error`) filters, search, auto-scroll, **Clear**, **Copy Errors Only**, and full **Export Support Bundle**.

**Implementation completed (`v1.6.81`):** Added redacted 200-entry backend ring buffer and capped `logs/panelforge-debug.log` disk persistence in `server.ts`, instrumented subsystem transition/error events across LHM, RTSS/PresentMon FPS, SD WebUI Forge, Jinky / llama-server, Slash Scraper, Workspace Patch, and Server, added local-only `/api/debug/logs`, `/api/debug/client-error`, `/api/debug/clear`, and `/api/debug/support-bundle` routes, created `src/utils/debugLog.ts` and fixed bottom-docked `src/components/debug/DebugLogBar.tsx` with browser `error`/`unhandledrejection` capture in `src/App.tsx`. Also defaulted transparent backgrounds ON across Designer widgets (`newWidgetsTransparent = true`), new templates, Gauge Matrix presets/customiser (`backgroundMode: 'transparent'`), and Vector Bezel center fill (`transparentInner: true`). Windows runtime verification remains pending.

**Why:** Keeps diagnostics one click away without shifting during page scroll or dumping 500 noisy info lines when only error logs are needed.

---

### Phase 13 — `PROJECT_FEATURE_CATALOG.md`, offline help drawer & mouseover tooltips

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.82`, 2026-12-14)**

**What:**
- **`PROJECT_FEATURE_CATALOG.md`:** Create a comprehensive master project reference file containing structured tables of **every** PanelForge workspace, widget/bezel element, sensor category, Jinky task mode & specialist role/agent, slash command, API route, and launcher tool—with detailed **What it is**, **What it does**, **How to use it**, and **Examples**.
- **Closable In-App Help Drawer (`? Help` in Top Nav):** Searchable offline guide (0 AI tokens, 0 permanent screen space) synced with the feature catalog and troubleshooting guides.
- **Mouseover Info Tooltips:** Accessible `?` hover + keyboard-focus tooltips (~200 ms hover delay) placed on non-obvious controls across Jinky, PC Bridge, Sensors, Designer, Gauges, and Render Studio.

**Implementation completed (`v1.6.82`):** Created `/PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `src/components/help/HelpDrawer.tsx`, and viewport-clamped `src/components/help/InfoTooltip.tsx`; wired `? Help` trigger + slide-over drawer into `src/App.tsx`; and placed accessible `?` hover/focus tooltips across Jinky, PC Bridge, Sensors, Designer, Gauge Studio, and Jinkymark Render Studio. Zero AI tokens required; Windows runtime verification pending.

**Why:** Makes every feature, command, and agent self-explanatory both inside the app and in repository documentation.

---

### Phase 14 — Bezels, frames & trim update + custom image upload/swap

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.83`, 2026-12-14)**

**What:** Expand Designer structural trim (`panel_box` / `WidgetRenderer.tsx`), Vector Studio shapes, and custom design asset workflows while keeping all `Add Widgets` sections (`Sensor & Gauge Elements`, `Named Sensor Quick Adds`, `Bezels, Frames & Trim`, `Uploaded Assets`) cleanly collapsible:
- **5 new native Designer frame/trim pieces:** HUD Corner Brackets, Octagonal/Hex Bezel, Riveted Chassis Plate, Angled Header Trim Bar, and Double-Rim LED Frame (defaulting to transparent center when `Transparent backgrounds` is ticked).
- **Context-only trim inspector controls:** Collapsible chamfer/bevel, rim thickness, corner fastener (`None / Bolts / Rivets`), accent line, and transparent interior controls shown only when a frame/bezel is selected.
- **Vector Studio shape expansion:** Rectangular Chamfer, Rounded HUD, and Octagonal bezel templates alongside circular dials.
- **Custom Bezel/Frame/Panel/Image upload + 1-click preset image swap:** Upload custom Bezels, Frames, Trim strips, Panels, or Decals directly into Designer (with optional alpha background removal) and **easily replace the default image** on any existing preset image widget, plate, or background without losing X/Y/W/H or zIndex.

**Implementation completed (`v1.6.83`):** Extended `PanelBoxStyle` and `PanelWidget` in `src/types/panel.ts`, added 5 procedural frames (`corner_brackets`, `hex_bezel`, `riveted_plate`, `angled_header`, `double_rim_led`) + fastener/chamfer/accent controls in `WidgetRenderer.tsx`, made all Designer `Add Widgets` categories collapsible with `Uploaded Assets` gallery, context-only `Trim & Fasteners` inspector, and 1-click image/plate replacement preserving layout coordinates in `DesignerWorkspace.tsx`, and added `rect-chamfer`, `rounded-hud`, and `octagonal` SVG/DXF silhouettes in `vectorBezelEngine.ts` + `VectorTextureStudioWorkspace.tsx`. Windows runtime verification remains pending.

**Why:** Keeps the Designer sidebar clutter-free with collapsible categories while letting users mix native procedural frames with custom uploaded artwork.

---

### Phase 15 — Designer updates, `VRAM Used/Free` & LHM preset sensor linkage audit

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.84`, 2026-12-15)**

**What:**
- **`VRAM Used` & `VRAM Free` Quick Adds + Full LHM Sensor Linkage Audit:** Add built-in `gpu.vram_used` and `gpu.vram_free` sensors (defaulting to **GB** with a per-widget `GB` / `MB` switcher) mapped to LHM's `GPU Memory Used` / `GPU Memory Free`, add both to **Named Sensor Quick Adds (`RIGHT · GPU`)**, and audit every quick-add preset and template sensor binding against LHM default/fallback labels so live sensors link automatically.
- **More screen resolution presets & starter templates:** Add `3840×1100`, `3440×1440`, `1920×720`, `1280×400`, `480×1920`, and `1440×2560` presets plus ready-to-edit **8.8" Case Bar (`1920×480`)** and **Vertical Tower (`480×1920`)** starter templates.
- **Collapsible Telemetry Pods, Style Themes & Alignment Helpers:** 1-click pre-aligned multi-widget clusters (`CPU`, `GPU+VRAM`, `RTSS FPS`, `Dual Net`, `4-Drive Rack`), visual theme presets (*Crimson Carbon*, *Cyan Reactor*, *Amber Telemetry*, *Stealth Mono*), and compact Align / Distribute / Snap helpers.

**Implementation completed (`v1.6.84`):** Added built-in `gpu.vram_used` / `gpu.vram_free` GB sensors with LHM default mappings, `MB <-> GB` widget switcher (`vramUnit`), and audited fallback labels (`cpu.clock`, `cpu.package_temp`, `gpu.clock`, `gpu.mem_clock`, `gpu.temp`, `gpu.hotspot`, `gpu.power`, `gpu.vram_used`, `gpu.vram_free`, `net.download`, `net.upload`, `psu.12v`, `psu.5v`) across `telemetryEngine.ts`, `storage.ts`, `crimsonCarbonSensorTemplates.ts`, and `DesignerWorkspace.tsx`. Added 6 display resolution presets + transparent-default Case Bar (`1920×480`) and Vertical Tower (`480×1920`) templates in `defaultTemplates.ts`, plus collapsible Telemetry Pods, Visual Themes, and multi-select Align/Distribute helpers in `DesignerWorkspace.tsx`. Windows LHM runtime verification remains pending.

**Why:** Ensures VRAM and all quick-add presets bind accurately to LHM out of the box and speeds up building panels for secondary PC monitors.

---

### Phase 16 — Approved roadmap extensions (`S1`–`S6`)

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.85`, 2026-12-15)**

Each extension below was explicitly approved on 2026-12-14 and remains kept compact/collapsible or drawer-based:

- **Suggestion S1 — Full Workspace Export/Import Bundle (`.panelforge-workspace.json`):** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — One-click backup and restore of all user Templates, Custom Gauge Packs, Uploaded Fonts/Images, Alert Rules, and Bridge Mappings stored in browser `IndexedDB`/`localStorage`.
- **Suggestion S2 — Live Threshold Alert Rules:** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Configurable per-sensor warning/critical thresholds (e.g., CPU > 85 °C, VRAM > 90%, Drive Free < 10%) that visually highlight affected widgets on the Designer and Display Window.
- **Suggestion S3 — Jinky Launch Profile & Gemma 4 Vision (`--mmproj`) Switcher:** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Collapsible presets for `llama-server.exe` flags (`--ctx-size`, `--n-gpu-layers`, flash-attention, and optional companion `mmproj*.gguf` projector path for Gemma 4 E4B multimodal understanding) without manual `.env` edits.
- **Suggestion S4 — Multi-Page / Auto-Cycle Display Mode:** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Optional Display Window page cycler or hotkey switcher to rotate cleanly between 2+ saved templates (e.g., Gaming FPS view <-> Full System Diagnostics view).
- **Suggestion S5 — Local Telemetry Slash Commands for Jinky (`/lhm`, `/fps`, `/forge`):** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Zero-token/low-token read-only slash commands letting Jinky inspect current live PanelForge LHM sensors, RTSS FPS, or Forge status when troubleshooting or designing layouts.
- **Suggestion S6 — Render Studio-to-Designer Direct Cutout Bridge:** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Direct action in Jinkymark Render Studio to remove flat backgrounds / apply alpha cutouts and send plates, bezels, or backdrops straight onto the active Designer canvas.

**Implementation completed (`v1.6.85`):** Implemented `buildWorkspaceBundle` / `parseWorkspaceBundle` backup & restore (`storage.ts`, `DesignerWorkspace.tsx`, `App.tsx`); `SensorThresholdRule` rules, `evaluateCustomRuleStatus`, crisp transparent-preserving alert rims in `WidgetRenderer.tsx`, and Sensors threshold manager (`SensorsWorkspace.tsx`); Jinky Launch Profile (`n_ctx`, `-ngl`, `--threads`, `--flash-attn`, `--mmproj`) in `server.ts` & `JinkyServiceWorkspace.tsx`; hover-revealed Display Window Page Cycler HUD + hotkeys in `FullscreenDisplay.tsx`; 0-token offline `/lhm`, `/fps`, `/forge` slash probes + optional `--ask` AI framing in `scraper.ts` & `server.ts`; Render Studio `Cutout & Add Layer` + `contain` widget fit in `PanelForgeRenderStudio.tsx` & `App.tsx`; and synced catalog docs (`PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`). Windows runtime verification remains pending.

---

### Phase 17 — Local offline voice chat script (`Jinky / llama-server.exe + faster-whisper + kokoro-onnx`)

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.79`, 2026-12-14)**

**What:** Provide a complete, self-contained single-file Python script (`tools/jinky_voice_chat.py`) for local voice-enabled chat wired directly to PanelForge's existing Jinky backend (`C:\Gina_AI\tools\llama.cpp\llama-server.exe` on `http://127.0.0.1:8080/v1/chat/completions`, supporting your local `Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M.gguf`, `Gemma-4-E4B-Uncensored-HauhauCS-Aggressive-Q4_K_M.gguf`, and `qwen2.5-coder-7b-instruct-q5_k_m.gguf` models) on an 8 GB VRAM / 32 GB RAM PC:
- **`USE_MIC = False` top toggle:** Uses standard terminal `input()` when `False`, or `sounddevice` microphone capture with RMS silence detection + CPU `faster-whisper` (`base`, `int8`, 0 VRAM) when `True`.
- **Direct Jinky / `llama-server.exe` integration:** Connects to a running Jinky server on `127.0.0.1:8080` (configurable via `JINKY_HOST`/`JINKY_PORT`) or optionally auto-launches `llama-server.exe` (`AUTO_START_LLAMA_SERVER = False`, `--ctx-size 4096`, `--n-gpu-layers 28`, `--threads 6`). Disables Qwen3 thinking and filters any inline `<think>...</think>` or Gemma 4 `<|channel>thought...<channel|>` blocks.
- **Sentence-by-sentence streaming + parallel CPU TTS:** Streams OpenAI-compatible SSE tokens from `llama-server.exe` with a spoken-style system prompt, splits completed sentences on `.`, `!`, `?`, or newline into a `queue.Queue`, strips markdown (`*`, `#`, `` ` ``) and emojis, and plays each sentence sequentially on a dedicated `kokoro-onnx` CPU worker thread via `sounddevice`.
- **100% offline setup documentation:** Includes exact `pip install` commands and official `kokoro-onnx` v1.0 model/voice download URLs (`kokoro-v1.0.onnx` and `voices-v1.0.bin`).

**Implementation completed (`v1.6.79`):** Replaced `tools/ollama_voice_chat.py` with `tools/jinky_voice_chat.py` targeting `llama-server.exe` and documented declared optional Python packages and Kokoro ONNX release assets in `DEPENDENCIES_AND_DOWNLOADS.md`.

---

### Proposed Gina_AI-Inspired Expansion Stages (Phases 18–24 · Undecided — Explore 1 by 1)

*All stages below remain **Undecided** (`[ ] Yes` / `[ ] No` / `[ ] Maybe later`) and are staged for stage-by-stage discussion with the user. Zero code edits, package installs, model downloads, or `C:\Gina_AI` file transfers happen until each phase is individually reviewed and approved. Consistent with project rules, **AIDA64 ports and features are permanently excluded**.*

### Phase 18 — Image Creation Studio (`ImageStudioWorkspace` + `ImageInputDeck` + `ImageSettingsTabs` + `ImageInpaintCanvas` + `109 Visual Styles`)

**Decision: Yes ([x] Yes / [ ] No / [ ] Maybe later) · Status: Implementation complete; Windows ComfyUI/llama.cpp runtime test pending (`v1.6.105`)**

- **Top-Level Navigation Workspace (`Image Studio`):** Built as its own **top-level workspace tab** in Jinkymark Studio (separate from `Jinkymark Render Studio`, which remains available inside `Sensor Panel -> Vector & Textures`).
- **4-Tab Settings Panel (`Setting` / `Style` / `Model` / `Advanced`):**
  - **Performance Presets:** `Quality` (25 steps), `Speed` (12), `Extreme Speed` (8), `Lightning` (4), `Hyper-SD` (6).
  - **14 Aspect Ratios & Sizing:** Presets including `1024×600` (LCD widescreen), `Image Number` batch count, Random/Fixed Seed, Negative Prompt, and custom Width/Height toggle.
  - **Full Local Model Coverage (All 8 Installed GGUFs + Diffusion Checkpoints):** Supports all locally installed ComfyUI diffusion checkpoints/quantizations (`FLUX.1 Dev Q4_K_M`, `Juggernaut-XL v9` SDXL, `RealVisXL Lightning`, etc.) AND all 8 installed GGUF models for prompt engineering / vision describe (`Qwen2.5-VL-7B-Instruct-Q4_K_M`, `Qwen3.5-9B-Q4_K_M`, `Qwen3.5-9B-Uncensored-HauhauCS-Aggressive-Q4_K_M`, `Gemma-4-E4B-Uncensored-HauhauCS-Aggressive-Q4_K_M`, `gemma-3-12b-it-Q4_K_M`, `Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M`, `Huihui-OmniCoder-9B-abliterated.Q4_K_M`, and `qwen2.5-coder-7b-instruct-q5_k_m`), with automatic RTX 3070 Ti 8 GB offload & companion `--mmproj` matching.
  - **109 Visual Styles Library (`ginaImageStyles.ts`):** Searchable & filterable across 11 categories (`traditional`, `core`, `photo`, `digital`, `classic`, `alternative`, `medium`, `material`, `photography`, `lighting`, `color`) plus Image Intent Profiles (`Photoreal`, `Transparent Cutout`, `Watermark Logo`, `Reference Edit img2img`).
  - **Multi-LoRA Stack & Fine Controls:** Per-slot enable toggle + LoRA model + weight, plus CFG, Steps, Sampler, Scheduler, Denoise, and Sharpening.
- **Input Image Tools (`GinaImageInput`) & Inpaint Canvas (`GinaInpaintCanvas`):**
  - **4-Slot Reference System:** Independent mode selector per slot (`ImagePrompt`, `FaceSwap`, `PyraCanny`, `CPDS`).
  - **Vary & Upscale:** `Disabled`, `Vary (Subtle)`, `Vary (Strong)`, `Upscale (1.5x)`, `Upscale (2x)`, `Upscale (Fast 2x)` plus processing order (`Before First Enhancement` / `After Last Enhancement`).
  - **Interactive Mask Canvas:** Brush/Eraser, brush size, mask overlay color (`Magenta` / `Red` / `Cyan`), Undo, Clear, Invert Mask, pixel coverage `%` readout, and Inpaint method (`Default`, `Improve Detail`, `Modify Content`).
  - **Describe Image (`Qwen VL` / Multimodal Vision) & Flat Background Remover:** Upload an image, choose `Photo` or `Anime` mode to auto-draft prompt + tune sampler/quality settings; plus standalone Flat Background Remover (`Target Color` picker, `Tolerance`, `Feather`).
- **Asset Strip & Live Telemetry:** Clickable history gallery with **Stage as Reference** plus collapsible per-run measured **VRAM History Graph**.

### Phase 19 — Video Studio (FINAL IMPLEMENTATION STAGE — ON STANDBY)

**Decision: Deferred by user (2026-12-17) · Status: Standby — final implementation stage only; requirements and hardware architecture discussion required before approval**

**Execution-order override:** Although this feature retains its original Phase 19 identifier for traceability, Video Studio is explicitly moved to the very end of the implementation schedule. Do not begin Video Studio implementation, install video dependencies, download video models, or activate video-generation workflows while other approved phases remain. Revisit it only after the other project phases have been implemented and reviewed, and after a dedicated hardware-capability and architecture discussion with the user.

**Hardware-aware design gate (mandatory before any future approval):** The current project baseline is an RTX 3070 Ti with 8 GB VRAM and Ryzen 5 5600X. The design discussion must establish realistic short-clip limits, long-video segmentation/stitching strategy, resolution/FPS/frame-count ceilings, RAM/VRAM peaks, model-loading/offload policy, CPU fallback trade-offs, interpolation cost, disk/cache growth, and recovery from CUDA OOM. Use measured hardware telemetry and small controlled benchmarks before setting defaults; do not promise long-video generation or label an untested preset as safe. Heavy models must not be loaded concurrently. Prefer bounded segments, resumable stages, configurable limits and explicit preflight estimates. The final implementation must be designed around the user's actual limits rather than assuming the original proposed targets are achievable.

**Deferred feature scope (not approved for implementation yet):**

- **Selectable Video Engine:** Switch between locally owned video model presets (`1s–5s` durations, `896×512`, `848×480`, `512×512` RTX 3070 Ti 8 GB VRAM safe targets).
- **Motion & Camera Controls:** Frames, FPS, Motion Scale, Camera Motion presets (pan, zoom, static tripod, drone sweep, etc.), Steps, CFG, and Random/Fixed Seed.
- **Post-Gen Tools & Safety:** Optional RIFE `1×` / `2×` / `4×` interpolation pass, 1-click ComfyUI Wan diagnostic (`/api/diagnostics/wan21` checking missing custom nodes & model weights), pre-queue VRAM Purge, real ComfyUI log **CUDA OOM Error Overlay** (instant acknowledge + VRAM purge), **Save to Asset Library**, and **Stitch with Audio**.

### Phase 20 — Music Suite (`MusicStudio`)

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Standalone Phase 20 implementation complete; Windows runtime validation pending**

The user approved Phase 20 on 2026-12-17. Stage 20.3 connected the existing local ACE-Step 1.5 API and implemented singing, AudioCraft/Demucs jobs and local Jinky lyric writing. Stage 20.4 adds ACE-Step `cover`, `complete` and `repaint` task routing for imported source audio, with cover strength and selected repaint range controls. The request uses `src_audio_path` for cover/repaint and `reference_audio_path` for continuation, then polls the documented asynchronous `/query_result` workflow. All task execution remains explicit and loopback-only. Stage 20.5 adds local track discovery and guarded audio playback routes so imported files, generated WAVs and stems are restored from project storage after workspace reload and can be reused as source audio. Stage 20.6 adds the planned 24 genre, 16 mood, 12 vocal-style and 8 BPM presets plus an Instrumental-only control that explicitly bypasses ACE-Step singing and routes to MusicGen. Stage 20.7 adds Basic and Expert Text to Song workspaces: Basic keeps common prompt/preset/duration controls compact; Expert exposes engine/model, vocal detail, negative style, guidance and temperature. All standalone Music Studio modes and controls in the approved Phase 20 scope are implemented in source. The Video Studio stitch handoff and StreamInject BGM handoff remain deferred until Phases 19 and 22 are individually reviewed and approved. Windows runtime validation is pending. Existing Gina_AI files, Python environments and model folders remain read-only optional fallbacks; no files or environments are modified.

- **Dual Backend Engines:** **ACE-Step** (lyrics-based singing) and **AudioCraft** (`musicgen-small`, `musicgen-medium`, `audiogen-medium`) with read-only local cache/weights inspection and offline-only execution; missing weights are reported and no downloader is included. The 1.5B Medium models route to CPU by default on the RTX 3070 Ti 8 GB profile.
- **8 Studio Modes:** `Text to Song` (`Basic` & `Expert`), `Song Cover` (ACE-Step `cover` with source strength), `Extend` (ACE-Step `complete` with source reference audio), `Edit` (ACE-Step `repaint` between Start Sec & End Sec), `AI Lyrics Generator` (local Jinky), `Sound Effects` (AudioGen), `Stem Remover / Separator` (Demucs vocals/instrumental split), and `Track Library`.
- **Musical Controls & Routing:** `24 #Genre`, `16 #Moods`, `12 #Voices`, `8 #Tempos` BPM presets, Instrumental toggle, Vocal Type (`Surprise Me` / specific), Vocal Language, Negative Style, Duration, Guidance Scale, Temperature, inline waveform audio player, **Send to StreamInject BGM**, and **Stitch onto Video**.

### Phase 21 — Voice Audio Generation (`UnifiedAudioDeck` — Bark + XTTS v2)

**Decision: Undecided (`[ ] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: NEXT STAGE — requirements and hardware review; implementation not yet approved**

The next development stage after the standalone Music Studio work is Phase 21. Review the existing repository, dependencies, voice-engine licensing/terms, local model availability, CPU/GPU placement and memory requirements before implementation. On the RTX 3070 Ti 8 GB baseline, do not assume Bark and XTTS v2 can share VRAM or run concurrently; establish a sequential engine policy and test CPU fallback/offload options before selecting defaults. Preserve explicit opt-in for voice cloning and keep speaker samples and voice-library metadata local. No model downloads or dependency changes are authorised by this review status.

**Repository discovery (2026-12-17):** PanelForge already contains a separate Jinky conversation voice path: `tools/jinky_voice_sidecar.py` provides CPU-only Kokoro ONNX TTS and Faster-Whisper CPU-int8 STT, `src/utils/jinkyVoice.ts` handles streaming sentence playback/microphone capture, and `JinkyServiceWorkspace.tsx` exposes the Jinky Voice Mode controls. This is not the planned standalone `UnifiedAudioDeck`; the recursive repository file tree contains no Bark or XTTS implementation. Preserve the existing Jinky voice-chat path and avoid duplicating or breaking it.

**Model and licence findings (official sources checked 2026-12-17):**
- **Bark:** Suno's official repository states MIT licensing and commercial availability. The full model requires about 12 GB VRAM; the small-model/offload settings are the documented route for lower-VRAM systems, including 8 GB cards. Bark generations are typically limited to roughly 13–14 seconds and Bark does not provide custom voice cloning. This makes it a candidate for expressive short segments, not a complete long-form narration solution. See [official Bark README](https://github.com/suno-ai/bark).
- **XTTS v2:** The model weights use the Coqui Public Model License (CPML), which restricts use of both the model and its outputs to non-commercial purposes. This restriction is separate from the code licence. The model must not be silently treated as commercially reusable or redistributed as an unrestricted dependency. See [XTTS v2 model licence](https://huggingface.co/coqui/XTTS-v2/blob/main/LICENSE.txt) and [CPML terms](https://coqui.ai/cpml.txt).
- **Decision gate:** Before selecting XTTS v2, confirm that the intended use is compatible with CPML. If commercial-use freedom is required, do not use XTTS v2; evaluate a suitably licensed alternative instead. Any optional engine must have its own explicit model/licence notice, user-controlled local acquisition, offline inventory check, and measured hardware profile.

**Phase 21 proposed architecture principles (review only):** Keep `UnifiedAudioDeck` separate from Jinky chat voice controls; share only carefully factored audio utilities where safe. Use one active heavy voice engine at a time, never load Bark and XTTS together on the 8 GB GPU, and preserve CPU-only Kokoro as a lightweight fallback. Design script rows/speakers, per-row engine selection, preview/regenerate, take/seed management, timeline ordering, export and a local voice library around resumable short chunks. Voice cloning must require an explicit user action and a locally stored reference sample; do not ship, upload, or automatically share voice samples. No implementation or model download has started.

- **Dual Voice Engines:** **Bark** (quick-insert expressive tags: `[laughter]`, `[sighs]`, `[whispers]`, `[music]`, `[gasps]`, `♪`) and **XTTS v2** (16 languages + zero-shot `.wav` voice cloning).
- **Standard vs Hybrid / Stitched Timeline:** Multi-row dialogue script builder mixing Bark and XTTS v2 rows, speakers, and languages into one unified `WAV` / `MP3` / `FLAC` output.
- **Batch Mode & Voice Library:** Iterate Seeds (audition takes) or Iterate Voices across speaker database (`System` / `Cloned` / `Community`, favorites, gender/age/accent metadata editor) plus inline Python/audio dependency diagnostics.

### Phase 22 — StreamInject Studio (`gina_motion_physics_engine.py` + `stream_inject.py`)

**Decision: Undecided (`[ ] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Proposed for 1-by-1 exploration**

- **Visual Motion & Broadcast Compositor:** Interactive `1920×1080` / `9:16` drag-and-drop canvas for positioning media, overlays, captions, and animated badges without coding FFmpeg filtergraphs by hand.
- **Physics Motion, Text & PiP:** Keyframe-free physics motion layers (spring/drift/pulse), animated text overlays, Dual Picture-in-Picture windows, and audio-reactive/pulsing profile circles.
- **6-Track Headless Pipeline:** OpenCV / FFmpeg headless compositor supporting chroma-key removal, watermark branding, `.srt`/`.ass` caption burn-in, and auto-ducking BGM audio mixdown.

### Phase 23 — Workspace, Agent & Local LLM Upgrades (`StudioWorkspace` + `LocalLlmStudio` + `GinaAgentPanel`)

**Decision: Undecided (`[ ] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Proposed for 1-by-1 exploration**

- **5 Studio Modes:** `General Chat`, `Uncensored Direct`, `Coding Workbench`, `App Builder`, and `Web Research`.
- **Draggable Live Telemetry Matrix:** Measured performance readout with `<10 tok/s` stall watchdog and optional configured UK Day/Night tariff `£/hr` electricity estimator (distinct from real hardware counters and `$0` API cost).
- **RAG, Checkpoints, MCP & GitHub Workflow:** `LocalRagKnowledgePanel` (local folder/doc indexing), `AgentExecutionCheckpointStore` (resumable agent states), `AutonomousRepairLoop` (`lint`/`build` repair passes), `McpServerAdapter`, GitHub repo lifecycle tools, and Profile Shortcodes.

### Phase 24 — Assets Library, Global Shell, Observability & System Hub

**Decision: Undecided (`[ ] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Proposed for 1-by-1 exploration**

- **Unified `AssetLibraryPanel`:** Central filterable gallery for generated images, videos, stems, voices, and renders with 1-click routing back into Image/Video/StreamInject/Designer.
- **Global Shell Ergonomics:** Draggable/resettable navigation tabs, Dark/Light theme toggle, live `% (step/total)` job indicator + ComfyUI status badge directly on browser/workspace tabs.
- **Observability & VRAM Discipline:** Live `ComfyUINodeGraph` visualizer, Model Pre-Warm Panel, **VRAMGuard Breath** (`5s` cooldown between heavy model swaps on 8 GB VRAM), `ObservabilityStudio` (Prometheus `/metrics` + OpenAPI/Swagger inspector), `SystemHub`, and `DevelopmentModePanel`.

> **RTX 3070 Ti 8 GB & Native Feature Baseline:** All models in Phases 18–24 must ship with optimal RTX 3070 Ti (8 GB) + Ryzen 5 5600X default profiles (auto-tuned sampler/scheduler/CFG/steps/CLIP/sampling per model for highest prompt accuracy, quality, and speed), run heavy engines strictly on explicit user selection (never loaded concurrently), and leave **Sensor Panel** (100% AIDA64-free) and **Jinkymark Render Studio** intact.

## Gina_AI files inspected for coding-assistant direction

Read-only review found:

- Gina_AI standalone legacy streaming-chat HTML — design reference only; includes status/latency/token strip and scroll-follow interruption handling. The visible demo content and rate values are simulated and must not be presented as real Jinky activity.
- `C:\Gina_AI\docs\setup\LOCAL_LLM_SETUP.md` — local model/runtime settings and reported RTX 3070 Ti performance.
- `C:\Gina_AI\docs\setup\GINA_AGENT_CODING_LOOP.md` — request understanding, workspace inspection, relevant-file reading, minimal edits, validation, diff review, and reporting loop.
- `C:\Gina_AI\server\agent\AutonomousAgentEngine.ts`, `AgentWorkspaceManager.ts`, `AgentToolSelector.ts`, `AgentToolCatalog.ts`, `AgentPromptPolicy.ts`, `AgentModelRouter.ts`, `AgentRunManager.ts`, `AgentContextManager.ts`.
- `C:\Gina_AI\src\components\GinaAgentPanel.tsx`, `AgentExecutionTrace.tsx`, and `AiStudioSuite.tsx`.
- Existing LHM integration locations in Jinkymark Studio: `server.ts`, `src/components/bridge/BridgeWorkspace.tsx`, `src/engine/telemetryEngine.ts`, `src/components/sensors/SensorsWorkspace.tsx`, and `src/components/display/FullscreenDisplay.tsx`.

No files from Gina_AI were changed or transferred.

## Research links

- [LibreHardwareMonitor project](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor) — free, open-source Windows hardware monitoring library/application.
- [LibreHardwareMonitor HTTP server source](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor/blob/master/LibreHardwareMonitor.Windows.Forms/Utilities/HttpServer.cs) — exposes JSON sensor data and Prometheus metrics in its local web server implementation.
- [PresentMon project](https://github.com/GameTechDev/PresentMon) and [PresentMon Service/SDK guide](https://github.com/GameTechDev/PresentMon/blob/main/README-Service.md) — Windows frame timing collection and client API.
- [Qwen2.5-Coder 7B model card](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct) — model capabilities/context information.
- [Qwen2.5-Coder GGUF listing](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct-GGUF) — Q5_K_M size listing.
- [llama.cpp server documentation](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md) — local server and GPU-layer controls.


## Project-wide licensing and compliance requirements (v1.6.115)

**Decision:** Apply MIT to PanelForge-owned application source code and CC BY 4.0 to original project documentation. Keep third-party code, models, weights, voice packs, fonts, binaries, datasets and assets under their own licences. The root licence does not relicense them.

Mandatory documentation:
- `LICENSE`, `LICENSES/DOCUMENTATION-LICENSE.md`, `MODEL_AND_ENGINE_LICENSES.md`, `THIRD_PARTY_NOTICES.md`, `OUTPUT_AND_CONTENT_RIGHTS.md`, `PRIVACY_AND_DATA_HANDLING.md`, and `SECURITY.md`.
- Every feature Help entry and model/engine selection surface must link to its relevant licence record.
- Before download, import, activation or generation, show the exact artefact, licence name, commercial-use status, restrictions, authoritative link and date checked.
- Non-commercial-only models must have a prominent warning before activation and use. Unverified models must never be described as commercially cleared.
- Track model code, weights, tokenizer, VAE, LoRA, voice pack, dataset and output terms separately.
- Maintain a full third-party dependency audit and SBOM for release readiness. No SBOM tooling/dependencies are to be installed without approval.
- Keep user media and voice samples local unless the user explicitly authorises a named external service; disclose remote processing before submission.
- Re-audit licence terms whenever an artefact revision or provider changes.

**Current audit state:** Documentation foundation established; the exact versions/licences of several existing model weights, fonts, binaries and transitive npm dependencies remain explicitly Unverified. The register must be completed before making broad commercial-clearance claims. In-app pre-download/activation warning UI is a tracked implementation requirement, not yet claimed as implemented by this documentation-only change.


## v1.6.116 — Runtime model licence warnings

The first shared runtime warning layer is implemented for Image Studio, GIF Story's ComfyUI model settings, and Music Studio. The warning panel shows the active artefact name, current status, plain-language commercial-use note, and a licence/register link. Unknown files default to **Unverified — do not assume permission**; only explicit canonical Bark and XTTS v2 identifiers are recognised. This is not an exact file-hash or revision audit and does not yet intercept downloads/imports or require a generation acknowledgement. Do not treat the UI as a blanket commercial clearance. Continue the exact artefact audit and extend the warning system to Jinkymark Render Studio, Jinky GGUF/vision assets, fonts, voice assets, extensions and third-party binaries.
```

## PROJECT_ISSUES_AND_FIXES.md

```text
# Project issues and fixes

Additive record. Prior entries remain in git history.

## GIF-STORY-001 — Procedural fallback / ComfyUI offline (2026-12-15)

- **Symptom**: GIF Story Generate Panel shows green concentric procedural art; UI reports Procedural Fallback (ComfyUI Offline).
- **Evidence**: `gif-story-maker/backend/ai_engine.py` falls back when ComfyUI at `127.0.0.1:8188` is offline; Gina hosts ComfyUI under `C:\\Gina_AI`.
- **Attempted fix (v1.6.87)**: Added Start GIF Story Services toolbar + server `/api/gif-story/services/start` to launch Gina ComfyUI; App wiring via bootstrap self-heal.
- **Status**: **Attempted / unconfirmed** — awaiting user runtime confirmation that the button starts ComfyUI and real panels generate.

## GIF-STORY-002 — "Windows cannot find '-'" when starting ComfyUI (2026-12-15)

- **Symptom**: Clicking Start GIF Story Services pops a dialog titled "-": *Windows cannot find '-'. Make sure you've typed the name correctly.*
- **Root cause**: `spawn('cmd.exe', ['/c','start','"<title>"', ...])` — Node re-quotes each argv entry on Windows (embedded quotes become `\"`), which cmd does not understand, so `start` mis-parses the title/program. The earlier "empty title" attempt (`'""'` as a JS string) is mangled the same way.
- **Fix**: build the command line ourselves and pass it with `windowsVerbatimArguments: true`: `cmd /d /s /c "start "ComfyUI" /D "<dir>" cmd /k "<Start_ComfyUI.bat>""`. Applied in `server.ts` bootstrap, `scripts/apply-gif-story-services.mjs` and `scripts/server.gifstory-services.patch` (the latter two previously re-introduced the bug when run).
- **Status**: Patcher output verified to parse/apply; **not run on Windows** — awaiting user runtime confirmation.

## GIF-STORY-003 - Generated panels were stills, not animation (2026-12-15)

- **Symptom**: Prompt "a whippet turns its head and winks" produced one static image; badge in the studio header kept saying "Procedural Fallback (ComfyUI Offline)" after ComfyUI was ready.
- **Root cause**: `ai_engine._try_comfyui_generate` is a single-frame txt2img workflow (`batch_storyboard`/`continue_panel` also forced `media_type: image`). Motion presets are only ffmpeg zoom/pan at export. The header badge read a health snapshot taken once at page load.
- **Fix**: after the still, `_try_comfyui_animate` uploads it to ComfyUI and runs LTX-Video image-to-video (LTXVImgToVideo + distilled 8-step sigmas, core nodes only), encodes the frames to MP4 with ffmpeg and returns a `video` panel. If anything fails the still is kept and `animation_error` is shown in the UI. Bridge timeouts for generation raised (3 min -> 15 min / 60 min). Studio polls health every 6 s.
- **Config**: `GIFSTORY_ANIMATE`, `GIFSTORY_ANIM_SECONDS`, `GIFSTORY_ANIM_FPS`, `GIFSTORY_ANIM_LONG_SIDE`, `LTXV_CHECKPOINT`, `LTXV_TEXT_ENCODER`, `LTXV_SIGMAS` (see `.env.example`).
- **Status**: Verified against a mock ComfyUI (workflow wiring, upload, frame fetch, MP4 encode, fallback path). **Not yet run against the real ComfyUI / RTX 3070 Ti** - awaiting user confirmation. Needs a T5 text encoder in `models/text_encoders`.

## GIF-STORY-004 - Stop services, ComfyUI terminal would not close, no visibility into generation (2026-12-15)

- **Symptoms**: no way to stop ComfyUI from the app; Ctrl+C in the ComfyUI window did not close it; nothing showed what the pipeline was doing.
- **Root causes**: (1) the launcher used `cmd /k`, which deliberately keeps the window open after ComfyUI exits, and a .bat prompts "Terminate batch job (Y/N)?" on Ctrl+C; (2) ComfyUI was started detached, so PanelForge kept no handle on it; (3) the bridge only returns one JSON result per call, so nothing could stream.
- **Fix**: new `gif-story-services.ts` module (wired in by `scripts/gif-story-patch-lib.mjs`):
  - ComfyUI runs as a *managed hidden process*; Stop Services kills the whole process tree (`taskkill /T /F`), with a safe fallback that finds the python process listening on port 8188. PanelForge also kills it on Ctrl+C / console close / exit (and now exits within 2 s of Ctrl+C).
  - Live stream (`GET /api/gif-story/live/stream`, SSE): ComfyUI console output, node-by-node progress and step counts, live latent previews (ComfyUI websocket, `preview_method: auto` sent with each prompt), and engine stages (still / animate / encode) posted by the Python bridge to `/live/ingest`.
  - UI: Stop Services, Cancel Generation (ComfyUI `/interrupt` + queue clear; the engine aborts cleanly instead of falling back to a placeholder), and a Live drawer (preview, progress, stage chips, filterable log).
- **Config**: `GIFSTORY_COMFY_CONSOLE=1` for a visible console window; live previews/steps need Node.js 22+ (built-in WebSocket).
- **Status**: Verified against mock ComfyUI (websocket/SSE/preview), a fake ComfyUI process (start, log capture, stop, Ctrl+C cleanup) and the real PanelForge server booted through the bootstrap. **Not yet run on Windows with the real ComfyUI** - awaiting user confirmation.

## LAUNCHER-001 — Windows launch runs bootstrap restore and exits with `EADDRINUSE: 0.0.0.0:3000` (2026-12-16)

- **Symptom**: Running `Start-PanelForge.bat` prints `[bootstrap] App.tsx GIF Story Start toolbar ready ...`, `[bootstrap] Restoring server.ts ... Restarting...`, and then crashes with `Error: listen EADDRINUSE: address already in use 0.0.0.0:3000` (`Exit code 1`).
- **Evidence / Root cause**:
  1. Local `C:\PanelForge\server.ts` still contained the legacy `Temporary bootstrap` stub (`server.bootstrap-backup.ts`), which overwrote `server.ts` from older GitHub SHA `4574114f...` and spawned a child `tsx server.ts` process.
  2. Another `node.exe` / PanelForge instance was already listening on port `3000`, while `Start-PanelForge.bat` did not check or clear stale Node listeners on port `3000` before `call npm run dev` and `server.ts` had no `httpServer.on('error', ...)` handler.
- **Attempted fix (v1.6.91)**:
  - Updated `Start-PanelForge.bat` (`:open_browser`) to warn if `server.ts` contains `Temporary bootstrap` and to inspect TCP port `3000` before `npm run dev` — automatically stopping stale `node` listeners on port `3000` or aborting cleanly with the conflicting process name/PID if held by another app.
  - Added an `httpServer.on('error', ...)` handler in `server.ts` to log a clear port-in-use message and exit cleanly instead of throwing an unhandled `EventEmitter` exception.
- **Affected files**: `Start-PanelForge.bat`, `server.ts` (`v1.6.91`).
- **Status**: **Attempted / unconfirmed** — awaiting user syncing the updated files into `C:\PanelForge` (replacing the old bootstrap `server.ts`) and re-testing `Start-PanelForge.bat` on Windows.

## APP-001 — Browser opens `http://localhost:3000` with title and dark background, but UI is completely blank (2026-12-16)

- **Symptom**: After syncing updated files into `C:\PanelForge`, `http://localhost:3000` loads `index.html` (`PanelForge Telemetry` tab title and dark `#0A0C10` canvas) with an empty blank screen and no error banner.
- **Evidence / Root cause**: `src/App.tsx` in the repository was still the truncated 493-line stub ending in `return null;` (`// NOTE: remainder of App.tsx continues unchanged from repository main...`). Previously, the legacy `server.ts` bootstrap stub had masked this by downloading `4ec96918335ce0f90cbd81ce8dc61f96138e2273/src/App.tsx` at server startup; once `server.ts` was updated to the real server, `src/App.tsx` remained `return null;` so React mounted nothing.
- **Attempted fix (v1.6.92)**: Restored the full 989-line `src/App.tsx` (via `scripts/fix-app-gif-toolbar.mjs` from commit `4ec96918335ce0f90cbd81ce8dc61f96138e2273`, preserving `GifStoryServicesToolbar` and `JinkyServiceWorkspace` routing).
- **Affected files**: `src/App.tsx` (`v1.6.92`).
- **Status**: **Attempted / unconfirmed** — awaiting user copying the restored `src/App.tsx` into `C:\PanelForge\src\App.tsx` and confirming the UI renders in the browser.

## VOICE-001 — Jinky runs and shows sidecar online, but does not speak and Voice Mode started off (2026-12-16)

- **Symptom**: After loading Jinky (`llama-server.exe` `Ready`), the user still had to click `Voice Mode` manually, and Jinky still did not speak; the Local Voice Sidecar card showed green `Online` alongside small text `Install Python packages: pip install kokoro-onnx faster-whisper numpy`.
- **Evidence / Root cause**:
  1. `tools/jinky_voice_sidecar.py` reported `ttsReady: false` (`kokoro_onnx` / `numpy` not installed in the resolved `python` interpreter — user synced updated files without re-running `Install-PanelForge.bat`, or packages lived in another Python such as `py -3`), yet `JinkyServiceWorkspace.tsx` displayed green `Online` instead of an amber setup warning and had no in-app installer button.
  2. `readStoredVoiceMode()` defaulted `voiceMode` to `false` and persisted `'false'` to `localStorage` on first visit, forcing users to press `Voice Mode` manually even after starting Jinky.
- **Attempted fix (v1.6.93)**:
  - Defaulted `voiceMode` to ON (`panelforge.jinky.voice-mode.v2 !== 'false'`) and ensured the CPU voice sidecar auto-starts whenever Jinky LLM is already active/loading (respecting manual stop).
  - Updated `server.ts` to probe `JINKY_VOICE_PYTHON` / `.venv-voice` / `venv` / `python` / `py -3` for `kokoro_onnx` and added `POST /api/jinky/voice/install` (`pip install --upgrade kokoro-onnx faster-whisper numpy` + automatic sidecar restart).
  - Updated `JinkyServiceWorkspace.tsx` to show an amber `Setup required` state when `!ttsReady` with one-click **Install Voice Packages** and **Test Voice** buttons, and updated `Install-PanelForge.bat` (`[5b/7]`) with `py -3` fallback and strict post-install import verification.
- **Affected files**: `server.ts`, `src/utils/jinkyVoice.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `Install-PanelForge.bat` (`v1.6.93`).
- **Status**: **Confirmed fixed** together with **VOICE-002** (`Install Voice Packages` installed Python packages and user confirmed live Kokoro speech playback on Windows: `"ok she is talking now"`).

## VOICE-002 — `/api/jinky/tts` and `/api/jinky/stt` silently abort before calling sidecar on Node 18+/22+/26+; no inline install/test feedback (2026-12-16)

- **Symptom**: After clicking `Install Voice Packages` (`Test Voice` button appeared), clicking `Test Voice` or sending a prompt produced no speech audio and no visible error; user also saw no visible progress/result feedback inside the Local Voice Sidecar card during install.
- **Evidence / Root cause**:
  1. Both `POST /api/jinky/tts` and `POST /api/jinky/stt` in `server.ts` attached `req.on('close', abortUpstream)`. On Node.js 18+/22+/26+ (user running Node v26.14.0), once `express.json()` finishes reading the JSON body, `req` immediately emits `'close'` while `res.writableEnded` is still `false`. That invoked `controller.abort()` before `fetch(sidecar/tts)` completed, and `if (controller.signal.aborted) return;` exited the handler without sending an HTTP response (leaving browser `fetch('/api/jinky/tts')` hanging with zero audio or error).
  2. `notice` was only rendered below the prompt composer at the bottom of the workspace, off-screen when interacting with the top Local Voice Sidecar card.
- **Attempted fix (v1.6.94)**:
  - Replaced `req.on('close', abortUpstream)` with `res.on('close', abortUpstream)` / `res.off('close', abortUpstream)` on `/api/jinky/tts` and `/api/jinky/stt`, added distinct `clientDisconnected` and `timedOut` flags (returning HTTP `504`/`503` instead of hanging), and logged upstream failures to `DebugLog`.
  - Added inline `voiceCardFeedback` inside the Local Voice Sidecar card showing pip install progress/result, `Test Voice` synthesis status, and any TTS/playback errors directly next to the controls.
- **Affected files**: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx` (`v1.6.94`).
- **Status**: **Confirmed fixed** — user synced `v1.6.94` to `C:\PanelForge` and confirmed Kokoro speech playback works (`"ok she is talking now"`).

## GIF-STORY-005 — Separate `Live` preview/log drawer above workspace; LTX-Video preview panel appeared stuck on still frame (2026-12-16)

- **Symptom**: In GIF Story, clicking `Generate Panel` auto-opened a separate `Live` preview + console log panel above the workspace, while the original preview output panel sat paused on frame 0 even after LTX-Video finished (`media_type: "video"`, `3.04s`), leaving the user unsure whether the preview updated to the animated LTX-Video clip.
- **Evidence / Root cause**:
  1. `GifStoryServicesToolbar.tsx` auto-opened `GifStoryLiveDrawer` (separate 320px preview + log panel) instead of routing live previews and stage progress into `GifStoryStudio.tsx`'s main Program Monitor.
  2. In `GifStoryStudio.tsx`, the `<video>` element only passed `autoPlay={playing}` on initial mount with no `videoRef` or `.play()`/`.pause()`/`playbackRate`/`currentTime` sync — so when a panel mounted while `playing` was `false`, clicking **Play** advanced `playheadSec` while keeping `<video>` frozen on frame 0.
  3. `activeSegment` used `playheadSec >= s.start && playheadSec <= s.end`, locking to Panel 1 at exact boundary transitions (`playheadSec = seg.end`), and `handleGenerateFromPrompt` did not advance `playheadSec` or auto-play newly generated LTX-Video panels.
- **Attempted fix (v1.6.96)**:
  - Removed `GifStoryLiveDrawer` and the `Live` toggle from `GifStoryServicesToolbar.tsx` so it stays a compact single-row toolbar (`AI` status, `Start`/`Stop`, `Cancel`, inline stage summary).
  - Wired `useGifStoryLive` directly into `GifStoryStudio.tsx`'s original Monitor Frame Stage (showing live still/ComfyUI sampling previews, `Still` / `LTX Animate` / `MP4` stage badges, step progress bar, elapsed time, and Cancel inside the original preview panel).
  - Emitted the finished Stage 1 still URL (`_emit("preview", ...)` in `ai_engine.py`, handled in `gif-story-services.ts`) so the original monitor updates smoothly from Stage 1 still -> live LTX denoising -> final MP4.
  - Added `videoRef` + full HTML5 `<video>` play/pause/`playbackRate`/`currentTime` + Ping-Pong loop sync, fixed `activeSegment` boundary matching, added auto-jump & auto-play on generated `video` panels, and added truthful `LTX-Video MP4 · Playing/Paused` / `Still Image` media badges plus timeline `LTX MP4` / `STILL` tags.
- **Affected files**: `gif-story-maker/backend/ai_engine.py`, `gif-story-services.ts`, `server.ts`, `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (`v1.6.96`).
- **Status**: **Attempted / unconfirmed** — awaiting user syncing updated files to `C:\PanelForge` and confirming live generation + LTX playback in the original preview panel.

## GIF-STORY-006 — ComfyUI rejects `Wan T2V` + `RIFE 2x` on `RIFE VFI` node `21` (`torch_compile`, `dtype`, `batch_size` missing) and banner labels procedural fallback as still image (2026-12-16)

- **Symptom**: Running GIF Story with `Wan2_1-T2V-1_3B_fp8_e4m3fn` and `RIFE 2x` (`v47`) triggered a ComfyUI HTTP 400 validation error on node `21`: `"node_errors": {"21": {"errors": [{"type": "required_input_missing", "details": "torch_compile"}, {"type": "required_input_missing", "details": "dtype"}, {"type": "required_input_missing", "details": "batch_size"}]}}`, causing the generator to fall back to a procedural canvas placeholder while displaying `"Panel created as a still image - animation skipped: ..."` in the warning banner.
- **Evidence / Root cause**:
  1. In `_try_comfyui_wan_t2v` (`gif-story-maker/backend/ai_engine.py`), node `21` is `RIFE VFI` (`ComfyUI-Frame-Interpolation`). `_maybe_attach_rife_vfi` built a fixed 7-key input dict (`ckpt_name`, `frames`, `clear_cache_after_n_frames`, `multiplier`, `fast_mode`, `ensemble`, `scale_factor`) without checking ComfyUI `/object_info/RIFE VFI` for newer required inputs (`torch_compile`, `dtype`, `batch_size`).
  2. In `GifStoryStudio.tsx` (`handleGenerateFromPrompt`), any panel warning without a video path used the prefix `"Panel created as a still image - animation skipped: "`, even when `ai_provider` indicated procedural fallback after an upstream Wan T2V failure.
- **Attempted fix (v1.6.100)**:
  - Added `_fill_required_defaults(info, inputs, candidates)` in `gif-story-maker/backend/ai_engine.py` to query ComfyUI `/object_info/<Node>` live required inputs, populate any missing required fields from node defaults / first combo choices / type defaults, and force `torch_compile` disabled (`False`/`off`/`disable`) to avoid Windows Triton compilation failures.
  - Updated `_maybe_attach_rife_vfi` and loader/conditioning builders (`UNETLoader`, `UnetLoaderGGUF`, `CLIPLoader`/`CLIPLoaderGGUF`, `DualCLIPLoader`/`DualCLIPLoaderGGUF`, `VAELoader`, `LTXVImgToVideo`, `WanImageToVideo`, `EmptyHunyuanLatentVideo`) to apply `_fill_required_defaults`.
  - Updated `GifStoryStudio.tsx` to prefix procedural fallback warnings with `"ComfyUI generation failed (procedural fallback shown): "`.
- **Affected files**: `gif-story-maker/backend/ai_engine.py`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (`v1.6.100`).
- **Status**: **Attempted / unconfirmed** — `py_compile`, `npm run lint`, and `npm run build` passed; awaiting user sync to `C:\PanelForge` and live Wan T2V + RIFE 2x test.

## GIF-STORY-007 — Heavy models (Wan 2.1 14B / Flux) cause multi-minute step slowdowns on 8 GB GPUs due to Stage 1->2 VRAM retention & system RAM offload (2026-12-16)

- **Symptom**: `SDXL + LTX-Video` runs cleanly with no slowdown, whereas switching to heavier models (such as `Juggernaut-XL` -> `wan2.1-i2v-14b-480p-Q4_K_M`) takes ~7+ minutes for just 6/20 steps while ComfyUI logs `loaded partially; 3738.93 MB usable, 3624.86 MB loaded, 7318.37 MB offloaded` on an 8 GB RTX 3070 Ti.
- **Evidence / Root cause**:
  1. `generate_panel_media` (`gif-story-maker/backend/ai_engine.py`) did not call `/free` (`unload_models`) between Stage 1 (Still, e.g. 6.5 GB SDXL) and Stage 2 (Video), leaving ~4+ GB of VRAM occupied/fragmented (`3,738 MB usable` out of `8,192 MB`), and `DEFAULT_COMFY_SETTINGS.pre_purge_vram` defaulted to `false`.
  2. 14B parameter Wan models (`~10.9 GB` even at Q4_K_M) exceed 8 GB physical VRAM, forcing ComfyUI to stream ~7.3 GB of weights across system RAM/PCIe every sampler step—compounded by default `720px / 3s / 20 steps` presets and picking `14B` ahead of `1.3B` models.
  3. Fallback `main.py` spawning in `gif-story-services.ts` passed `--lowvram` unconditionally, and `POST /comfyui/free` returned `{ ok: true }` without `purged: true`, causing manual VRAM Purge clicks to log a warning banner.
- **Attempted fix (v1.6.101)**:
  - Added `_get_gpu_vram_mb()` and inter-stage `/free` VRAM purging (with 0.45s CUDA settle pause) inside `gif-story-maker/backend/ai_engine.py` so Stage 1's still model is unloaded before Stage 2 (`wan_i2v` / `ltxv` on <=10 GB GPUs or when `pre_purge_vram` is enabled).
  - Defaulted `pre_purge_vram` to `true`, tuned Wan/Flux presets for <=10 GB GPUs (preferring `1.3B`/`5B`, `Q4`/`Q5`/`fp8`, `512px`, `2s`, `10–12 steps`, and auto-matching installed speed LoRAs like `lightx2v`/`causvid`), and added a live **GPU VRAM Fit & Speed Advisory** banner + **Optimize for 8 GB GPU** button inside `ComfyModelsModal.tsx`.
  - Updated `gif-story-services.ts` to warn clearly in the Live Action Feed whenever ComfyUI reports `>= 1500 MB` system RAM offload, removed hardcoded `--lowvram` from fallback `main.py` launch, and added `purged: true` to `POST /comfyui/free`.
- **Affected files**: `gif-story-maker/backend/ai_engine.py`, `gif-story-services.ts`, `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (`v1.6.101`).
- **Status**: **Attempted / unconfirmed** — `py_compile`, `npm run lint`, and `npm run build` passed; awaiting user sync to `C:\PanelForge` and live test with Wan / Flux on RTX 3070 Ti.

## GIF-STORY-008 — `Animating with Wan I2V` stayed stuck at `Worked for 71m 16s` after ComfyUI finished, with no measured `it/s` readout (2026-12-16)

- **Symptom**: After ComfyUI logged `Prompt executed in 00:15:56` / `Prompt finished in 956.6s`, the GIF Story Monitor overlay, top toolbar, and Live Action Feed stayed stuck in active running state (`Worked for 71m 16s` / `Animating with Wan I2V` + Cancel spinner) indefinitely, and neither GIF Story nor PanelForge Render Studio showed measured `it/s` or step ETA.
- **Evidence / Root cause**:
  1. In `gif-story-maker/backend/ai_engine.py`, `ANIM_TIMEOUT_SEC` was `900s` (below the `956.6s` Wan 2.1 14B 8 GB offload run), and in `server.ts`, `continue_panel` timed out at `900_000ms` (15 min) while leaving `gif-story-services.ts`'s `live.run.active = true` stuck whenever the Node bridge timed out, errored, or lost the final `stage("finalize", "done")` event.
  2. Clicking `Cancel` set `cancelling = true` without force-resetting an already dead/timed-out ComfyUI/Python run, and `monitorTimer` had no orphan-run watchdog.
  3. Neither `gif-story-services.ts` (ComfyUI WS `progress` node events) nor `PanelForgeRenderStudio.tsx` (`/sdapi/v1/progress`) tracked sliding-window step timestamps to compute real measured `it/s` (`s/it`) and remaining step ETA.
- **Attempted fix (v1.6.102)**:
  - Raised `STILL_TIMEOUT_SEC` (`300 -> 600`) & `ANIM_TIMEOUT_SEC` (`900 -> 2400`) in `gif-story-maker/backend/ai_engine.py`, added frame-download/FFmpeg encode diagnostics and explicit `_stage("finalize", "done", ...)`, and raised `continue_panel` (`900s -> 2700s`) / `batch_storyboard` (`3600s -> 5400s`) in `server.ts`.
  - Wired `notifyBridgeStarted`/`notifyBridgeFinished` in `gif-story-services.ts` and `server.ts` so `live.run.active` always clears cleanly on bridge exit/timeout/error, added `POST /api/gif-story/live/reset` (**Force Reset** UI button when `cancelling`), and added orphaned-run auto-recovery in `monitorTimer` when ComfyUI queue is idle (`running=0`, `pending=0`).
  - Added measured sliding-window `iterPerSec`, `secPerIter`, and `stepEtaSec` tracking in `gif-story-services.ts` (surfaced in `useGifStoryLive.ts`, `GifStoryStudio.tsx`, `MonitorLiveFeed.tsx`, and `GifStoryServicesToolbar.tsx`) plus `POST /api/local-sd/progress` 800 ms polling with real `it/s` & ETA in `PanelForgeRenderStudio.tsx`.
- **Affected files**: `gif-story-maker/backend/ai_engine.py`, `gif-story-services.ts`, `server.ts`, `gif-story-maker/frontend/src/useGifStoryLive.ts`, `gif-story-maker/frontend/src/api.ts`, `gif-story-maker/frontend/src/components/MonitorLiveFeed.tsx`, `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `src/components/vector/PanelForgeRenderStudio.tsx` (`v1.6.102`).
- **Status**: **Attempted / unconfirmed** — awaiting Windows sync and runtime confirmation during a Wan I2V / SDXL generation.

## LOGS-001 — LHM default threshold alerts flood `Debug Log` (`176 err / 24 warn`) while background FFmpeg/GIF Story events are missing (2026-12-16)

- **Symptom**: `DebugLogBar` saturated at `200/200 (176 err · 24 warn)` with `[LHM] [sensors] CRITICAL threshold triggered on lhm.sensor...ethernet.2.throughput.upload.speed` and `used.space.instance-2`, masking real logs, while FFmpeg scene splitting, audio muxing, renders, and ComfyUI events did not appear in the Debug Log.
- **Evidence / Root cause**:
  1. `extractDiscoveredBridgeSensors` in `src/engine/telemetryEngine.ts` fell back to `max = 100` for unrecognized units (`KB/s`, `MB/s`, `B/s`) and assigned `85% / 97%` warn/crit thresholds to every discovered `lhm.*` sensor (including network throughput, cumulative `Data` counters, storage `Used Space`, clocks, voltages, and fans). `App.tsx` then forwarded every threshold state change via `pushWorkspaceActivity` -> `reportClientDebugLog`.
  2. `DebugLogSubsystem` lacked `'GIF Story / ComfyUI'` and `'FFmpeg Export'`, ring buffer capped at `200`, and `gif-story-maker/backend/ffmpeg_engine.py` / `server.ts` did not emit FFmpeg or ComfyUI events into the Debug Log.
- **Attempted fix (v1.6.102)**:
  - Added `disableDefaultAlerts?: boolean` to `SensorDefinition` (`src/types/telemetry.ts`) and disabled default auto-alerts on noisy `lhm.*` throughput, cumulative `Data`, `Used Space`, clocks, voltages, fans, and unknown units in `src/engine/telemetryEngine.ts` (while keeping temperatures, % load, and custom user `SensorThresholdRule` rules active).
  - Added `'GIF Story / ComfyUI'` & `'FFmpeg Export'` subsystems (`server.ts`, `src/utils/debugLog.ts`, `src/components/debug/DebugLogBar.tsx`), raised ring buffer to `500`, routed ComfyUI/bridge lifecycle events via `gif-story-services.ts`, and instrumented `gif-story-maker/backend/ffmpeg_engine.py` (`split_video_scenes`, `mux_audio_track`, `RenderQueueManager`) + `server.ts` upload/stitch/storyboard/export handlers.
- **Affected files**: `src/types/telemetry.ts`, `src/engine/telemetryEngine.ts`, `src/utils/debugLog.ts`, `src/components/debug/DebugLogBar.tsx`, `server.ts`, `gif-story-services.ts`, `gif-story-maker/backend/ffmpeg_engine.py` (`v1.6.102`).
- **Status**: **Attempted / unconfirmed** — awaiting Windows sync and runtime verification.


## MUSIC-001 — Phase 20 Music Studio engine execution and truthful capability boundaries (2026-12-17)

- **Observed state**: The Music Studio workspace exposed seven modes and three engine labels, but the original UI only checked ACE-Step health/model inventory. AudioCraft and Demucs generation were not wired to a backend job lifecycle.
- **Evidence / root cause**: The existing music-studio-services.ts only exposed a read-only ACE-Step /health and /v1/model_inventory proxy. The existing music-studio-engine.py provided offline MusicGen/AudioGen and Demucs worker commands but no Express endpoints, model inventory UI, job status, cancellation, or output delivery.
- **Implementation attempt (v1.6.108)**: Added local model inventory, offline worker execution, import storage, sequential heavy-job guard, job status/log polling, cancellation, WAV delivery, MusicGen/AudioGen UI controls, Demucs stem workflow, and Help/documentation updates. ACE-Step singing now uses the local asynchronous release_task/query_result API. The AI Lyrics Generator is now connected to the configured local Jinky/llama-server model; cover, extend and region-edit task workflows remain pending.
- **Affected files**: music-studio-services.ts, src/components/musicStudio/MusicStudioWorkspace.tsx, server.ts, src/utils/debugLog.ts, src/data/featureCatalog.ts, PROJECT_FEATURE_CATALOG.md, README.md, BUILD_ROADMAP.md, .env.example, .gitignore.
- **Hardware refinement**: The existing worker now routes 1.5B MusicGen Medium and AudioGen Medium models to CPU by default on the 8 GB profile; MusicGen Small may use CUDA. AudioCraft's official AudioGen guide specifies a 16 GB GPU target for the Medium model.
- **Status**: **Implemented in source / unverified at runtime**. npm lint/build, Python package/checkpoint detection, mocked endpoint/worker tests and Windows GPU runtime verification remain pending. Do not treat as confirmed until validation is performed.


## MUSIC-002 — Music Studio Song Cover, Extend and Edit modes were visible but not executable (2026-12-17)

- **Symptom**: Song Cover, Extend and Edit appeared in the Music Studio mode selector but were explicitly disabled; the backend accepted only lyrics-based ACE-Step `text2music` jobs.
- **Evidence / root cause**: `src/components/musicStudio/MusicStudioWorkspace.tsx` displayed unavailable-mode copy and omitted source-track/time-range controls. `music-studio-services.ts` only submitted singing requests and did not pass source audio paths or task types to `/release_task`.
- **Implementation attempt (v1.6.109)**: Added local-only ACE-Step task routing for `cover`, `complete` and `repaint`. Cover/repaint pass an imported source as `src_audio_path`; continuation passes it as `reference_audio_path`. Added source-track selection, cover-strength control, continuation duration and repaint start/end inputs, request validation, task lifecycle logging, and output WAV registration. Updated in-app help, master catalog, README and roadmap.
- **API contract**: ACE-Step 1.5 documents `task_type` values including `cover`, `complete` and `repaint`, and documents `src_audio_path`, `reference_audio_path`, `audio_cover_strength`, `repainting_start` and `repainting_end`. See the upstream API documentation linked in the phase record.
- **Status**: **Implemented in source / unverified at runtime**. TypeScript lint/build, endpoint tests, real ACE-Step task acceptance, audio playback, cover quality, continuation boundaries and repaint preservation remain pending. Do not describe these workflows as runtime-confirmed until tested on Windows.


## MUSIC-003 — Music Studio Track Library was session-only and generated outputs could not be reused as source tracks (2026-12-17)

- **Symptom**: The Track Library was held only in React state. Reopening Music Studio lost the visible track list even though imported/generated audio remained on disk. Source-audio modes and Demucs also depended on the current session's in-memory track entries.
- **Evidence / root cause**: `MusicStudioWorkspace.tsx` created object URLs and populated the library only during the current mount/job lifecycle. `music-studio-services.ts` had no local track discovery or guarded persistent-file playback endpoint.
- **Implementation attempt (v1.6.110)**: Added loopback-only `GET /api/music-studio/tracks` discovery for imported/generated/stem folders, a guarded file-serving endpoint that accepts only files within Music Studio storage, startup library hydration, stable local playback URLs, refresh after job completion, and reuse of discovered track paths for ACE-Step cover/complete/repaint and Demucs. The file-serving guard resolves real paths and rejects symlinks escaping the Music Studio storage root. Updated in-app Help, master catalog, README and roadmap.
- **Status**: **Implemented in source / unverified at runtime**. Verify persistence after workspace reload/restart, local file playback, imported/generated source selection, and path traversal rejection during final Windows validation.


## MUSIC-004 — Music Studio musical controls lacked the approved preset catalog and explicit instrumental routing (2026-12-17)

- **Symptom**: Text to Song exposed free-text genre, mood and tempo fields, had no vocal-style selector, and relied on users to infer instrumental routing from engine selection.
- **Evidence / root cause**: The Phase 20 roadmap specifies 24 genre, 16 mood, 12 voice and 8 tempo presets plus an Instrumental toggle. The workspace did not expose those controls.
- **Implementation attempt (v1.6.111)**: Added 24 genre, 16 mood, 12 vocal-style and 8 BPM presets. Added Instrumental-only routing that clears lyrics, switches to automatic MusicGen routing, and prevents the ACE-Step singing branch from being selected. `Surprise Me` does not get sent as a literal vocal instruction. Follow-up source review also corrected the Text to Song enable condition so a lyrics-only ACE-Step request can start without requiring redundant prompt text. Updated in-app Help, master feature catalog, README and roadmap.
- **Status**: **Implemented in source / unverified at runtime**. Verify preset selection, ACE-Step vocal-style handling, Instrumental-to-MusicGen routing and 8 GB hardware defaults during final Windows validation.


## MUSIC-005 — Text to Song lacked the approved Basic and Expert workspaces (2026-12-17)

- **Symptom**: Text to Song exposed one flat control surface instead of the approved Basic and Expert modes.
- **Evidence / root cause**: Phase 20's roadmap explicitly lists Text to Song (`Basic` & `Expert`), but the workspace did not provide a mode switch or progressively disclosed advanced controls.
- **Implementation attempt (v1.6.112)**: Added Basic/Expert mode selection. Basic presents the common prompt, musical presets, instrumental toggle, lyrics and duration. Expert additionally exposes engine/model selection, vocal detail, negative style, guidance and temperature. Updated in-app Help, master catalog, README and roadmap.
- **Follow-up correction**: Returning to Basic resets engine selection to Automatic so hidden Expert-only engine choices cannot silently block Basic generation.
- **Status**: **Implemented in source / unverified at runtime**. Verify mode switching, retained control values and both generation routes during final Windows validation.


## PLAN-001 — Video Studio deferred to final implementation stage due to hardware limits (2026-12-17)

- **Decision**: The user explicitly directed that Video Studio be the last feature implemented and remain on standby. Current hardware makes long-video production difficult, so the architecture must be discussed in depth before implementation.
- **Execution order**: Keep the original Phase 19 identifier for traceability, but move its implementation to after all other project phases. Do not start Video Studio coding, install video dependencies, download video models, or enable its workflows while it is on standby.
- **Hardware baseline**: RTX 3070 Ti 8 GB VRAM + Ryzen 5 5600X. This is a planning baseline, not a claim that any proposed model or duration is safe.
- **Mandatory design review**: Measure VRAM/RAM and disk peaks; define short-clip limits; plan long-video segmentation, resumable rendering and stitching; set resolution/FPS/frame-count ceilings; evaluate sequential model loading, CPU fallback/offload and interpolation costs; add preflight estimates and CUDA OOM recovery. Defaults must be based on measured results, not assumptions.
- **Next stage**: Phase 21 Voice Audio Generation (`UnifiedAudioDeck` — Bark + XTTS v2) is the next requirements-review stage. It is not marked approved for implementation; review licensing, local availability, resource use, sequential engine operation and local-only voice sample handling first.
- **Status**: **Video Studio deferred / final stage. Phase 21 review next.** No Video Studio dependencies or models were installed or downloaded as part of this decision.


## PLAN-002 — Phase 21 voice-engine selection requires hardware and licence review (2026-12-17)

- **Review scope**: Begin the next planned stage, Phase 21 `UnifiedAudioDeck` (Bark + XTTS v2), without treating the proposed engines as approved for installation or implementation.
- **Repository evidence**: Existing Jinky conversation voice support is already present: `tools/jinky_voice_sidecar.py` runs Kokoro ONNX TTS and Faster-Whisper STT on CPU; `src/utils/jinkyVoice.ts` implements streaming sentence playback/microphone capture; `src/components/jinky/JinkyServiceWorkspace.tsx` exposes the existing Jinky Voice Mode. Recursive repository inspection found no Bark or XTTS implementation. The standalone `UnifiedAudioDeck` remains unbuilt.
- **Bark findings**: Official Suno documentation states MIT licensing/commercial availability, around 12 GB VRAM for the full model, and small-model/CPU-offload settings for lower-VRAM cards. Typical generations are around 13–14 seconds; Bark does not support custom voice cloning. Treat it as an expressive short-segment engine, not a proven long-form narration engine. Source: https://github.com/suno-ai/bark
- **XTTS v2 findings**: Model weights are under the Coqui Public Model License (CPML), which limits model and output use to non-commercial purposes. Source: https://huggingface.co/coqui/XTTS-v2/blob/main/LICENSE.txt and https://coqui.ai/cpml.txt. Do not select XTTS unless the user's intended use is compatible with this restriction; otherwise evaluate an alternative with suitable terms.
- **Hardware baseline**: RTX 3070 Ti 8 GB VRAM + Ryzen 5 5600X. Proposed policy is one heavy voice engine at a time, no simultaneous Bark/XTTS GPU residency, measured CPU fallback/offload and memory tests, short-chunk generation with resumable stitching, and Kokoro CPU as the existing lightweight fallback.
- **Privacy/safety**: Keep voice samples and voice-library metadata local. Voice cloning requires explicit user action and must not upload or share reference samples automatically.
- **Status**: **Requirements review in progress; no Phase 21 implementation, dependency installation, model download or model selection approved yet.** User confirmation is needed on whether XTTS's non-commercial restriction is acceptable or whether all selected engines must permit commercial use.


## PLAN-003 — Project-wide licensing, attribution and rights visibility (2026-12-17)

- **Requirement:** User requested recommended licences for PanelForge and clear warnings where a feature/model is restricted to non-commercial use, plus licence documentation linked from relevant features.
- **Decision:** PanelForge-owned source code uses MIT; original project documentation uses CC BY 4.0. Third-party components retain their own terms. This does not grant commercial rights to model weights, voices, fonts, datasets or generated outputs.
- **Evidence:** GitHub's licensing guidance explains that a public repository without a licence does not grant general reuse rights. Official Bark documentation identifies MIT; XTTS v2 uses CPML with non-commercial restrictions.
- **Implemented documentation foundation (v1.6.115):** Added root `LICENSE`, documentation licence, model/engine register, third-party notices, output/content rights, privacy/data handling and security policy. Linked the material from README and master feature catalogue; added Help reference and roadmap requirements.
- **Outstanding audit:** Exact revisions and terms for existing Kokoro assets, Faster-Whisper stack, ACE-Step, AudioCraft/MusicGen/AudioGen, Demucs weights, SD/SDXL/FLUX/Wan/LTX assets, Qwen models, fonts, binaries, extensions and transitive npm dependencies are not all verified. They remain labelled Unverified in the register.
- **Outstanding implementation:** Add actual in-app licence status metadata and mandatory pre-download/pre-activation warnings to model pickers and generation flows. This documentation commit does not claim those runtime controls already exist.
- **Dependencies/downloads/transfers:** None added or downloaded. No Gina_AI files, environments or models copied or modified.
- **Status:** Documentation foundation committed; full artefact audit and runtime warning UI remain open.


## LIC-001 — Runtime model licence warnings and conservative unknown handling

- **Observed gap:** v1.6.115 established the licence documentation and Help references, but selected local models were not yet shown a licence status in the workspaces.
- **Evidence / scope:** Image Studio selects checkpoints, UNET/GGUF models, CLIP encoders, VAEs and LoRAs; GIF Story selects still/video ComfyUI artefacts; Music Studio selects AudioCraft or ACE-Step models.
- **Attempted fix (v1.6.116):** Added `src/utils/modelLicensing.ts` with exact-identifier-only known entries and an Unverified default, plus `src/components/common/ModelLicenseNotice.tsx`. Wired warnings into Image Studio's Model tab, GIF Story's ComfyUI model settings modal and Music Studio's active engine/model surface. Updated in-app Help and licence/roadmap documentation.
- **Status:** Implemented in GitHub source; not build-tested or runtime-confirmed. Existing exact model revisions and hashes remain unaudited. Download/import interception and mandatory generation acknowledgement are not yet implemented. Do not mark this issue confirmed until tested on the user's Windows installation.

## DOC-ARCH-001 — Master exact-source archive append failed for large archive file

- **Observed symptom:** The attempt to append the v1.6.116 exact snapshots to the 8.29 MB `PROJECT_CODE_CHANGE_ARCHIVE.md` failed at the GitHub connector transport layer (`error reading a body from connection`); no successful commit was returned for that master-archive update.
- **Evidence / root cause:** The existing master archive is approximately 8.29 million characters. The full-file replacement request failed; the cause is recorded as a connector/payload limitation hypothesis, not a confirmed GitHub API limit.
- **Workaround attempted:** Created and refreshed `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.116.md`, containing the complete exact snapshots for all source, Help and project-record files changed in v1.6.116.
- **Status:** Versioned exact archive is committed. The required append to the master `PROJECT_CODE_CHANGE_ARCHIVE.md` remains outstanding and must not be represented as complete. Revisit with a Git-data workflow that can safely preserve the existing blob without sending the entire multi-megabyte file through the contents updater.
```

## PHASE_DELIVERY_LOG.md

```text
# Phase delivery log

See repository history for prior phases. Current batch appended below.

## Uncommitted / current batch — v1.6.87 (2026-12-15) GIF Story Start Services

### Intent
Add a one-click **Start GIF Story Services** control that launches Gina ComfyUI so GIF Story stops using procedural fallback when diffusion is available.

### Files in this batch
- `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx` (created)
- `gif-story-maker/frontend/src/api.ts` (startServices / getServicesStatus)
- `src/App.tsx` (wired toolbar; self-healed by server bootstrap if truncated)
- `server.ts` (bootstrap: restores ComfyUI service routes + App toolbar on launch)
- `gif-story-maker/.env` / `.env.example` (Gina ComfyUI paths)
- `scripts/fix-app-gif-toolbar.mjs`, `scripts/fix-panel-forge.bat`, `scripts/apply-gif-story-services.mjs`, `scripts/RESTORE_GIF_STORY_SERVICES.md`
- `PROJECT_CHANGELOG.md` entry v1.6.87 (pending full archive append on next local sync)

### Status
Pushed to GitHub `main`. Runtime confirmation still required from user (button starts ComfyUI; Generate Panel uses real diffusion).

## Uncommitted / current batch — v1.6.88 (2026-12-16) Jinky Local Voice (Kokoro TTS + Whisper STT, CPU-only)

### Intent
Integrate local CPU-pinned Kokoro TTS (`bf_emma`, `en-gb`, `models/voice/kokoro-v1.0.onnx`, `models/voice/voices-v1.0.bin`) and future-proof `faster-whisper` (`base`, `int8`) STT into Jinky Local Inference with sentence-by-sentence streaming, `<think>` stripping, instant interruption (`Stop`, `Clear`, `Escape`, new turn), and `USE_MIC` silence detection.

### Files in this batch
- `tools/jinky_voice_sidecar.py` (created)
- `src/utils/jinkyVoice.ts` (created)
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `.gitignore` (modified — ignores `models/`)
- `.env.example` (modified)
- `Install-PanelForge.bat` (modified — Python pip voice packages only)
- `Start-PanelForge.bat` (modified — optional CPU sidecar startup)
- `DEPENDENCIES_AND_DOWNLOADS.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (created/updated)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; build/lint/py_compile verification run in workspace. Live Windows Kokoro TTS playback and Whisper microphone capture pending host confirmation (model weights under `models/` remain untracked).

## Uncommitted / current batch — v1.6.89 (2026-12-16) Auto-Start Jinky CPU Voice Sidecar & Persist Voice Mode

### Intent
Automatically start the CPU-only Jinky voice sidecar on app/server load and persist the user's Voice Mode toggle across reloads.

### Files in this batch
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `.env.example` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` and `npm run build` verified.

## Uncommitted / current batch — v1.6.90 (2026-12-16) Start Voice Sidecar With Jinky LLM Start/Stop

### Intent
Start the CPU voice sidecar only when the user selects/loads an LLM model and starts Jinky (and stop it when Jinky stops), rather than on app boot or page load.

### Files in this batch
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `Start-PanelForge.bat` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` and `npm run build` verified.

## Uncommitted / current batch — v1.6.91 (2026-12-16) Launcher Port 3000 Pre-Flight & `EADDRINUSE` Guard

### Intent
Prevent `Start-PanelForge.bat` from crashing on `EADDRINUSE: 0.0.0.0:3000` when an older PanelForge `node` process is still holding port `3000`, warn if a stale bootstrap `server.ts` is present, and handle `httpServer` bind errors cleanly in `server.ts`.

### Files in this batch
- `Start-PanelForge.bat` (modified)
- `server.ts` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` and `npm run build` verified; Windows runtime test pending host sync.

## Uncommitted / current batch — v1.6.92 (2026-12-16) Restore Full `src/App.tsx` (Fix Blank Screen)

### Intent
Fix the blank browser screen at `http://localhost:3000` caused by `src/App.tsx` still containing the legacy truncated `return null;` stub.

### Files in this batch
- `src/App.tsx` (modified — restored full 989-line shell with `GifStoryServicesToolbar` & `JinkyServiceWorkspace`)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` and `npm run build` verified; Windows browser confirmation pending host sync.

## Uncommitted / current batch — v1.6.93 (2026-12-16) Auto-Enable Voice Mode, Python Probe & One-Click Voice Package Install

### Intent
Start Voice Mode automatically (`true` by default), truthfully report missing `kokoro-onnx`/`numpy` Python packages instead of green `Online`, probe multiple Python interpreters (`python` / `py -3` / `.venv-voice`), and provide a one-click **Install Voice Packages** + **Test Voice** button in Jinky.

### Files in this batch
- `server.ts` (modified)
- `src/utils/jinkyVoice.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `Install-PanelForge.bat` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` and `npm run build` verified; Windows voice package install & playback test pending host sync.

## Uncommitted / current batch — v1.6.94 (2026-12-16) Fix `/api/jinky/tts` & `/api/jinky/stt` Premature Abort & Inline Voice Card Feedback

### Intent
Fix silent hanging of `/api/jinky/tts` and `/api/jinky/stt` caused by `req.on('close')` firing right after `express.json()` parses the body on Node 18+/22+/26+, and show install/test/error feedback directly inside the Local Voice Sidecar card.

### Files in this batch
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Confirmed working on Windows (`"ok she is talking now"`).

## Uncommitted / current batch — v1.6.95 (2026-12-16) Jinky UI Voice Selector, Speed, Volume & Playback Controls

### Intent
Expose Voice selector (populated from `voices-v1.0.bin`), Accent/Language selector, Speed slider (`0.70x`–`1.50x`), Volume slider (`0%`–`100%`), inline Stop, and Reset controls directly in Jinky's Local Voice Sidecar card with `localStorage` persistence.

### Files in this batch
- `tools/jinky_voice_sidecar.py` (modified)
- `server.ts` (modified)
- `src/utils/jinkyVoice.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified; Windows live UI control test pending host sync.

## Uncommitted / current batch — v1.6.96 (2026-12-16) Unified GIF Story Monitor Panel & Fixed LTX-Video Playback

### Intent
Eliminate the separate `Live` preview/log drawer above GIF Story so live ComfyUI still/LTX-Video progress runs inside the original preview output panel, and fix `<video>` playback/scrubbing/auto-play so generated LTX-Video clips animate unmistakably in place.

### Files in this batch
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-services.ts` (modified)
- `server.ts` (modified)
- `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified; Windows live GIF Story generation & playback test pending host sync.

## Uncommitted / current batch — v1.6.97 (2026-12-16) Full ComfyUI Model Discovery & Workflow Settings

### Intent
Expose ComfyUI checkpoints, UNET/GGUF diffusion models, single/dual CLIP encoders, VAEs, CLIP Vision, LoRAs, samplers/schedulers, and LTX-Video / Wan 2.1 / Wan 2.2 (I2V & T2V) engines directly inside GIF Story Studio.

### Files in this batch
- `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx` (created)
- `gif-story-services.ts` (modified)
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-maker/backend/bridge_cli.py` (modified)
- `gif-story-maker/backend/main.py` (modified)
- `gif-story-maker/frontend/src/types.ts` (modified)
- `gif-story-maker/frontend/src/api.ts` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified; Windows ComfyUI model discovery & Wan/SDXL/Flux/LTX generation test pending host sync.


## Uncommitted / current batch — v1.6.98 (2026-12-16) Full Gina GIF Studio Feature Port + Project-Wide Live Activity Logs

### Intent
Port all Gina-AI-Assistant GIF Studio features (RIFE VFI, Sequential I2V Continuity, VRAM Purge & CUDA OOM Guard, Thermal Governor, Live GPU Stats, Resolved Workflow JSON Inspector, Frame Trim, Loop Count, Draggable Meme Text, Quick Export, Mux Audio) and enforce project-wide Jinky-style Live Action Logs docked inside preview windows or dedicated log panels.

### Files in this batch
- `src/utils/liveActivityLog.ts` (created)
- `src/components/common/LiveActivityLogPanel.tsx` (created)
- `gif-story-maker/frontend/src/components/MonitorLiveFeed.tsx` (created)
- `AGENTS.md` (modified)
- `src/App.tsx` (modified)
- `src/components/bridge/BridgeWorkspace.tsx` (modified)
- `src/components/sensors/SensorsWorkspace.tsx` (modified)
- `src/components/fonts/FontStudioWorkspace.tsx` (modified)
- `src/components/gauges/GaugeLibraryWorkspace.tsx` (modified)
- `src/components/vector/PanelForgeRenderStudio.tsx` (modified)
- `src/components/vector/VectorTextureStudioWorkspace.tsx` (modified)
- `src/components/designer/DesignerWorkspace.tsx` (modified)
- `gif-story-services.ts` (modified)
- `server.ts` (modified)
- `gif-story-maker/backend/db.py` (modified)
- `gif-story-maker/backend/ffmpeg_engine.py` (modified)
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-maker/backend/bridge_cli.py` (modified)
- `gif-story-maker/backend/main.py` (modified)
- `gif-story-maker/frontend/src/types.ts` (modified)
- `gif-story-maker/frontend/src/api.ts` (modified)
- `gif-story-maker/frontend/src/useGifStoryLive.ts` (modified)
- `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx` (modified)
- `gif-story-maker/frontend/src/components/AdvancedRenderDrawer.tsx` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified; Windows host sync & live testing pending.


## Uncommitted / current batch — v1.6.99 (2026-12-16) Consolidated Sensor Panel Hub Tab & AIDA64 Exclusion

### Intent
Consolidate all PC sensor and panel-design tools (Designer, Sensors, Gauge Studio 100-state maker, Vector & Textures, Font Studio, PC Bridge) under a single **Sensor Panel** workspace tab with internal sub-tabs, and formally exclude all AIDA64 ports/features.

### Files in this batch
- `src/App.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `CROSS_PROJECT_TRANSFER_LEDGER.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) verified cleanly; Windows host sync & browser check pending.

## Uncommitted / current batch — v1.6.100 (2026-12-16) Auto-Fill Required ComfyUI Node Inputs (`RIFE VFI` Fix)

### Intent
Fix ComfyUI node `21` (`RIFE VFI`) prompt validation failure when running `Wan T2V` + `RIFE 2x` by auto-filling required schema defaults from `/object_info` (including `torch_compile=False`, `dtype`, and `batch_size`), and clarify the procedural fallback banner when upstream ComfyUI generation fails.

### Files in this batch
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified cleanly; Windows host sync & Wan T2V + RIFE 2x live test pending.

## Uncommitted / current batch — v1.6.101 (2026-12-16) Inter-Stage VRAM Purge, 8 GB GPU Speed Presets & Heavy Offload Detection

### Intent
Eliminate Stage 1 -> Stage 2 VRAM starvation on 8 GB GPUs, warn immediately when heavy models (e.g. Wan 14B) spill to system RAM over PCIe, and add a 1-click **Optimize for 8 GB GPU** control plus `1.3B`/`GGUF`/`fp8`-first presets.

### Files in this batch
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-services.ts` (modified)
- `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified cleanly; Windows host sync & Wan/Flux runtime confirmation pending.

## Uncommitted / current batch — v1.6.102 (2026-12-16) Fix Stuck Wan I2V Run, Live Measured `it/s`, Full Background Logs, LHM Alert Flood Fix, `Jinkymark Studio` Branding & Gina-AI Phases 18–24

### Intent
Fix the stuck `Animating with Wan I2V` state and timeouts, add real measured `it/s` + ETA readouts to GIF Story and PanelForge Render Studio, eliminate the LHM threshold flood masking `DebugLogBar` while routing all ComfyUI/FFmpeg/bridge logs, rename the app to **Jinkymark Studio** (preserving **PanelForge Render Studio**, `metadata.json` name, localStorage keys, and launcher filenames), and stage Gina-AI Phases 18–24 in `BUILD_ROADMAP.md` (with permanent AIDA64 exclusion).

### Files in this batch
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-maker/backend/ffmpeg_engine.py` (modified)
- `gif-story-services.ts` (modified)
- `server.ts` (modified)
- `gif-story-maker/frontend/src/useGifStoryLive.ts` (modified)
- `gif-story-maker/frontend/src/api.ts` (modified)
- `gif-story-maker/frontend/src/components/MonitorLiveFeed.tsx` (modified)
- `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `src/components/vector/PanelForgeRenderStudio.tsx` (modified)
- `src/types/telemetry.ts` (modified)
- `src/engine/telemetryEngine.ts` (modified)
- `src/utils/debugLog.ts` (modified)
- `src/components/debug/DebugLogBar.tsx` (modified)
- `index.html` (modified)
- `src/main.tsx` (modified)
- `src/App.tsx` (modified)
- `src/components/display/FullscreenDisplay.tsx` (modified)
- `src/components/help/HelpDrawer.tsx` (modified)
- `src/components/sensors/SensorsWorkspace.tsx` (modified)
- `src/components/bridge/BridgeWorkspace.tsx` (modified)
- `src/utils/storage.ts` (modified)
- `src/data/crimsonCarbonSensorTemplates.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `src/components/jinky/JinkyCodePreviewPanel.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `README.md` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; awaiting final build/lint/runtime verification pass and Windows host sync.

## Uncommitted / current batch — v1.6.103 (2026-12-16) RTX 3070 Ti 8 GB + Ryzen 5600X Optimal Model Profiles & Prompt-Accuracy Defaults

### Intent
Ensure every active model suite (GIF Story ComfyUI, PanelForge Render Studio Forge, Jinky Local LLM, and Roadmap Phases 18–24 requirements) defaults to RTX 3070 Ti 8 GB + Ryzen 5 5600X settings tuned for prompt accuracy, quality, and speed, with automatic tuning on model switch and zero hidden prompt rewrites.

### Files in this batch
- `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx` (modified)
- `gif-story-maker/backend/ai_engine.py` (modified)
- `src/components/vector/PanelForgeRenderStudio.tsx` (modified)
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified cleanly; Windows runtime test pending host sync.

## Uncommitted / current batch — v1.6.104 (2026-12-16) Rename to `Jinkymark Render Studio`, Full 8-GGUF RTX 3070 Ti Support & Phase 18 Top-Level Decisions

### Intent
Rename UI/doc references from `PanelForge Render Studio` to **Jinkymark Render Studio**, support all 8 installed user GGUFs with RTX 3070 Ti GPU offload counts + vision `--mmproj` auto-pairing/clearing, and record the user's Phase 18 decisions (top-level `Image Studio` tab + all local models) in `BUILD_ROADMAP.md`.

### Files in this batch
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `src/components/vector/PanelForgeRenderStudio.tsx` (modified)
- `src/components/vector/VectorTextureStudioWorkspace.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `README.md` (modified)
- `AGENTS.md` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` (`tsc --noEmit`), `npm run build` (`vite build`), and dev server verification verified.

## Uncommitted / current batch — v1.6.105 (2026-12-16) Phase 18: Image Studio (ComfyUI + Local Vision + Inpaint + 109 Styles)

### Intent
Implement Phase 18 (`Image Studio`) as a standalone top-level navigation tab backed by local ComfyUI (`/api/image-studio/*`) and Jinky local Vision `--mmproj`, including the 4-tab settings panel, 109 visual styles, 4-slot references, Vary & Upscale, interactive Inpaint canvas, Describe Image, Flat BG Remover, VRAM History Graph, History Strip, and docked Live Action Feed.

### Files in this batch
- `src/types/imageStudio.ts` (created)
- `src/data/imageStudioStyles.ts` (created)
- `image-studio-services.ts` (created)
- `src/components/imageStudio/ImageInpaintCanvas.tsx` (created)
- `src/components/imageStudio/ImageInputDeck.tsx` (created)
- `src/components/imageStudio/ImageSettingsTabs.tsx` (created)
- `src/components/imageStudio/ImageStudioWorkspace.tsx` (created)
- `server.ts` (modified)
- `src/utils/debugLog.ts` (modified)
- `src/utils/liveActivityLog.ts` (modified)
- `src/utils/backgroundRemoval.ts` (modified)
- `src/App.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` (`tsc --noEmit`), `npm run build` (`vite build`), and local Express `/api/image-studio/*` checks pending verification pass; Windows ComfyUI/llama.cpp live generation test pending user host test.


## Phase 20 — v1.6.106 foundation (branch upload)

- `src/App.tsx` modified
- `src/components/musicStudio/MusicStudioWorkspace.tsx` created
- `PROJECT_CHANGELOG.md` updated
- `PHASE_DELIVERY_LOG.md` updated
- `PROJECT_CODE_CHANGE_ARCHIVE.md` pending (large file retrieval failed)

Foundation only; engine integration and validation pending. Changes on phase-20-music-studio, not merged to main.


## Current batch — v1.6.107 (2026-12-17) Phase 20.1 ACE-Step Local API Connection & Read-Only Model Inventory

### Intent
Connect PanelForge Music Studio to the user's already-running local ACE-Step API without starting the service, initialising models, allocating GPU memory, downloading weights, or modifying Gina_AI.

### Files in this batch
- `music-studio-services.ts` (created — loopback-only, read-only ACE-Step health and model inventory endpoint)
- `server.ts` (modified — register Music Studio service)
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified — connection status, inventory, manual refresh, polling, and real activity feed)
- `src/utils/liveActivityLog.ts` (modified — add Music Studio activity scope)
- `BUILD_ROADMAP.md` (modified — Phase 20 approved and staged)
- `PROJECT_CHANGELOG.md` (modified — v1.6.107 record)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified — exact complete source snapshots)
- `PHASE_DELIVERY_LOG.md` (modified — this batch record)

### Status
Source and normal-sized project records committed to GitHub branch `phase-20-ace-step-connection`; not merged into `main`. The exact-source append to `PROJECT_CODE_CHANGE_ARCHIVE.md` is pending because the GitHub connector rejected the approximately 8.6 MB replacement payload before creating a commit; existing archive content remains intact. No dependencies changed. No cross-project files transferred. Build and Windows runtime verification pending local sync. The connection check is read-only; generation is not enabled in this stage.


## Current batch — v1.6.108 (2026-12-17) Phase 20.3 Full Music Studio Engine & Workspace Integration

### Intent
Connect the already-present offline AudioCraft/Demucs Python worker to Music Studio with model inventory, audio import, sequential job execution, real logs, cancellation, output playback and documentation. Preserve read-only ACE-Step health/inventory checks and add explicit user-triggered singing task execution and integrate ACE-Step singing through the local release_task/query_result task API while keeping unsupported cover, extend and edit modes visibly unavailable; the separate AI Lyrics Generator is wired to the configured local Jinky model.

### Files in this batch
- music-studio-engine.py (modified — medium 1.5B models CPU-routed by default for the 8 GB RTX 3070 Ti profile)
- music-studio-services.ts (modified — local model inventory, imports, worker jobs, cancellation and output routes)
- src/components/musicStudio/MusicStudioWorkspace.tsx (modified — ACE-Step lyrics routing, local Jinky lyric writer, AudioCraft/AudioGen/Demucs controls, job UI and Track Library)
- server.ts (modified — Music Studio Debug Log subsystem and local Jinky lyric-generation endpoint)
- src/utils/debugLog.ts (modified — Music Studio Debug Log subsystem)
- src/data/featureCatalog.ts (modified — in-app Help entry)
- PROJECT_FEATURE_CATALOG.md (modified — master feature catalog entry)
- README.md (modified — Music Studio capability, safety and 8 GB VRAM profile documentation)
- BUILD_ROADMAP.md (modified — Phase 20.3 status)
- .env.example (modified — optional model/output/Python path settings)
- .gitignore (modified — exclude local Music Studio imports, generated WAVs and stems)
- PROJECT_CHANGELOG.md (modified — v1.6.108 entry)
- PROJECT_ISSUES_AND_FIXES.md (modified — MUSIC-001 implementation status)
- PHASE_DELIVERY_LOG.md (modified — this entry)
- PROJECT_CODE_CHANGE_ARCHIVE_v1.6.108.md (created — complete exact-source companion snapshots for this batch; canonical 8.3 MB archive left untouched because the available GitHub update route rejected the oversized blob)

### Status
Source updates and the exact-source companion archive committed directly to GitHub main. The canonical PROJECT_CODE_CHANGE_ARCHIVE.md was not modified because the available GitHub route rejected the oversized archive blob; no existing history was overwritten. No pull request or user-side merge required. No dependencies installed and no model weights downloaded. Existing C:\\Gina_AI Python/model locations are only optional read-only fallbacks; no Gina_AI files, environments or weights were copied or modified. TypeScript lint/build, Python worker checks, endpoint tests, and Windows GPU runtime verification are pending. ACE-Step singing and local Jinky AI lyric generation are implemented in source; cover, extend and edit task flows remain incomplete.


## Current batch — v1.6.109 (2026-12-17) Phase 20.4 ACE-Step Cover, Extend & Edit

### Intent
Enable the three remaining Music Studio source-audio modes through the documented ACE-Step 1.5 task API. Preserve the existing local-only execution model, import-path validation, sequential job guard, actual job logs and output handling. Synchronize in-app help, master catalog, README, roadmap, issue history and exact-source archive.

### Files in this batch
- `music-studio-services.ts` (modified — ACE-Step cover/complete/repaint task routing, source/reference path selection, validation and output retrieval)
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified — source track selection, cover strength, continuation duration, repaint range and job controls)
- `src/data/featureCatalog.ts` (modified — in-app Help descriptions)
- `PROJECT_FEATURE_CATALOG.md` (modified — master feature catalog)
- `README.md` (modified — Music Studio operation guide)
- `BUILD_ROADMAP.md` (modified — Phase 20.4 status and API task details)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — MUSIC-002 implementation attempt)
- `PROJECT_CHANGELOG.md` (modified — v1.6.109 record)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.109.md` (created — exact-source companion snapshots)

### Status
Source and normal-sized documentation updates committed directly to GitHub `main`. No dependencies, models or binaries changed; no downloads; no Gina_AI files, environments or models copied or modified. TypeScript lint/build, mocked endpoint tests, real ACE-Step cover/complete/repaint task acceptance, and Windows playback/quality validation remain pending. This is implementation in source, not runtime-confirmed functionality.


## Current batch — v1.6.110 (2026-12-17) Phase 20.5 Persistent Music Studio Track Library

### Intent
Make the Music Studio library persistent across workspace reloads and allow stored generated tracks/stems to be selected as source audio. Add local-only track discovery and guarded file playback without changing dependencies or copying external assets.

### Files in this batch
- `music-studio-services.ts` (modified — local library discovery and guarded playback route)
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified — startup hydration, stable audio URLs, refresh after jobs and source reuse)
- `src/data/featureCatalog.ts` (modified — in-app Help)
- `PROJECT_FEATURE_CATALOG.md` (modified — master feature catalog)
- `README.md` (modified — persistent library guide)
- `BUILD_ROADMAP.md` (modified — Phase 20.5 status)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — MUSIC-003)
- `PROJECT_CHANGELOG.md` (modified — v1.6.110)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.110.md` (created — exact-source companion snapshots)

### Status
Source and documentation committed directly to GitHub `main`. No dependencies, models, binaries, downloads or cross-project transfers. TypeScript lint/build, API route/path-safety tests and Windows persistence/playback validation remain pending. Implementation is not yet runtime-confirmed.


## Current batch — v1.6.111 (2026-12-17) Phase 20.6 Musical Presets & Instrumental Routing

### Intent
Complete the approved Music Studio musical-control presets and make instrumental routing explicit, without adding dependencies or changing the local-only engine policy.

### Files in this batch
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified — 24 genre, 16 mood, 12 vocal-style and 8 BPM presets; Instrumental-only routing)
- `src/data/featureCatalog.ts` (modified — in-app Help)
- `PROJECT_FEATURE_CATALOG.md` (modified — master feature catalog)
- `README.md` (modified — Music Studio controls)
- `BUILD_ROADMAP.md` (modified — Phase 20.6 status)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — MUSIC-004)
- `PROJECT_CHANGELOG.md` (modified — v1.6.111)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.111.md` (created — exact-source companion snapshots)

### Status
Source and documentation committed directly to GitHub `main`. No dependencies, models, binaries, downloads or cross-project transfers. TypeScript lint/build and Windows runtime validation remain pending. Implementation is not yet runtime-confirmed.


## Current batch — v1.6.112 (2026-12-17) Phase 20.7 Basic & Expert Text to Song Workspaces

### Intent
Add the approved two-level Text to Song workspace, keeping common generation controls accessible while disclosing advanced engine and sampling controls in Expert mode.

### Files in this batch
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified — Basic/Expert mode switch and progressive control disclosure)
- `src/data/featureCatalog.ts` (modified — in-app Help)
- `PROJECT_FEATURE_CATALOG.md` (modified — master feature catalog)
- `README.md` (modified — workspace guide)
- `BUILD_ROADMAP.md` (modified — Phase 20.7 status)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — MUSIC-005)
- `PROJECT_CHANGELOG.md` (modified — v1.6.112)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.112.md` (created — exact-source companion snapshots)

### Status
Source and documentation committed directly to GitHub `main`. No dependencies, models, binaries, downloads or cross-project transfers. TypeScript lint/build and Windows runtime validation remain pending. Implementation is not yet runtime-confirmed.


## Current batch — v1.6.113 (2026-12-17) Development Order Update: Video Studio Standby

### Intent
Record the user's instruction that Video Studio must be the final implementation stage and remain on standby because current hardware makes long-video production difficult. Establish a mandatory hardware-aware design review before any future Video Studio implementation, and proceed to Phase 21 as the next requirements-review stage.

### Files in this batch
- `BUILD_ROADMAP.md` (modified — Phase 19 moved to final execution stage; standby and hardware design gate; Phase 21 designated next review)
- `README.md` (modified — development order and deferred Video Studio note)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — PLAN-001 decision record)
- `PROJECT_CHANGELOG.md` (modified — v1.6.113)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.113.md` (created — exact-source companion snapshots)

### Status
Documentation and execution-order update committed directly to GitHub `main`. Video Studio remains deferred; no Video Studio implementation, dependencies, model downloads or runtime workflows were started. Phase 21 is the next requirements-review stage, not yet approved for implementation. No dependencies, binaries, models, downloads or cross-project transfers. No Gina_AI files, environments or models copied or modified.


## Current batch — v1.6.114 (2026-12-17) Phase 21 Voice Audio Generation Requirements Review

### Intent
Begin Phase 21 discovery without prematurely approving model installation or implementation. Inspect existing Jinky voice functionality, compare the proposed Bark and XTTS v2 engines against the RTX 3070 Ti 8 GB hardware baseline, and record licence constraints.

### Findings
- Existing Jinky conversation voice support already uses CPU-only Kokoro ONNX TTS and Faster-Whisper CPU-int8 STT. It is not the planned standalone `UnifiedAudioDeck`.
- No Bark or XTTS implementation was found in the repository tree.
- Bark's official Suno repository documents MIT licensing/commercial availability, a ~12 GB full-model VRAM requirement, small-model/offload options for 8 GB GPUs, ~13–14 second typical output lengths, and no custom voice cloning.
- XTTS v2 model weights use CPML, which restricts model and output use to non-commercial purposes. User confirmation is required before selecting it.
- Proposed architecture: separate UnifiedAudioDeck from Jinky chat voice; one heavy voice engine at a time; keep Kokoro CPU as fallback; generate resumable short chunks for timeline stitching; keep reference voice samples local and require explicit cloning actions.

### Files in this batch
- `BUILD_ROADMAP.md` (modified — Phase 21 repository discovery, Bark/XTTS licensing and architecture gate)
- `README.md` (modified — current voice system and next-stage licensing summary)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — PLAN-002)
- `PROJECT_CHANGELOG.md` (modified — v1.6.114)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.114.md` (created — exact-source companion snapshots)

### Status
Requirements review only. No Phase 21 application implementation, dependency installation, model downloads or cross-project transfers. XTTS v2 selection is blocked pending user confirmation that CPML non-commercial terms are acceptable. Video Studio remains on standby as the final implementation stage.


## v1.6.115 — 2026-12-17 — Project Licensing & Compliance Documentation Foundation

### Intent
Establish recommended licences for PanelForge-owned code and documentation, a per-model/engine compliance register, attribution notices, output rights guidance, privacy baseline and security reporting policy.

### Files in this batch
- Created: `LICENSE` (MIT for PanelForge-owned application source)
- Created: `LICENSES/DOCUMENTATION-LICENSE.md` (CC BY 4.0 for original project documentation)
- Created: `MODEL_AND_ENGINE_LICENSES.md`
- Created: `THIRD_PARTY_NOTICES.md`
- Created: `OUTPUT_AND_CONTENT_RIGHTS.md`
- Created: `PRIVACY_AND_DATA_HANDLING.md`
- Created: `SECURITY.md`
- Modified: `package.json` (SPDX licence metadata)
- Modified: `README.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `src/data/featureCatalog.ts`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.115.md`

### Status
Documentation and Help-catalogue foundation committed to GitHub `main`. This does not claim that the exact licence of every existing model asset or transitive package has been audited, nor that runtime model-picker warnings are already implemented. Those are tracked follow-up requirements.

Dependencies: none added. Downloads: none. Cross-project transfers: none.


## v1.6.116 — Runtime Model Licence Warnings

### Intent
Surface a clear per-artefact licence status before users proceed with selected local models, and default unknown model files to Unverified rather than implying commercial permission.

### Files in this batch
- `src/utils/modelLicensing.ts` (created)
- `src/components/common/ModelLicenseNotice.tsx` (created)
- `src/components/imageStudio/ImageSettingsTabs.tsx` (modified)
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified)
- `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `MODEL_AND_ENGINE_LICENSES.md` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `README.md` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.116.md` (created)

### Status
Committed to GitHub `main`. No dependencies, models or binaries added/downloaded. No runtime/build tests run; Windows validation remains pending. Exact model-file revisions and hashes remain unverified. Complete exact snapshots are in the versioned archive; appending to the 8.29 MB master archive failed at the connector transport layer and remains outstanding (issue `DOC-ARCH-001`).
```

## README.md

```text
# Jinkymark Studio — Telemetry, Jinky AI & GIF Story

A full-featured PC hardware telemetry monitor, Sensor Panel template designer, 100-state gauge studio, parametric vector bezel customiser, local SDXL render studio (**Jinkymark Render Studio**), **Jinky** local LLM workbench, and **GIF Story Maker** (`C:\PanelForge`).

---

## Key Capabilities

### 1. Live PC Hardware Telemetry & Local Bridge
- **CPU & GPU**: Core/package temperatures, hotspot/VRAM junction temps, clock speeds, utilization percentages, package power, and wattage.
- **Motherboard, Cooling & RAM**: VRM/chipset temps, DIMM usage & thermal telemetry, CPU cooler / case fan / AIO pump RPMs.
- **Power & Storage**: Core voltage, `+12V / +5V / +3.3V` PSU rails, NVMe/SSD temperatures, and SMART health indicators.
- **PC Bridge**: Uses the existing local LibreHardwareMonitor HTTP JSON server through Jinkymark Studio's same-PC relay (`127.0.0.1:8085`), avoiding browser cross-origin restrictions. Enable LibreHardwareMonitor → Options → Remote Web Server → Run. Live sensor views show only readings received from a connected source; missing or stale data is shown as unavailable. Custom HTTP/WebSocket sources remain configurable.

### 2. Visual SensorPanel Designer
- Multi-resolution canvas presets (`2560 × 1440 QHD`, `1920 × 1080 FHD`, `1920 × 480 Case Bar`, `1280 × 800`, `1024 × 600`, `800 × 480`).
- Built-in templates including **Crimson Carbon 1440p** and **Crimson Carbon Blank (Modular 1440p)** where every chassis plate, carbon strip, neon rail, dial bezel, chamber frame, label plate, and hardware icon is independently movable, resizable, and recolorable.
- Drag-and-drop widgets, resize handles, grid snapping, layer Z-order, lock/visibility controls, template JSON export/import, and borderless fullscreen display mode (`Launch Display`).

### 3. 100-State Gauge Studio & 100-Variation Matrix
- Upload numbered image sequences (`0..99` / `0..100` PNG, WebP, SVG) or slice grid sprite sheets (`10 × 10`, etc.) into 101-state gauges.
- **100-Variation Gauge Matrix (`5 × 5 × 2 × 2`)**: Combine 5 geometries (`Full Circle`, `270° Open Arc`, `180° Semi-Circle`, `Horizontal Bar`, `Vertical Pill`), 5 indicator styles (`Solid`, `Gradient`, `Needle`, `Dot Pin`, `Segmented 10/20/100`), 2 scale modes (`Minimal`, `Graduated`), and `Dark/Light` surfaces—plus Traffic-Light thresholds (`0–60` / `61–85` / `86–100`), Eco/Sport/Cyan cluster themes, skeuomorphic bezels, and target benchmark pins.

### 4. Vector & Textures Studio
- **Parametric Vector Bezels & Customiser**: Real-time sliders for outer radius, bevel thickness (`--ring-width`), radial tick marks (`0–100`), chamfered inner rings, CNC corner notches (`0/4/8/12`), metallic sheen, glow intensity (`--glow-intensity`), and CSS-variable theme states (`Dark`, `Light`, `Warning`, `Critical`). Exports **SVG**, **HTML+CSS Variables**, **React TSX**, **Vue SFC**, **Python (.py)** scripts, and **2D DXF** vector files, plus optional AI Bezel Spec prompts via Gemini (`gemini-4-hydrogen`).
- **Jinkymark Render Studio (SDXL & Forge Engine)**:
  - **Advanced Inpainting & Outpainting**: Interactive canvas mask painter (paint/erase/invert/reset/blur), denoising control, and directional `+25%` canvas outpaint expansion.
  - **Seamless Image Prompts**: 4 multi-slot reference inputs supporting IP-Adapter, PyraCanny, Depth, CPDS, or Img2Img weight & stop-at blending.
  - **Multi-Prompt Support**: Simultaneous `BREAK`-separated weighted prompt segments.
  - **Diverse Model Compatibility**: Live checkpoint switcher, LoRA stack with weights, and Refiner checkpoint support.
  - **Customizable Aspect Ratios**: Native SDXL 1MP presets (`1024×1024`, `1344×768`, `1408×640`, etc.) and custom pixel dimensions.
  - **Advanced Style Control**: Style preset chips plus live contrast, saturation, sharpness, CFG, sampler, and scheduler controls.
  - **Prompt Reweighting**: Built-in A1111 `(term:weight)` editor and token badge parser.
  - **High-Quality Face Swapping**: InsightFace / ReActor integration (`CodeFormer` / `GFPGAN` restoration).
  - **Hardware Performance Profiles**: Tuned presets including **RTX 3070 Ti 8GB · SDXL Lightning (6 steps)**.
- **Procedural Surface Textures**: Zero-download local canvas renderer for Brushed Titanium, 3K Carbon Fibre, Knurled Brass, Backlit Glass Pods, and Sci-Fi HUD overlays up to `2560 × 1440 PNG`.

### 5. Font Studio
- Browse, preview, toggle, download, or upload custom `.ttf`, `.otf`, `.woff`, `.woff2` fonts (with built-in LCD/7-segment and monospace telemetry presets).

### 6. Jinky Local Inference
- Open **Jinky** to check the local llama.cpp API, start or stop the service, and have a persistent local conversation with streamed responses.
- Task mode can route questions, explanations, local/web research, plan-only requests, and build/edit planning. Automatic routing uses visible deterministic phrase rules. Optional web search uses server-side **Tavily** only when `TAVILY_API_KEY` is configured in `.env` (restart Jinkymark Studio after editing `.env`; cited sources appear on the reply).
- When Jinky outputs a standalone single-file HTML, HTML/CSS/JS, or SVG app/page, the **Live App Preview** panel automatically opens alongside the conversation (with a sandboxed `<iframe sandbox="allow-scripts allow-forms">` isolated from Jinkymark Studio storage and local APIs), supports Preview/Source tabs, Reload, Copy HTML, Save `.html`, side or bottom docking, drag-resizable width and height, full-viewport Expand/Restore, and Close (`X`).
- Jinky role profiles can be selected automatically or explicitly (request analyst, planner, repository explorer, frontend, backend/sensor, implementer, verifier/reviewer). They are deterministic prompts for one model and do not grant broader workspace access or extra tools.
- Build requests targeting Jinkymark Studio workspace files first return a plan or clarification. After reviewing a plan, the user can explicitly prepare a patch request for selected files; clarification replies must be answered before patch mode is enabled.
- The project browser lets the user select up to five text files under the configured workspace (12,000 characters combined) and attach them to a prompt. It hides known credential locations and filenames, private-key/container formats, binaries, model weights, and downloaded/runtime folders; it cannot detect secrets embedded in otherwise ordinary source files. For complete selected files, Jinky can propose one unified diff affecting only existing selected files. Jinkymark Studio checks each changed path and source hash, previews whether the complete patch applies cleanly, and requires a separate confirmation listing all affected files before writing. File creation/deletion and arbitrary commands are unavailable.
- Default model and runtime paths reference the existing files under `C:\Gina_AI`; Jinkymark Studio does not copy or download the model/runtime. Optional `JINKY_LLAMA_SERVER_PATH`, `JINKY_MODEL_PATH`, `JINKY_PORT`, `JINKY_WORKSPACE_PATH`, and `TAVILY_API_KEY` values can be configured in `.env`.
- The service binds to `127.0.0.1:8080` by default. Its initial launch profile is 28 GPU layers, a 4096-token context, and six CPU threads; these are configured values, not measured performance. The model loads only when **Start Jinky** is selected.
- For a Jinkymark Studio-managed model process, Jinky shows elapsed loading time while the model is starting and records the measured process-to-ready duration when the health endpoint becomes ready.
- Jinky's validation panel can run only the existing `npm run lint` (`tsc --noEmit`) or `npm run build` (`vite build`) scripts after a confirmation. It reports captured output, exit status, and elapsed time, allows cancellation, checks that no pre/post hooks were added, and never installs dependencies or accepts a custom command. The build writes generated output to `dist/`.
- Prompt/output token counts and output speed appear only when llama.cpp reports token usage. Time to first output and total request time are measured in the browser; unavailable metrics are shown as unavailable. Conversation, preview layout, and recent prompts are stored in this browser's local storage.

---

## Windows Setup & Installation (`C:\PanelForge`)

Recommended for **RTX 3070 Ti (8 GB GDDR6X) + Ryzen 5 5600X**:

1. Place this project in `C:\PanelForge`.
2. Double-click **`Install-PanelForge.bat`**. It displays each source URL, download destination, and progress step while installing:
   - System runtime checks (`Node.js LTS`, `Git`, `Python 3.10`)
   - Jinkymark Studio npm dependencies (`node_modules`)
   - **PresentMon 2.6.1 x64** from its official release, with SHA-256 and Windows signature verification, into `tools\PresentMon\`
   - **SD WebUI Forge** cloned from `https://github.com/lllyasviel/stable-diffusion-webui-forge.git` into `forge-webui\`
   - **RealVisXL V4.0 Lightning** (`~6.46 GB`) downloaded from Hugging Face into `forge-webui\models\Stable-diffusion\`
   - Automatic `--api --cors-allow-origins=* --xformers --skip-python-version-check` configuration in `forge-webui\webui-user.bat`
   - Optional **ReActor (InsightFace)** extension clone into `forge-webui\extensions\sd-webui-reactor`
3. Answer `Y` when prompted at the end of the installer—or double-click **`Start-PanelForge.bat`** anytime to launch both SD WebUI Forge (`http://127.0.0.1:7860`) and Jinkymark Studio (`http://localhost:3000`).

---

### Music Studio (Phase 20 · Local Audio)
- **ACE-Step 1.5**: local health/model inventory checks plus asynchronous `/release_task` and `/query_result` jobs for singing (`text2music`), source-track cover (`cover`), continuation (`complete`) and selected-region regeneration (`repaint`). Cover/repaint use an imported source track; continuation passes the source as reference audio. Cover strength and repaint start/end times are configurable. Status checks remain read-only; jobs start only after an explicit user action. Configure `ACESTEP_API_URL` (default `http://127.0.0.1:8001`).
- **AudioCraft**: local MusicGen Small instrumental generation and AudioGen Medium sound effects when weights and Python packages are already installed. On the RTX 3070 Ti 8 GB profile, the 1.5B Medium models are routed to CPU by default to avoid VRAM overcommit; expect slower generation. AudioCraft documents a 16 GB GPU target for AudioGen Medium ([official AudioGen guide](https://github.com/facebookresearch/audiocraft/blob/main/docs/AUDIOGEN.md)).
- **Demucs**: vocals/instrumental stem separation when its checkpoint is already cached locally.
- **Persistent Track Library**: imported audio, generated WAVs and Demucs stems are rediscovered from the local Music Studio storage folder when the workspace reopens. Saved tracks can be selected again as sources for cover, continuation, repaint or stem separation.
- **Sequential GPU use**: only one heavy Music Studio worker runs at a time. Worker logs, job state, cancellation and WAV outputs are shown in the workspace.
- **Offline safety**: workers set Hugging Face/Transformers offline mode. The service can reuse the existing `C:\Gina_AI` Python environment and audio model folder as read-only fallbacks, without copying or modifying Gina files. Missing weights or packages are reported; no automatic downloads or dependency installations occur.
- **Basic & Expert workspaces**: Basic keeps the common prompt, presets and duration controls compact; Expert exposes engine/model selection, vocal detail, negative style, guidance and temperature.
- **Musical presets**: Text to Song provides 24 genre presets, 16 mood presets, 12 vocal-style presets and 8 BPM presets. The Instrumental-only toggle clears lyrics and routes the request to MusicGen rather than the ACE-Step singing path.
- **AI Lyrics Generator**: creates original lyrics through the currently configured local Jinky/llama-server model, using the active model and sampling profile. Jinky must already be running; no cloud model, API key or external lyric service is used. Generated lyrics can be edited and sent directly to ACE-Step singing.
- **Source-audio workflows**: Open **Song Cover**, **Extend**, or **Edit**, import a source track in Track Library, select it in the task panel, enter the desired musical direction, then start the job. Song Cover uses ACE-Step `cover` with adjustable source influence; Extend uses `complete` with the source as reference audio; Edit uses `repaint` with explicit start/end seconds. These tasks use the existing local ACE-Step API and its server-side file path access. ACE-Step does not expose cancellation in the current API contract. The task routes are implemented in source; Windows runtime confirmation remains pending.

---

## Development Order & Deferred Video Studio
- **Video Studio (Phase 19) is on standby and is the final implementation stage.** It will not be built until the other phases are implemented/reviewed and a separate hardware-limit discussion is completed. The design must account for the RTX 3070 Ti 8 GB + Ryzen 5 5600X baseline, realistic clip duration/resolution/FPS limits, segmented long-video workflows, VRAM/RAM peaks, CPU fallback, disk usage and OOM recovery. No Video Studio model/dependency downloads or implementation are authorised while it is on standby.
- **Next planned stage: Phase 21 Voice Audio Generation.** The existing Jinky Voice Mode already uses CPU-only Kokoro TTS and Faster-Whisper STT; the planned standalone UnifiedAudioDeck is not yet implemented. Bark's official MIT model is a short-segment candidate with small-model/offload options for 8 GB cards. XTTS v2 weights use CPML, which restricts model and output use to non-commercial purposes. Confirm licence compatibility before selecting XTTS. Voice engines must not be assumed to run concurrently on the 8 GB GPU; preserve local-only voice samples.

## Automatic AI Change Tracking
Every code change in this project is logged with version numbers, explanations, and exact code in **`PROJECT_CHANGELOG.md`** (enforced via **`AGENTS.md`**).


---

## Licensing, third-party components & usage rights

- **PanelForge application source:** MIT License — see [LICENSE](LICENSE).
- **Original project documentation and Help text:** Creative Commons Attribution 4.0 — see [documentation licence](LICENSES/DOCUMENTATION-LICENSE.md).
- **AI models, weights, voice packs, fonts, extensions and other third-party components:** each keeps its own terms. See the [model and engine licence register](MODEL_AND_ENGINE_LICENSES.md) and [third-party notices](THIRD_PARTY_NOTICES.md).
- **Generated media and user inputs:** see [Output and Content Rights](OUTPUT_AND_CONTENT_RIGHTS.md).
- **Privacy and data handling:** see [Privacy and Data Handling](PRIVACY_AND_DATA_HANDLING.md).
- **Security reporting:** see [SECURITY.md](SECURITY.md).

A public repository or MIT-licensed application does not make every bundled, downloaded or connected model commercially usable. Check the exact model and asset licence before use. Unverified components are not commercially cleared. XTTS v2 is non-commercial only under CPML.


### Runtime model licence warnings

Image Studio, GIF Story's ComfyUI model settings, and Music Studio now display a licence status for the selected model artefacts before the user proceeds. Exact canonical Bark and XTTS v2 identifiers are recognised; unknown model files remain **Unverified — do not assume permission**. This first warning layer is not an exact hash/revision audit and does not yet intercept downloads/imports or gate generation. Check [MODEL_AND_ENGINE_LICENSES.md](MODEL_AND_ENGINE_LICENSES.md) for scope and outstanding audits.
```

## PROJECT_FEATURE_CATALOG.md

```text
# Jinkymark Studio Master Feature & Command Catalog

Updated: 2026-12-16

Complete offline reference of every workspace, widget, bezel/frame element, hardware sensor category, Jinky task intent & specialist role, GIF Story Maker pipeline, slash command, backend API route, launcher script, and common troubleshooting playbook in **Jinkymark Studio** and **Jinkymark Render Studio**.  
*(Synced with `src/data/featureCatalog.ts` powering the in-app `? Help` drawer.)*

---

## 1. Workspaces & Core Views

| Feature / Control | What it is | What it does | How to use it | Examples |
| --- | --- | --- | --- | --- |
| **Music Studio** | Local-first music generation, sound effects, stem separation, source-audio transformation and track library | Connects read-only for ACE-Step health/inventory and uses local release_task/query_result tasks for singing (`text2music`), cover (`cover`), continuation (`complete`) and region replacement (`repaint`). Cover and repaint use an imported source via `src_audio_path`; continuation uses `reference_audio_path`. Cover strength and repaint start/end controls are exposed. Text to Song includes Basic and Expert workspaces, 24 genre, 16 mood, 12 vocal-style and 8 BPM presets, plus an Instrumental-only toggle that routes to MusicGen. Basic keeps common controls compact; Expert exposes engine/model, vocal, negative-style, guidance and temperature controls. Discovers local MusicGen/AudioGen weights, routes 1.5B Medium models to CPU on the RTX 3070 Ti 8 GB profile, reuses Gina Python/model paths read-only when present, and runs one heavy local job at a time. Imported audio, generated WAVs and stems are rediscovered from local project storage when Music Studio reopens and can be selected again as source tracks. Offline mode prevents model downloads. | Import audio in Track Library. For Song Cover, Extend or Edit, select the imported source, set the relevant controls, describe the musical direction and start the ACE-Step task. Use Text to Song's genre/mood/vocal/tempo presets or enable Instrumental only to bypass singing; Sound Effects and Stem Separator remain available for the other workflows. Monitor the current job and Live Action Feed. | Create a cover from an imported WAV, continue a track using ACE-Step `complete`, or regenerate only a 30–45 second section with `repaint`. MusicGen Small instrumentals and cached Demucs separation remain available. |
| **Sensor Panel -> Designer** | Interactive drag-and-drop canvas editor (inside **Sensor Panel**) | Sizes dashboards for desktop monitors or USB/HDMI case LCDs, binds live hardware sensors, converts units/thresholds, layers frames/decals/Telemetry Pods, persists custom templates to IndexedDB, and exports/restores full `.panelforge-workspace.json` backups | Pick a template or theme/resolution preset, drop elements, Quick Adds, or 1-click **Telemetry Pods**, move/resize on canvas, and use **Backup Workspace** / **Restore Workspace** in **Templates** | Choose `1920x480` case bar, toggle `Snap 8px`, drop a `CPU Core Pod`, and back up the full workspace |
| **Display Window** | Dedicated popup telemetry monitor window | Renders the active Designer template cleanly without chrome using independent polling loops, hover-revealed **Page Cycler HUD** (`Prev`/`Next`/auto-cycle `10s–60s` + `ArrowLeft`/`ArrowRight`), and Windows `SetWindowPos` stay-on-top pinning | Click **Open Display Window** in the top bar, drag the popup onto a secondary monitor, hover top-left to switch or auto-cycle pages, and toggle Always on Top | Cycle between `CPU/GPU Monitor` and `Storage & Network` every `20s` on a `1280x400` chassis LCD |
| **Sensor Panel -> Sensors** | Live hardware sensor table, threshold alert editor & CSV exporter | Shows real-time Current, Min, Max, Average, unit, status, source provenance, and update timestamp for all built-in and dynamically discovered LHM/RTSS sensors, plus custom **Live Threshold Alert Rules** | Search or filter by category tab, expand **Live Threshold Alert Rules** to add warn/crit bounds (lighting crisp widget alert rims without opaque fills), switch network units (`KB/s`/`Mbps`/`MB/s`), or **Export CSV** | Add a `cpu.package_temp` rule with `Warn >= 80°C`, `Crit >= 90°C` |
| **Sensor Panel -> Gauge Studio** | 100-State Gauge Browser, Matrix Builder & Slicer | Generates 100 native SVG gauge packs (5 geometries × 5 indicators × 2 scales × 2 themes, transparent by default) or slices 101-frame image sequences & sprite sheets | Select any pack to scrub states `0–100`, configure the Matrix Builder, or drop ordered PNG frames / sprite sheets and click **Add to Active Panel** | Build a `270° Arc + Gradient + Traffic-Light + Transparent` pack |
| **Sensor Panel -> Vector & Textures** | Three-tab panel asset studio | Combines Parametric Vector Bezels (SVG/CSS/React/Vue/Python/DXF + 101-state export), **Jinkymark Render Studio** (SD WebUI Forge), and Procedural Raster Textures | Design notched/ticked bezels in **Vector Bezel**, render local SDXL backdrops or transparent PNG decals (**Cutout & Add Layer**) in **Jinkymark Render Studio**, or paint brushed metal/carbon plates | Bake a custom notched dial bezel into a 101-state gauge pack |
| **Jinkymark Render Studio** | Local SDXL / SD 1.5 Diffusion UI backed by **SD WebUI Forge** | Runs txt2img, interactive canvas Inpainting & Outpainting, multi-prompt `BREAK` blending, A1111 `(term:weight)` reweighting, 4-slot ControlNet/IP-Adapter Image Prompts, LoRA stacks, InsightFace ReActor swap, live measured `it/s` + ETA polling, and **Cutout & Add Layer** transparent background removal | Launch Forge with `--api`, click **Connect** (`http://127.0.0.1:7860`), select a profile (`RTX 3070 Ti 8GB · SDXL Lightning`), click **Generate**, then **Cutout & Add Layer** (`Tol`) or **Set Panel Background** | Render a `1024x1024` emblem and drop it transparently with `Cutout & Add Layer` |
| **Image Studio** | Top-level ComfyUI + Local Vision generation workspace | Combines 4-Tab Settings (`Setting`/`Style`/`Model`/`Advanced`), 5 Performance Presets, 14 Aspect Ratios, 109 curated visual styles across 11 categories, Checkpoint/UNET/GGUF lanes tuned for RTX 3070 Ti (8 GB), Multi-LoRA stack, 4-Slot References (`ImagePrompt`/`FaceSwap`/`PyraCanny`/`CPDS`), Vary & Upscale, Interactive Inpaint Canvas, Qwen/Gemma Vision **Describe Image**, Flat Background Remover, Clickable History Strip, Live VRAM History Graph, and Docked Live Action Feed | Open **Image Studio**, start ComfyUI, compose a prompt, adjust presets/styles/model lane, optionally paint an Inpaint mask or stage Reference slots, and click **Generate Image** | Describe an uploaded photo via local Vision GGUF, pick `Transparent Cutout` + `BG Remover`, and insert as a Designer layer |
| **GIF Story Maker** | ComfyUI + FFmpeg AI Storyboard & Animation Studio | Generates keyframe stills, animates shots with Wan 2.1 I2V + RIFE optical flow, measures real `it/s` + step ETA in the Monitor & Live Action Feed, and exports multi-panel GIF / MP4 / APNG timelines | Open **GIF Story**, start ComfyUI, compose prompts or **Script-to-Storyboard**, monitor live `it/s`, and click **Queue Render** | Animate a beat with **Final Frame I2V**, inspect live `s/it` + ETA, and export a target-MB GIF |
| **Sensor Panel -> Font Studio** | Curated Google Fonts & local font manager | Activates typography fonts across both Designer and Display Window, and stores uploaded `.ttf`/`.otf`/`.woff2` files in IndexedDB | Toggle **Active in Designer** on any catalog font or upload local font files | Enable `Chakra Petch` or `Orbitron` for digital sensor readouts |
| **Sensor Panel -> PC Bridge** | Hardware telemetry & FPS capture bridge settings | Configures LibreHardwareMonitor HTTP relay / WebSocket polling, tests JSON payloads safely, edits LHM label mappings (`gpu.vram_used`/`gpu.vram_free`), and switches live FPS capture between RTSS Shared Memory and PresentMon | Run LHM Remote Web Server on port `8085` and RTSS in the tray; check live mapped readings or switch to PresentMon + target PID | Keep `/api/telemetry/librehardwaremonitor` at `1000 ms` poll and RTSS auto-follow |
| **Jinky Local AI** | On-device `llama.cpp` (GGUF) workspace | Launches/monitors `llama-server.exe` with configurable **Launch Profile** (`n_ctx`, GPU layers `-ngl`, CPU threads, `--flash-attn`, and multimodal `--mmproj`), switches GGUF models, tracks `/slots` context occupancy, runs unified diff previews & SHA-256 verified patches, renders interactive HTML/SVG previews, and runs Tavily/slash tools | Expand **Launch Profile & Vision (`--mmproj`)**, select a local GGUF, click **Start Jinky**, pick Intent & Role, optionally attach files or line ranges, and review any diff before applying | Load `qwen2.5-coder-7b-instruct-q5_k_m.gguf` (`8192` ctx + Flash Attention), attach `src/App.tsx`, and run **Plan** |
| **Unified Debug Log Bar** | Pinned bottom diagnostics bar & drawer | Streams redacted backend ring-buffer logs (500 entries + `logs/panelforge-debug.log`) and browser errors for `LHM`, `RTSS/PresentMon FPS`, `SD WebUI Forge`, `Jinky / llama-server`, `GIF Story / ComfyUI`, `FFmpeg Export`, `Slash Scraper`, and `Workspace Patch` | Click **Expand** in the footer, filter by subsystem/severity or search, copy errors cleanly with **Copy Errors Only**, or download a redacted **Support Bundle** | Filter `GIF Story / ComfyUI` or `Error` after a render timeout and click **Copy Errors Only** |
| **Offline Help Drawer (`? Help`)** | Top-bar searchable offline reference drawer | Searches this entire catalog locally using 0 AI tokens and zero permanent canvas space | Click **? Help** in the top navigation bar or press `Esc` to close | Search `"RTSS"`, `"/deals"`, or `"Transparent"` |

---

## 2. Designer Widgets, Bezels, Frames & Trim

| Feature / Control | What it is | What it does | How to use it | Examples |
| --- | --- | --- | --- | --- |
| **100-State Gauge (`custom_gauge`)** | Discrete 101-frame SVG/PNG/WebP gauge | Maps sensor range `[minVal, maxVal]` smoothly to frames `0..100` with optional numeric value overlay | Add **100-State Gauge**, pick a pack in Inspector, bind sensor, and toggle **Show Numeric Overlay** | Traffic-light 270° arc bound to `cpu.package_temp` |
| **Radial Gauge (`radial_gauge`)** | Dynamic SVG arc/needle gauge | Renders `180°`, `270°`, or `360°` arcs with Solid, Gradient, Tapered Needle, Floating Dot, or Segmented (`10/20/100` ticks) plus Traffic-Light zones and Target Pin | Add **Radial Gauge**, set Arc Sweep & Indicator, and optionally bind a secondary comparison sensor | `270°` Segmented GPU Temp gauge with `75%` target pin |
| **Multi-Ring HUD (`multi_ring`)** | Triple concentric SVG progress dial | Tracks up to 3 independent live sensors simultaneously (Outer, Middle, Inner rings) | Bind Primary, Middle Ring, and Inner Ring sensors in Inspector | Outer: GPU Load, Middle: VRAM %, Inner: GPU Core Temp |
| **Sensor Value (`sensor_value`)** | Numeric readout widget | Displays live sensor values with selectable decimal precision, Seven-Segment glow mode, and unit conversions (`°C/°F`, `MHz/GHz`, `KB/s/Mbps/MB/s`, `GB/MB`) | Place widget, bind sensor, and toggle **Seven-Segment Glow Style** or conversion units | `gpu.fps` rendered in bright 48px red Chakra Petch |
| **Date & Time (`datetime`)** | Local system clock & calendar block | Displays Windows host date, time, or both in `12h` or `24h` and `DMY/MDY/YMD/Local` formats | Place **Date & Time**, choose Display & formats | Top-bar `24h` time + short date stamp |
| **Progress Bar (`sensor_bar`)** | Linear fill bar meter | Fills horizontally proportionally to sensor min/max range using warn/critical threshold colors | Bind `ram.usage_pct` or `cpu.total_load` and configure min/max bounds | Memory load bar under CPU diagnostics |
| **History Graph (`sensor_graph`)** | Live timestamped Line/Area/Bar chart | Plots `15s`–`300s` windows horizontally or vertically with smoothing, grid divisions, threshold bands, and up to 2 normalized comparison traces | Select Chart Style, Orientation, History Window, and optional Second/Third comparison sensors | `60s` GPU FPS Area chart + GPU Power trace |
| **Bar Histogram (`sensor_histogram`)** | Column histogram spectrum widget | Renders vertical/column telemetry bars across sensor history | Bind CPU Load or Frame Time and size to fit sub-panels | Narrow CPU load histogram column |
| **Fan / Pump RPM (`fan_rotor`)** | Animated impeller & tachometer widget | Rotates smoothly in proportion to real live RPM readings; stops/marks unavailable when RPM is absent | Bind `fan.pump_rpm` or `fan.radiator_rpm` | AIO Pump tachometer inside cooling section |
| **Dot-Matrix Grid (`dot_matrix`)** | Segmented LED dot readout block | Displays live metric percentage as a crisp LED matrix array | Bind `cpu.total_load` or `gpu.load` | Retro amber/red LED matrix bar |
| **Drive SMART (`drive_block`)** | Storage capacity & temperature summary | Displays NVMe/SATA temperature and used capacity | Bind `drive.nvme1_temp` / `drive.nvme1_used` | Dual NVMe stack at bottom right |
| **Structural Frames (`panel_box`)** | Native procedural bezels, plates & trim | Draws transparent-center or textured frames (`chamfer`, `dial_bezel`, `chassis_plate`, `carbon_strip`, `neon_rail`, `divider_line`, `bezel`, `glass`, `rect`, plus Phase 14 brackets/hex/rivets/headers/LED double-rim) | Add from **Bezels, Frames & Trim**, lower `zIndex` behind gauges, and customize fasteners, chamfer, and rim thickness | Brushed chassis frame enclosing GPU + VRAM widgets |
| **Static Text, Label Plate, Icon & Image** | Annotations, section headers, SVG icons & decals | Renders custom text, chamfered header tags (`label_plate`), crisp vector PC icons (`hardware_icon`), and PNG/SVG decals/backgrounds with alpha background removal | Add from Designer sidebar; use **Replace / Swap Image** on any existing image/plate without moving coordinates | Swap a preset background plate while preserving widget alignment |

---

## 3. Sensor Categories & Built-in Normalization

| Category | Built-in Sensor IDs | Notes & Live Source |
| --- | --- | --- |
| **CPU** | `cpu.package_temp`, `cpu.ccd1_temp`, `cpu.total_load`, `cpu.package_power`, `cpu.core_clock`, `cpu.voltage` | Fed via LibreHardwareMonitor (`/api/telemetry/librehardwaremonitor`) + host OS CPU load delta |
| **GPU** | `gpu.core_temp`, `gpu.hotspot_temp`, `gpu.memory_temp`, `gpu.load`, `gpu.vram_used`, `gpu.vram_free`, `gpu.vram_pct`, `gpu.power`, `gpu.core_clock`, `gpu.mem_clock`, `gpu.voltage`, `gpu.fan_rpm`, `gpu.fps`, `gpu.frametime` | GPU sensors from LHM; `gpu.fps` and `gpu.frametime` exclusively from real RTSS Shared Memory or PresentMon ETW |
| **Motherboard** | `mobo.temp`, `mobo.vrm_temp`, `mobo.chipset_temp` | Fed via LHM SuperIO / Nuvoton / ITE motherboard sensor nodes |
| **System Memory** | `ram.usage_pct`, `ram.used_gb`, `ram.available_gb`, `ram.clock_mhz` | Fed via LHM Memory + Generic Host Memory |
| **DIMM** | `dimm.a2_temp`, `dimm.b2_temp` | Individual SPD DDR4/DDR5 DIMM temperature sensors when exposed by motherboard/LHM |
| **Cooling & Fans** | `coolant.temp`, `fan.pump_rpm`, `fan.radiator_rpm`, `fan.intake_rpm`, `fan.exhaust_rpm` | Maps LHM fan/pump tachometers; unsupported sensors remain explicitly `Unavailable` |
| **Power & Rails** | `psu.total_power`, `psu.rail_12v`, `psu.rail_5v`, `psu.rail_3v3` | Derived or motherboard-exposed voltage rails & power sensors |
| **Storage & SMART** | `drive.nvme1_temp`, `drive.nvme1_used`, `drive.nvme2_temp`, `drive.nvme2_used` | Reads NVMe/SATA temperatures and derives Used % from Available Space when reported by LHM |
| **Network** | `net.down_mbps`, `net.up_mbps` | Normalized from LHM stable raw `B/s` fields; convertible per-widget between `Mbps`, `MB/s`, and `KB/s` |
| **Dynamic (`lhm.*`)** | Auto-discovered hardware sensors | Every extra numerical LHM sensor node appears under its hardware category without guessing |

---

## 4. Jinky Task Modes & Specialist Role Profiles

| Feature / Control | What it is | What it does | How to use it | Examples |
| --- | --- | --- | --- | --- |
| **Auto Route** | Deterministic heuristic router | Inspects prompt keywords, `/` commands, and attached files to choose the leanest Task Mode automatically | Leave on **Auto route** for everyday prompts; override manually when forcing Research or Plan | `"Why did FPS drop?"` -> `Explanation` |
| **Question** | Lightweight Q&A intent | Answers direct coding or general questions with compact prompt framing and zero repository edit overhead | Select **Question** for fast explanations or snippets | `"What does RTSS 0x0000DEAD mean?"` |
| **Explanation** | Architectural & trace breakdown | Explains file behavior, bugs, or flows grounded strictly in visible files or conversation | Attach a file or line slice and choose **Explanation** | `"Trace lines 200-320 of server.ts"` |
| **Research** | Tavily web-grounded mode | Runs server-side Tavily search (when `TAVILY_API_KEY` is configured in `.env`), appends untrusted citations, and shows verified source links | Toggle **Web search (Tavily)** or pick **Research** for up-to-date facts | `"Latest Llama.cpp Gemma 4 release notes"` |
| **Plan Only** | Design & diff planning mode | Outputs a step-by-step technical plan without proposing or applying file edits | Pick **Plan** before requesting multi-file code changes | `"Plan how to add a new sensor category"` |
| **Build / Edit Plan** | Controlled patch & code mode | Clarifies ambiguity or proposes a plan first, then unlocks **Prepare patch for selected files**, git preflight, and user-confirmed patch apply | Select complete (non-sliced) workspace files, review Plan, click **Prepare patch**, inspect unified diff, then **Apply reviewed patch** | Modify `src/App.tsx` safely with SHA-256 lock verification |
| **Role Profiles (7)** | `Analyst`, `Planner`, `Explorer`, `Frontend`, `Backend/Sensor`, `Implementer`, `Verifier/Reviewer` | Focuses single-GGUF system rules—e.g. `Verifier/Reviewer` enforces `PF-007` exact execution traces and zero false-positive verdicts | Keep **Automatic role** or force **Verifier / reviewer** to audit a patch/snippet | Audit `fetchWithRetry` with **Verifier / reviewer** |

---

## 5. Jinky Slash Commands (`scraper.ts`)

| Command | Syntax | What it does | Output & Cost | Example |
| --- | --- | --- | --- | --- |
| **`/deals`** | `/deals <query> [--max GBP] [--min GBP] [--pages N] [--auction]` | Searches `ebay.co.uk` ending-soonest GBP listings (price + P&P) using isolated headless Edge/Chrome Playwright | Markdown table + top listing links; Jinky summarizes concisely | `/deals rtx 3070 ti --max 350` |
| **`/sold`** | `/sold <query> [--pages N]` | Scrapes eBay UK completed/sold listings and computes real average, median, min, and max GBP prices | Summary stats + sample sold Markdown table | `/sold ryzen 5 5600x` |
| **`/compare`** | `/compare <url1> <url2> [url3]` | Fetches 2–3 product URLs (SSRF-guarded) and compares title, brand, currency/price, and availability via JSON-LD | Side-by-side Markdown comparison table | `/compare https://... https://...` |
| **`/scrape`** | `/scrape <url>` | Extracts schema.org metadata, headings, and clean body text from any public `http(s)` webpage | Clean structured snippet (max ~5,500 chars) | `/scrape https://nodejs.org/en/about` |
| **`/table`** | `/table <url>` | Extracts structured HTML `<table>` elements into clean Markdown tables | Markdown tables (up to 4 tables, 30 rows each) | `/table https://en.wikipedia.org/...` |
| **`/docs`** | `/docs <url>` | Strips navbars/sidebars/footers to extract main `<article>` / `<main>` technical documentation & code blocks | Clean docs excerpt ready for Jinky | `/docs https://react.dev/reference/react/useMemo` |
| **`/releases`** | `/releases <owner/repo> [--limit N]` | Fetches real GitHub Releases Atom XML feed (`github.com/<owner>/<repo>/releases.atom`) | Latest tags, release dates, and summaries | `/releases ggml-org/llama.cpp --limit 5` |
| **`/lhm`** | `/lhm [filter] [--ask <question>]` | Queries live LibreHardwareMonitor (`:8085`) directly; `--ask` sends live sensor readings to Jinky | **0 LLM tokens** offline standalone; optional AI diagnostics with `--ask` | `/lhm gpu --ask why is hotspot high?` |
| **`/fps`** | `/fps [--ask <question>]` | Reads live RTSS Shared Memory / PresentMon FPS & frametime status directly without starting Jinky | **0 LLM tokens** offline standalone; optional AI commentary with `--ask` | `/fps` |
| **`/forge`** | `/forge [--ask <question>]` | Probes SD WebUI Forge (`:7860`) active checkpoint, sampler, VAE & live progress directly | **0 LLM tokens** offline standalone; optional AI help with `--ask` | `/forge` |
| **`/help-scrape` (`/?`)** | `/help-scrape` or `/?` | Prints the built-in Slash Command cheat sheet directly in Jinky Chat | **0 LLM tokens** — works even if `llama-server.exe` is stopped | `/?` |

---

## 6. Local Backend API Routes (`server.ts`)

| Route | Method | Protection | Purpose |
| --- | --- | --- | --- |
| `/api/health` | `GET` | Public | Returns server status, Gemini key status (boolean only), and port health |
| `/api/telemetry/librehardwaremonitor` | `GET` | Local | Relays `http://127.0.0.1:8085/data.json` + host CPU delta load |
| `/api/telemetry/fps/status` | `GET` | Localhost | Returns current FPS provider (`rtss` / `presentmon`), live FPS, frame time, and hooked apps |
| `/api/telemetry/fps/provider` | `POST` | Localhost | Switches between `rtss` and `presentmon` or locks an RTSS target PID |
| `/api/telemetry/presentmon/*` | `GET`/`POST` | Localhost | Lists Windows processes and starts/stops `PresentMon-2.6.1-x64.exe` |
| `/api/display/topmost` | `POST` | Localhost | Pins/unpins the Jinkymark Studio Display popup window above fullscreen apps via Win32 API |
| `/api/local-sd/ping` · `set-model` · `generate` · `progress` | `POST` | Local | Connects to local SD WebUI Forge (`:7860`), switches checkpoints, proxies generation, and polls live step/ETA/`it/s` progress |
| `/api/image-studio/*` | `GET`/`POST` | Local / Localhost | Catalogs ComfyUI checkpoints/UNETs/GGUFs/CLIPs/VAEs/LoRAs, streams live SSE WS previews & `it/s`, executes workflows, purges VRAM, and runs local Vision `--mmproj` `/describe` |
| `/api/gif-story/*` | `GET`/`POST` | Local / Localhost | Orchestrates ComfyUI lifecycle, VRAM purge, FFmpeg scene split/mux/render queue, live SSE progress & measured `it/s`, and `Force Reset` recovery |
| `/api/gemini/bezel` | `POST` | Public | Calls server-side `@google/genai` (`GEMINI_API_KEY`) to propose parametric bezel specs |
| `/api/jinky/status` · `start` · `stop` · `select-model` · `chat` | `GET`/`POST` | Localhost | Manages `llama-server.exe`, discovers GGUFs, polls `/slots`, streams completions, runs Tavily/slash tools |
| `/api/jinky/workspace/*` · `patch/*` · `validate` | `POST` | Localhost | Browses workspace (secrets/binaries excluded), reads line slices, checks diffs (`git apply --check`), applies SHA-256 locked patches, and runs `npm run lint`/`build` |
| `/api/scrape-commands` · `/api/scrape` | `GET`/`POST` | Localhost | Lists registered slash commands and executes standalone `scraper.ts` lookups |
| `/api/debug/logs` · `client-error` · `clear` · `support-bundle` | `GET`/`POST` | Localhost | Manages the redacted 500-entry ring buffer, disk log (`logs/panelforge-debug.log`), and JSON bundle download |

---

## 7. Scripts & Companion Tools

| File | Purpose | Notes |
| --- | --- | --- |
| **`Install-PanelForge.bat`** | First-time Windows installer (`C:\PanelForge`) | Installs/verifies Node, Git, Python, `npm install`, SD WebUI Forge + pinned venv constraints (`numpy==1.26.4`, `protobuf==4.25.3`, `scikit-image==0.22.0`), and `RealVisXL_V4.0_Lightning.safetensors` |
| **`Start-PanelForge.bat`** | Daily Windows launcher | Verifies all `package.json` dependencies in `node_modules`, optionally starts SD WebUI Forge (`--api --medvram-sdxl --xformers`), launches Jinkymark Studio (`tsx server.ts`), and opens `http://127.0.0.1:3000` once HTTP 200 responds |
| **`tools/jinky_voice_chat.py`** | Optional offline CPU voice interface for Jinky | Connects `faster-whisper` (CPU `int8`) + `kokoro-onnx` (CPU) to Jinky's `llama-server.exe` with `USE_MIC` text/voice toggle so 100% of RTX 3070 Ti VRAM remains dedicated to the GGUF |
| **`tools/PresentMon/PresentMon-2.6.1-x64.exe`** | Portable ETW FPS fallback | Used only when `PresentMon (ETW)` is selected in PC Bridge |

---

## 8. Troubleshooting Playbook

| Symptom | Cause | Fix |
| --- | --- | --- |
| Sensors show `Unavailable` | LHM Remote Web Server is off or stopped | Open LibreHardwareMonitor -> **Options -> Remote Web Server -> Run** on port `8085`, then verify PC Bridge is connected |
| RTSS shows `Inactive (0x0000DEAD)` | RTSS isn't running or another tool locks the dead map | Launch **RivaTuner Statistics Server** or **MSI Afterburner**, set **Application detection level** to `Low` or `Medium`, and click **Refresh RTSS** |
| PresentMon reports ETW access denied | Windows user lacks Performance Log Users permissions | Add your user via `lusrmgr.msc -> Performance Log Users`, re-login, or run `Start-PanelForge.bat` as Administrator |
| Tavily Web Search shows `HTTP 401` | `.env` missing or key quoted/malformed | Copy `.env.example` to `.env`, set `TAVILY_API_KEY=tvly-...` without quotes/spaces, and restart Jinkymark Studio |
| Jinky context hits `>92% High pressure` | Large attached files + long multi-turn history exceed `n_ctx` (`4096`) | Switch history cap to **Last 4** or uncheck history, or use **Optional line range slice** when reading huge files |
| Unified diff `git apply --check` fails | Line numbers or whitespace shifted in model diff | Click **Ask Jinky to fix diff formatting** and ensure complete (non-sliced) files are attached |


---

## Licensing & usage rights (project-wide Help reference)

| Feature area | What licence information applies | Where to check |
|---|---|---|
| Image Studio / Jinkymark Render Studio | Check each checkpoint, VAE, LoRA, ControlNet, extension and reference asset. Engine and model licences are separate. | [Model and Engine Licence Register](MODEL_AND_ENGINE_LICENSES.md) |
| GIF Story Maker / future Video Studio | Check each image/video model, adapter, interpolation model, font, soundtrack and source clip. | [Model and Engine Licence Register](MODEL_AND_ENGINE_LICENSES.md) and [Output and Content Rights](OUTPUT_AND_CONTENT_RIGHTS.md) |
| Music Studio | Check ACE-Step, MusicGen/AudioGen, Demucs weights, source audio, lyrics and samples separately. | [Model and Engine Licence Register](MODEL_AND_ENGINE_LICENSES.md) |
| Jinky voice / future UnifiedAudioDeck | Check TTS/STT software, model weights and voice packs independently. XTTS v2 is non-commercial only under CPML. | [Model and Engine Licence Register](MODEL_AND_ENGINE_LICENSES.md) |
| Jinky local LLM | Check the exact model card, revision, quantisation source and redistribution terms. | [Model and Engine Licence Register](MODEL_AND_ENGINE_LICENSES.md) |
| Sensor Panel / Font Studio | Check third-party telemetry tools, fonts and imported graphics. | [Third-party Notices](THIRD_PARTY_NOTICES.md) |
| All features | Generated output and imported media can have independent rights; local processing does not automatically grant commercial rights. | [Output and Content Rights](OUTPUT_AND_CONTENT_RIGHTS.md) |

**Warning rule:** Commercial status must be visible before a model is downloaded or activated. `Unverified` is not the same as commercially permitted. A user's acknowledgement cannot override the model's licence.


## Runtime model licence status (v1.6.116)

Image Studio's Model tab, GIF Story's ComfyUI model settings modal, and Music Studio show a shared licence warning for the active model artefacts. The lookup is exact-identifier-only and defaults all unknown model filenames to **Unverified — do not assume permission**. This is not an exact file-hash/revision audit, and it does not yet intercept downloads/imports or require a generation acknowledgement. See `MODEL_AND_ENGINE_LICENSES.md` for the remaining work.
```
