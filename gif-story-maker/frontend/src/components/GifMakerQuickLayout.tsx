import React, { useState } from 'react';
import { Activity, Download, FolderPlus, Plus, Play, SlidersHorizontal, Trash2, Upload, Wand2 } from 'lucide-react';
import type {
  ComfyUiCatalog,
  ComfyUiGenerationSettings,
  ExportFormat,
  FfmpegFormatCapability,
  MediaAnalysisResult,
  StoryPanel,
  StoryProject,
} from '../types';
import { GifMakerStyleSelector } from './GifMakerStyleSelector';

type SourceMode = 'asset' | 'wan';
type GenerationMode = 'single' | 'sequential';

interface Props {
  project: StoryProject;
  selectedPanel: StoryPanel | null;
  comfySettings: ComfyUiGenerationSettings;
  comfyCatalog: ComfyUiCatalog | null;
  busyAi: boolean;
  busyUpload: boolean;
  sourceMode: SourceMode;
  onSourceModeChange: (mode: SourceMode) => void;
  onSelectPanel: (panelId: string) => void;
  onUpdateProject: (patch: Partial<StoryProject>) => void;
  onUpdatePanel: (panelId: string, patch: Partial<StoryPanel>) => void;
  onUpdateComfySettings: (patch: Partial<ComfyUiGenerationSettings>) => void;
  onUpload: () => void;
  onOpenModels: () => void;
  onGenerateSelected: () => void;
  onGenerateSequence: () => void;
  onAddScene: () => void;
  onAddChapter?: () => void;
  onDuplicateScene: () => void;
  onDeleteScene: () => void;
  onStartExport: (mode: GenerationMode, selectedPanelId: string | null, format: ExportFormat) => void;
  ffmpegCapabilities?: Record<string, FfmpegFormatCapability>;
  onAnalyzeMedia?: (sourceUrl: string) => Promise<MediaAnalysisResult>;
}

const QUICK_EXPORT_FORMATS: Array<{ value: ExportFormat; label: string }> = [
  { value: 'gif', label: '.GIF (2-Pass Palette)' },
  { value: 'webp', label: 'Animated .WebP' },
  { value: 'apng', label: 'Animated .APNG' },
  { value: 'mp4', label: '.MP4 (H.264)' },
  { value: 'webm', label: '.WebM (VP9)' },
  { value: 'mov', label: '.MOV (QuickTime)' },
  { value: 'whatsapp', label: 'WhatsApp .MP4 (≤720p)' },
  { value: 'avif', label: 'Animated .AVIF (AV1)' },
  { value: 'jxl', label: 'Animated .JXL (JPEG XL)' },
];

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const inputClass =
  'w-full rounded-md border border-[#3A2424] bg-[#090A0D] px-2 py-1.5 text-xs text-slate-100 outline-none focus:border-emerald-500/70';
const labelClass = 'block text-[9px] font-semibold uppercase tracking-wider text-slate-400';
const cardClass = 'rounded-xl border border-[#342020] bg-[#090D16] p-2.5';
const greenButton =
  'rounded-md border border-emerald-500/50 bg-emerald-500/10 px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-40';
const smallButton =
  'rounded-md border border-slate-700 bg-[#0A0D14] px-2 py-1 text-[9px] font-semibold text-slate-300 hover:border-emerald-500/50';

function updateSettings(project: StoryProject, patch: NonNullable<StoryProject['settings_json']>) {
  return { ...(project.settings_json || {}), ...patch };
}

function sceneDuration(panel: StoryPanel): number {
  return Math.max(0.2, Number(panel.duration_sec || 0) / Math.max(0.1, Number(panel.speed || 1)));
}

function formatCanonicalModelSummary(settings: ComfyUiGenerationSettings): string {
  const model =
    settings.video_loader === 'unet'
      ? settings.video_unet
      : settings.video_checkpoint || settings.video_unet;
  const engineLabel =
    settings.video_engine === 'none'
      ? 'Still only'
      : settings.video_engine === 'wan_i2v'
        ? 'Wan I2V'
        : settings.video_engine === 'wan_t2v'
          ? 'Wan T2V'
          : settings.video_engine === 'ltxv'
            ? 'LTX-Video'
            : 'Auto';
  return model ? `${engineLabel} · ${model}` : `${engineLabel} · Configure in Models`;
}

export const GifMakerQuickLayout: React.FC<Props> = (props) => {
  const {
    project,
    selectedPanel,
    comfySettings,
    busyAi,
    busyUpload,
    sourceMode,
    onSourceModeChange,
    onSelectPanel,
    onUpdateProject,
    onUpdatePanel,
    onUpdateComfySettings,
    onUpload,
    onOpenModels,
    onGenerateSelected,
    onGenerateSequence,
    onAddScene,
    onAddChapter,
    onDuplicateScene,
    onDeleteScene,
    onStartExport,
    ffmpegCapabilities,
    onAnalyzeMedia,
  } = props;

  const [exportFormat, setExportFormat] = useState<ExportFormat>('gif');
  const [analysisBusy, setAnalysisBusy] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<MediaAnalysisResult | null>(null);

  const selectedSourceUrl = selectedPanel?.source_url || '';
  const selectedFormatCap = ffmpegCapabilities?.[exportFormat];
  const selectedFormatUnavailable = Boolean(selectedFormatCap && !selectedFormatCap.supported);

  const handleAnalyzeSelected = async () => {
    if (!onAnalyzeMedia || !selectedSourceUrl) return;
    setAnalysisBusy(true);
    setAnalysisError(null);
    try {
      const result = await onAnalyzeMedia(selectedSourceUrl);
      setAnalysisResult(result);
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'Media analysis failed.');
      setAnalysisResult(null);
    } finally {
      setAnalysisBusy(false);
    }
  };

  const generationMode: GenerationMode =
    project.settings_json?.generation_mode === 'single' ? 'single' : 'sequential';
  const autoGenerate = Boolean(project.settings_json?.auto_generate_scenes);
  const scenes = project.panels;
  const totalDuration = scenes.reduce((sum, panel) => sum + sceneDuration(panel), 0);
  const fps = Math.max(1, Number(project.global_fps || 24));
  const frameDelay = Math.max(1, Number(project.frame_delay_ms || Math.round(1000 / fps)));
  const maxFrame = Math.max(
    1,
    Math.round(Number(selectedPanel?.duration_sec || 1) * Math.max(1, Number(selectedPanel?.fps_override || fps))),
  );
  const startFrame = Math.max(0, Number(selectedPanel?.trim_start_frame || 0));
  const endFrame = Math.max(startFrame + 1, Math.min(maxFrame, Number(selectedPanel?.trim_end_frame || maxFrame)));
  const targetDuration = Math.max(0, Math.min(360, Number(project.settings_json?.target_duration_sec ?? 30)));
  const durationMode = project.settings_json?.duration_mode || 'loop';
  const durationChoice =
    project.loop_mode === 'ping_pong' ? 'ping_pong' : durationMode === 'continuous' ? 'continuous' : 'loop';
  const rifeMultiplier = selectedPanel?.rife_multiplier ?? 1;

  const resolutionOptions =
    project.aspect_ratio === '9:16'
      ? [{ label: '480 × 854 · 480p', width: 480, height: 854 }, { label: '720 × 1280 · 720p', width: 720, height: 1280 }, { label: '1080 × 1920 · 1080p', width: 1080, height: 1920 }, { label: '1440 × 2560 · 1440p', width: 1440, height: 2560 }]
      : project.aspect_ratio === '1:1'
        ? [{ label: '512 × 512 · 512p', width: 512, height: 512 }, { label: '768 × 768 · 768p', width: 768, height: 768 }, { label: '1024 × 1024 · 1024p', width: 1024, height: 1024 }, { label: '1536 × 1536 · 1536p', width: 1536, height: 1536 }]
        : [{ label: '854 × 480 · 480p', width: 854, height: 480 }, { label: '1280 × 720 · 720p', width: 1280, height: 720 }, { label: '1920 × 1080 · 1080p', width: 1920, height: 1080 }, { label: '2560 × 1440 · 1440p', width: 2560, height: 1440 }];
  const currentResolution = `${project.width}x${project.height}`;

  const setDurationMode = (mode: 'loop' | 'continuous' | 'ping_pong') => {
    onUpdateProject({
      loop_mode: mode === 'ping_pong' ? 'ping_pong' : mode === 'continuous' ? 'once' : 'infinite',
      settings_json: updateSettings(project, { duration_mode: mode === 'continuous' ? 'continuous' : 'loop' }),
    });
  };
  const setFps = (value: number) => {
    const next = Math.max(1, Math.min(60, Math.round(value || 1)));
    onUpdateProject({ global_fps: next, frame_delay_ms: Math.round(1000 / next) });
  };
  const setFrameDelay = (value: number) => {
    const next = Math.max(1, Math.min(1000, Math.round(value || 1)));
    onUpdateProject({ frame_delay_ms: next, global_fps: Math.max(1, Math.min(60, Math.round(1000 / next))) });
  };

  return (
    <section className="mx-3 mb-2 rounded-xl border border-[#3A2424] bg-[#070A10] p-2.5 text-slate-100 sm:mx-4 sm:p-3">
      <header className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <p className="text-[8px] font-bold uppercase tracking-[0.26em] text-emerald-400">
              Asset + Generation Control
            </p>
            <h2 className="text-base font-bold tracking-tight text-white">GIF Studio</h2>
          </div>
          <button
            type="button"
            onClick={onOpenModels}
            title="Open the canonical ComfyUI Models modal to configure models, encoders, VAE, LoRA, samplers, I2V continuity, and interpolation."
            className="inline-flex items-center gap-1.5 rounded-md border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1.5 text-[10px] font-semibold text-cyan-200 hover:bg-cyan-500/20"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span className="max-w-64 truncate">{formatCanonicalModelSummary(comfySettings)}</span>
          </button>
        </div>

        <div className="flex rounded-lg border border-[#3A2424] bg-[#080A0F] p-0.5">
          <button
            type="button"
            onClick={() => onSourceModeChange('asset')}
            className={`min-w-28 rounded-md px-3 py-1.5 text-[10px] font-bold uppercase ${
              sourceMode === 'asset' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            Local Asset
          </button>
          <button
            type="button"
            onClick={() => onSourceModeChange('wan')}
            className={`min-w-28 rounded-md px-3 py-1.5 text-[10px] font-bold uppercase ${
              sourceMode === 'wan' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            Generate
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 items-start gap-2.5 xl:grid-cols-12">
        <div className="min-w-0 max-h-[38vh] space-y-2.5 overflow-y-auto pr-1 xl:col-span-7">
          <section className={cardClass}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3">
                <div>
                  <h3 className="text-[10px] font-bold uppercase tracking-widest text-fuchsia-300">
                    Generation Mode
                  </h3>
                  <p className="text-[9px] text-slate-500">Single clip or multi-scene sequential story.</p>
                </div>
                <select
                  value={generationMode}
                  onChange={(e) =>
                    onUpdateProject({
                      settings_json: updateSettings(project, {
                        generation_mode: e.target.value as GenerationMode,
                      }),
                    })
                  }
                  className={inputClass + ' max-w-36'}
                >
                  <option value="single">Single Clip</option>
                  <option value="sequential">Sequential Story</option>
                </select>
              </div>
              <label className={labelClass + ' min-w-40'}>
                Output Resolution
                <select
                  value={currentResolution}
                  title="Choose the export canvas size. The selected aspect ratio is preserved and the export is scaled to these dimensions."
                  onChange={(e) => {
                    const [width, height] = e.target.value.split('x').map(Number);
                    if (Number.isFinite(width) && Number.isFinite(height) && width >= 160 && height >= 160) {
                      onUpdateProject({ width, height });
                    }
                  }}
                  className={inputClass + ' mt-1'}
                >
                  {!resolutionOptions.some(option => option.width === project.width && option.height === project.height) && (
                    <option value={currentResolution}>Current · {project.width} × {project.height}</option>
                  )}
                  {resolutionOptions.map(option => (
                    <option key={`${option.width}x${option.height}`} value={`${option.width}x${option.height}`}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <span className="mt-0.5 block text-[8px] font-normal normal-case tracking-normal text-slate-500">
                  Export canvas size; source media remains unchanged.
                </span>
              </label>
              <div className="flex flex-wrap gap-1.5 text-[10px] tabular-nums">
                {[
                  ['Scenes', String(scenes.length)],
                  ['Total', totalDuration.toFixed(1) + 's'],
                  ['Res', project.width + '×' + project.height],
                  ['FPS', String(fps)],
                ].map(([label, value]) => (
                  <div key={label} className="rounded border border-slate-800 bg-[#080B12] px-2 py-1">
                    <span className="text-[8px] uppercase tracking-wider text-slate-500 mr-1">{label}</span>
                    <span className="font-bold text-emerald-300">{value}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <GifMakerStyleSelector project={project} onUpdateProject={onUpdateProject} />

          <section className={cardClass}>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[10px] font-bold uppercase tracking-widest text-fuchsia-300">
                  Scenes &amp; Chapters
                </h3>
                <p className="text-[9px] text-slate-500">Select and edit each scene or chapter in the sequence.</p>
              </div>
              <div className="flex items-center gap-1.5">
                {onAddChapter && (
                  <button type="button" onClick={onAddChapter} className={smallButton}>
                    <FolderPlus className="mr-1 inline h-3 w-3" /> Add Chapter
                  </button>
                )}
                <button type="button" onClick={onAddScene} className={greenButton}>
                  <Plus className="mr-1 inline h-3 w-3" /> Add Scene
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
              {scenes.map((panel, index) => {
                const chapter = project.chapters.find((c) => c.id === panel.chapter_id);
                return (
                  <button
                    type="button"
                    key={panel.id}
                    onClick={() => onSelectPanel(panel.id)}
                    className={`w-full rounded-md border p-2 text-left transition-colors ${
                      selectedPanel?.id === panel.id
                        ? 'border-fuchsia-500/60 bg-fuchsia-500/10'
                        : 'border-slate-800 bg-[#080B12] hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[9px] font-bold uppercase tracking-wider text-slate-200">
                        {String(index + 1).padStart(2, '0')} · {panel.title || `Scene ${index + 1}`}
                      </span>
                      <span className="shrink-0 font-mono text-[9px] text-slate-400">
                        {sceneDuration(panel).toFixed(1)}s · {panel.transition_type}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[9px] text-slate-500">
                      {chapter ? `${chapter.title.replace(/Â·/g, '·')} · ` : ''}
                      {panel.prompt || 'No prompt yet'}
                    </p>
                  </button>
                );
              })}
              {scenes.length === 0 && (
                <p className="col-span-full rounded border border-dashed border-slate-700 p-3 text-center text-[10px] text-slate-500">
                  Import media or add a scene to begin.
                </p>
              )}
            </div>
          </section>

          {selectedPanel && (
            <section className={cardClass}>
              <div className="mb-1.5 flex items-center justify-between">
                <h3 className="text-[10px] font-bold uppercase tracking-widest text-fuchsia-300">
                  Scene Inspector
                </h3>
                <span className="font-mono text-[9px] text-slate-500">Seed {selectedPanel.seed}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <label className={labelClass + ' col-span-2'}>
                  Scene Title
                  <input
                    value={selectedPanel.title}
                    onChange={(e) => onUpdatePanel(selectedPanel.id, { title: e.target.value })}
                    className={inputClass + ' mt-1'}
                  />
                </label>
                <label className={labelClass}>
                  Seconds
                  <input
                    type="number"
                    min={0.2}
                    max={120}
                    step={0.1}
                    value={selectedPanel.duration_sec}
                    onChange={(e) =>
                      onUpdatePanel(selectedPanel.id, {
                        duration_sec: Math.max(0.2, Math.min(120, Number(e.target.value) || 0.2)),
                      })
                    }
                    className={inputClass + ' mt-1'}
                  />
                </label>
                <label className={labelClass}>
                  Transition
                  <select
                    value={selectedPanel.transition_type}
                    onChange={(e) =>
                      onUpdatePanel(selectedPanel.id, {
                        transition_type: e.target.value as StoryPanel['transition_type'],
                      })
                    }
                    className={inputClass + ' mt-1'}
                  >
                    <option value="cut">Cut</option>
                    <option value="crossfade">Crossfade</option>
                    <option value="ease_loop">Ease Loop</option>
                  </select>
                </label>
                <label className={labelClass + ' col-span-2 sm:col-span-4'}>
                  Scene Prompt
                  <textarea
                    rows={2}
                    value={selectedPanel.prompt}
                    onChange={(e) => onUpdatePanel(selectedPanel.id, { prompt: e.target.value })}
                    placeholder="Describe only what happens in this scene…"
                    className={inputClass + ' mt-1 resize-y'}
                  />
                </label>
                <label className={labelClass}>
                  Seed Mode
                  <select
                    value={selectedPanel.seed_mode || 'random'}
                    onChange={(e) =>
                      onUpdatePanel(selectedPanel.id, { seed_mode: e.target.value as 'random' | 'fixed' })
                    }
                    className={inputClass + ' mt-1'}
                  >
                    <option value="random">Random Each Run</option>
                    <option value="fixed">Fixed Seed</option>
                  </select>
                </label>
                <label className={labelClass}>
                  Seed
                  <input
                    type="number"
                    value={selectedPanel.seed}
                    disabled={!project.lock_seed && (selectedPanel.seed_mode || 'random') !== 'fixed'}
                    onChange={(e) => onUpdatePanel(selectedPanel.id, { seed: Number(e.target.value) || 0 })}
                    className={inputClass + ' mt-1 disabled:opacity-50'}
                  />
                </label>
                <label className="col-span-2 flex items-center gap-2 rounded-md border border-slate-800 bg-[#080B12] px-2.5 py-1.5 text-[9px] text-slate-300">
                  <input
                    type="checkbox"
                    checked={selectedPanel.use_previous_frame !== false}
                    onChange={(e) =>
                      onUpdatePanel(selectedPanel.id, { use_previous_frame: e.target.checked })
                    }
                    className="accent-emerald-500"
                  />
                  Use Previous Frame for this scene
                </label>
              </div>
              {project.lock_seed && (
                <p className="mt-1.5 text-[9px] text-amber-300">
                  Project-level seed lock is enabled in Advanced tools and overrides this scene&apos;s seed mode.
                </p>
              )}
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateComfySettings({ keep_character: !comfySettings.keep_character })
                    }
                    className={smallButton}
                  >
                    {comfySettings.keep_character ? 'Keep Character On' : 'Keep Character Off'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateComfySettings({ keep_environment: !comfySettings.keep_environment })
                    }
                    className={smallButton}
                  >
                    {comfySettings.keep_environment ? 'Keep Environment On' : 'Keep Environment Off'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateComfySettings({ keep_camera: !comfySettings.keep_camera })
                    }
                    className={smallButton}
                  >
                    {comfySettings.keep_camera ? 'Keep Camera On' : 'Keep Camera Off'}
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={onDuplicateScene} className={smallButton}>
                    Duplicate
                  </button>
                  <button
                    type="button"
                    onClick={onDeleteScene}
                    disabled={scenes.length <= 1}
                    className="rounded-md border border-red-500/40 bg-red-500/5 px-2 py-1 text-[9px] font-semibold text-red-300 disabled:opacity-40"
                  >
                    <Trash2 className="mr-1 inline h-3 w-3" /> Delete
                  </button>
                </div>
              </div>
            </section>
          )}
        </div>

        <div className="min-w-0 max-h-[38vh] space-y-2.5 overflow-y-auto pr-1 xl:col-span-5">
          {sourceMode === 'asset' ? (
            <section className={cardClass}>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onUpload}
                  disabled={busyUpload}
                  className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-dashed border-slate-700 bg-[#080B12] px-3 py-3 text-center hover:border-emerald-500/60 disabled:opacity-50"
                >
                  <Upload className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span className="text-[10px] font-bold uppercase text-slate-200">
                    {busyUpload ? 'Importing media…' : 'Import MP4 / MOV / PNG'}
                  </span>
                </button>
              </div>
              <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                <label className={labelClass}>
                  Scene / Source
                  <select
                    value={selectedPanel?.id || ''}
                    onChange={(e) => onSelectPanel(e.target.value)}
                    className={inputClass + ' mt-1'}
                  >
                    {scenes.map((panel, index) => (
                      <option key={panel.id} value={panel.id}>
                        {panel.title || `Scene ${index + 1}`}
                      </option>
                    ))}
                    {scenes.length === 0 && <option value="">No local source imported</option>}
                  </select>
                </label>
                <div className="rounded-md border border-slate-800 bg-[#070A10] px-2 py-1.5">
                  <div className="text-[8px] font-bold uppercase text-slate-400">Source</div>
                  <div className="mt-0.5 truncate font-mono text-[9px] text-slate-500" title={selectedPanel?.source_path || selectedPanel?.source_url || ''}>
                    {selectedPanel?.source_path || selectedPanel?.source_url || 'No source file yet'}
                  </div>
                </div>
              </div>
            </section>
          ) : (
            <section className={cardClass}>
              <div>
                <h3 className="text-[10px] font-bold uppercase tracking-widest text-emerald-300">
                  Generate Scene Media
                </h3>
                <p className="mt-0.5 text-[9px] text-slate-500">
                  Uses the active model selected in the header and optional shared visual styles. Never downloads weights.
                </p>
              </div>
              <label className="mt-2 flex items-center gap-2 text-[9px] text-slate-400">
                <input
                  type="checkbox"
                  checked={autoGenerate}
                  onChange={(e) =>
                    onUpdateProject({
                      settings_json: updateSettings(project, { auto_generate_scenes: e.target.checked }),
                    })
                  }
                  className="accent-emerald-500"
                />
                Auto-generate prompted scenes in order
              </label>
              <button
                type="button"
                onClick={autoGenerate && generationMode === 'sequential' ? onGenerateSequence : onGenerateSelected}
                disabled={busyAi || (!selectedPanel?.prompt.trim() && !(autoGenerate && generationMode === 'sequential'))}
                className={greenButton + ' mt-2 w-full py-2.5'}
              >
                <Wand2 className="mr-1.5 inline h-3.5 w-3.5" />
                {busyAi
                  ? 'Generating…'
                  : autoGenerate && generationMode === 'sequential'
                    ? 'Generate Story'
                    : 'Generate'}
              </button>
            </section>
          )}

          <section className={cardClass}>
            <div className="mb-1.5 flex items-center justify-between">
              <h3 className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">
                Frame Range &amp; Timing
              </h3>
              <span className="font-mono text-[9px] text-emerald-300 tabular-nums">
                {startFrame}–{endFrame}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className={labelClass}>
                Start Frame
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, maxFrame - 1)}
                  value={Math.min(startFrame, maxFrame - 1)}
                  disabled={!selectedPanel || selectedPanel.media_type === 'image'}
                  onChange={(e) => {
                    if (selectedPanel) {
                      onUpdatePanel(selectedPanel.id, {
                        trim_start_frame: Math.min(Number(e.target.value), endFrame - 1),
                      });
                    }
                  }}
                  className="mt-1 w-full accent-blue-500"
                />
              </label>
              <label className={labelClass}>
                End Frame
                <input
                  type="range"
                  min={1}
                  max={maxFrame}
                  value={Math.min(maxFrame, endFrame)}
                  disabled={!selectedPanel || selectedPanel.media_type === 'image'}
                  onChange={(e) => {
                    if (selectedPanel) {
                      onUpdatePanel(selectedPanel.id, {
                        trim_end_frame: Math.max(startFrame + 1, Number(e.target.value)),
                      });
                    }
                  }}
                  className="mt-1 w-full accent-blue-500"
                />
              </label>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <label className={labelClass}>
                FPS
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={fps}
                  onChange={(e) => setFps(Number(e.target.value))}
                  className={inputClass + ' mt-1'}
                />
              </label>
              <label className={labelClass}>
                Delay ms
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={frameDelay}
                  onChange={(e) => setFrameDelay(Number(e.target.value))}
                  className={inputClass + ' mt-1'}
                />
              </label>
              <label className={labelClass}>
                Export Interp.
                <select
                  value={rifeMultiplier}
                  disabled={!selectedPanel || selectedPanel.media_type === 'image'}
                  title={
                    selectedPanel?.media_type === 'image'
                      ? 'FFmpeg motion interpolation applies to video/GIF sources.'
                      : 'FFmpeg minterpolate multiplier for local export (capped at 60 FPS).'
                  }
                  onChange={(e) =>
                    onUpdatePanel(selectedPanel!.id, {
                      rife_multiplier: Number(e.target.value) as 1 | 2 | 4,
                    })
                  }
                  className={inputClass + ' mt-1 disabled:opacity-50'}
                >
                  <option value={1}>Off</option>
                  <option value={2}>2×</option>
                  <option value={4}>4×</option>
                </select>
              </label>
            </div>
          </section>

          <section className="rounded-xl border border-[#4A2828] bg-[#090B10] p-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">
                Output Duration
              </h3>
              <span className="font-mono text-[10px] text-cyan-300 tabular-nums">
                {Math.floor(targetDuration / 60)}:{String(Math.round(targetDuration % 60)).padStart(2, '0')}
              </span>
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                type="range"
                min={0}
                max={360}
                step={1}
                value={targetDuration}
                onChange={(e) =>
                  onUpdateProject({
                    settings_json: updateSettings(project, { target_duration_sec: Number(e.target.value) }),
                  })
                }
                className="flex-1 accent-blue-500"
              />
              <input
                type="number"
                min={0}
                max={360}
                step={0.1}
                aria-label="Exact output duration in seconds"
                value={targetDuration}
                onChange={(e) =>
                  onUpdateProject({
                    settings_json: updateSettings(project, {
                      target_duration_sec: Math.max(0, Math.min(360, Number(e.target.value) || 0)),
                    }),
                  })
                }
                className="w-16 rounded-md border border-[#3A2424] bg-[#090A0D] px-2 py-1 text-xs font-mono text-slate-100"
              />
            </div>
            <div className="mt-2 grid grid-cols-3 gap-1">
              {[
                ['loop', 'Loop'],
                ['continuous', 'Continuous'],
                ['ping_pong', 'Ping-Pong'],
              ].map(([value, label]) => (
                <button
                  type="button"
                  key={value}
                  onClick={() => setDurationMode(value as 'loop' | 'continuous' | 'ping_pong')}
                  className={`rounded border px-1 py-1.5 text-[9px] font-bold uppercase ${
                    durationChoice === value
                      ? 'border-amber-500/70 bg-amber-500/10 text-amber-200'
                      : 'border-slate-800 bg-[#080B12] text-slate-500'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>

          {onAnalyzeMedia && (
            <section className={cardClass}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">
                    GIF / Media Analyser
                  </h3>
                  <p className="text-[9px] text-slate-500">
                    Read-only FFprobe check for codec, frames, FPS, alpha &amp; format advice.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleAnalyzeSelected()}
                  disabled={analysisBusy || !selectedSourceUrl}
                  title="Inspect the selected scene's source file with FFprobe without modifying it."
                  className={smallButton + ' inline-flex items-center gap-1 disabled:opacity-40'}
                >
                  <Activity className="h-3 w-3 text-cyan-300" />
                  <span>{analysisBusy ? 'Analysing…' : 'Analyse Media'}</span>
                </button>
              </div>
              {analysisError && (
                <p className="mt-1.5 rounded border border-red-500/40 bg-red-950/30 px-2 py-1 text-[9px] text-red-300">
                  {analysisError}
                </p>
              )}
              {analysisResult && (
                <div className="mt-2 space-y-1.5 rounded-md border border-slate-800 bg-[#070A10] p-2 text-[9px]">
                  <div className="grid grid-cols-3 gap-1.5 font-mono tabular-nums text-slate-200">
                    <div><span className="text-slate-500">Codec:</span> {analysisResult.codec}</div>
                    <div><span className="text-slate-500">Px:</span> {analysisResult.pixel_format}</div>
                    <div><span className="text-slate-500">Size:</span> {formatBytes(analysisResult.size_bytes)}</div>
                    <div><span className="text-slate-500">Res:</span> {analysisResult.width}×{analysisResult.height}</div>
                    <div><span className="text-slate-500">FPS:</span> {analysisResult.fps ?? '—'}</div>
                    <div><span className="text-slate-500">Dur:</span> {analysisResult.duration_sec.toFixed(2)}s</div>
                    <div>
                      <span className="text-slate-500">Frames:</span>{' '}
                      {analysisResult.frame_count ?? '—'}
                      {analysisResult.frame_count_source === 'estimated' ? ' (est)' : ''}
                    </div>
                    <div><span className="text-slate-500">Alpha:</span> {analysisResult.has_alpha ? 'Yes' : 'No'}</div>
                    <div><span className="text-slate-500">Audio:</span> {analysisResult.has_audio ? 'Yes' : 'No'}</div>
                  </div>
                  {analysisResult.warnings.length > 0 && (
                    <ul className="list-disc space-y-0.5 pl-4 text-amber-300">
                      {analysisResult.warnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-1.5">
                    <span className="text-slate-400">
                      Suggested: <strong className="text-emerald-300 uppercase">{analysisResult.recommended_format}</strong> — {analysisResult.recommended_reason}
                    </span>
                    {analysisResult.recommended_format !== exportFormat && (
                      <button
                        type="button"
                        onClick={() => setExportFormat(analysisResult.recommended_format)}
                        className="rounded border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[9px] font-semibold text-emerald-200 hover:bg-emerald-500/20"
                      >
                        Use {analysisResult.recommended_format.toUpperCase()}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </section>
          )}

          <div className="space-y-1.5">
            <label className={labelClass}>
              Export Format
              <select
                value={exportFormat}
                onChange={(e) => setExportFormat(e.target.value as ExportFormat)}
                aria-label="Quick export file format"
                className={inputClass + ' mt-1'}
              >
                {QUICK_EXPORT_FORMATS.map((opt) => {
                  const cap = ffmpegCapabilities?.[opt.value];
                  const unavailable = cap ? !cap.supported : false;
                  return (
                    <option key={opt.value} value={opt.value}>
                      {unavailable ? `${opt.label} — Unavailable` : opt.label}
                    </option>
                  );
                })}
              </select>
            </label>
            {selectedFormatUnavailable && (
              <p className="rounded border border-rose-500/35 bg-rose-500/10 px-2 py-1 text-[9px] text-rose-200">
                {selectedFormatCap?.reason || `.${exportFormat.toUpperCase()} is not supported by this FFmpeg build.`}
              </p>
            )}
            <button
              type="button"
              onClick={() => onStartExport(generationMode, selectedPanel?.id || null, exportFormat)}
              disabled={!scenes.length || (generationMode === 'single' && !selectedPanel) || selectedFormatUnavailable}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-xs font-black uppercase tracking-wide text-slate-950 shadow-lg shadow-emerald-950/30 hover:bg-emerald-400 disabled:opacity-40"
            >
              <Play className="h-4 w-4" /> Process {exportFormat.toUpperCase()} Locally <Download className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
