import React from 'react';
import { Download, Plus, Play, Settings2, Trash2, Upload, Wand2 } from 'lucide-react';
import type { ComfyUiCatalog, ComfyUiGenerationSettings, StoryPanel, StoryProject } from '../types';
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
  onDuplicateScene: () => void;
  onDeleteScene: () => void;
  onStartExport: (mode: GenerationMode, selectedPanelId: string | null) => void;
}

const inputClass = 'w-full rounded-md border border-[#3A2424] bg-[#090A0D] px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-emerald-500/70';
const labelClass = 'block text-[9px] font-semibold uppercase tracking-wider text-slate-400';
const cardClass = 'rounded-xl border border-[#342020] bg-[#090D16] p-3';
const greenButton = 'rounded-md border border-emerald-500/50 bg-emerald-500/10 px-2.5 py-2 text-[10px] font-semibold uppercase tracking-wide text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-40';
const smallButton = 'rounded-md border border-slate-700 bg-[#0A0D14] px-2 py-1.5 text-[9px] font-semibold text-slate-300 hover:border-emerald-500/50';

function updateSettings(project: StoryProject, patch: NonNullable<StoryProject['settings_json']>) {
  return { ...(project.settings_json || {}), ...patch };
}

function sceneDuration(panel: StoryPanel): number {
  return Math.max(0.2, Number(panel.duration_sec || 0) / Math.max(0.1, Number(panel.speed || 1)));
}

export const GifMakerQuickLayout: React.FC<Props> = (props) => {
  const {
    project, selectedPanel, comfySettings, comfyCatalog, busyAi, busyUpload, sourceMode,
    onSourceModeChange, onSelectPanel, onUpdateProject, onUpdatePanel, onUpdateComfySettings,
    onUpload, onOpenModels, onGenerateSelected, onGenerateSequence, onAddScene,
    onDuplicateScene, onDeleteScene, onStartExport,
  } = props;
  const generationMode: GenerationMode = project.settings_json?.generation_mode === 'single' ? 'single' : 'sequential';
  const autoGenerate = Boolean(project.settings_json?.auto_generate_scenes);
  const scenes = project.panels;
  const totalDuration = scenes.reduce((sum, panel) => sum + sceneDuration(panel), 0);
  const fps = Math.max(1, Number(project.global_fps || 24));
  const frameDelay = Math.max(1, Number(project.frame_delay_ms || Math.round(1000 / fps)));
  const maxFrame = Math.max(1, Math.round(Number(selectedPanel?.duration_sec || 1) * Math.max(1, Number(selectedPanel?.fps_override || fps))));
  const startFrame = Math.max(0, Number(selectedPanel?.trim_start_frame || 0));
  const endFrame = Math.max(startFrame + 1, Math.min(maxFrame, Number(selectedPanel?.trim_end_frame || maxFrame)));
  const targetDuration = Math.max(0, Math.min(360, Number(project.settings_json?.target_duration_sec ?? 30)));
  const durationMode = project.settings_json?.duration_mode || 'loop';
  const durationChoice = project.loop_mode === 'ping_pong' ? 'ping_pong' : durationMode === 'continuous' ? 'continuous' : 'loop';
  const rifeMultiplier = selectedPanel?.rife_multiplier ?? 1;
  const models = [
    ...(comfyCatalog?.checkpoints || []).filter(name => /wan|ltx|hunyuan|video/i.test(name)).map(name => ({ id: name, kind: 'checkpoint' as const })),
    ...(comfyCatalog?.unets || []).filter(name => /wan|ltx|hunyuan|video/i.test(name)).map(name => ({ id: name, kind: 'unet' as const })),
  ];
  const selectedModel = comfySettings.video_loader === 'unet'
    ? comfySettings.video_unet
    : comfySettings.video_checkpoint || comfySettings.video_unet;
  const modelPrecisionOptions = comfyCatalog?.weight_dtypes?.length
    ? comfyCatalog.weight_dtypes
    : ['default', 'fp8_e4m3fn', 'fp8_e4m3fn_fast', 'fp8_e5m2'];
  const samplers = comfyCatalog?.samplers?.length ? comfyCatalog.samplers : ['euler', 'uni_pc', 'euler_ancestral'];
  const schedulers = comfyCatalog?.schedulers?.length ? comfyCatalog.schedulers : ['normal', 'simple', 'karras'];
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
    <section className="mx-3 mb-3 rounded-xl border border-[#3A2424] bg-[#070A10] p-3 text-slate-100 sm:mx-4 sm:p-4">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[9px] font-bold uppercase tracking-[0.28em] text-emerald-400">Asset + Generation Control</p>
          <h2 className="mt-1 text-lg font-bold tracking-tight text-white">GIF Studio</h2>
        </div>
        <div className="flex rounded-lg border border-[#3A2424] bg-[#080A0F] p-1">
          <button type="button" onClick={() => onSourceModeChange('asset')} className={`min-w-32 rounded-md px-4 py-2 text-[10px] font-bold uppercase ${sourceMode === 'asset' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'}`}>Local Asset</button>
          <button type="button" onClick={() => onSourceModeChange('wan')} className={`min-w-32 rounded-md px-4 py-2 text-[10px] font-bold uppercase ${sourceMode === 'wan' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'}`}>Wan 2.1 Generate</button>
        </div>
      </header>

      <div className="grid grid-cols-1 items-start gap-3 xl:grid-cols-2">
        <div className="min-w-0 max-h-[72vh] space-y-3 overflow-y-auto pr-2">
          <section className={cardClass}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[10px] font-bold uppercase tracking-widest text-fuchsia-300">Generation Mode</h3>
                <p className="mt-1 text-[9px] text-slate-500">Choose one clip or a multi-scene sequential story.</p>
              </div>
              <select value={generationMode} onChange={e => onUpdateProject({ settings_json: updateSettings(project, { generation_mode: e.target.value as GenerationMode }) })} className={inputClass + ' max-w-40'}>
                <option value="single">Single Clip</option>
                <option value="sequential">Sequential Story</option>
              </select>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                ['Scenes', String(scenes.length)],
                ['Total', totalDuration.toFixed(1) + 's'],
                ['Res', project.width + '×' + project.height],
                ['FPS / RIFE', fps + ' / ' + rifeMultiplier + '×'],
              ].map(([label, value]) => <div key={label} className="rounded border border-slate-800 bg-[#080B12] p-2">
                <div className="text-[8px] uppercase tracking-wider text-slate-500">{label}</div>
                <div className="mt-1 text-[11px] font-bold tabular-nums text-emerald-300">{value}</div>
              </div>)}
            </div>
          </section>

          <GifMakerStyleSelector project={project} onUpdateProject={onUpdateProject} />

          <section className="rounded-xl border border-[#4A2828] bg-[#090B10] p-3">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-[10px] font-bold uppercase tracking-widest text-amber-300">Wan 2.1 Video Engine</h3>
                <p className="mt-1 text-[9px] text-slate-500">VRAM-aware generation settings. Heavy video models still depend on the local ComfyUI setup.</p>
              </div>
              <button type="button" onClick={onOpenModels} className={smallButton}><Settings2 className="mr-1 inline h-3 w-3" /> Full Models</button>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className={labelClass}>Video Engine
                <select value={comfySettings.video_engine} onChange={e => onUpdateComfySettings({ video_engine: e.target.value as ComfyUiGenerationSettings['video_engine'] })} className={inputClass + ' mt-1'}>
                  <option value="wan_i2v">Wan 2.1 · Image to Video</option><option value="wan_t2v">Wan 2.1 · Text to Video</option><option value="ltxv">LTX-Video</option><option value="auto">Auto</option><option value="none">Still image only</option>
                </select>
              </label>
              <label className={labelClass}>Model
                <select value={selectedModel} onChange={e => {
                  const chosen = models.find(model => model.id === e.target.value);
                  if (chosen?.kind === 'unet') onUpdateComfySettings({ video_loader: 'unet', video_unet: chosen.id });
                  else if (chosen) onUpdateComfySettings({ video_loader: 'checkpoint', video_checkpoint: chosen.id });
                }} className={inputClass + ' mt-1'} disabled={models.length === 0}>
                  <option value="">{models.length ? 'Select local video model…' : 'No model inventory loaded'}</option>
                  {models.map(model => <option key={model.kind + model.id} value={model.id}>{model.id}</option>)}
                </select>
              </label>
              <label className={labelClass}>Model Precision
                <select value={comfySettings.video_weight_dtype} onChange={e => onUpdateComfySettings({ video_weight_dtype: e.target.value })} className={inputClass + ' mt-1'}>
                  {modelPrecisionOptions.map(value => <option key={value} value={value}>{value === 'fp8_e4m3fn' ? 'FP8 e4m3fn · 8GB profile' : value}</option>)}
                </select>
              </label>
              <label className={labelClass}>Sampling Steps
                <div className="mt-1 flex gap-1">
                  {[20, 22, 25].map(steps => <button type="button" key={steps} onClick={() => onUpdateComfySettings({ video_steps: steps, video_cfg: 3.5 })} className={`flex-1 rounded border px-2 py-2 text-[9px] font-semibold ${comfySettings.video_steps === steps ? 'border-emerald-500 bg-emerald-500/15 text-emerald-200' : 'border-slate-700 bg-[#080B12] text-slate-400'}`}>{steps} steps</button>)}
                </div>
                <input type="range" min={4} max={30} step={1} value={comfySettings.video_steps} onChange={e => onUpdateComfySettings({ video_steps: Number(e.target.value) })} className="mt-2 w-full accent-emerald-500" />
                <span className="mt-1 block text-right font-mono text-[9px] text-emerald-300">{comfySettings.video_steps} steps</span>
              </label>
              <label className={labelClass}>CFG Scale
                <input type="range" min={1} max={10} step={0.1} value={comfySettings.video_cfg} onChange={e => onUpdateComfySettings({ video_cfg: Number(e.target.value) })} className="mt-2 w-full accent-emerald-500" />
                <span className="mt-1 block text-right font-mono text-[9px] text-emerald-300">{comfySettings.video_cfg.toFixed(1)}</span>
              </label>
              <label className={labelClass}>Sampler
                <select value={comfySettings.video_sampler} onChange={e => onUpdateComfySettings({ video_sampler: e.target.value })} className={inputClass + ' mt-1'}>{samplers.map(value => <option key={value}>{value}</option>)}</select>
              </label>
              <label className={labelClass}>Scheduler
                <select value={comfySettings.video_scheduler} onChange={e => onUpdateComfySettings({ video_scheduler: e.target.value })} className={inputClass + ' mt-1'}>{schedulers.map(value => <option key={value}>{value}</option>)}</select>
              </label>
            </div>

            <div className="mt-3">
              <div className="mb-1 flex items-center justify-between"><span className={labelClass}>Resolution Target</span><span className="font-mono text-[9px] text-cyan-300">{project.width} × {project.height}</span></div>
              <div className="grid grid-cols-3 gap-1">
                {[
                  { label: '768×768 · 1:1', width: 768, height: 768 },
                  { label: '848×480 · 16:9', width: 848, height: 480 },
                  { label: '512×512 · Fast', width: 512, height: 512 },
                ].map(size => <button type="button" key={size.label} onClick={() => { onUpdateProject({ width: size.width, height: size.height, aspect_ratio: size.width === size.height ? '1:1' : '16:9' }); onUpdateComfySettings({ video_long_side: Math.max(size.width, size.height) }); }} className={`rounded border px-1.5 py-2 text-[8px] font-semibold ${project.width === size.width && project.height === size.height ? 'border-cyan-500/70 bg-cyan-500/10 text-cyan-200' : 'border-slate-800 bg-[#080B12] text-slate-400'}`}>{size.label}</button>)}
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <label className={labelClass}>Base FPS (Raw)
                <select value={comfySettings.video_fps} onChange={e => { const next = Number(e.target.value); onUpdateComfySettings({ video_fps: next }); setFps(next); }} className={inputClass + ' mt-1'}>
                  {[12, 16, 20, 24, 25, 30].map(value => <option key={value} value={value}>{value} FPS</option>)}
                </select>
              </label>
              <label className={labelClass}>RIFE Interpolation
                <select value={comfySettings.video_rife_multiplier} onChange={e => onUpdateComfySettings({ video_rife_multiplier: Number(e.target.value) as 1 | 2 | 4 })} className={inputClass + ' mt-1'}>
                  <option value={1}>Off</option><option value={2}>2× Multiplier</option><option value={4}>4× Multiplier</option>
                </select>
              </label>
            </div>

            <div className="mt-3 rounded-lg border border-slate-800 bg-[#070A10] p-2.5">
              <div className="flex items-center justify-between"><span className={labelClass}>I2V Continuity Conditioning</span><span className="font-mono text-[9px] text-amber-300">Strength {comfySettings.i2v_strength.toFixed(2)}</span></div>
              <div className="mt-2 flex gap-1">
                {[0.75, 0.8, 0.85].map(value => <button type="button" key={value} onClick={() => onUpdateComfySettings({ i2v_strength: value })} className={`flex-1 rounded border px-1 py-1.5 text-[8px] ${Math.abs(comfySettings.i2v_strength - value) < 0.01 ? 'border-amber-500/70 bg-amber-500/10 text-amber-200' : 'border-slate-800 text-slate-500'}`}>{value.toFixed(2)} {value === 0.8 ? '(Optimal)' : ''}</button>)}
              </div>
              <input type="range" min={0.5} max={1} step={0.01} value={comfySettings.i2v_strength} onChange={e => onUpdateComfySettings({ i2v_strength: Number(e.target.value) })} className="mt-2 w-full accent-amber-500" />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <button type="button" onClick={() => onUpdateComfySettings({ i2v_use_final_frame: !comfySettings.i2v_use_final_frame })} className={`${greenButton} ${comfySettings.i2v_use_final_frame ? 'border-cyan-400 bg-cyan-400/15 text-cyan-200' : ''}`}>Final Frame I2V {comfySettings.i2v_use_final_frame ? 'On' : 'Off'}</button>
                <label className="flex items-center gap-2 text-[9px] text-slate-400">Noise
                  <input type="number" min={0} max={1} step={0.01} value={comfySettings.i2v_noise} onChange={e => onUpdateComfySettings({ i2v_noise: Math.max(0, Math.min(1, Number(e.target.value) || 0)) })} className="w-16 rounded border border-slate-700 bg-[#080B12] px-2 py-1.5 font-mono text-slate-100" />
                </label>
              </div>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-1">
              {[
                ['Keep Character', 'keep_character'],
                ['Keep Environment', 'keep_environment'],
                ['Keep Camera', 'keep_camera'],
              ].map(([label, key]) => <button type="button" key={key} onClick={() => onUpdateComfySettings({ [key]: !comfySettings[key as keyof ComfyUiGenerationSettings] } as Partial<ComfyUiGenerationSettings>)} className={`rounded border px-1 py-2 text-[8px] font-semibold uppercase ${comfySettings[key as keyof ComfyUiGenerationSettings] ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-200' : 'border-slate-800 text-slate-500'}`}>{label}</button>)}
            </div>
          </section>

          <section className={cardClass}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div><h3 className="text-[10px] font-bold uppercase tracking-widest text-fuchsia-300">Scenes</h3><p className="mt-1 text-[9px] text-slate-500">Select and edit each scene in the sequence.</p></div>
              <button type="button" onClick={onAddScene} className={greenButton}><Plus className="mr-1 inline h-3 w-3" /> Add Scene</button>
            </div>
            <div className="space-y-1.5">
              {scenes.map((panel, index) => <button type="button" key={panel.id} onClick={() => onSelectPanel(panel.id)} className={`w-full rounded-md border p-2.5 text-left transition-colors ${selectedPanel?.id === panel.id ? 'border-fuchsia-500/60 bg-fuchsia-500/10' : 'border-slate-800 bg-[#080B12] hover:border-slate-600'}`}>
                <div className="flex items-center justify-between gap-2"><span className="text-[9px] font-bold uppercase tracking-wider text-slate-200">{String(index + 1).padStart(2, '0')} · {panel.title || `Scene ${index + 1}`}</span><span className="font-mono text-[9px] text-slate-400">{sceneDuration(panel).toFixed(1)}s · {panel.transition_type} · {panel.seed_mode || 'random'} seed</span></div>
                <p className="mt-1 truncate text-[9px] text-slate-500">{panel.prompt || 'No prompt yet'}</p>
              </button>)}
              {scenes.length === 0 && <p className="rounded border border-dashed border-slate-700 p-4 text-center text-[10px] text-slate-500">Import media or add a scene to begin.</p>}
            </div>
          </section>

          {selectedPanel && <section className={cardClass}>
            <div className="mb-2 flex items-center justify-between"><h3 className="text-[10px] font-bold uppercase tracking-widest text-fuchsia-300">Scene Inspector</h3><span className="font-mono text-[9px] text-slate-500">Seed {selectedPanel.seed}</span></div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className={labelClass}>Scene Title<input value={selectedPanel.title} onChange={e => onUpdatePanel(selectedPanel.id, { title: e.target.value })} className={inputClass + ' mt-1'} /></label>
              <label className={labelClass}>Seconds<input type="number" min={0.2} max={120} step={0.1} value={selectedPanel.duration_sec} onChange={e => onUpdatePanel(selectedPanel.id, { duration_sec: Math.max(0.2, Math.min(120, Number(e.target.value) || 0.2)) })} className={inputClass + ' mt-1'} /></label>
              <label className={labelClass + ' sm:col-span-2'}>Scene Prompt<textarea rows={3} value={selectedPanel.prompt} onChange={e => onUpdatePanel(selectedPanel.id, { prompt: e.target.value })} placeholder="Describe only what happens in this scene…" className={inputClass + ' mt-1 resize-y'} /></label>
              <label className={labelClass}>Transition
                <select value={selectedPanel.transition_type} onChange={e => onUpdatePanel(selectedPanel.id, { transition_type: e.target.value as StoryPanel['transition_type'] })} className={inputClass + ' mt-1'}>
                  <option value="cut">Cut</option><option value="crossfade">Crossfade</option><option value="ease_loop">Ease Loop</option>
                </select>
              </label>
              <label className={labelClass}>Seed Mode
                <select value={selectedPanel.seed_mode || 'random'} onChange={e => onUpdatePanel(selectedPanel.id, { seed_mode: e.target.value as 'random' | 'fixed' })} className={inputClass + ' mt-1'}>
                  <option value="random">Random Each Run</option><option value="fixed">Fixed Seed</option>
                </select>
              </label>
              <label className={labelClass}>Seed
                <input type="number" value={selectedPanel.seed} disabled={!project.lock_seed && (selectedPanel.seed_mode || 'random') !== 'fixed'} onChange={e => onUpdatePanel(selectedPanel.id, { seed: Number(e.target.value) || 0 })} className={inputClass + ' mt-1 disabled:opacity-50'} />
              </label>
              <label className="flex items-center gap-2 rounded-md border border-slate-800 bg-[#080B12] px-2.5 py-2 text-[9px] text-slate-300 sm:col-span-2">
                <input type="checkbox" checked={selectedPanel.use_previous_frame !== false} onChange={e => onUpdatePanel(selectedPanel.id, { use_previous_frame: e.target.checked })} className="accent-emerald-500" />
                Use Previous Frame for this scene
              </label>
            </div>
            {project.lock_seed && <p className="mt-2 text-[9px] text-amber-300">Project-level seed lock is enabled in Advanced generation tools and overrides this scene's seed mode.</p>}
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={onDuplicateScene} className={smallButton}>Duplicate</button>
              <button type="button" onClick={onDeleteScene} disabled={scenes.length <= 1} className="rounded-md border border-red-500/40 bg-red-500/5 px-2 py-1.5 text-[9px] font-semibold text-red-300 disabled:opacity-40"><Trash2 className="mr-1 inline h-3 w-3" /> Delete</button>
            </div>
          </section>}

          <div className={cardClass + ' flex flex-wrap items-center justify-between gap-3'}>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => onUpdateComfySettings({ keep_character: !comfySettings.keep_character })} className={smallButton}>{comfySettings.keep_character ? 'Keep Character On' : 'Keep Character Off'}</button>
              <button type="button" onClick={() => onUpdateComfySettings({ keep_environment: !comfySettings.keep_environment })} className={smallButton}>{comfySettings.keep_environment ? 'Keep Environment On' : 'Keep Environment Off'}</button>
              <button type="button" onClick={() => onUpdateComfySettings({ keep_camera: !comfySettings.keep_camera })} className={smallButton}>{comfySettings.keep_camera ? 'Keep Camera On' : 'Keep Camera Off'}</button>
            </div>
            <label className="flex items-center gap-2 text-[9px] text-slate-400"><input type="checkbox" checked={autoGenerate} onChange={e => onUpdateProject({ settings_json: updateSettings(project, { auto_generate_scenes: e.target.checked }) })} className="accent-emerald-500" /> Auto-generate scenes in order</label>
          </div>
        </div>

        <div className="min-w-0 max-h-[72vh] space-y-3 overflow-y-auto pr-2">
          {sourceMode === 'asset' ? <section className="rounded-xl border border-[#3A2424] bg-[#090D16] p-3">
            <button type="button" onClick={onUpload} disabled={busyUpload} className="flex min-h-28 w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-slate-700 bg-[#080B12] text-center hover:border-emerald-500/60 disabled:opacity-50">
              <Upload className="h-6 w-6 text-emerald-400" />
              <span className="text-[11px] font-bold uppercase text-slate-200">{busyUpload ? 'Importing media…' : 'Import MP4 / MOV / PNG Array'}</span>
              <span className="text-[9px] text-slate-500">Files are stored locally in the PanelForge GIF Maker project.</span>
            </button>
            <label className={labelClass + ' mt-3'}>Scene / Source Select
              <select value={selectedPanel?.id || ''} onChange={e => onSelectPanel(e.target.value)} className={inputClass + ' mt-1'}>
                {scenes.map((panel, index) => <option key={panel.id} value={panel.id}>{panel.title || `Scene ${index + 1}`}</option>)}
                {scenes.length === 0 && <option value="">No local source imported</option>}
              </select>
            </label>
            <div className="mt-3 rounded-md border border-slate-800 bg-[#070A10] p-2.5">
              <div className="text-[9px] font-bold uppercase text-slate-400">Source</div>
              <div className="mt-1 break-all font-mono text-[9px] leading-relaxed text-slate-500">{selectedPanel?.source_path || selectedPanel?.source_url || 'Import a local video, GIF or image sequence to choose a source.'}</div>
            </div>
          </section> : <section className={cardClass}>
            <h3 className="text-[10px] font-bold uppercase tracking-widest text-emerald-300">Wan 2.1 Scene Generation</h3>
            <p className="mt-1 text-[9px] text-slate-500">Write the selected scene prompt on the left, then generate with the current local Wan / ComfyUI settings.</p>
            <button type="button" onClick={autoGenerate && generationMode === 'sequential' ? onGenerateSequence : onGenerateSelected} disabled={busyAi || !selectedPanel?.prompt.trim()} className={greenButton + ' mt-3 w-full py-3'}>
              <Wand2 className="mr-2 inline h-4 w-4" />{busyAi ? 'Generating…' : autoGenerate && generationMode === 'sequential' ? 'Generate Story in Order' : 'Generate Selected Scene'}
            </button>
            <p className="mt-2 text-[9px] text-slate-500">Generation runs one scene at a time. It uses existing ComfyUI models and never downloads weights.</p>
          </section>}

          <section className={cardClass}>
            <div className="mb-2 flex items-center justify-between"><h3 className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">Frame Range</h3><span className="font-mono text-[9px] text-emerald-300">{startFrame}–{endFrame}</span></div>
            <label className={labelClass}>Start Frame
              <input type="range" min={0} max={Math.max(1, maxFrame - 1)} value={Math.min(startFrame, maxFrame - 1)} disabled={!selectedPanel || selectedPanel.media_type === 'image'} onChange={e => { if (selectedPanel) onUpdatePanel(selectedPanel.id, { trim_start_frame: Math.min(Number(e.target.value), endFrame - 1) }); }} className="mt-2 w-full accent-blue-500" />
            </label>
            <label className={labelClass + ' mt-3'}>End Frame
              <input type="range" min={1} max={maxFrame} value={Math.min(maxFrame, endFrame)} disabled={!selectedPanel || selectedPanel.media_type === 'image'} onChange={e => { if (selectedPanel) onUpdatePanel(selectedPanel.id, { trim_end_frame: Math.max(startFrame + 1, Number(e.target.value)) }); }} className="mt-2 w-full accent-blue-500" />
            </label>
            {selectedPanel?.media_type === 'image' && <p className="mt-2 text-[9px] text-slate-500">Frame trimming applies to video and GIF sources. Still images use their scene duration.</p>}
          </section>

          <section className={cardClass}>
            <div className="grid grid-cols-2 gap-2">
              <label className={labelClass}>FPS
                <input type="number" min={1} max={60} value={fps} onChange={e => setFps(Number(e.target.value))} className={inputClass + ' mt-1'} />
              </label>
              <label className={labelClass}>Frame Delay ms
                <input type="number" min={1} max={1000} value={frameDelay} onChange={e => setFrameDelay(Number(e.target.value))} className={inputClass + ' mt-1'} />
              </label>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div title="The local FFmpeg exporter does not invoke ComfyUI RIFE nodes; it uses FFmpeg motion interpolation for the selected multiplier." className="flex items-center justify-center rounded-md border border-slate-800 bg-[#080B12] px-2 py-2 text-center text-[9px] font-bold uppercase text-slate-500">RIFE Smooth Unavailable</div>
              <select value={rifeMultiplier} disabled={!selectedPanel || selectedPanel.media_type === 'image'} title={selectedPanel?.media_type === 'image' ? 'Motion interpolation is available for video/GIF sources; still-image scenes use the project FPS.' : 'FFmpeg motion interpolation multiplier for video/GIF sources.'} onChange={e => onUpdatePanel(selectedPanel!.id, { rife_multiplier: Number(e.target.value) as 1 | 2 | 4 })} className={inputClass + ' disabled:opacity-50'}>
                <option value={1}>Off</option><option value={2}>2× Motion Interpolation</option><option value={4}>4× Motion Interpolation</option>
              </select>
            </div>
            <p className="mt-2 text-[9px] text-slate-500">Local export uses FFmpeg motion interpolation (minterpolate), not a ComfyUI RIFE node. For video/GIF sources, the selected multiplier increases the final encoded FPS up to 60; still-image scenes use the project FPS.</p>
          </section>

          <section className="rounded-xl border border-[#4A2828] bg-[#090B10] p-3">
            <div className="flex items-center justify-between"><h3 className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">Output Duration</h3><span className="font-mono text-[10px] text-cyan-300">{Math.floor(targetDuration / 60)}:{String(targetDuration % 60).padStart(2, '0')}</span></div>
            <input type="range" min={0} max={360} step={1} value={targetDuration} onChange={e => onUpdateProject({ settings_json: updateSettings(project, { target_duration_sec: Number(e.target.value) }) })} className="mt-3 w-full accent-blue-500" />
            <div className="flex justify-between text-[8px] text-slate-500"><span>Use source</span><span>60s</span><span>120s</span><span>240s</span><span>360s</span></div>
            <label className={labelClass + ' mt-3'}>Exact Duration (Seconds)
              <input type="number" min={0} max={360} step={0.1} value={targetDuration} onChange={e => onUpdateProject({ settings_json: updateSettings(project, { target_duration_sec: Math.max(0, Math.min(360, Number(e.target.value) || 0)) }) })} className={inputClass + ' mt-1'} />
            </label>
            <div className="mt-2 grid grid-cols-3 gap-1">
              {[
                ['loop', 'Loop'],
                ['continuous', 'Continuous'],
                ['ping_pong', 'Ping-Pong'],
              ].map(([value, label]) => <button type="button" key={value} onClick={() => setDurationMode(value as 'loop' | 'continuous' | 'ping_pong')} className={`rounded border px-1 py-2 text-[9px] font-bold uppercase ${durationChoice === value ? 'border-amber-500/70 bg-amber-500/10 text-amber-200' : 'border-slate-800 bg-[#080B12] text-slate-500'}`}>{label}</button>)}
            </div>
            <p className="mt-2 text-[9px] leading-relaxed text-slate-500">Loop repeats the selected sequence to the target duration. Continuous repeats forward playback only. Ping-Pong adds a reversed pass before repeating.</p>
          </section>

          <button type="button" onClick={() => onStartExport(generationMode, selectedPanel?.id || null)} disabled={!scenes.length || (generationMode === 'single' && !selectedPanel)} className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-4 text-xs font-black uppercase tracking-wide text-slate-950 shadow-lg shadow-emerald-950/30 hover:bg-emerald-400 disabled:opacity-40">
            <Play className="h-4 w-4" /> Process GIF Locally <Download className="h-4 w-4" />
          </button>
        </div>
      </div>
    </section>
  );
};
