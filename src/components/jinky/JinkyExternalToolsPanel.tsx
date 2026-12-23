import React, { useState } from 'react';
import { ExternalLink, RefreshCw } from 'lucide-react';
import { InfoTooltip } from '../help/InfoTooltip';

type ExternalToolId = 'blender' | 'godot' | 'pixelorama' | 'krita' | 'vscode';

interface ExternalToolStatus {
  id: ExternalToolId;
  name: string;
  role: string;
  envVar: string;
  available: boolean;
  executablePath?: string;
  source?: 'env' | 'env-dir' | 'windows-default' | 'path';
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
  const [launchingId, setLaunchingId] = useState<ExternalToolId | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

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
      const summary = found.length > 0
        ? `Detected ${found.length}/${payload.tools.length} tool(s): ${found.join(', ')}. Phaser offline file: ${payload.phaser.available ? 'ready' : 'not added yet'}.`
        : `No external tools detected automatically yet. Check your .env overrides if installed elsewhere.`;
      setNotice(summary);
      try {
        await record('external_tools.checked', {
          availableTools: found,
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
    setLaunchingId(tool.id);
    setNotice('');
    setError('');
    try {
      const response = await fetch('/api/jinky/external-tools/launch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ toolId: tool.id }),
      });
      const payload = (await response.json()) as { message?: string; executablePath?: string; error?: string };
      if (!response.ok) throw new Error(payload.error || `Could not launch ${tool.name}.`);
      setNotice(payload.message || `Launched ${tool.name}.`);
      try {
        await record('external_tools.launched', {
          toolId: tool.id,
          toolName: tool.name,
          executablePath: payload.executablePath ?? tool.executablePath ?? null,
        });
      } catch {
        // Do not mask a successful launch if history recording fails.
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Could not launch ${tool.name}.`);
    } finally {
      setLaunchingId(null);
    }
  };

  return (
    <details className="mt-3 rounded border border-slate-700 p-2">
      <summary className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-200">
        <span>Creative toolchain (Godot, Blender, Pixelorama, Krita, VS Code &amp; Phaser)</span>
        <InfoTooltip
          label="Creative toolchain"
          description="Checks the real local filesystem on this PC for your installed game and art tools plus an optional offline Phaser JS file. Only allowlisted executables found on disk can be launched—nothing is simulated or run through a shell."
        />
      </summary>
      <p className="mt-2 text-[10px] text-slate-400">
        Auto-checks common Windows paths (including <code>C:\Tools\Godot</code>, <code>C:\Tools\Godbot</code>, <code>C:\Tools\Pixelorama</code>, Blender 5.3, Krita, and VS Code) or your <code>.env</code> overrides. Asset hand-off: export sprites from Pixelorama/Krita as PNG and 3D models from Blender as <code>.glb</code> into Godot&apos;s <code>res://</code> folder.
      </p>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={checking}
          onClick={() => void checkTools()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-slate-600 px-2.5 py-1 text-xs text-slate-100 hover:bg-slate-800 disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${checking ? 'animate-spin' : ''}`} />
          {checking ? 'Checking…' : 'Check installed tools'}
        </button>
        {status && (
          <span className="text-[10px] text-slate-500">
            Last checked {new Date(status.checkedAt).toLocaleTimeString()}
          </span>
        )}
      </div>

      {status && (
        <div className="mt-2 space-y-1.5">
          {status.tools.map((tool) => (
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
                      tool.available
                        ? 'text-[10px] font-medium text-emerald-300'
                        : 'text-[10px] font-medium text-amber-300'
                    }
                  >
                    {tool.available ? 'Detected' : 'Not found'}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[10px] text-slate-500" title={tool.reason}>
                  {tool.reason}
                </p>
              </div>
              <button
                type="button"
                disabled={!tool.available || launchingId !== null}
                onClick={() => void launchTool(tool)}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ExternalLink className="h-3 w-3" />
                {launchingId === tool.id ? 'Opening…' : 'Open'}
              </button>
            </div>
          ))}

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
