import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  RefreshCw,
  Rocket,
  Trash2,
  Wrench,
} from 'lucide-react';
import { InfoTooltip } from '../help/InfoTooltip';

type PipelineMode =
  | 'build_full_project'
  | 'full'
  | 'blender_only'
  | 'ue59_only'
  | 'fix_ue59_layout';

interface PipelineStepResult {
  id: string;
  label: string;
  status: 'ok' | 'skipped' | 'error';
  durationMs: number;
  summary: string;
  detail?: string;
}

interface ProjectOption {
  name: string;
  slug: string;
  uprojectPath: string;
}

interface RecipeOption {
  id: string;
  label: string;
  description: string;
  blenderPackCount: number;
  glbCount: number;
}

interface PipelineStatus {
  project: {
    uprojectPath: string | null;
    exists: boolean;
    availableProjects?: ProjectOption[];
  };
  recipe?: {
    activeId: string;
    available: RecipeOption[];
  };
  blender: {
    host: string;
    port: number;
    reachable: boolean;
    health: 'online' | 'offline' | 'error';
    executablePath: string | null;
    cliAvailable: boolean;
    error: string | null;
  };
  unreal: {
    endpoint: string;
    reachable: boolean;
    health: 'online' | 'offline' | 'error';
    running: boolean;
    executablePath: string | null;
    cliAvailable: boolean;
    toolCount: number;
    tools: string[];
    error: string | null;
  };
  scripts: {
    blenderBundleExists: boolean;
    blenderPyExists: boolean;
    unrealStage1Exists: boolean;
    blenderBundlePath: string;
    unrealStage1Path: string;
  };
  glbs: {
    dir: string;
    readyCount: number;
    totalCount: number;
  };
}

interface PipelineRunResult {
  ok: boolean;
  mode: PipelineMode;
  totalDurationMs: number;
  uprojectPath: string | null;
  steps: PipelineStepResult[];
  manualFallbackPath: string | null;
  error?: string;
}

interface LiveFeedEntry {
  id: string;
  timestamp: string;
  label: string;
  status: 'ok' | 'skipped' | 'error' | 'info';
  durationMs?: number;
  summary: string;
  detail?: string;
}

const MODE_LABELS: Record<PipelineMode, string> = {
  build_full_project: 'Build Full Project',
  full: 'Build Full Project',
  blender_only: 'Rebuild 3D Assets Only',
  ue59_only: 'Build UE 5.9 Only',
  fix_ue59_layout: 'Rebuild Starter Map & Layout',
};

export const JinkyC2cPipelineCard: React.FC<{
  onActivity?: (message: string, detail?: string, tone?: 'normal' | 'error') => void;
}> = ({ onActivity }) => {
  const [status, setStatus] = useState<PipelineStatus | null>(null);
  const [selectedProjectPath, setSelectedProjectPath] = useState<string>('');
  const [selectedRecipeId, setSelectedRecipeId] = useState<string>('');
  const [checking, setChecking] = useState(false);
  const [pendingMode, setPendingMode] = useState<PipelineMode | null>(null);
  const [runningMode, setRunningMode] = useState<PipelineMode | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [manualFallbackPath, setManualFallbackPath] = useState<string | null>(null);
  const [copiedPath, setCopiedPath] = useState(false);
  const [feedOpen, setFeedOpen] = useState(true);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [feed, setFeed] = useState<LiveFeedEntry[]>([]);

  const pushLog = useCallback((entry: Omit<LiveFeedEntry, 'id' | 'timestamp'>) => {
    const now = new Date();
    setFeed((prev) => [
      {
        ...entry,
        id: `${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: now.toLocaleTimeString(),
      },
      ...prev,
    ].slice(0, 60));
  }, []);

  const refreshStatus = useCallback(async (logIt: boolean = false, projectOverride?: string) => {
    setChecking(true);
    try {
      const targetProj = projectOverride ?? selectedProjectPath;
      const qs = targetProj ? `?projectPath=${encodeURIComponent(targetProj)}` : '';
      const response = await fetch(`/api/jinky/game-builder/pipeline/status${qs}`, { cache: 'no-store' });
      const data = (await response.json()) as PipelineStatus & { error?: string };
      if (!response.ok) throw new Error(data.error || 'Could not inspect build pipeline readiness.');
      setStatus(data);
      if (!targetProj && data.project.uprojectPath) {
        setSelectedProjectPath(data.project.uprojectPath);
      }
      if (data.recipe?.activeId && !selectedRecipeId) {
        setSelectedRecipeId(data.recipe.activeId);
      }
      if (logIt) {
        const bMode = data.blender.reachable ? 'MCP online' : data.blender.cliAvailable ? 'headless CLI ready' : 'missing';
        const uMode = data.unreal.reachable ? 'MCP online' : data.unreal.cliAvailable ? (data.unreal.running ? 'running' : 'auto-launch ready') : 'missing';
        pushLog({
          label: 'Checked pipeline readiness',
          status: (data.blender.reachable || data.blender.cliAvailable) && data.unreal.cliAvailable ? 'ok' : 'info',
          summary: `Blender: ${bMode} · UE 5.9: ${uMode} · ${data.glbs.readyCount}/${data.glbs.totalCount} GLBs`,
        });
      }
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : 'Status check failed.';
      pushLog({ label: 'Readiness check failed', status: 'error', summary: msg });
    } finally {
      setChecking(false);
    }
  }, [pushLog, selectedProjectPath, selectedRecipeId]);

  useEffect(() => {
    void refreshStatus(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!runningMode) {
      setElapsedMs(0);
      return;
    }
    const start = Date.now();
    const id = window.setInterval(() => setElapsedMs(Date.now() - start), 100);
    return () => window.clearInterval(id);
  }, [runningMode]);

  const executePipeline = async (mode: PipelineMode) => {
    setPendingMode(null);
    setRunningMode(mode);
    setManualFallbackPath(null);
    pushLog({
      label: MODE_LABELS[mode],
      status: 'info',
      summary: 'Running the game build pipeline automatically…',
    });

    try {
      const response = await fetch('/api/jinky/game-builder/pipeline/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          confirmed: true,
          mode,
          ...(selectedProjectPath ? { projectPath: selectedProjectPath } : {}),
        }),
      });
      const data = (await response.json()) as PipelineRunResult;
      if (response.status >= 400 && !Array.isArray(data.steps)) {
        throw new Error(data.error || 'Build pipeline failed to start.');
      }

      if (data.manualFallbackPath) setManualFallbackPath(data.manualFallbackPath);
      for (const step of [...data.steps].reverse()) {
        pushLog({
          label: step.label,
          status: step.status,
          durationMs: step.durationMs,
          summary: step.summary,
          detail: step.detail,
        });
      }
      onActivity?.(
        data.ok ? `Completed: ${MODE_LABELS[mode]}` : `Needs attention: ${MODE_LABELS[mode]}`,
        `${data.totalDurationMs} ms`,
        data.ok ? 'normal' : 'error',
      );
      await refreshStatus(false, selectedProjectPath);
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : 'Pipeline execution failed.';
      pushLog({ label: MODE_LABELS[mode], status: 'error', summary: msg });
      onActivity?.('Build pipeline failed', msg, 'error');
    } finally {
      setRunningMode(null);
    }
  };

  const copyFallbackPath = async () => {
    if (!manualFallbackPath) return;
    try {
      await navigator.clipboard.writeText(manualFallbackPath);
      setCopiedPath(true);
      window.setTimeout(() => setCopiedPath(false), 1500);
    } catch {
      pushLog({
        label: 'Copy path',
        status: 'error',
        summary: 'Clipboard unavailable — highlight and copy the path shown above.',
      });
    }
  };

  const toggleDetail = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const availableProjects = status?.project.availableProjects ?? [];
  const availableRecipes = status?.recipe?.available ?? [];
  const activeRecipe = availableRecipes.find((r) => r.id === selectedRecipeId) ?? availableRecipes[0];

  return (
    <div className="space-y-2 rounded-md border border-violet-500/40 bg-[#0D1017] p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-violet-100">
          <Rocket className="h-3.5 w-3.5 text-violet-400" />
          <span>Build Pipeline (Blender + UE 5.9)</span>
          <InfoTooltip
            label="Build Full Project"
            description="Reusable one-button automation: checks or creates your target UE 5.9 .uproject, exports the selected recipe's 3D .glb packs (via live Blender MCP or headless CLI when closed), and launches UE 5.9 once to assemble levels, HUD, GameMode, and starter data."
          />
        </div>
        <button
          type="button"
          disabled={checking || runningMode !== null}
          onClick={() => void refreshStatus(true)}
          className="inline-flex items-center gap-1 rounded border border-slate-700 px-1.5 py-0.5 text-[9px] text-slate-300 hover:bg-slate-800 disabled:opacity-40"
        >
          <RefreshCw className={`h-2.5 w-2.5 ${checking ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      <p className="text-[10px] text-slate-400">
        Choose your target UE 5.9 project and build recipe below. Once <code>.glb</code> assets are exported, Blender does not need to stay open — use <strong>Build UE 5.9 Only</strong> to skip re-exporting.
      </p>

      {/* Project & Recipe selectors */}
      <div className="grid gap-1.5 sm:grid-cols-2">
        <label className="space-y-0.5 text-[10px] text-slate-400">
          <span>Target UE 5.9 Project</span>
          {availableProjects.length > 0 ? (
            <select
              value={selectedProjectPath}
              onChange={(e) => {
                const next = e.target.value;
                setSelectedProjectPath(next);
                void refreshStatus(false, next);
              }}
              className="w-full rounded border border-slate-700 bg-[#0A0D12] px-2 py-1 text-[10px] font-mono text-slate-100"
            >
              {availableProjects.map((proj) => (
                <option key={proj.uprojectPath} value={proj.uprojectPath}>
                  {proj.name} ({proj.slug})
                </option>
              ))}
            </select>
          ) : (
            <div className="rounded border border-slate-800 bg-[#0A0D12] px-2 py-1 text-[10px] font-mono text-slate-500">
              {status?.project.uprojectPath || 'Auto-created on first build'}
            </div>
          )}
        </label>
        <label className="space-y-0.5 text-[10px] text-slate-400">
          <span>Build Recipe</span>
          <select
            value={selectedRecipeId || activeRecipe?.id || ''}
            onChange={(e) => setSelectedRecipeId(e.target.value)}
            className="w-full rounded border border-slate-700 bg-[#0A0D12] px-2 py-1 text-[10px] text-slate-100"
          >
            {availableRecipes.length > 0 ? (
              availableRecipes.map((rec) => (
                <option key={rec.id} value={rec.id}>
                  {rec.label}
                </option>
              ))
            ) : (
              <option value="default">Default Recipe</option>
            )}
          </select>
        </label>
      </div>

      {status && (
        <div className="flex flex-wrap items-center gap-1.5 text-[9px] uppercase">
          <span
            className={`rounded border px-1.5 py-0.5 ${
              status.blender.reachable || status.blender.cliAvailable
                ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            Blender: {status.blender.reachable ? 'MCP live' : status.blender.cliAvailable ? 'headless ready' : 'missing'}
          </span>
          <span
            className={`rounded border px-1.5 py-0.5 ${
              status.unreal.reachable || (status.unreal.cliAvailable && !status.unreal.running)
                ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                : status.unreal.running
                  ? 'border-amber-500/40 bg-amber-950/30 text-amber-300'
                  : 'border-slate-700 text-slate-400'
            }`}
          >
            UE 5.9: {status.unreal.reachable ? `MCP (${status.unreal.toolCount})` : status.unreal.running ? 'open (no Py MCP)' : status.unreal.cliAvailable ? 'auto-launch ready' : 'missing'}
          </span>
          <span
            className={`rounded border px-1.5 py-0.5 ${
              status.glbs.readyCount === status.glbs.totalCount
                ? 'border-sky-500/40 bg-sky-950/40 text-sky-300'
                : 'border-amber-500/40 bg-amber-950/30 text-amber-300'
            }`}
          >
            GLBs: {status.glbs.readyCount}/{status.glbs.totalCount}
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={runningMode !== null}
          onClick={() => setPendingMode('build_full_project')}
          className="inline-flex items-center gap-1.5 rounded border border-violet-400/60 bg-violet-600/30 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-violet-600/45 disabled:opacity-40"
        >
          <Rocket className="h-3.5 w-3.5" /> Build Full Project
        </button>
        <button
          type="button"
          disabled={runningMode !== null}
          onClick={() => setPendingMode('ue59_only')}
          className="inline-flex items-center gap-1 rounded border border-sky-500/50 bg-sky-500/15 px-2.5 py-1 text-[10px] font-semibold text-sky-100 hover:bg-sky-500/25 disabled:opacity-40"
        >
          Build UE 5.9 Only
        </button>
        <button
          type="button"
          disabled={runningMode !== null}
          onClick={() => setPendingMode('fix_ue59_layout')}
          className="inline-flex items-center gap-1 rounded border border-amber-500/50 bg-amber-500/15 px-2.5 py-1 text-[10px] font-semibold text-amber-100 hover:bg-amber-500/25 disabled:opacity-40"
        >
          <Wrench className="h-3 w-3" /> Rebuild Starter Map &amp; Layout
        </button>
        <button
          type="button"
          disabled={runningMode !== null}
          onClick={() => setPendingMode('blender_only')}
          className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900/60 px-2 py-1 text-[10px] text-slate-200 hover:bg-slate-800 disabled:opacity-40"
        >
          Rebuild 3D Assets Only
        </button>
      </div>

      {pendingMode && (
        <div role="region" aria-label="Confirm Build Action" className="flex flex-wrap items-center justify-between gap-2 rounded border border-violet-500/50 bg-violet-950/35 px-2.5 py-1.5 text-[10px] text-violet-100">
          <span>
            Approve <strong>{MODE_LABELS[pendingMode]}</strong>?{' '}
            {pendingMode === 'fix_ue59_layout'
              ? 'Reuses your exported .glb assets and rebuilds the primary starter map with flat grounding.'
              : pendingMode === 'ue59_only'
                ? 'Skips Blender and opens UE 5.9 once to rebuild all recipe maps, HUD, GameMode, and starter data using your existing .glb assets.'
                : pendingMode === 'blender_only'
                  ? `Rebuilds & exports all ${activeRecipe ? `${activeRecipe.blenderPackCount} Blender packs (${activeRecipe.glbCount} GLBs)` : 'registered Blender packs'} with no duplicates.`
                  : `Runs project check → ${activeRecipe ? `${activeRecipe.blenderPackCount} Blender packs (${activeRecipe.glbCount} GLBs)` : '3D asset packs'} → single UE 5.9 build of all maps, HUD, and GameMode.`}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void executePipeline(pendingMode)}
              className="rounded border border-emerald-500/50 bg-emerald-600/35 px-2.5 py-0.5 font-semibold text-emerald-100 hover:bg-emerald-600/50"
            >
              Approve &amp; Run
            </button>
            <button
              type="button"
              onClick={() => setPendingMode(null)}
              className="rounded border border-slate-700 px-2 py-0.5 text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {runningMode && (
        <p role="status" className="text-[10px] text-sky-300">
          Running <strong>{MODE_LABELS[runningMode]}</strong>… {(elapsedMs / 1000).toFixed(1)}s elapsed
        </p>
      )}

      {manualFallbackPath && (
        <div role="alert" className="space-y-1 rounded border border-amber-500/45 bg-amber-950/25 px-2.5 py-1.5 text-[10px] text-amber-100">
          <p>
            Tip: close UE 5.9 and run the build again so Jinky can auto-launch and execute it automatically — or run it inside UE 5.9 via <strong>Tools → Execute Python Script…</strong>:
          </p>
          <div className="flex items-center gap-1.5">
            <code className="min-w-0 flex-1 truncate rounded bg-[#07090D] px-1.5 py-0.5 font-mono text-[10px] text-amber-200">
              {manualFallbackPath}
            </code>
            <button
              type="button"
              onClick={() => void copyFallbackPath()}
              className="inline-flex shrink-0 items-center gap-1 rounded border border-amber-500/40 px-1.5 py-0.5 text-[9px] hover:bg-amber-500/20"
            >
              {copiedPath ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
              {copiedPath ? 'Copied' : 'Copy path'}
            </button>
          </div>
        </div>
      )}

      {/* Docked Live Action Feed */}
      <div className="rounded border border-slate-800 bg-[#080A0F]">
        <div className="flex items-center justify-between border-b border-slate-800/80 px-2 py-1 text-[9px] uppercase tracking-wide text-slate-400">
          <button
            type="button"
            onClick={() => setFeedOpen((open) => !open)}
            className="inline-flex items-center gap-1 font-semibold hover:text-slate-200"
          >
            {feedOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            Live Action Feed ({feed.length})
          </button>
          <button
            type="button"
            disabled={feed.length === 0}
            onClick={() => setFeed([])}
            className="inline-flex items-center gap-0.5 text-slate-500 hover:text-slate-300 disabled:opacity-40"
          >
            <Trash2 className="h-2.5 w-2.5" /> Clear
          </button>
        </div>

        {feedOpen && (
          <div className="max-h-48 overflow-y-auto divide-y divide-slate-800/70">
            {feed.length === 0 ? (
              <p className="px-2 py-2 text-[10px] text-slate-500">
                No builds run yet. Click <strong>Build Full Project</strong> or <strong>Build UE 5.9 Only</strong> to start.
              </p>
            ) : (
              feed.map((entry) => {
                const tone =
                  entry.status === 'ok'
                    ? 'text-emerald-300'
                    : entry.status === 'error'
                      ? 'text-rose-300'
                      : entry.status === 'skipped'
                        ? 'text-slate-400'
                        : 'text-sky-300';
                const expanded = Boolean(expandedIds[entry.id]);
                return (
                  <div key={entry.id} className="px-2 py-1.5 text-[10px]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className={`font-semibold ${tone}`}>
                        [{entry.status.toUpperCase()}] {entry.label}
                      </span>
                      <span className="font-mono text-[9px] text-slate-500">
                        {entry.durationMs !== undefined ? `${entry.durationMs}ms · ` : ''}
                        {entry.timestamp}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-300">{entry.summary}</p>
                    {entry.detail && (
                      <div className="mt-1">
                        <button
                          type="button"
                          onClick={() => toggleDetail(entry.id)}
                          className="text-[9px] text-slate-500 underline hover:text-slate-300"
                        >
                          {expanded ? 'Hide details' : 'Show details'}
                        </button>
                        {expanded && (
                          <pre className="mt-1 max-h-32 overflow-auto rounded bg-[#05070A] p-1.5 font-mono text-[9px] text-slate-300 whitespace-pre-wrap">
                            {entry.detail}
                          </pre>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
};
