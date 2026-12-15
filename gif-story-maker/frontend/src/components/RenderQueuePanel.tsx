import React from 'react';
import { Download, Pause, Play, X } from 'lucide-react';
import type { RenderJob } from '../types';

interface RenderQueuePanelProps {
  jobs: RenderJob[];
  onPause: (jobId: string) => void;
  onResume: (jobId: string) => void;
  onCancel: (jobId: string) => void;
}

export const RenderQueuePanel: React.FC<RenderQueuePanelProps> = ({
  jobs,
  onPause,
  onResume,
  onCancel,
}) => {
  if (jobs.length === 0) return null;

  return (
    <div className="border-t border-slate-800/90 bg-[#0E121A] px-4 py-2.5">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-xs font-semibold text-slate-200">Background Render Queue</h3>
        <span className="text-[11px] text-slate-400 tabular-nums">{jobs.length} job(s)</span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {jobs.slice(0, 6).map((job) => {
          const active = job.status === 'rendering' || job.status === 'queued' || job.status === 'paused';
          return (
            <div
              key={job.id}
              className="flex items-center gap-3 rounded-md border border-slate-800 bg-[#131823] p-2 text-xs"
            >
              <div className="h-11 w-16 shrink-0 overflow-hidden rounded border border-slate-800 bg-[#080A0F] flex items-center justify-center">
                {job.preview_frame_url ? (
                  <img
                    src={job.preview_frame_url}
                    alt="Active render frame"
                    className="h-full w-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="text-[10px] font-mono uppercase text-slate-500">{job.format}</span>
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-200 uppercase truncate">
                    .{job.format} · {job.status}
                  </span>
                  <span className="font-mono tabular-nums text-[11px] text-amber-300">
                    {job.progress_pct.toFixed(0)}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full transition-all ${
                      job.status === 'failed'
                        ? 'bg-red-500'
                        : job.status === 'completed'
                          ? 'bg-emerald-500'
                          : 'bg-amber-500'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(0, job.progress_pct))}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono tabular-nums">
                  <span>
                    Frame {job.current_frame}/{job.total_frames}
                  </span>
                  <span>
                    {job.status === 'completed'
                      ? `${(job.output_bytes / (1024 * 1024)).toFixed(2)} MB`
                      : job.eta_sec !== null
                        ? `ETA ${Math.ceil(job.eta_sec)}s`
                        : 'Preparing'}
                  </span>
                </div>
                {job.error_message && (
                  <p className="truncate text-[10px] text-red-400" title={job.error_message}>
                    {job.error_message}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {active && !job.paused && (
                  <button
                    type="button"
                    onClick={() => onPause(job.id)}
                    title="Pause render"
                    className="rounded border border-slate-700 p-1.5 text-slate-300 hover:bg-slate-800"
                  >
                    <Pause className="w-3.5 h-3.5" />
                  </button>
                )}
                {job.paused && (
                  <button
                    type="button"
                    onClick={() => onResume(job.id)}
                    title="Resume render"
                    className="rounded border border-slate-700 p-1.5 text-amber-300 hover:bg-slate-800"
                  >
                    <Play className="w-3.5 h-3.5" />
                  </button>
                )}
                {active && (
                  <button
                    type="button"
                    onClick={() => onCancel(job.id)}
                    title="Cancel render"
                    className="rounded border border-slate-700 p-1.5 text-red-300 hover:bg-slate-800"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                {job.status === 'completed' && job.output_url && (
                  <a
                    href={job.output_url}
                    download
                    title="Download rendered export"
                    className="inline-flex items-center gap-1 rounded bg-emerald-600/20 border border-emerald-500/40 px-2 py-1 text-[11px] font-medium text-emerald-200 hover:bg-emerald-600/30"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Save</span>
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
