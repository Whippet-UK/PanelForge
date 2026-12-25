import React, { useState } from 'react';
import { ExternalLink, RefreshCw, Square, XCircle } from 'lucide-react';
import { InfoTooltip } from '../help/InfoTooltip';

type ExternalToolId = 'blender' | 'godot' | 'unreal' | 'pixelorama' | 'krita' | 'vscode';

interface ExternalToolStatus {
  id: ExternalToolId;
  name: string;
  role: string;
  envVar: string;
  available: boolean;
  executablePath?: string;
  source?: 'env' | 'env-dir' | 'windows-default' | 'path';
  running: boolean;
  runningPids: number[];
  managedByPanelForge: boolean;
  reason: string;
}

interface PhaserLibraryStatus {
  available: boolean;
  envVar: 'PHASER_JS_PATH';
  dropInFolder: string;
  fileName?: string;
  filePath?: string;
  publicUrl?: string;
  sizeBytes?: number;
  source?: 'env' | 'public-vendor';
  reason: string;
}

interface ExternalToolsStatusResponse {
  platform: string;
  checkedAt: string;
  tools: ExternalToolStatus[];
  phaser: PhaserLibraryStatus;
}

export const JinkyExternalToolsPanel: React.FC<{
  record: (type: string, data: Record<string, unknown>) => Promise<void>;
}> = ({ record }) => {
  const [status, setStatus] = useState<ExternalToolsStatusResponse | null>(null);
  const [checking, setChecking] = useState(false);
  const [busyId, setBusyId] = useState<ExternalToolId | 'all' | null>(null);
  const [autoCloseOthers, setAutoCloseOthers] = useState(false);
  const [stuckTools, setStuckTools] = useState<Set<ExternalToolId>>(() => new Set());
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const fetchStatusQuietly = async (): Promise<ExternalToolsStatusResponse | null> => {
    try {
      const response = await fetch('/api/jinky/external-tools/status');
      if (!response.ok) return null;
      const payload = (await response.json()) as ExternalToolsStatusResponse;
      setStatus(payload);
      return payload;
    } catch {
      return null;
    }
  };

  const checkTools = async () => {
    setChecking(true);
    setNotice('');
    setError('');
    try {
      const response = await fetch('/api/jinky/external-tools/status');
      const payload = (await response.json()) as ExternalToolsStatusResponse & { error?: string };
      if (!response.ok) throw new Error(payload.error || 'Could not inspect local creative tools.');
      setStatus(payload);
      const found = payload.tools.filter((tool) => tool.available).map((tool) => tool.name);
      const running = payload.tools.filter((tool) => tool.running).map((tool) => tool.name);
      setStuckTools((prev) => {
        const next = new Set<ExternalToolId>();
        for (const tool of payload.tools) {
          if (prev.has(tool.id) && tool.running) next.add(tool.id);
        }
        return next;
      });
      const summary = found.length > 0
        ? `Detected ${found.length}/${payload.tools.length} tool(s). Running now: ${running.length > 0 ? running.join(', ') : 'none'}. Phaser offline file: ${payload.phaser.available ? 'ready' : 'not added yet'}.`
        : 'No external tools detected automatically yet. Check your .env overrides if installed elsewhere.';
      setNotice(summary);
      try {
        await record('external_tools.checked', {
          availableTools: found,
          runningTools: running,
          phaserAvailable: payload.phaser.available,
          phaserUrl: payload.phaser.publicUrl ?? null,
        });
      } catch {
        // Keep inspection status visible even if session history recording fails.
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not inspect local creative tools.');
    } finally {
      setChecking(false);
    }
  };

  const launchTool = async (tool: ExternalToolStatus) => {
    setBusyId(tool.id);
    setNotice('');
    setError('');
    try {
      const response = await fetch('/api/jinky/external-tools/launch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ toolId: tool.id, closeOthers: autoCloseOthers }),
      });
      const payload = (await response.json()) as {
        message?: string;
        executablePath?: string;
        closedOthers?: Array<{ name: string; stillRunning: boolean }>;
        error?: string;
      };
      if (!response.ok) throw new Error(payload.error || `Could not open ${tool.name}.`);
      setNotice(payload.message || `Opened ${tool.name}.`);
      await fetchStatusQuietly();
      try {
        await record('external_tools.launched', {
          toolId: tool.id,
          toolName: tool.name,
          closeOthers: autoCloseOthers,
          executablePath: payload.executablePath ?? tool.executablePath ?? null,
        });
      } catch {
        // Do not mask a successful launch if history recording fails.
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Could not open ${tool.name}.`);
    } finally {
      setBusyId(null);
    }
  };

  const closeTool = async (tool: ExternalToolStatus, force = false) => {
    setBusyId(tool.id);
    setNotice('');
    setError('');
    try {
      const response = await fetch('/api/jinky/external-tools/close', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ toolId: tool.id, force }),
      });
      const payload = (await response.json()) as {
        message?: string;
        stillRunning?: boolean;
        error?: string;
      };
      if (!response.ok) throw new Error(payload.error || `Could not close ${tool.name}.`);
      setNotice(payload.message || `Closed ${tool.name}.`);
      setStuckTools((prev) => {
        const next = new Set(prev);
        if (payload.stillRunning) next.add(tool.id);
        else next.delete(tool.id);
        return next;
      });
      await fetchStatusQuietly();
      try {
        await record('external_tools.closed', {
          toolId: tool.id,
          toolName: tool.name,
          force,
          stillRunning: Boolean(payload.stillRunning),
        });
      } catch {
        // Do not mask a close result if history recording fails.
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Could not close ${tool.name}.`);
    } finally {
      setBusyId(null);
    }
  };

  const closeAllTools = async () => {
    setBusyId('all');
    setNotice('');
    setError('');
    try {
      const response = await fetch('/api/jinky/external-tools/close-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force: false }),
      });
      const payload = (await response.json()) as { message?: string; error?: string };
      if (!response.ok) throw new Error(payload.error || 'Could not close running tools.');
      setNotice(payload.message || 'Closed running creative tools.');
      await fetchStatusQuietly();
      try {
        await record('external_tools.closed_all', { message: payload.message ?? null });
      } catch {
        // Ignore history logging failures.
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not close running tools.');
    } finally {
      setBusyId(null);
    }
  };

  const runningCount = status ? status.tools.filter((tool) => tool.running).length : 0;

  return (
    <details className="mt-3 rounded border border-slate-700 p-2">
      <summary className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-200">
        <span>Creative toolchain (open / close on demand)</span>
        <InfoTooltip
          label="Creative toolchain"
          description="Checks the real local OS process list and disk paths for Blender 5.3, Godot 4.8, Pixelorama, Krita, VS Code, and optional offline Phaser JS. Open and Close act only on allowlisted tools (graceful close first so apps can ask to save unsaved work). You can also tell Jinky in chat: 'open godot', 'switch to pixelorama', 'close krita', or 'close all tools'."
        />
      </summary>
      <p className="mt-2 text-[10px] text-slate-400">
        Let Jinky open and close apps only when needed instead of keeping everything open. Chat commands (0 tokens): <code>open godot</code>, <code>switch to pixelorama</code>, <code>close krita</code>, <code>close all tools</code>, or <code>/tools</code>.
      </p>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={checking || busyId !== null}
          onClick={() => void checkTools()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-slate-600 px-2.5 py-1 text-xs text-slate-100 hover:bg-slate-800 disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${checking ? 'animate-spin' : ''}`} />
          {checking ? 'Checking…' : 'Check installed tools'}
        </button>
        {runningCount > 0 && (
          <button
            type="button"
            disabled={busyId !== null}
            onClick={() => void closeAllTools()}
            className="inline-flex cursor-pointer items-center gap-1 rounded border border-amber-500/50 bg-amber-500/10 px-2 py-1 text-[11px] text-amber-200 hover:bg-amber-500/20 disabled:opacity-40"
          >
            <Square className="h-3 w-3" />
            {busyId === 'all' ? 'Closing…' : `Close all (${runningCount})`}
          </button>
        )}
        <label className="inline-flex cursor-pointer items-center gap-1.5 text-[10px] text-slate-300" title="When turned on, clicking Open gracefully closes any other running creative tool first to save RAM/VRAM on your PC.">
          <input
            type="checkbox"
            checked={autoCloseOthers}
            onChange={(event) => setAutoCloseOthers(event.target.checked)}
            className="accent-sky-400"
          />
          <span>Auto-close others when opening</span>
        </label>
        {status && (
          <span className="text-[10px] text-slate-500">
            Last checked {new Date(status.checkedAt).toLocaleTimeString()}
          </span>
        )}
      </div>

      {status && (
        <div className="mt-2 space-y-1.5">
          {status.tools.map((tool) => {
            const isBusy = busyId === tool.id || busyId === 'all';
            const showForceClose = tool.running && stuckTools.has(tool.id);
            return (
              <div
                key={tool.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-800 bg-[#0B0F15] px-2 py-1.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-medium text-slate-100">{tool.name}</span>
                    <span className="text-[10px] text-slate-400">{tool.role}</span>
                    <span
                      className={
                        tool.running
                          ? 'text-[10px] font-semibold text-sky-300'
                          : tool.available
                            ? 'text-[10px] font-medium text-emerald-300'
                            : 'text-[10px] font-medium text-amber-300'
                      }
                    >
                      {tool.running ? `Running (${tool.runningPids.length})` : tool.available ? 'Closed (ready)' : 'Not found'}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[10px] text-slate-500" title={tool.reason}>
                    {tool.reason}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {tool.running ? (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void closeTool(tool, false)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded border border-amber-500/50 bg-amber-500/10 px-2 py-1 text-[10px] text-amber-100 hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Square className="h-3 w-3" />
                        {busyId === tool.id ? 'Closing…' : 'Close'}
                      </button>
                      {showForceClose && (
                        <button
                          type="button"
                          disabled={isBusy}
                          title="Terminates the process immediately without saving unsaved work."
                          onClick={() => void closeTool(tool, true)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded border border-rose-500/60 bg-rose-500/15 px-2 py-1 text-[10px] text-rose-200 hover:bg-rose-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <XCircle className="h-3 w-3" />
                          Force
                        </button>
                      )}
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={!tool.available || isBusy}
                      onClick={() => void launchTool(tool)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ExternalLink className="h-3 w-3" />
                      {busyId === tool.id ? 'Opening…' : 'Open'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          <div className="rounded border border-slate-800 bg-[#0B0F15] px-2 py-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium text-slate-100">Phaser 4 (offline JS)</span>
              <span className="text-[10px] text-slate-400">Drop-in folder: <code>public/vendor/phaser/</code></span>
              <span
                className={
                  status.phaser.available
                    ? 'text-[10px] font-medium text-emerald-300'
                    : 'text-[10px] font-medium text-slate-400'
                }
              >
                {status.phaser.available ? 'Ready' : 'Optional / not added'}
              </span>
            </div>
            <p className="mt-0.5 text-[10px] text-slate-500">{status.phaser.reason}</p>
            {status.phaser.publicUrl && (
              <p className="mt-0.5 text-[10px] text-sky-300">
                Local script URL (when running PanelForge): <code>{`http://localhost:3000${status.phaser.publicUrl}`}</code>
              </p>
            )}
          </div>
        </div>
      )}

      {notice && (
        <p role="status" className="mt-2 text-[10px] text-emerald-300">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-[10px] text-rose-300">
          {error}
        </p>
      )}
    </details>
  );
};
