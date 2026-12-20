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
  DEFAULT_VISUAL_STYLE_ID,
  IMAGE_ASPECT_RATIOS,
  IMAGE_INTENT_PROFILES,
  IMAGE_PERFORMANCE_PRESETS,
  IMAGE_STUDIO_STYLES,
  IMAGE_STYLE_CATEGORIES,
  VISUAL_STYLE_CATEGORY_META,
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
  // Keep each lane isolated: a GGUF model is not a valid UNET choice (or vice versa).
  const allUnets = useMemo(
    () => (config.modelLane === 'gguf' ? catalog?.ggufUnets ?? [] : catalog?.unets ?? []),
    [catalog, config.modelLane],
  );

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
        (s.description?.toLowerCase().includes(q) ?? false) ||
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

            {/* Search + Default (Gina V2) + Clear */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-44">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={styleSearch}
                  onChange={(e) => setStyleSearch(e.target.value)}
                  placeholder={`Search ${IMAGE_STUDIO_STYLES.length} visual styles...`}
                  className="w-full rounded-md border border-slate-700 bg-[#0A0C10] pl-8 pr-7 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                />
                {styleSearch && (
                  <button
                    type="button"
                    onClick={() => setStyleSearch('')}
                    aria-label="Clear style search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  const isOnlyDefault =
                    config.selectedStyleIds.length === 1 && config.selectedStyleIds[0] === DEFAULT_VISUAL_STYLE_ID;
                  onPatchConfig({
                    selectedStyleIds: isOnlyDefault ? [] : [DEFAULT_VISUAL_STYLE_ID],
                  });
                }}
                title="Apply or clear the default Gina V2 visual style"
                className="rounded-md border border-emerald-500/50 bg-emerald-600/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-600/25 cursor-pointer whitespace-nowrap"
              >
                Default (Gina V2)
              </button>

              {config.selectedStyleIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => onPatchConfig({ selectedStyleIds: [] })}
                  className="rounded-md border border-slate-700 bg-[#0A0C10] px-2.5 py-1.5 text-xs text-slate-300 hover:border-red-500/50 hover:text-red-200 cursor-pointer whitespace-nowrap"
                >
                  Clear ({config.selectedStyleIds.length})
                </button>
              )}
            </div>

            {/* Category Filter Strip */}
            <div className="flex flex-wrap gap-1">
              {IMAGE_STYLE_CATEGORIES.map((cat) => {
                const active = styleCategory === cat.id;
                const catMeta = cat.id === 'all' ? null : VISUAL_STYLE_CATEGORY_META[cat.id];
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setStyleCategory(cat.id)}
                    className={`rounded border px-2 py-1 text-[10px] font-semibold uppercase tracking-wide transition-colors cursor-pointer ${
                      active
                        ? catMeta?.activeTabClass ?? 'border-sky-500/70 bg-sky-500/20 text-sky-200'
                        : 'border-slate-800 bg-[#0A0C10] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {cat.id === 'all' ? cat.label : catMeta?.shortLabel ?? cat.label}
                  </button>
                );
              })}
            </div>

            {/* Selected Styles Summary Chips */}
            {config.selectedStyleIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                {config.selectedStyleIds.map((id) => {
                  const style = IMAGE_STUDIO_STYLES.find((item) => item.id === id);
                  if (!style) return null;
                  const meta = VISUAL_STYLE_CATEGORY_META[style.category];
                  return (
                    <button
                      key={style.id}
                      type="button"
                      onClick={() => handleToggleStyle(style.id)}
                      title={style.description || style.prompt}
                      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer ${meta.badgeClass}`}
                    >
                      <span>{style.name}</span>
                      <X className="h-2.5 w-2.5" />
                    </button>
                  );
                })}
              </div>
            )}

            {/* Shared 175 Visual Styles Compact Grid */}
            <div className="max-h-72 overflow-y-auto pr-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
              {filteredStyles.map((style) => {
                const selected = config.selectedStyleIds.includes(style.id);
                const meta = VISUAL_STYLE_CATEGORY_META[style.category];
                return (
                  <button
                    key={style.id}
                    type="button"
                    aria-pressed={selected}
                    title={style.description || style.prompt}
                    onClick={() => handleToggleStyle(style.id)}
                    className={`group rounded-md border px-2 py-2 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-sky-500/80 bg-sky-500/12 text-slate-100'
                        : 'border-slate-800 bg-[#0A0C10] text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <span
                        className={`mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border transition-colors ${
                          selected
                            ? 'border-sky-400 bg-sky-500 text-slate-950'
                            : 'border-slate-500 bg-slate-900 text-transparent group-hover:border-slate-400'
                        }`}
                      >
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-1.5">
                          <span className="text-[11px] font-semibold leading-tight text-slate-100">
                            {style.name}
                          </span>
                          <span
                            className={`shrink-0 rounded border px-1 py-px text-[8px] font-bold uppercase tracking-wider leading-none ${meta.badgeClass}`}
                          >
                            {meta.shortLabel}
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-slate-400">
                          {style.description || style.prompt}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
              {filteredStyles.length === 0 && (
                <div className="col-span-full py-6 text-center text-xs text-slate-500">
                  No visual styles matched &ldquo;{styleSearch}&rdquo;.
                </div>
              )}
            </div>
            <p className="text-[10px] text-slate-500">
              Style selection is optional and reusable. Your original prompt stays unchanged; selected styles are appended only when generating.
            </p>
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
                        const laneModels =
                          lane === 'checkpoint'
                            ? catalog?.checkpoints ?? []
                            : lane === 'gguf'
                              ? catalog?.ggufUnets ?? []
                              : catalog?.unets ?? [];
                        const currentName = lane === 'checkpoint' ? config.checkpoint : config.unet;
                        const defaultName = laneModels.includes(currentName) ? currentName : laneModels[0] ?? '';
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
