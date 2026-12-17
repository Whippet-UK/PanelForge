import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Ban, ChevronDown, ChevronRight, Code2, Copy, Check } from 'lucide-react';
import type { ComfySystemStats } from '../types';
import type { LiveLog, LiveLogSource, LiveState, LiveWorkflowSnapshot } from '../useGifStoryLive';

interface MonitorLiveFeedProps {
  logs: LiveLog[];
  liveState: LiveState | null;
  liveStages: Array<{ key: string; label: string }>;
  workflow: LiveWorkflowSnapshot | null;
  stats: ComfySystemStats | null;
  onInterrupt: () => void;
  onForceReset?: () => void;
  onClear: () => void;
  defaultCollapsed?: boolean;
}

function fmtClock(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  const ms = String(d.getMilliseconds()).padStart(3, '0');
  return `${hh}:${mm}:${ss}.${ms}`;
}

function fmtElapsed(ms: number): string {
  const s = Math.max(0, ms) / 1000;
  return s < 60 ? `${s.toFixed(1)}s` : `${Math.floor(s / 60)}m ${Math.round(s % 60)}s`;
}

function fmtSpeed(run: LiveState['run'] | undefined): string | null {
  if (!run || run.iterPerSec === null || run.iterPerSec === undefined || run.iterPerSec <= 0) return null;
  const rate =
    run.iterPerSec >= 1
      ? `${run.iterPerSec.toFixed(2)} it/s`
      : run.secPerIter !== null && run.secPerIter !== undefined
        ? `${run.secPerIter.toFixed(1)} s/it (${run.iterPerSec.toFixed(2)} it/s)`
        : `${run.iterPerSec.toFixed(2)} it/s`;
  if (run.stepEtaSec !== null && run.stepEtaSec !== undefined && run.stepEtaSec > 0) {
    const m = Math.floor(run.stepEtaSec / 60);
    const s = Math.round(run.stepEtaSec % 60);
    const etaStr = m > 0 ? `${m}m ${s}s` : `${s}s`;
    return `${rate} · ETA ${etaStr}`;
  }
  return rate;
}

export const MonitorLiveFeed: React.FC<MonitorLiveFeedProps> = ({
  logs,
  liveState,
  liveStages,
  workflow,
  stats,
  onInterrupt,
  onForceReset,
  onClear,
  defaultCollapsed = true,
}) => {
  const [collapsed, setCollapsed] = useState<boolean>(defaultCollapsed);
  const [autoCollapse, setAutoCollapse] = useState<boolean>(false);
  const [checklistCollapsed, setChecklistCollapsed] = useState<boolean>(false);
  const [sourceFilter, setSourceFilter] = useState<'all' | LiveLogSource>('all');
  const [showWorkflowJson, setShowWorkflowJson] = useState<boolean>(false);
  const [copiedWorkflow, setCopiedWorkflow] = useState<boolean>(false);
  const [showJumpToLatest, setShowJumpToLatest] = useState<boolean>(false);
  const [nowTick, setNowTick] = useState<number>(Date.now());
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const pinnedRef = useRef<boolean>(true);
  const prevActiveRef = useRef<boolean>(false);

  const run = liveState?.run;
  const isActive = Boolean(run?.active);

  useEffect(() => {
    if (!isActive) return;
    setNowTick(Date.now());
    const id = window.setInterval(() => setNowTick(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [isActive]);

  useEffect(() => {
    const wasActive = prevActiveRef.current;
    prevActiveRef.current = isActive;
    if (!wasActive && isActive) {
      setCollapsed(false);
    } else if (wasActive && !isActive && autoCollapse) {
      setCollapsed(true);
    }
  }, [isActive, autoCollapse]);

  const filteredLogs = useMemo(() => {
    if (sourceFilter === 'all') return logs;
    return logs.filter((item) => item.source === sourceFilter);
  }, [logs, sourceFilter]);

  useEffect(() => {
    if (collapsed) return;
    const el = scrollRef.current;
    if (!el || !pinnedRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [filteredLogs, collapsed]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
    const pinned = dist < 24;
    pinnedRef.current = pinned;
    setShowJumpToLatest(!pinned && filteredLogs.length > 0);
  };

  const jumpToLatest = () => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    pinnedRef.current = true;
    setShowJumpToLatest(false);
  };

  const lastLog = filteredLogs[filteredLogs.length - 1] ?? logs[logs.length - 1];
  const workedStr =
    isActive && run?.startedAt ? fmtElapsed(Math.max(run.startedAt, nowTick) - run.startedAt) : null;

  const toneCls = (level: LiveLog['level']) => {
    if (level === 'error') return 'text-red-300';
    if (level === 'warn') return 'text-amber-300';
    if (level === 'success') return 'text-emerald-300';
    return 'text-slate-300';
  };

  const vramLabel =
    stats?.comfy_online && stats.vram_used_mb !== null && stats.vram_total_mb !== null
      ? `VRAM ${stats.vram_used_mb}/${stats.vram_total_mb} MB`
      : 'VRAM Unavailable';
  const tempLabel =
    stats?.gpu_temp_c !== null && stats?.gpu_temp_c !== undefined
      ? `GPU ${stats.gpu_temp_c.toFixed(0)}°C`
      : 'GPU Temp Unavailable';

  return (
    <section
      onClick={(e) => e.stopPropagation()}
      aria-label="Live Action Feed"
      className="w-full shrink-0 border-t border-slate-800/90 bg-[#0B0E14]/95 px-3 py-2 text-xs backdrop-blur-xs"
    >
      {/* Header bar (Jinky style) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Activity className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-cyan-400 animate-pulse' : 'text-red-300'}`} />
          <h3 className="text-xs font-semibold text-slate-100 whitespace-nowrap">Live Action Feed</h3>
          <span className="font-mono text-[10px] tabular-nums text-slate-500 whitespace-nowrap">
            ({filteredLogs.length})
          </span>
          <span className="text-slate-700" aria-hidden="true">·</span>
          <span
            title={stats?.gpu_name ?? 'ComfyUI / LHM live GPU status'}
            className="font-mono text-[10px] tabular-nums text-slate-400 whitespace-nowrap"
          >
            {vramLabel}
          </span>
          <span className="text-slate-700" aria-hidden="true">·</span>
          <span className="font-mono text-[10px] tabular-nums text-slate-400 whitespace-nowrap">
            {tempLabel}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {workflow && (
            <button
              type="button"
              onClick={() => {
                setCollapsed(false);
                setShowWorkflowJson((v) => !v);
              }}
              className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] whitespace-nowrap ${
                showWorkflowJson
                  ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200'
                  : 'border-slate-700 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Code2 className="h-3 w-3" />
              <span>Workflow ({workflow.nodeCount})</span>
            </button>
          )}
          {isActive && (
            <button
              type="button"
              onClick={run?.cancelling && onForceReset ? onForceReset : onInterrupt}
              title={run?.cancelling ? 'Force-clear a stuck cancellation state' : 'Cancel current generation'}
              className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-100 hover:bg-amber-500/25 whitespace-nowrap"
            >
              <Ban className="h-3 w-3" />
              <span>{run?.cancelling ? 'Force Reset' : 'Cancel'}</span>
            </button>
          )}
          {logs.length > 0 && !isActive && (
            <button
              type="button"
              onClick={onClear}
              className="text-[10px] text-slate-400 hover:text-slate-200 whitespace-nowrap"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-expanded={!collapsed}
            className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-0.5 text-[10px] text-slate-300 hover:bg-slate-800 whitespace-nowrap"
          >
            {collapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            <span>{collapsed ? 'Expand' : 'Collapse'}</span>
          </button>
        </div>
      </div>

      {/* Status / Last Action Strip */}
      {isActive && workedStr ? (
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] text-amber-300 tabular-nums">
          <span>Worked for {workedStr}</span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="truncate">
            {run?.stageLabel || 'Generating…'}
            {run?.nodeLabel ? ` · ${run.nodeLabel}` : ''}
            {run && run.steps > 0 ? ` (${run.step}/${run.steps})` : ''}
          </span>
          {fmtSpeed(run) && (
            <>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="font-mono text-cyan-300">{fmtSpeed(run)}</span>
            </>
          )}
        </div>
      ) : (
        <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-slate-500">
          <span className={`truncate ${lastLog ? toneCls(lastLog.level) : ''}`}>
            {lastLog
              ? `${fmtClock(lastLog.t)} · ${lastLog.source.toUpperCase()} · ${lastLog.text}`
              : 'Real ComfyUI, FFmpeg, VRAM & studio events appear here live.'}
          </span>
          <label className="inline-flex items-center gap-1 text-[9px] text-slate-400 whitespace-nowrap shrink-0 cursor-pointer">
            <input
              type="checkbox"
              checked={autoCollapse}
              onChange={(e) => setAutoCollapse(e.target.checked)}
              className="accent-amber-500"
            />
            <span>Auto-collapse</span>
          </label>
        </div>
      )}

      {!collapsed && (
        <div className="mt-2 space-y-2">
          {/* Source Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              {(['all', 'engine', 'graph', 'comfy', 'service'] as const).map((src) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => setSourceFilter(src)}
                  className={`rounded border px-2 py-0.5 text-[10px] capitalize ${
                    sourceFilter === src
                      ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                      : 'border-slate-800 bg-[#0E121A] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {src}
                </button>
              ))}
            </div>
            {run?.active && (
              <div className="flex items-center gap-1">
                {liveStages.map((st) => {
                  const stState = run.stages?.[st.key] ?? 'pending';
                  const cls =
                    stState === 'active'
                      ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-100'
                      : stState === 'done'
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                        : stState === 'failed'
                          ? 'border-rose-500/50 bg-rose-500/15 text-rose-200'
                          : stState === 'skipped'
                            ? 'border-slate-700 bg-slate-900 text-slate-500 line-through'
                            : 'border-slate-800 bg-slate-900/80 text-slate-400';
                  return (
                    <span key={st.key} className={`rounded border px-1.5 py-0.5 text-[9px] ${cls}`}>
                      {st.label}
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {/* Step Checklist when active */}
          {run?.active && liveStages.length > 0 && (
            <div className="rounded-md border border-slate-800 bg-[#0D1016] p-2">
              <button
                type="button"
                onClick={() => setChecklistCollapsed((c) => !c)}
                className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-200 hover:text-white"
              >
                {checklistCollapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                <span>Step checklist</span>
              </button>
              {!checklistCollapsed && (
                <ul className="mt-1 space-y-0.5 text-[10px]">
                  {liveStages.map((st) => {
                    const status = run.stages?.[st.key] ?? 'pending';
                    return (
                      <li key={st.key} className="flex items-center justify-between gap-2">
                        <span
                          className={
                            status === 'done'
                              ? 'text-emerald-300'
                              : status === 'active'
                                ? 'text-amber-300'
                                : status === 'failed'
                                  ? 'text-red-300'
                                  : status === 'skipped'
                                    ? 'text-slate-600 line-through'
                                    : 'text-slate-400'
                          }
                        >
                          {status === 'done'
                            ? '✓ '
                            : status === 'active'
                              ? '▸ '
                              : status === 'failed'
                                ? '✕ '
                                : '· '}
                          {st.label}
                        </span>
                        {status === 'active' && (run.nodeLabel || fmtSpeed(run)) && (
                          <span className="truncate font-mono text-[9px] text-slate-400 tabular-nums">
                            {run.nodeLabel}
                            {run.steps > 0 ? ` (${run.step}/${run.steps})` : ''}
                            {fmtSpeed(run) ? ` · ${fmtSpeed(run)}` : ''}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {/* Resolved Workflow JSON Inspector (Inside Monitor Preview Dock) */}
          {showWorkflowJson && workflow && (
            <div className="rounded-md border border-cyan-500/30 bg-[#080B10] p-2">
              <div className="mb-1.5 flex items-center justify-between text-[10px]">
                <span className="font-semibold text-cyan-200">
                  Resolved ComfyUI Workflow · {workflow.label} ({workflow.nodeCount} nodes)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(JSON.stringify(workflow.json, null, 2));
                    setCopiedWorkflow(true);
                    window.setTimeout(() => setCopiedWorkflow(false), 1600);
                  }}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-0.5 text-[10px] text-slate-300 hover:bg-slate-800"
                >
                  {copiedWorkflow ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedWorkflow ? 'Copied' : 'Copy JSON'}</span>
                </button>
              </div>
              <pre className="max-h-36 overflow-auto rounded bg-black/60 p-2 font-mono text-[10px] text-slate-300">
                {JSON.stringify(workflow.json, null, 2)}
              </pre>
            </div>
          )}

          {/* Scrollable Log Stream */}
          <div
            ref={scrollRef}
            onScroll={handleScroll}
            className="max-h-36 space-y-1 overflow-y-auto pr-1"
          >
            {filteredLogs.length === 0 ? (
              <div className="text-[11px] text-slate-500">
                No background logs recorded for this filter yet.
              </div>
            ) : (
              filteredLogs.map((entry) => (
                <div
                  key={`${entry.seq}-${entry.t}`}
                  className="flex items-start justify-between gap-2 border-b border-slate-800/50 pb-1 last:border-b-0 last:pb-0"
                >
                  <div className="flex items-baseline gap-1.5 min-w-0">
                    <span className="shrink-0 font-mono text-[9px] uppercase text-slate-500">
                      {entry.source}
                    </span>
                    <span className={`break-words font-mono text-[10px] ${toneCls(entry.level)}`}>
                      {entry.text}
                    </span>
                  </div>
                  <time className="shrink-0 font-mono text-[9px] tabular-nums text-slate-500">
                    {fmtClock(entry.t)}
                  </time>
                </div>
              ))
            )}
          </div>

          {showJumpToLatest && (
            <button
              type="button"
              onClick={jumpToLatest}
              className="text-[10px] text-red-300 hover:text-red-200"
            >
              Jump to latest event
            </button>
          )}
        </div>
      )}
    </section>
  );
};
