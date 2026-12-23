import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, ChevronDown, ChevronRight } from 'lucide-react';
import {
  clearWorkspaceActivity,
  useWorkspaceActivity,
  WorkspaceLiveChecklistStep,
  WorkspaceLogEntry,
  WorkspaceLogScope,
} from '../../utils/liveActivityLog';

interface LiveActivityLogPanelProps {
  scope: WorkspaceLogScope;
  title?: string;
  variant?: 'preview-dock' | 'panel';
  defaultCollapsed?: boolean;
  externalEntries?: WorkspaceLogEntry[];
  externalActiveRun?: {
    active: boolean;
    stepLabel: string;
    startedAt: number | null;
    steps?: WorkspaceLiveChecklistStep[];
  };
  onClearExternal?: () => void;
  headerActions?: React.ReactNode;
  subHeaderBar?: React.ReactNode;
  emptyText?: string;
  className?: string;
}

export const LiveActivityLogPanel: React.FC<LiveActivityLogPanelProps> = ({
  scope,
  title = 'Live Action Feed',
  variant = 'panel',
  defaultCollapsed = false,
  externalEntries,
  externalActiveRun,
  onClearExternal,
  headerActions,
  subHeaderBar,
  emptyText = 'Real background events and engine actions auto-scroll here.',
  className = '',
}) => {
  const { entries: storeEntries, run: storeRun } = useWorkspaceActivity(scope);
  const [collapsed, setCollapsed] = useState<boolean>(defaultCollapsed);
  const [autoCollapse, setAutoCollapse] = useState<boolean>(false);
  const [checklistCollapsed, setChecklistCollapsed] = useState<boolean>(false);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [showJumpToLatest, setShowJumpToLatest] = useState<boolean>(false);
  const [timerTick, setTimerTick] = useState<number>(Date.now());
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const pinnedToBottomRef = useRef<boolean>(true);
  const prevActiveRef = useRef<boolean>(false);

  const entries = useMemo(() => {
    if (!externalEntries || externalEntries.length === 0) return storeEntries;
    if (storeEntries.length === 0) return externalEntries;
    return [...storeEntries, ...externalEntries].sort((a, b) => a.timestampMs - b.timestampMs);
  }, [storeEntries, externalEntries]);

  const activeRun = externalActiveRun?.active ? externalActiveRun : storeRun;
  const steps = activeRun.steps ?? [];

  useEffect(() => {
    if (!activeRun.active) return;
    setTimerTick(Date.now());
    const id = window.setInterval(() => setTimerTick(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [activeRun.active]);

  useEffect(() => {
    const wasActive = prevActiveRef.current;
    prevActiveRef.current = activeRun.active;
    if (!wasActive && activeRun.active) {
      setCollapsed(false);
    } else if (wasActive && !activeRun.active && autoCollapse) {
      setCollapsed(true);
    }
  }, [activeRun.active, autoCollapse]);

  useEffect(() => {
    if (collapsed) return;
    const el = scrollRef.current;
    if (!el || !pinnedToBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [entries, collapsed]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const pinned = distanceFromBottom < 24;
    pinnedToBottomRef.current = pinned;
    setShowJumpToLatest(!pinned && entries.length > 0);
  };

  const jumpToLatest = () => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    pinnedToBottomRef.current = true;
    setShowJumpToLatest(false);
  };

  const handleClear = () => {
    clearWorkspaceActivity(scope);
    onClearExternal?.();
  };

  const workedSec =
    activeRun.active && activeRun.startedAt !== null
      ? ((Math.max(activeRun.startedAt, timerTick) - activeRun.startedAt) / 1000).toFixed(1)
      : null;

  const lastEntry = entries[entries.length - 1];

  const toneText = (tone: WorkspaceLogEntry['tone']) => {
    if (tone === 'error') return 'text-red-300';
    if (tone === 'warn') return 'text-amber-300';
    if (tone === 'success') return 'text-emerald-300';
    return 'text-slate-300';
  };

  const containerCls =
    variant === 'preview-dock'
      ? `border-t border-slate-800/90 bg-[#0B0E14]/95 px-3 py-2 backdrop-blur-xs ${className}`
      : `rounded-xl border border-slate-800 bg-[#11151C] p-4 ${className}`;

  const feedMaxHeightCls = variant === 'preview-dock' ? 'max-h-44' : 'max-h-[280px]';

  return (
    <section
      onClick={(e) => e.stopPropagation()}
      className={containerCls}
      aria-label={title}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Activity className={`h-3.5 w-3.5 shrink-0 ${activeRun.active ? 'text-cyan-400 animate-pulse' : 'text-red-300'}`} />
          <h3 className="text-xs font-semibold text-slate-100 whitespace-nowrap">{title}</h3>
          <span className="font-mono text-[10px] tabular-nums text-slate-500 whitespace-nowrap">
            ({entries.length})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {headerActions}
          {entries.length > 0 && !activeRun.active && (
            <button
              type="button"
              onClick={handleClear}
              className="text-[10px] text-slate-400 hover:text-slate-200 whitespace-nowrap"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-expanded={!collapsed}
            className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-0.5 text-[10px] text-slate-300 hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            {collapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            {collapsed ? 'Expand' : 'Collapse'}
          </button>
        </div>
      </div>

      {activeRun.active && workedSec !== null ? (
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] text-amber-300 tabular-nums">
          <span>Worked for {workedSec}s</span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="truncate">{activeRun.stepLabel || 'Running…'}</span>
        </div>
      ) : (
        <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-slate-500">
          <span className={`truncate ${lastEntry ? toneText(lastEntry.tone) : ''}`}>
            {lastEntry ? `${lastEntry.time} · ${lastEntry.title}` : emptyText}
          </span>
          <label className="inline-flex items-center gap-1 text-[9px] text-slate-400 whitespace-nowrap shrink-0 cursor-pointer">
            <input
              type="checkbox"
              checked={autoCollapse}
              onChange={(e) => setAutoCollapse(e.target.checked)}
              className="accent-amber-500"
            />
            Auto-collapse
          </label>
        </div>
      )}

      {!collapsed && subHeaderBar && <div className="mt-2">{subHeaderBar}</div>}

      {!collapsed && (
        <>
          {steps.length > 0 && (
            <div className="mt-2 rounded-md border border-slate-800 bg-[#0D1016] p-2">
              <button
                type="button"
                onClick={() => setChecklistCollapsed((c) => !c)}
                aria-expanded={!checklistCollapsed}
                className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-200 hover:text-white"
              >
                {checklistCollapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                Step checklist
              </button>
              {!checklistCollapsed && (
                <ul className="mt-1.5 space-y-1">
                  {steps.map((step) => (
                    <li key={step.id} className="flex items-center justify-between gap-2 text-[10px]">
                      <span
                        className={
                          step.status === 'done'
                            ? 'text-emerald-300'
                            : step.status === 'active'
                              ? 'text-amber-300'
                              : step.status === 'error'
                                ? 'text-red-300'
                                : step.status === 'skipped'
                                  ? 'text-slate-600 line-through'
                                  : 'text-slate-400'
                        }
                      >
                        {step.status === 'done'
                          ? '✓ '
                          : step.status === 'active'
                            ? '▸ '
                            : step.status === 'error'
                              ? '✕ '
                              : '· '}
                        {step.label}
                      </span>
                      {step.detail && <span className="truncate text-[9px] text-slate-500">{step.detail}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div
            ref={scrollRef}
            onScroll={handleScroll}
            className={`mt-2 ${feedMaxHeightCls} space-y-1.5 overflow-y-auto pr-1`}
          >
            {entries.length === 0 ? (
              <div className="text-[11px] text-slate-500">{emptyText}</div>
            ) : (
              entries.map((entry) => {
                const hasItems = Boolean(entry.items && entry.items.length > 0);
                const isExpanded = Boolean(expandedIds[entry.id]);
                return (
                  <div key={entry.id} className="border-b border-slate-800/60 pb-1 last:border-b-0 last:pb-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-baseline gap-1.5 min-w-0">
                        {entry.source && (
                          <span className="shrink-0 font-mono text-[9px] uppercase text-slate-500">
                            {entry.source}
                          </span>
                        )}
                        {hasItems ? (
                          <button
                            type="button"
                            onClick={() => setExpandedIds((prev) => ({ ...prev, [entry.id]: !isExpanded }))}
                            aria-expanded={isExpanded}
                            className={`inline-flex items-center gap-1 text-left text-[10px] font-medium hover:underline ${toneText(entry.tone)}`}
                          >
                            {isExpanded ? <ChevronDown className="h-3 w-3 shrink-0" /> : <ChevronRight className="h-3 w-3 shrink-0" />}
                            <span className="break-words">{entry.title}</span>
                          </button>
                        ) : (
                          <span className={`text-[10px] font-medium break-words ${toneText(entry.tone)}`}>
                            {entry.title}
                          </span>
                        )}
                      </div>
                      <time className="shrink-0 font-mono text-[9px] tabular-nums text-slate-500">
                        {entry.time}
                      </time>
                    </div>
                    {entry.detail && !isExpanded && (
                      <div className="mt-0.5 break-words text-[10px] text-slate-400">{entry.detail}</div>
                    )}
                    {hasItems && isExpanded && entry.items && (
                      <ul className="mt-1 space-y-0.5 pl-3 text-[10px] text-slate-400">
                        {entry.items.map((item, idx) => (
                          <li key={idx} className="break-words">
                            <span className={toneText(item.tone ?? 'normal')}>{item.label}</span>
                            {item.detail && <span className="text-slate-500"> · {item.detail}</span>}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {showJumpToLatest && (
            <button
              type="button"
              onClick={jumpToLatest}
              className="mt-1.5 text-[10px] text-red-300 hover:text-red-200"
            >
              Jump to latest event
            </button>
          )}
        </>
      )}
    </section>
  );
};
