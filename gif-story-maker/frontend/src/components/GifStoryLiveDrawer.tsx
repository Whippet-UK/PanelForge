import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, ImageIcon, Loader2, Trash2 } from 'lucide-react';
import type { LiveLog, LiveLogSource, LiveState } from '../useGifStoryLive';

interface Props {
  state: LiveState | null;
  logs: LiveLog[];
  preview: string | null;
  connected: boolean;
  onClear: () => void;
}

const STAGES: { key: string; label: string }[] = [
  { key: 'still', label: 'Still image' },
  { key: 'animate', label: 'Animate' },
  { key: 'encode', label: 'Encode MP4' },
];

const FILTERS: { key: 'all' | LiveLogSource; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'engine', label: 'Engine' },
  { key: 'graph', label: 'ComfyUI steps' },
  { key: 'comfy', label: 'ComfyUI console' },
  { key: 'service', label: 'Services' },
];

const SOURCE_STYLE: Record<LiveLogSource, string> = {
  engine: 'text-cyan-300',
  graph: 'text-violet-300',
  comfy: 'text-slate-500',
  service: 'text-amber-300',
};

const LEVEL_STYLE: Record<string, string> = {
  error: 'text-rose-300',
  warn: 'text-amber-200',
  success: 'text-emerald-300',
  info: 'text-slate-300',
};

const fmtTime = (t: number) => {
  const d = new Date(t);
  return d.toLocaleTimeString([], { hour12: false }) + '.' + String(d.getMilliseconds()).padStart(3, '0');
};

const fmtElapsed = (ms: number) => {
  const s = Math.max(0, ms) / 1000;
  return s < 60 ? `${s.toFixed(1)}s` : `${Math.floor(s / 60)}m ${Math.round(s % 60)}s`;
};

const chipStyle = (st: string) =>
  st === 'active'
    ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-100'
    : st === 'done'
      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
      : st === 'failed'
        ? 'border-rose-500/50 bg-rose-500/10 text-rose-200'
        : st === 'skipped'
          ? 'border-slate-700 bg-slate-900 text-slate-500 line-through'
          : 'border-slate-700 bg-slate-900 text-slate-400';

export const GifStoryLiveDrawer: React.FC<Props> = ({ state, logs, preview, connected, onClear }) => {
  const [filter, setFilter] = useState<'all' | LiveLogSource>('all');
  const [follow, setFollow] = useState(true);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(Date.now());
  const scrollRef = useRef<HTMLDivElement>(null);
  const run = state?.run;

  useEffect(() => {
    if (!run?.active) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [run?.active]);

  const visible = useMemo(() => {
    const filtered = filter === 'all' ? logs : logs.filter((l) => l.source === filter);
    return filtered.slice(-500);
  }, [logs, filter]);

  useEffect(() => {
    if (!follow) return;
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [visible, follow]);

  const copyLogs = async () => {
    const text = visible.map((l) => `${fmtTime(l.t)} [${l.source}] ${l.text}`).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    } catch {
      // clipboard unavailable
    }
  };

  const pct = run && run.steps > 0 ? Math.min(100, Math.round((run.step / run.steps) * 100)) : 0;
  const elapsed = run?.startedAt ? (run.active ? now : run.finishedAt ?? now) - run.startedAt : 0;
  const headline = run?.active
    ? `${run.stageLabel || 'Working'}${run.nodeLabel ? ' · ' + run.nodeLabel : ''}${run.steps > 0 ? ` · step ${run.step}/${run.steps}` : ''}`
    : run?.error
      ? `${run.stageLabel || 'Stopped'}: ${run.error}`
      : run?.finishedAt
        ? 'Last generation finished'
        : 'Idle - generate a panel to watch it happen here';

  return (
    <div className="grid h-[320px] grid-cols-[minmax(300px,400px)_1fr] gap-3 border-b border-slate-800 bg-slate-950 px-4 py-3 text-xs">
      {/* Left: preview + progress */}
      <div className="flex min-h-0 flex-col gap-2">
        <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-md border border-slate-800 bg-black">
          {preview ? (
            <img src={preview} alt="Live generation preview" className="h-full w-full object-contain [image-rendering:auto]" />
          ) : (
            <div className="flex flex-col items-center gap-2 px-4 text-center text-slate-500">
              {run?.active ? <Loader2 className="h-6 w-6 animate-spin" /> : <ImageIcon className="h-6 w-6" />}
              <span>{run?.active ? 'Waiting for the first preview from ComfyUI…' : 'Live preview appears here while ComfyUI is sampling'}</span>
            </div>
          )}
          {run?.active && run.steps > 0 && (
            <span className="absolute bottom-1.5 right-1.5 rounded bg-black/70 px-1.5 py-0.5 font-mono text-[10px] text-cyan-200">
              {run.step}/{run.steps}
            </span>
          )}
        </div>
        <div className="h-1.5 overflow-hidden rounded bg-slate-800">
          <div
            className={`h-full rounded transition-[width] duration-150 ${run?.active ? 'bg-cyan-400' : 'bg-slate-600'}`}
            style={{ width: `${run?.active ? pct : run?.finishedAt && !run.error ? 100 : 0}%` }}
          />
        </div>
        <div className="flex items-center justify-between gap-2 text-slate-300">
          <span className="truncate font-medium" title={headline}>{headline}</span>
          <span className="shrink-0 font-mono text-slate-400">{run?.startedAt ? fmtElapsed(elapsed) : ''}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {STAGES.map((st) => (
            <span key={st.key} className={`rounded border px-1.5 py-0.5 text-[10px] ${chipStyle(run?.stages?.[st.key] ?? 'pending')}`}>
              {st.label}
            </span>
          ))}
          {run && run.queueRemaining > 0 && <span className="text-[10px] text-slate-500">queue: {run.queueRemaining}</span>}
        </div>
        {run?.prompt && <div className="line-clamp-2 text-[11px] text-slate-500" title={run.prompt}>“{run.prompt}”</div>}
      </div>

      {/* Right: log console */}
      <div className="flex min-h-0 flex-col rounded-md border border-slate-800 bg-slate-900/60">
        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-800 px-2 py-1.5">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={`rounded px-2 py-0.5 text-[11px] ${filter === f.key ? 'bg-cyan-500/20 text-cyan-100' : 'text-slate-400 hover:text-slate-200'}`}
            >
              {f.label}
            </button>
          ))}
          <span className="ml-auto flex items-center gap-2">
            <span className={`text-[10px] ${connected ? 'text-emerald-400' : 'text-rose-400'}`}>{connected ? '● live' : '○ reconnecting…'}</span>
            <label className="flex cursor-pointer items-center gap-1 text-[11px] text-slate-400">
              <input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} className="h-3 w-3" /> follow
            </label>
            <button type="button" onClick={() => void copyLogs()} title="Copy visible log" className="text-slate-400 hover:text-slate-100">
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
            <button type="button" onClick={onClear} title="Clear log" className="text-slate-400 hover:text-slate-100">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </span>
        </div>
        <div
          ref={scrollRef}
          onWheel={() => setFollow(false)}
          className="min-h-0 flex-1 overflow-y-auto px-2 py-1 font-mono text-[11px] leading-[1.45]"
        >
          {visible.length === 0 ? (
            <div className="py-6 text-center text-slate-600">No activity yet.</div>
          ) : (
            visible.map((l) => (
              <div key={l.seq} className="flex gap-2 whitespace-pre-wrap break-words">
                <span className="shrink-0 text-slate-600">{fmtTime(l.t)}</span>
                <span className={`w-14 shrink-0 ${SOURCE_STYLE[l.source]}`}>{l.source}</span>
                <span className={LEVEL_STYLE[l.level] ?? 'text-slate-300'}>{l.text}</span>
              </div>
            ))
          )}
        </div>
        {state?.ticker && run?.active === false && state.comfy.starting && (
          <div className="truncate border-t border-slate-800 px-2 py-1 font-mono text-[10px] text-slate-500">{state.ticker}</div>
        )}
      </div>
    </div>
  );
};

