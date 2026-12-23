import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  RefreshCw,
  Search,
  Terminal,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  DEBUG_LOG_LOCAL_BUFFER_EVENT,
  DEBUG_LOG_UPDATED_EVENT,
  DEBUG_SUBSYSTEMS,
  DebugLogEntry,
  DebugLogSeverity,
  DebugLogSubsystem,
  DebugLogsResponse,
  filterVisibleDebugLogEntries,
  redactClientSensitiveText,
} from '../../utils/debugLog';

interface DebugLogBarProps {
  activeView: string;
}

export const DebugLogBar: React.FC<DebugLogBarProps> = ({ activeView }) => {
  const [expanded, setExpanded] = useState(false);
  const [drawerHeight, setDrawerHeight] = useState(280);
  const [entries, setEntries] = useState<DebugLogEntry[]>([]);
  const [localFallbackEntries, setLocalFallbackEntries] = useState<DebugLogEntry[]>([]);
  const [maxEntries, setMaxEntries] = useState(500);
  const [serverLogsBlocked, setServerLogsBlocked] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [subsystemFilter, setSubsystemFilter] = useState<'all' | DebugLogSubsystem>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | DebugLogSeverity>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [autoScroll, setAutoScroll] = useState(true);
  const [userScrolledUp, setUserScrolledUp] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const listRef = useRef<HTMLDivElement | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const showNotice = useCallback((text: string) => {
    setActionNotice(text);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setActionNotice(null);
      noticeTimerRef.current = null;
    }, 3000);
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const fetchLogs = useCallback(async () => {
    try {
      const response = await fetch('/api/debug/logs', { cache: 'no-store' });
      if (response.status === 403) {
        setServerLogsBlocked(true);
        setServerError(null);
        return;
      }
      if (!response.ok) {
        const body = await response.json().catch(() => ({})) as { error?: string };
        setServerError(body.error || `Failed to read debug log (HTTP ${response.status}).`);
        return;
      }
      const payload = await response.json() as DebugLogsResponse;
      setServerLogsBlocked(false);
      setServerError(null);
      if (Array.isArray(payload.entries)) {
        setEntries(payload.entries);
      }
      if (typeof payload.maxEntries === 'number' && payload.maxEntries > 0) {
        setMaxEntries(payload.maxEntries);
      }
    } catch {
      setServerError('Jinkymark Studio backend debug log service is unreachable.');
    }
  }, []);

  useEffect(() => {
    void fetchLogs();
    const timer = window.setInterval(() => {
      void fetchLogs();
    }, expanded ? 2000 : 5000);
    const onUpdated = () => {
      void fetchLogs();
    };
    const onLocalEntry = (event: Event) => {
      const custom = event as CustomEvent<DebugLogEntry>;
      if (!custom.detail) return;
      setLocalFallbackEntries((prev) => [...prev.slice(-199), custom.detail]);
    };
    window.addEventListener(DEBUG_LOG_UPDATED_EVENT, onUpdated);
    window.addEventListener(DEBUG_LOG_LOCAL_BUFFER_EVENT, onLocalEntry);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(DEBUG_LOG_UPDATED_EVENT, onUpdated);
      window.removeEventListener(DEBUG_LOG_LOCAL_BUFFER_EVENT, onLocalEntry);
    };
  }, [expanded, fetchLogs]);

  const effectiveEntries = useMemo(() => {
    return filterVisibleDebugLogEntries(serverLogsBlocked ? localFallbackEntries : entries);
  }, [entries, localFallbackEntries, serverLogsBlocked]);

  const counts = useMemo(() => {
    let info = 0;
    let warn = 0;
    let error = 0;
    for (const item of effectiveEntries) {
      if (item.severity === 'error') error += 1;
      else if (item.severity === 'warn') warn += 1;
      else info += 1;
    }
    return { info, warn, error, total: effectiveEntries.length };
  }, [effectiveEntries]);

  const filteredEntries = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return effectiveEntries.filter((entry) => {
      if (subsystemFilter !== 'all' && entry.subsystem !== subsystemFilter) return false;
      if (severityFilter !== 'all' && entry.severity !== severityFilter) return false;
      if (needle) {
        const haystack = `${entry.subsystem} ${entry.severity} ${entry.message} ${entry.detail ?? ''}`.toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      return true;
    });
  }, [effectiveEntries, searchQuery, severityFilter, subsystemFilter]);

  const latestEntry = effectiveEntries[effectiveEntries.length - 1] ?? null;

  useEffect(() => {
    if (!expanded || !autoScroll || userScrolledUp) return;
    const node = listRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [autoScroll, expanded, filteredEntries.length, userScrolledUp]);

  const handleScroll = useCallback(() => {
    const node = listRef.current;
    if (!node) return;
    const atBottom = node.scrollHeight - node.scrollTop - node.clientHeight <= 24;
    setUserScrolledUp(!atBottom);
  }, []);

  const jumpToLatest = useCallback(() => {
    const node = listRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
    setUserScrolledUp(false);
  }, []);

  const handleClear = useCallback(async () => {
    setLocalFallbackEntries([]);
    if (!serverLogsBlocked) {
      try {
        const response = await fetch('/api/debug/clear', { method: 'POST' });
        if (!response.ok) {
          showNotice('Could not clear server log');
          return;
        }
        setEntries([]);
      } catch {
        showNotice('Could not reach server to clear log');
        return;
      }
    }
    showNotice('Debug log cleared');
  }, [serverLogsBlocked, showNotice]);

  const handleCopyErrorsOnly = useCallback(async () => {
    const errorEntries = effectiveEntries.filter(
      (item) => item.severity === 'error' || item.severity === 'warn',
    );
    if (errorEntries.length === 0) {
      showNotice('No warnings or errors to copy');
      return;
    }
    const text = errorEntries
      .map((item) => {
        const detailLine = item.detail ? `\n  Detail: ${item.detail}` : '';
        return `[${item.timestamp}] [${item.severity.toUpperCase()}] [${item.subsystem}] ${item.message}${detailLine}`;
      })
      .join('\n');
    try {
      await navigator.clipboard.writeText(redactClientSensitiveText(text));
      showNotice(`Copied ${errorEntries.length} error/warn line${errorEntries.length === 1 ? '' : 's'}`);
    } catch {
      showNotice('Clipboard access denied');
    }
  }, [effectiveEntries, showNotice]);

  const handleExportSupportBundle = useCallback(async () => {
    setExporting(true);
    try {
      let bundlePayload: unknown = null;
      if (!serverLogsBlocked) {
        const response = await fetch('/api/debug/support-bundle', { cache: 'no-store' });
        if (response.ok) {
          bundlePayload = await response.json();
        }
      }
      if (!bundlePayload) {
        bundlePayload = {
          generatedAt: new Date().toISOString(),
          app: 'Jinkymark Studio',
          clientOnlyFallback: true,
          activeView,
          userAgent: navigator.userAgent,
          counts,
          errorsAndWarnings: effectiveEntries.filter((e) => e.severity === 'error' || e.severity === 'warn'),
          logs: effectiveEntries,
        };
      } else if (typeof bundlePayload === 'object' && bundlePayload !== null) {
        (bundlePayload as Record<string, unknown>).clientContext = {
          activeView,
          localBrowserEventsCount: localFallbackEntries.length,
        };
      }
      const rawJson = JSON.stringify(bundlePayload, null, 2);
      const safeJson = redactClientSensitiveText(rawJson);
      const blob = new Blob([safeJson], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const link = document.createElement('a');
      link.href = url;
      link.download = `jinkymark-studio-support-bundle-${stamp}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showNotice('Exported redacted support bundle');
    } catch {
      showNotice('Failed to export support bundle');
    } finally {
      setExporting(false);
    }
  }, [activeView, counts, effectiveEntries, localFallbackEntries.length, serverLogsBlocked, showNotice]);

  const handleResizeStart = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      event.preventDefault();
      const startY = event.clientY;
      const startHeight = drawerHeight;
      const onMove = (moveEvt: MouseEvent) => {
        const delta = startY - moveEvt.clientY;
        const maxH = Math.max(220, Math.round(window.innerHeight * 0.6));
        setDrawerHeight(Math.max(160, Math.min(maxH, startHeight + delta)));
      };
      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    },
    [drawerHeight],
  );

  const formatShortTime = (iso: string) => {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return iso;
    return parsed.toLocaleTimeString('en-GB', { hour12: false }) + '.' + String(parsed.getMilliseconds()).padStart(3, '0');
  };

  return (
    <section
      aria-label="Unified Debug Log"
      className="shrink-0 bg-[#0D1017] border-t border-slate-800 text-slate-200 select-none z-40"
    >
      {expanded && (
        <div
          style={{ height: drawerHeight }}
          className="flex flex-col border-b border-slate-800 bg-[#0B0E14]"
        >
          {/* Resize drag handle */}
          <div
            role="separator"
            aria-orientation="horizontal"
            aria-label="Resize debug log drawer"
            onMouseDown={handleResizeStart}
            className="h-1.5 w-full cursor-ns-resize bg-[#111620] hover:bg-red-500/40 transition-colors border-b border-slate-800/80 shrink-0"
          />

          {/* Filter & Action Toolbar */}
          <div className="px-4 py-2 bg-[#11151C] border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100 mr-1">
                <Terminal className="w-3.5 h-3.5 text-slate-400" />
                <span>Debug Log</span>
                <span className="font-mono tabular-nums text-[11px] text-slate-400">
                  ({counts.total}/{maxEntries})
                </span>
              </div>

              <label className="sr-only" htmlFor="debug-subsystem-filter">
                Filter by subsystem
              </label>
              <select
                id="debug-subsystem-filter"
                value={subsystemFilter}
                onChange={(e) => setSubsystemFilter(e.target.value as 'all' | DebugLogSubsystem)}
                className="h-7 px-2 rounded bg-[#0A0C10] border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-slate-500"
              >
                <option value="all">All subsystems</option>
                {DEBUG_SUBSYSTEMS.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>

              <div className="inline-flex rounded border border-slate-700 bg-[#0A0C10] overflow-hidden text-[11px]">
                {(
                  [
                    { id: 'all', label: `All (${counts.total})` },
                    { id: 'info', label: `Info (${counts.info})` },
                    { id: 'warn', label: `Warn (${counts.warn})` },
                    { id: 'error', label: `Error (${counts.error})` },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSeverityFilter(item.id)}
                    className={`px-2.5 py-1 font-mono tabular-nums whitespace-nowrap transition-colors ${
                      severityFilter === item.id
                        ? 'bg-slate-700 text-white font-semibold'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="w-3 h-3 text-slate-500 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter messages..."
                  aria-label="Filter debug log messages"
                  className="h-7 w-44 pl-6 pr-2 rounded bg-[#0A0C10] border border-slate-700 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-slate-500"
                />
              </div>

              <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer ml-1">
                <input
                  type="checkbox"
                  checked={autoScroll}
                  onChange={(e) => {
                    setAutoScroll(e.target.checked);
                    if (e.target.checked) setUserScrolledUp(false);
                  }}
                  className="accent-red-500"
                />
                <span>Auto-scroll</span>
              </label>
            </div>

            <div className="flex items-center gap-1.5">
              {serverLogsBlocked && (
                <span className="text-[11px] text-amber-300 mr-1">
                  Browser-only log (backend log requires localhost)
                </span>
              )}
              {serverError && <span className="text-[11px] text-red-400 mr-1">{serverError}</span>}
              {actionNotice && <span className="text-[11px] text-emerald-400 mr-1">{actionNotice}</span>}

              <button
                type="button"
                onClick={() => { void fetchLogs(); }}
                title="Refresh debug logs"
                className="h-7 px-2.5 rounded border border-slate-700 bg-[#0A0C10] hover:bg-slate-800 text-[11px] text-slate-200 flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => { void handleCopyErrorsOnly(); }}
                title="Copy all error and warning entries to clipboard"
                className="h-7 px-2.5 rounded border border-slate-700 bg-[#0A0C10] hover:bg-slate-800 text-[11px] text-slate-200 flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <Copy className="w-3 h-3" />
                <span>Copy Errors Only</span>
              </button>
              <button
                type="button"
                onClick={() => { void handleExportSupportBundle(); }}
                disabled={exporting}
                title="Download redacted JSON diagnostics and support bundle"
                className="h-7 px-2.5 rounded border border-slate-700 bg-[#0A0C10] hover:bg-slate-800 text-[11px] text-slate-200 flex items-center gap-1 whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <Download className="w-3 h-3" />
                <span>{exporting ? 'Exporting...' : 'Export Support Bundle'}</span>
              </button>
              <button
                type="button"
                onClick={() => { void handleClear(); }}
                title="Clear ring buffer and disk log"
                className="h-7 px-2.5 rounded border border-slate-700 bg-[#0A0C10] hover:bg-red-950/60 hover:border-red-700/60 text-[11px] text-slate-200 flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3 h-3" />
                <span>Clear</span>
              </button>
            </div>
          </div>

          {/* High-density Log Rows */}
          <div
            ref={listRef}
            onScroll={handleScroll}
            className="flex-1 min-h-0 overflow-y-auto px-4 py-1.5 font-mono text-[11px] leading-relaxed select-text relative"
          >
            {filteredEntries.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-6 text-slate-400 gap-2">
                {effectiveEntries.length === 0 ? (
                  <>
                    <p className="text-xs font-sans text-slate-300">No runtime debug events logged yet.</p>
                    <p className="text-[11px] font-sans text-slate-500 max-w-md">
                      Warnings, errors, and state changes from RTSS/PresentMon FPS, SD WebUI Forge, Jinky, GIF Story / ComfyUI, FFmpeg Export, Slash Scraper, Workspace Patch, and the browser appear here with secrets redacted.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-xs font-sans text-slate-300">No log entries match your current filter.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setSubsystemFilter('all');
                        setSeverityFilter('all');
                        setSearchQuery('');
                      }}
                      className="px-3 py-1 rounded border border-slate-700 bg-[#11151C] hover:bg-slate-800 text-xs font-sans text-slate-200"
                    >
                      Reset Filters
                    </button>
                  </>
                )}
              </div>
            ) : (
              <div className="divide-y divide-slate-800/60">
                {filteredEntries.map((entry) => {
                  const sevClass =
                    entry.severity === 'error'
                      ? 'text-red-400 border-red-500/40 bg-red-950/30'
                      : entry.severity === 'warn'
                        ? 'text-amber-300 border-amber-500/40 bg-amber-950/30'
                        : 'text-emerald-400 border-emerald-500/30 bg-emerald-950/20';
                  return (
                    <div
                      key={entry.id}
                      className="py-1.5 flex items-start gap-2.5 hover:bg-slate-900/50 px-1 rounded"
                    >
                      <span className="tabular-nums text-slate-500 shrink-0">
                        {formatShortTime(entry.timestamp)}
                      </span>
                      <span
                        className={`px-1.5 py-0.25 border rounded text-[10px] uppercase font-semibold shrink-0 ${sevClass}`}
                      >
                        {entry.severity}
                      </span>
                      <span className="text-slate-300 font-semibold shrink-0 min-w-[136px]">
                        [{entry.subsystem}]
                      </span>
                      <div className="flex-1 min-w-0 break-words">
                        <span className="text-slate-100">{entry.message}</span>
                        {entry.detail && (
                          <div className="mt-0.5 text-[10px] text-slate-400 whitespace-pre-wrap break-all">
                            {entry.detail}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {userScrolledUp && filteredEntries.length > 0 && (
              <button
                type="button"
                onClick={jumpToLatest}
                className="sticky bottom-2 float-right px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] font-sans text-slate-100"
              >
                Jump to latest
              </button>
            )}
          </div>
        </div>
      )}

      {/* Slim 1-line Collapsed / Docked Footer Bar */}
      <div className="h-8 px-4 bg-[#11151C] flex items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="flex items-center gap-1.5 font-semibold text-slate-200 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Terminal className="w-3.5 h-3.5 text-slate-400" />
            <span>Debug Log</span>
            {expanded ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" /> : <ChevronUp className="w-3.5 h-3.5 text-slate-400" />}
          </button>

          <div className="flex items-center gap-2 font-mono tabular-nums text-[11px] shrink-0">
            <span className={`inline-flex items-center gap-1 ${counts.error > 0 ? 'text-red-400 font-semibold' : 'text-slate-400'}`}>
              <XCircle className="w-3 h-3" />
              <span>{counts.error} err</span>
            </span>
            <span className={`inline-flex items-center gap-1 ${counts.warn > 0 ? 'text-amber-300 font-semibold' : 'text-slate-400'}`}>
              <AlertTriangle className="w-3 h-3" />
              <span>{counts.warn} warn</span>
            </span>
            <span className="text-slate-500">
              {counts.total}/{maxEntries}
            </span>
          </div>

          <span className="text-[11px] text-slate-400 truncate font-mono">
            {latestEntry
              ? `[${latestEntry.subsystem}] ${latestEntry.message}`
              : 'No runtime events logged yet'}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!expanded && actionNotice && (
            <span className="text-[11px] text-emerald-400 whitespace-nowrap">{actionNotice}</span>
          )}
          <button
            type="button"
            onClick={() => { void handleCopyErrorsOnly(); }}
            className="px-2 py-0.5 rounded border border-slate-700/80 hover:bg-slate-800 text-[11px] text-slate-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Copy Errors Only
          </button>
          <button
            type="button"
            onClick={() => { void handleExportSupportBundle(); }}
            disabled={exporting}
            className="px-2 py-0.5 rounded border border-slate-700/80 hover:bg-slate-800 text-[11px] text-slate-300 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {exporting ? 'Exporting...' : 'Export Support Bundle'}
          </button>
          <button
            type="button"
            onClick={() => { void handleClear(); }}
            className="px-2 py-0.5 rounded border border-slate-700/80 hover:bg-slate-800 text-[11px] text-slate-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {expanded ? 'Collapse' : 'Expand'}
          </button>
        </div>
      </div>
    </section>
  );
};
