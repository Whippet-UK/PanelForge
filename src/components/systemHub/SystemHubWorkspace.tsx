import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Copy,
  Cpu,
  Download,
  FileCode2,
  Moon,
  RefreshCw,
  RotateCcw,
  Scale,
  Server,
  Shield,
  Sun,
  Trash2,
  Workflow,
} from 'lucide-react';
import { InfoTooltip } from '../help/InfoTooltip';
import { formatBytes, formatUptime, type ShellTheme } from '../../utils/globalShell';
import { LicenseRegisterPanel } from './LicenseRegisterPanel';

interface SystemHubStatus {
  checkedAt: string;
  runtime: {
    nodeVersion: string;
    platform: string;
    arch: string;
    pid: number;
    processUptimeSeconds: number;
    hostUptimeSeconds: number;
    cpuModel: string | null;
    cpuCount: number;
  };
  memory: {
    hostTotalBytes: number;
    hostFreeBytes: number;
    hostUsedBytes: number;
    processRssBytes: number;
    processHeapUsedBytes: number;
    processHeapTotalBytes: number;
    processExternalBytes: number;
  };
  gpu: {
    available: boolean;
    source: string;
    note: string;
  };
  vramGuard: {
    cooldownMs: number;
    active: boolean;
    remainingMs: number;
    lastTriggeredAt: string | null;
    lastReason: string | null;
    triggerCount: number;
    hardwareProfile: string;
  };
  gpuQueue?: {
    exclusiveGpuActive: boolean;
    exclusiveGpuQueueDepth: number;
    queueTimeoutMs: number;
    note: string;
  };
  assetRegistry: {
    totalAssets: number;
    totalBytes: number;
    byMediaFamily: Record<string, number>;
    byStudio: Record<string, number>;
  } | null;
}

interface SystemHubEvent {
  id: string;
  timestamp: string;
  severity: 'info' | 'success' | 'warn' | 'error';
  stage: string;
  message: string;
  detail?: string;
}

interface OpenApiDocument {
  openapi: string;
  info: { title: string; version: string; description: string };
  paths: Record<string, Record<string, { summary?: string; tags?: string[] }>>;
}

interface StudioHealthCard {
  online: boolean;
  summary: string;
  detail?: string;
}

interface StudiosHealthSnapshot {
  checkedAt: string;
  renderStudio: StudioHealthCard;
  imageStudio: StudioHealthCard & {
    gpuName?: string | null;
    vramFreeMb?: number | null;
    vramTotalMb?: number | null;
  };
  musicStudio: StudioHealthCard;
  voiceGenerator: StudioHealthCard;
  gifStory: StudioHealthCard;
  blender: StudioHealthCard;
  streamInject: StudioHealthCard;
  audioDeck: StudioHealthCard;
  assetRegistry: StudioHealthCard & { assetCount?: number | null };
}

export interface SystemHubWorkspaceProps {
  theme: ShellTheme;
  onChangeTheme: (theme: ShellTheme) => void;
  onResetNavOrder: () => void;
}

type HubTab = 'overview' | 'observability' | 'engines' | 'licenses' | 'shell';

export function SystemHubWorkspace({
  theme,
  onChangeTheme,
  onResetNavOrder,
}: SystemHubWorkspaceProps) {
  const [tab, setTab] = useState<HubTab>('overview');
  const [status, setStatus] = useState<SystemHubStatus | null>(null);
  const [events, setEvents] = useState<SystemHubEvent[]>([]);
  const [metricsText, setMetricsText] = useState('');
  const [openApi, setOpenApi] = useState<OpenApiDocument | null>(null);
  const [apiFilter, setApiFilter] = useState('');
  const [studioHealth, setStudioHealth] = useState<StudiosHealthSnapshot | null>(null);

  const [busy, setBusy] = useState(false);
  const [guardBusy, setGuardBusy] = useState(false);
  const [healthBusy, setHealthBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [feedOpen, setFeedOpen] = useState(true);
  const [cooldownRemainingMs, setCooldownRemainingMs] = useState(0);

  const loadAll = useCallback(async () => {
    setBusy(true);
    try {
      const [statusRes, eventsRes, metricsRes, specRes] = await Promise.all([
        fetch('/api/system-hub/status', { cache: 'no-store' }),
        fetch('/api/system-hub/events?limit=50', { cache: 'no-store' }),
        fetch('/api/metrics', { cache: 'no-store' }),
        fetch('/api/openapi.json', { cache: 'no-store' }),
      ]);
      if (statusRes.ok) {
        const s = (await statusRes.json()) as SystemHubStatus;
        setStatus(s);
        setCooldownRemainingMs(s.vramGuard.remainingMs);
      }
      if (eventsRes.ok) {
        const e = (await eventsRes.json()) as { events?: SystemHubEvent[] };
        setEvents(Array.isArray(e.events) ? e.events : []);
      }
      if (metricsRes.ok) {
        setMetricsText(await metricsRes.text());
      }
      if (specRes.ok) {
        setOpenApi((await specRes.json()) as OpenApiDocument);
      }
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (cooldownRemainingMs <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownRemainingMs((prev) => Math.max(0, prev - 200));
    }, 200);
    return () => window.clearInterval(timer);
  }, [cooldownRemainingMs > 0]);

  const triggerVramGuard = useCallback(async () => {
    setGuardBusy(true);
    setNotice(null);
    try {
      const res = await fetch('/api/system-hub/vram-guard/trigger', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'User-initiated 5s VRAMGuard Breath cooldown' }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const guard = (await res.json()) as SystemHubStatus['vramGuard'];
      setCooldownRemainingMs(guard.remainingMs);
      setStatus((prev) => (prev ? { ...prev, vramGuard: guard } : prev));
      setNotice('VRAMGuard Breath 5s cooldown started. No fake GPU flush is claimed.');
      const evRes = await fetch('/api/system-hub/events?limit=50', { cache: 'no-store' });
      if (evRes.ok) {
        const ev = (await evRes.json()) as { events?: SystemHubEvent[] };
        setEvents(Array.isArray(ev.events) ? ev.events : []);
      }
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to start VRAMGuard cooldown.');
    } finally {
      setGuardBusy(false);
    }
  }, []);

  const checkStudioHealth = useCallback(async () => {
    setHealthBusy(true);
    setNotice(null);
    try {
      const res = await fetch('/api/jinky/studios/health', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = (await res.json()) as StudiosHealthSnapshot;
      setStudioHealth(payload);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Studio health probe failed.');
    } finally {
      setHealthBusy(false);
    }
  }, []);

  const clearEvents = useCallback(async () => {
    await fetch('/api/system-hub/events/clear', { method: 'POST' });
    setEvents([]);
  }, []);

  const openApiRows = useMemo(() => {
    if (!openApi) return [];
    const q = apiFilter.trim().toLowerCase();
    const rows: Array<{ path: string; method: string; summary: string; tag: string }> = [];
    for (const [routePath, methods] of Object.entries(openApi.paths)) {
      for (const [method, info] of Object.entries(methods)) {
        const summary = info.summary ?? '';
        const tag = info.tags?.[0] ?? 'General';
        if (q && !routePath.toLowerCase().includes(q) && !summary.toLowerCase().includes(q) && !tag.toLowerCase().includes(q)) {
          continue;
        }
        rows.push({ path: routePath, method: method.toUpperCase(), summary, tag });
      }
    }
    return rows;
  }, [apiFilter, openApi]);

  const ramUsedPct = status
    ? Math.min(100, Math.round((status.memory.hostUsedBytes / Math.max(1, status.memory.hostTotalBytes)) * 100))
    : 0;

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#0A0C10] text-slate-100">
      {/* Header */}
      <div className="shrink-0 border-b border-slate-800 bg-[#0F131A] px-5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold tracking-tight" style={{ fontFamily: 'var(--font-display)' }}>
                System Hub & Observability
              </h2>
              <InfoTooltip
                label="System Hub"
                description="Real measured host memory, uptime, VRAMGuard 5s swap cooldown, Prometheus /api/metrics, OpenAPI 3.1.0 docs, engine health probes, and global shell preferences. Offline GPU telemetry is never fabricated."
              />
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              {status ? `Updated ${new Date(status.checkedAt).toLocaleTimeString()} · Node ${status.runtime.nodeVersion} (${status.runtime.platform}/${status.runtime.arch})` : 'Loading measured runtime metrics…'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={busy}
            className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#141A24] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <nav className="mt-3 flex flex-wrap gap-1.5" aria-label="System Hub sections">
          {(
            [
              { id: 'overview', label: 'Overview & VRAMGuard', icon: Cpu },
              { id: 'observability', label: 'Metrics & OpenAPI', icon: FileCode2 },
              { id: 'engines', label: 'Engines & Pre-Warm', icon: Workflow },
              { id: 'licenses', label: 'Licensing Register', icon: Scale },
              { id: 'shell', label: 'Shell & Dev Mode', icon: Server },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  tab === item.id
                    ? 'border-red-500/50 bg-red-600/15 text-red-200'
                    : 'border-slate-800 bg-[#0A0C10] text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Body */}
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        {notice && (
          <div className="mb-4 rounded-lg border border-sky-500/40 bg-sky-950/30 px-3 py-2 text-xs text-sky-200">
            {notice}
          </div>
        )}

        {tab === 'overview' && (
          <div className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-lg border border-slate-800 bg-[#0F131A] p-4">
                <p className="text-[11px] uppercase tracking-wide text-slate-400">Host Memory</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-slate-100">
                  {status ? `${ramUsedPct}%` : 'Unavailable'}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  {status ? `${formatBytes(status.memory.hostUsedBytes)} / ${formatBytes(status.memory.hostTotalBytes)}` : '—'}
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0F131A] p-4">
                <p className="text-[11px] uppercase tracking-wide text-slate-400">Process RSS / Heap</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-slate-100">
                  {status ? formatBytes(status.memory.processRssBytes) : 'Unavailable'}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  {status ? `Heap used: ${formatBytes(status.memory.processHeapUsedBytes)}` : '—'}
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0F131A] p-4">
                <p className="text-[11px] uppercase tracking-wide text-slate-400">CPU & Uptime</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-slate-100">
                  {status ? `${status.runtime.cpuCount} cores` : 'Unavailable'}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  {status ? `Server up ${formatUptime(status.runtime.processUptimeSeconds)}` : '—'}
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0F131A] p-4">
                <p className="text-[11px] uppercase tracking-wide text-slate-400">Registered Assets</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-slate-100">
                  {status?.assetRegistry ? status.assetRegistry.totalAssets : 'Unavailable'}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  {status?.assetRegistry ? formatBytes(status.assetRegistry.totalBytes) : '—'}
                </p>
              </div>
            </div>

            {/* VRAMGuard Breath Card */}
            <div className="rounded-xl border border-slate-800 bg-[#0F131A] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Shield className="h-4 w-4 text-amber-400" />
                    <h3 className="text-sm font-semibold text-slate-100">VRAMGuard Breath (5s Swap Cooldown)</h3>
                    <InfoTooltip label="VRAMGuard Breath" description="Coordinates a brief cooldown when switching heavy local GPU models on 8 GB VRAM cards so memory clears cleanly before the next engine loads." />
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    {status?.vramGuard.hardwareProfile ?? 'RTX 3070 Ti 8 GB · Ryzen 5 5600X · 32 GB RAM'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={guardBusy}
                  onClick={() => void triggerVramGuard()}
                  className="rounded-md bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-50 cursor-pointer"
                >
                  {cooldownRemainingMs > 0
                    ? `Cooldown ${(cooldownRemainingMs / 1000).toFixed(1)}s`
                    : 'Start 5s VRAMGuard Breath'}
                </button>
              </div>

              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-amber-400 transition-all duration-200"
                  style={{ width: `${Math.min(100, (cooldownRemainingMs / 5000) * 100)}%` }}
                />
              </div>

              <div className="mt-3 flex flex-wrap gap-4 text-[11px] text-slate-400">
                <span>Triggers this session: <strong className="text-slate-200">{status?.vramGuard.triggerCount ?? 0}</strong></span>
                <span>Last triggered: <strong className="text-slate-200">{status?.vramGuard.lastTriggeredAt ? new Date(status.vramGuard.lastTriggeredAt).toLocaleTimeString() : 'Never'}</strong></span>
                <span>
                  Live GPU probe:{' '}
                  {studioHealth?.imageStudio.gpuName && studioHealth.imageStudio.vramTotalMb ? (
                    <strong className="text-emerald-300">
                      {studioHealth.imageStudio.gpuName} ({studioHealth.imageStudio.vramFreeMb ?? '—'} / {studioHealth.imageStudio.vramTotalMb} MB free)
                    </strong>
                  ) : (
                    <strong className="text-amber-300">Unavailable (query Engines tab)</strong>
                  )}
                </span>
                <span>
                  GPU lease queue:{' '}
                  <strong className={status?.gpuQueue?.exclusiveGpuActive ? 'text-amber-300' : 'text-emerald-300'}>
                    {status?.gpuQueue ? (status.gpuQueue.exclusiveGpuActive ? 'Busy' : 'Idle') : '—'}
                  </strong>
                  {status?.gpuQueue ? ` (${status.gpuQueue.exclusiveGpuQueueDepth} waiting)` : ''}
                </span>
              </div>
              <p className="mt-2 text-[11px] text-slate-500">
                {status?.gpu.note}
              </p>
            </div>
          </div>
        )}

        {tab === 'observability' && (
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Prometheus Metrics */}
            <div className="flex flex-col rounded-xl border border-slate-800 bg-[#0F131A] p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-emerald-400" />
                  <h3 className="text-sm font-semibold">Prometheus Metrics (/api/metrics)</h3>
                  <InfoTooltip label="Prometheus Metrics" description="Live server-side exposition of measured Node memory, registered asset counts, and runtime telemetry. Offline hardware metrics are never fabricated." />
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => void navigator.clipboard?.writeText(metricsText)}
                    className="flex items-center gap-1 rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-800 cursor-pointer"
                  >
                    <Copy className="h-3 w-3" />
                    Copy
                  </button>
                  <a
                    href="/api/metrics"
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
                  >
                    <Download className="h-3 w-3" />
                    Raw
                  </a>
                </div>
              </div>
              <pre className="mt-3 max-h-[380px] overflow-auto rounded-lg border border-slate-800 bg-[#080A0E] p-3 font-mono text-[10px] leading-relaxed text-emerald-200">
                {metricsText || 'Metrics unavailable.'}
              </pre>
            </div>

            {/* OpenAPI Explorer */}
            <div className="flex flex-col rounded-xl border border-slate-800 bg-[#0F131A] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold">OpenAPI Explorer ({openApi?.openapi ?? '3.1.0'})</h3>
                  <InfoTooltip label="OpenAPI Explorer" description="Live machine-readable list of local PanelForge HTTP API routes for inspecting studios, asset recovery, licensing, and diagnostics." />
                  {openApi && (
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                      v{openApi.info.version} · {openApiRows.length} routes
                    </span>
                  )}
                </div>
                <a
                  href="/api/openapi.json"
                  target="_blank"
                  rel="noreferrer"
                  className="rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
                >
                  Open JSON
                </a>
              </div>
              <input
                type="search"
                value={apiFilter}
                onChange={(e) => setApiFilter(e.target.value)}
                placeholder="Filter routes or tags..."
                className="mt-3 w-full rounded-md border border-slate-700 bg-[#0A0C10] px-3 py-1.5 text-xs text-slate-100"
              />
              <div className="mt-3 max-h-[330px] overflow-y-auto divide-y divide-slate-800/80 rounded-lg border border-slate-800 bg-[#080A0E]">
                {openApiRows.map((row) => (
                  <div key={`${row.method}:${row.path}`} className="px-3 py-2 text-[11px]">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-300">
                        {row.method}
                      </span>
                      <span className="font-mono text-slate-100">{row.path}</span>
                      <span className="ml-auto text-[10px] text-slate-500">{row.tag}</span>
                    </div>
                    <p className="mt-0.5 text-slate-400">{row.summary}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'engines' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-800 bg-[#0F131A] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-sm font-semibold">ComfyUI Workflow & Local Studio Pre-Warm Readiness</h3>
                    <InfoTooltip label="Studio Pre-Warm Readiness" description="Runs read-only health probes against local studio services without starting engines or loading model weights into VRAM." />
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Queries live local studio endpoints read-only. Never loads models or displays fabricated node graphs when offline.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={healthBusy}
                  onClick={() => void checkStudioHealth()}
                  className="flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${healthBusy ? 'animate-spin' : ''}`} />
                  Check live studio health
                </button>
              </div>

              {studioHealth ? (
                <div className="mt-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span>Checked {new Date(studioHealth.checkedAt).toLocaleTimeString()}</span>
                    {studioHealth.imageStudio.gpuName && studioHealth.imageStudio.vramTotalMb ? (
                      <span className="text-emerald-300">
                        GPU: {studioHealth.imageStudio.gpuName} · {studioHealth.imageStudio.vramFreeMb ?? '—'} / {studioHealth.imageStudio.vramTotalMb} MB free
                      </span>
                    ) : (
                      <span className="text-amber-300">GPU VRAM unavailable (ComfyUI offline)</span>
                    )}
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
                    {(
                      [
                        ['Render Studio', studioHealth.renderStudio],
                        ['Image Studio', studioHealth.imageStudio],
                        ['Music Studio', studioHealth.musicStudio],
                        ['Voice Generator', studioHealth.voiceGenerator],
                        ['GIF Maker', studioHealth.gifStory],
                        ['Blender', studioHealth.blender],
                        ['StreamInject', studioHealth.streamInject],
                        ['AudioDeck', studioHealth.audioDeck],
                        ['Asset Registry', studioHealth.assetRegistry],
                      ] as Array<[string, StudioHealthCard]>
                    ).map(([label, item]) => (
                      <div key={label} className="rounded-lg border border-slate-800 bg-[#0A0C10] p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-100">{label}</span>
                          <span className={`text-[11px] font-medium ${item.online ? 'text-emerald-300' : 'text-amber-300'}`}>
                            {item.summary}
                          </span>
                        </div>
                        {item.detail && (
                          <p className="mt-1 truncate text-[11px] text-slate-400" title={item.detail}>
                            {item.detail}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                  <details className="rounded-lg border border-slate-800 bg-[#080A0E] p-2.5">
                    <summary className="cursor-pointer text-[11px] text-slate-400 hover:text-slate-200">
                      Raw JSON snapshot
                    </summary>
                    <pre className="mt-2 max-h-[260px] overflow-auto font-mono text-[10px] text-slate-200">
                      {JSON.stringify(studioHealth, null, 2)}
                    </pre>
                  </details>
                </div>
              ) : (
                <p className="mt-3 rounded-lg border border-dashed border-slate-700 p-6 text-center text-xs text-slate-500">
                  Click <strong>Check live studio health</strong> to inspect Render Studio (Forge), Image Studio (ComfyUI), Music Studio (ACE-Step), Voice Generator (Bark / XTTS v2), GIF Maker, Blender, StreamInject, AudioDeck, and the Shared Creative Asset Registry.
                </p>
              )}
            </div>
          </div>
        )}

        {tab === 'licenses' && (
          <LicenseRegisterPanel onMutated={() => void loadAll()} />
        )}

        {tab === 'shell' && (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-[#0F131A] p-4 space-y-3">
              <h3 className="text-sm font-semibold">Global Shell Preferences</h3>
              <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0A0C10] p-3">
                <div>
                  <p className="text-xs font-medium text-slate-100">Shell Theme</p>
                  <p className="text-[11px] text-slate-400">Dark telemetry mode is default. Light mode applies high-contrast shell surfaces.</p>
                </div>
                <button
                  type="button"
                  onClick={() => onChangeTheme(theme === 'dark' ? 'light' : 'dark')}
                  className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#141A24] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
                >
                  {theme === 'dark' ? <Sun className="h-3.5 w-3.5 text-amber-300" /> : <Moon className="h-3.5 w-3.5 text-sky-300" />}
                  {theme === 'dark' ? 'Switch to Light' : 'Switch to Dark'}
                </button>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0A0C10] p-3">
                <div>
                  <p className="text-xs font-medium text-slate-100">Navigation Tab Order</p>
                  <p className="text-[11px] text-slate-400">Drag any top navigation tab to reorder it. Your order persists locally.</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onResetNavOrder();
                    setNotice('Navigation tab order reset to defaults.');
                  }}
                  className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#141A24] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Order
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0F131A] p-4 space-y-2 text-xs text-slate-300">
              <h3 className="text-sm font-semibold">Development Mode Diagnostics</h3>
              <p><span className="text-slate-500">Node:</span> {status?.runtime.nodeVersion ?? 'Unavailable'}</p>
              <p><span className="text-slate-500">Platform / Arch:</span> {status ? `${status.runtime.platform} / ${status.runtime.arch}` : 'Unavailable'}</p>
              <p><span className="text-slate-500">PID:</span> {status?.runtime.pid ?? 'Unavailable'}</p>
              <p><span className="text-slate-500">CPU Model:</span> {status?.runtime.cpuModel ?? 'Unavailable'}</p>
              <div className="pt-2">
                <a
                  href="/api/debug/support-bundle"
                  download="panelforge-support-bundle.json"
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#0A0C10] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download Redacted Support Bundle
                </a>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Docked Live Action Feed */}
      <div className="shrink-0 border-t border-slate-800 bg-[#0D1117]">
        <div className="flex items-center justify-between px-4 py-1.5">
          <button
            type="button"
            onClick={() => setFeedOpen((o) => !o)}
            className="flex items-center gap-2 text-[11px] font-semibold text-slate-300 hover:text-slate-100 cursor-pointer"
          >
            {feedOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            <span>Live Action Feed — System Hub ({events.length})</span>
          </button>
          <button
            type="button"
            onClick={() => void clearEvents()}
            className="flex items-center gap-1 text-[10px] text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            <Trash2 className="h-3 w-3" />
            Clear
          </button>
        </div>
        {feedOpen && (
          <div className="max-h-28 overflow-y-auto border-t border-slate-800/80 px-4 py-1.5 font-mono text-[10px]">
            {events.length === 0 ? (
              <p className="text-slate-500">No System Hub events yet.</p>
            ) : (
              <ul className="space-y-0.5">
                {events.map((entry) => (
                  <li key={entry.id} className="flex flex-wrap gap-2">
                    <span className="text-slate-500">{new Date(entry.timestamp).toLocaleTimeString()}</span>
                    <span
                      className={
                        entry.severity === 'error'
                          ? 'text-red-300'
                          : entry.severity === 'warn'
                          ? 'text-amber-300'
                          : entry.severity === 'success'
                          ? 'text-emerald-300'
                          : 'text-sky-300'
                      }
                    >
                      [{entry.stage}]
                    </span>
                    <span className="text-slate-200">{entry.message}</span>
                    {entry.detail && <span className="text-slate-500">— {entry.detail}</span>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
