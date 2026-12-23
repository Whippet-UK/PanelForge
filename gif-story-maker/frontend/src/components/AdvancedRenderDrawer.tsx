import React, { useState } from 'react';
import { Calculator, ChevronDown, ChevronRight, Download, Sparkles } from 'lucide-react';
import type {
  CompressionPreviewResult,
  DitherMode,
  ExportFormat,
  FfmpegFormatCapability,
  PaletteMode,
  StoryPanel,
  StoryProject,
  TargetSizePlan,
  TransitionType,
} from '../types';
import { CompressionSplitPreview } from './CompressionSplitPreview';

interface AdvancedRenderDrawerProps {
  project: StoryProject;
  selectedPanel: StoryPanel | null;
  totalDurationSec: number;
  compressionPreview: CompressionPreviewResult | null;
  compressionBusy: boolean;
  onRefreshCompression: () => void;
  onUpdateProject: (patch: Partial<StoryProject>) => void;
  onUpdatePanel: (panelId: string, patch: Partial<StoryPanel>) => void;
  onCalculateTarget: (payload: {
    duration_sec: number;
    target_mb: number;
    format: ExportFormat;
    width: number;
    height: number;
    fps: number;
    colors: number;
  }) => Promise<TargetSizePlan>;
  onStartExport: (format: ExportFormat, targetMb: number | null) => void;
  ffmpegCapabilities?: Record<string, FfmpegFormatCapability>;
}

const EXPORT_FORMAT_OPTIONS: Array<{ value: ExportFormat; label: string }> = [
  { value: 'gif', label: '.GIF (Two-Pass Palette)' },
  { value: 'webp', label: 'Animated .WebP (Recommended >90s)' },
  { value: 'apng', label: 'Animated .APNG' },
  { value: 'mp4', label: 'Looping .MP4 (H.264)' },
  { value: 'webm', label: 'Looping .WebM (VP9)' },
  { value: 'mov', label: 'QuickTime .MOV (H.264)' },
  { value: 'whatsapp', label: 'WhatsApp .MP4 (<=720p Baseline)' },
  { value: 'avif', label: 'Animated .AVIF (AV1)' },
  { value: 'jxl', label: 'Animated .JXL (JPEG XL)' },
];

export const AdvancedRenderDrawer: React.FC<AdvancedRenderDrawerProps> = ({
  project,
  selectedPanel,
  totalDurationSec,
  compressionPreview,
  compressionBusy,
  onRefreshCompression,
  onUpdateProject,
  onUpdatePanel,
  onCalculateTarget,
  onStartExport,
  ffmpegCapabilities,
}) => {
  const [open, setOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<ExportFormat>('gif');
  const [useTargetSize, setUseTargetSize] = useState(false);
  const [targetSizeMb, setTargetSizeMb] = useState(15);
  const [targetPlan, setTargetPlan] = useState<TargetSizePlan | null>(null);
  const [calcBusy, setCalcBusy] = useState(false);

  const recommendModernFormat =
    exportFormat === 'gif' && (totalDurationSec > 90 || project.width * project.height * project.global_fps * totalDurationSec > 180_000_000);

  const handleCalculate = async () => {
    setCalcBusy(true);
    try {
      const plan = await onCalculateTarget({
        duration_sec: Math.max(0.5, totalDurationSec),
        target_mb: Math.max(0.5, targetSizeMb),
        format: exportFormat,
        width: project.width,
        height: project.height,
        fps: project.global_fps,
        colors: project.palette_size,
      });
      setTargetPlan(plan);
    } finally {
      setCalcBusy(false);
    }
  };

  return (
    <section className="border-t border-slate-800/90 bg-[#10141D]">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-200 hover:text-amber-400 transition-colors"
        >
          {open ? <ChevronDown className="w-4 h-4 text-amber-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
          <span>Advanced GIF & Render Settings</span>
          <span className="text-[11px] font-normal text-slate-400 tabular-nums">
            {project.global_fps} FPS · {project.palette_size} colors · {project.palette_mode} palette · {project.dither_mode}
          </span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={exportFormat}
            onChange={(e) => setExportFormat(e.target.value as ExportFormat)}
            aria-label="Export file format"
            className="rounded-md border border-slate-700 bg-[#0B0D12] px-2.5 py-1.5 text-xs text-slate-200"
          >
            {EXPORT_FORMAT_OPTIONS.map((opt) => {
              const cap = ffmpegCapabilities?.[opt.value];
              const unavailable = cap ? !cap.supported : false;
              return (
                <option key={opt.value} value={opt.value}>
                  {unavailable ? `${opt.label} — Unavailable` : opt.label}
                </option>
              );
            })}
          </select>

          <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={useTargetSize}
              onChange={(e) => setUseTargetSize(e.target.checked)}
              className="accent-amber-500"
            />
            <span>Target MB</span>
          </label>

          {useTargetSize && (
            <input
              type="number"
              min={1}
              max={2000}
              step={1}
              value={targetSizeMb}
              onChange={(e) => setTargetSizeMb(Number(e.target.value) || 15)}
              className="w-16 rounded-md border border-slate-700 bg-[#0B0D12] px-2 py-1 text-xs font-mono tabular-nums text-slate-100"
            />
          )}

          <button
            type="button"
            disabled={ffmpegCapabilities?.[exportFormat] ? !ffmpegCapabilities[exportFormat].supported : false}
            onClick={() => onStartExport(exportFormat, useTargetSize ? targetSizeMb : null)}
            className="inline-flex items-center gap-1.5 rounded-md bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:hover:bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Queue Render</span>
          </button>
        </div>
      </div>

      {ffmpegCapabilities?.[exportFormat] && !ffmpegCapabilities[exportFormat].supported && (
        <div className="mx-4 mb-2.5 rounded-md border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-200">
          {ffmpegCapabilities[exportFormat].reason ||
            `.${exportFormat.toUpperCase()} export is not supported by the installed FFmpeg build.`}
        </div>
      )}

      {recommendModernFormat && (
        <div className="mx-4 mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200">
          <span>
            Long-form story ({totalDurationSec.toFixed(1)}s at {project.width}x{project.height}): Animated WebP or looping MP4 avoids large GIF file sizes and quantization banding.
          </span>
          <button
            type="button"
            onClick={() => setExportFormat('webp')}
            className="rounded border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 text-[11px] font-medium text-amber-100 hover:bg-amber-500/30"
          >
            Switch to Animated WebP
          </button>
        </div>
      )}

      {open && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 border-t border-slate-800/80 px-4 py-4">
          {/* Column 1: Frame Rate, Delay & Transitions */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold text-slate-200">Timing, Frame Delay & Transitions</h4>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <label className="space-y-1">
                <span className="text-slate-400">Global FPS (1–60)</span>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={project.global_fps}
                  onChange={(e) => {
                    const nextFps = Math.max(1, Math.min(60, Number(e.target.value) || 15));
                    onUpdateProject({ global_fps: nextFps, frame_delay_ms: Math.round(1000 / nextFps) });
                  }}
                  className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2.5 py-1.5 font-mono tabular-nums text-slate-100"
                />
              </label>

              <label className="space-y-1">
                <span className="text-slate-400">Frame Delay (ms)</span>
                <input
                  type="number"
                  min={16}
                  max={1000}
                  value={project.frame_delay_ms}
                  onChange={(e) => {
                    const ms = Math.max(16, Math.min(1000, Number(e.target.value) || 67));
                    onUpdateProject({ frame_delay_ms: ms, global_fps: Math.max(1, Math.min(60, Math.round(1000 / ms))) });
                  }}
                  className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2.5 py-1.5 font-mono tabular-nums text-slate-100"
                />
              </label>

              {selectedPanel && (
                <label className="space-y-1">
                  <span className="text-slate-400">Panel FPS Override</span>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    placeholder={`${project.global_fps} (global)`}
                    value={selectedPanel.fps_override ?? ''}
                    onChange={(e) => {
                      const val = e.target.value.trim();
                      onUpdatePanel(selectedPanel.id, {
                        fps_override: val ? Math.max(1, Math.min(60, Number(val))) : null,
                      });
                    }}
                    className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2.5 py-1.5 font-mono tabular-nums text-slate-100"
                  />
                </label>
              )}

              <label className="space-y-1">
                <span className="text-slate-400">Default Transition</span>
                <select
                  value={project.transition_default}
                  onChange={(e) => onUpdateProject({ transition_default: e.target.value as TransitionType })}
                  className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-slate-100"
                >
                  <option value="cut">Hard Cut</option>
                  <option value="crossfade">Crossfade</option>
                  <option value="ease_loop">Ease Loop</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-slate-400">Loop Count (0 = Infinite)</span>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={project.settings_json?.loop_count ?? 0}
                  onChange={(e) =>
                    onUpdateProject({
                      settings_json: {
                        ...(project.settings_json ?? {}),
                        loop_count: Math.max(0, Math.min(50, Number(e.target.value) || 0)),
                      },
                    })
                  }
                  className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2.5 py-1.5 font-mono tabular-nums text-slate-100"
                />
              </label>

              <label className="space-y-1">
                <span className="text-slate-400">Duration Mode</span>
                <select
                  value={project.settings_json?.duration_mode ?? 'loop'}
                  onChange={(e) =>
                    onUpdateProject({
                      settings_json: {
                        ...(project.settings_json ?? {}),
                        duration_mode: e.target.value as 'loop' | 'continuous',
                      },
                    })
                  }
                  className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-slate-100"
                >
                  <option value="loop">Looping Sequence</option>
                  <option value="continuous">Continuous Linear</option>
                </select>
              </label>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={project.loop_seam_blend}
                onChange={(e) => onUpdateProject({ loop_seam_blend: e.target.checked })}
                className="accent-amber-500"
              />
              <span>Blend final frames toward Panel 1 (Loop Seam Easing)</span>
            </label>
          </div>

          {/* Column 2: Color Quantization & Target File Size */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold text-slate-200">Color Quantization & Size Solver</h4>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <label className="space-y-1">
                <span className="text-slate-400">Palette Colors ({project.palette_size})</span>
                <input
                  type="range"
                  min={2}
                  max={256}
                  value={project.palette_size}
                  onChange={(e) => onUpdateProject({ palette_size: Number(e.target.value) })}
                  className="w-full accent-amber-500"
                />
              </label>

              <label className="space-y-1">
                <span className="text-slate-400">Lossy Compression ({project.lossy_level}%)</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={project.lossy_level}
                  onChange={(e) => onUpdateProject({ lossy_level: Number(e.target.value) })}
                  className="w-full accent-amber-500"
                />
              </label>

              <label className="space-y-1">
                <span className="text-slate-400">Palette Scope</span>
                <select
                  value={project.palette_mode}
                  onChange={(e) => onUpdateProject({ palette_mode: e.target.value as PaletteMode })}
                  className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-slate-100"
                >
                  <option value="global">Global Palette (Consistent)</option>
                  <option value="per_scene">Per-Scene Diff Palette</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-slate-400">Dithering</span>
                <select
                  value={project.dither_mode}
                  onChange={(e) => onUpdateProject({ dither_mode: e.target.value as DitherMode })}
                  className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-slate-100"
                >
                  <option value="floyd_steinberg">Floyd-Steinberg</option>
                  <option value="ordered">Ordered (Bayer)</option>
                  <option value="none">None (Sharp Flat)</option>
                </select>
              </label>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-md border border-slate-800 bg-[#0B0D12] px-3 py-2 text-xs">
              <div className="space-y-0.5">
                <div className="text-slate-300 font-medium">Smart Target Size Calculator</div>
                <div className="text-[11px] text-slate-400 tabular-nums">
                  {targetPlan
                    ? `${targetPlan.width}x${targetPlan.height} · ${targetPlan.fps} FPS · ${targetPlan.palette_size} cols (~${targetPlan.estimated_mb} MB)`
                    : `Target: ${targetSizeMb} MB · Duration: ${totalDurationSec.toFixed(1)}s`}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCalculate}
                  disabled={calcBusy}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#151A25] px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
                >
                  <Calculator className="w-3 h-3" />
                  <span>{calcBusy ? 'Solving...' : 'Solve'}</span>
                </button>
                {targetPlan && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateProject({
                        width: targetPlan.width,
                        height: targetPlan.height,
                        global_fps: targetPlan.fps,
                        frame_delay_ms: Math.round(1000 / Math.max(1, targetPlan.fps)),
                        palette_size: targetPlan.palette_size,
                      });
                      setUseTargetSize(true);
                    }}
                    className="inline-flex items-center gap-1 rounded bg-amber-500/20 border border-amber-500/40 px-2 py-1 text-[11px] text-amber-200 hover:bg-amber-500/30"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Apply</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Column 3: Interactive Split Comparison */}
          <div>
            <CompressionSplitPreview
              preview={compressionPreview}
              busy={compressionBusy}
              onRefresh={onRefreshCompression}
            />
          </div>
        </div>
      )}
    </section>
  );
};
