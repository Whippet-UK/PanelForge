import React, { useCallback, useEffect, useState } from 'react';
import { Box, Check, Copy, ExternalLink, FolderPlus, Plug, RefreshCw, Save } from 'lucide-react';
import { InfoTooltip } from '../help/InfoTooltip';
import { JinkyC2cPipelineCard } from './JinkyC2cPipelineCard';

interface UnrealMcpConfig {
  schemaVersion: 1;
  unrealDir: string;
  mcpEndpoint: string;
  projectPath: string;
  updatedAt: string | null;
}

interface UnrealEditorStatus {
  executablePath: string | null;
  available: boolean;
  running: boolean;
  runningPids: number[];
  source: string;
  reason: string;
}

interface UnrealMcpProbeResult {
  reachable: boolean;
  health: 'online' | 'offline' | 'error';
  endpoint: string;
  toolCount: number;
  tools: string[];
  error: string | null;
  checkedAt: string;
}

interface UnrealMcpStarterStep {
  step: number;
  title: string;
  prompt: string;
}

interface UnrealStatusResponse {
  config: UnrealMcpConfig;
  editor: UnrealEditorStatus;
  mcp: UnrealMcpProbeResult | null;
  starterPrompts: UnrealMcpStarterStep[];
  error?: string;
}

export const JinkyUnrealMcpPanel: React.FC<{
  onActivity?: (message: string, detail?: string, tone?: 'normal' | 'error') => void;
  onMcpRegistered?: () => void;
  hidePipelineCard?: boolean;
  defaultProjectSlug?: string;
}> = ({ onActivity, onMcpRegistered, hidePipelineCard = false, defaultProjectSlug = 'couch-to-cartel-ue59' }) => {
  const [unrealDir, setUnrealDir] = useState('D:\\Epic Games\\UE_5.9');
  const [mcpEndpoint, setMcpEndpoint] = useState('http://127.0.0.1:8000/mcp');
  const [projectPath, setProjectPath] = useState('');
  const [projectSlug, setProjectSlug] = useState(defaultProjectSlug);
  const [editor, setEditor] = useState<UnrealEditorStatus | null>(null);
  const [mcp, setMcp] = useState<UnrealMcpProbeResult | null>(null);
  const [prompts, setPrompts] = useState<UnrealMcpStarterStep[]>([]);
  const [busy, setBusy] = useState<'check' | 'save' | 'scaffold' | 'launch' | 'register' | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [copiedStep, setCopiedStep] = useState<number | null>(null);

  const loadStatus = useCallback(async (probe: boolean) => {
    setBusy('check');
    if (probe) {
      setError('');
      setNotice('');
    }
    try {
      const response = await fetch(`/api/jinky/unreal/status${probe ? '?probe=1' : ''}`, { cache: 'no-store' });
      const data = (await response.json()) as UnrealStatusResponse;
      if (!response.ok) throw new Error(data.error || 'Could not inspect Unreal Engine 5.9 status.');
      setUnrealDir(data.config.unrealDir);
      setMcpEndpoint(data.config.mcpEndpoint);
      setProjectPath(data.config.projectPath);
      setEditor(data.editor);
      if (data.mcp) setMcp(data.mcp);
      if (Array.isArray(data.starterPrompts)) setPrompts(data.starterPrompts);
      if (probe) {
        const mcpSummary = data.mcp?.reachable
          ? `MCP online (${data.mcp.toolCount} tools).`
          : data.mcp?.error || 'MCP offline.';
        setNotice(`${data.editor.reason} ${mcpSummary}`);
        onActivity?.(
          'Checked Unreal Engine 5.9 & MCP',
          `${data.editor.available ? 'Editor ready' : 'Editor not found'} · ${data.mcp?.health ?? 'unchecked'}`,
          data.mcp?.reachable ? 'normal' : 'error',
        );
      }
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : 'Could not inspect Unreal Engine 5.9 status.';
      if (probe) setError(msg);
      onActivity?.('UE 5.9 status check failed', msg, 'error');
    } finally {
      setBusy(null);
    }
  }, [onActivity]);

  useEffect(() => {
    void loadStatus(false);
  }, [loadStatus]);

  const saveConfig = async () => {
    setBusy('save');
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/jinky/unreal/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ unrealDir, mcpEndpoint, projectPath }),
      });
      const data = (await response.json()) as { config?: UnrealMcpConfig; error?: string };
      if (!response.ok || !data.config) throw new Error(data.error || 'Could not save UE 5.9 settings.');
      setUnrealDir(data.config.unrealDir);
      setMcpEndpoint(data.config.mcpEndpoint);
      setProjectPath(data.config.projectPath);
      setNotice('Saved Unreal Engine 5.9 folder and MCP endpoint.');
      onActivity?.('Saved UE 5.9 MCP config', `${data.config.unrealDir} · ${data.config.mcpEndpoint}`);
      await loadStatus(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save UE 5.9 settings.');
    } finally {
      setBusy(null);
    }
  };

  const scaffoldProject = async () => {
    setBusy('scaffold');
    setError('');
    setNotice('');
    try {
      const slug = projectSlug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'my-ue59-game';
      const response = await fetch('/api/jinky/unreal/scaffold', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug }),
      });
      const data = (await response.json()) as {
        uprojectPath?: string;
        createdFiles?: string[];
        error?: string;
      };
      if (!response.ok || !data.uprojectPath) throw new Error(data.error || 'Could not create UE 5.9 project.');
      setProjectPath(data.uprojectPath);
      setNotice(`Created ${data.uprojectPath} with ModelContextProtocol enabled + local starter files.`);
      onActivity?.('Created UE 5.9 project', data.uprojectPath);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create UE 5.9 project.');
    } finally {
      setBusy(null);
    }
  };

  const registerInMcpAdapter = async () => {
    setBusy('register');
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/jinky/unreal/register-mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mcpEndpoint }),
      });
      const data = (await response.json()) as { alreadyRegistered?: boolean; endpoint?: string; error?: string };
      if (!response.ok) throw new Error(data.error || 'Could not register UE 5.9 MCP server.');
      setNotice(
        data.alreadyRegistered
          ? `UE 5.9 MCP (${data.endpoint}) is already registered in Local MCP Server Adapter.`
          : `Registered UE 5.9 MCP (${data.endpoint}) in Local MCP Server Adapter. Refresh below, click Discover, then enable & allowlist tools.`,
      );
      onActivity?.('Registered UE 5.9 MCP endpoint', data.endpoint ?? mcpEndpoint);
      onMcpRegistered?.();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not register UE 5.9 MCP server.');
    } finally {
      setBusy(null);
    }
  };

  const launchEditor = async () => {
    setBusy('launch');
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/jinky/unreal/launch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ unrealDir, projectPath }),
      });
      const data = (await response.json()) as { message?: string; error?: string };
      if (!response.ok) throw new Error(data.error || 'Could not launch Unreal Engine 5.9.');
      setNotice(data.message || 'Launched Unreal Engine 5.9.');
      onActivity?.('Launched Unreal Engine 5.9', projectPath || unrealDir);
      await loadStatus(false);
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : 'Could not launch Unreal Engine 5.9.';
      setError(msg);
      onActivity?.('UE 5.9 launch failed', msg, 'error');
    } finally {
      setBusy(null);
    }
  };

  const copyPrompt = async (step: UnrealMcpStarterStep) => {
    try {
      await navigator.clipboard.writeText(step.prompt);
      setCopiedStep(step.step);
      setTimeout(() => setCopiedStep((prev) => (prev === step.step ? null : prev)), 1500);
    } catch {
      setError('Clipboard unavailable — copy the prompt text manually.');
    }
  };

  return (
    <section aria-label="Unreal Engine 5.9 MCP Bridge" className="rounded-lg border border-indigo-500/30 bg-[#0A0D12] p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-100">
          <Box className="h-3.5 w-3.5 text-indigo-400" />
          <span>Unreal Engine 5.9 MCP Bridge (100% Free &amp; Local)</span>
          <InfoTooltip
            label="Unreal Engine 5.9 MCP Bridge"
            description="Lets Jinky launch your local Unreal Engine 5.9 install, create a new .uproject with the ModelContextProtocol plugin enabled for any game, and register http://127.0.0.1:8000/mcp in the Local MCP Server Adapter so Jinky can edit scenes live."
          />
        </div>
        <div className="flex items-center gap-1.5 text-[9px] uppercase">
          {editor && (
            <span
              className={`rounded border px-1.5 py-0.5 ${
                editor.running
                  ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                  : editor.available
                    ? 'border-sky-500/40 bg-sky-950/40 text-sky-300'
                    : 'border-amber-500/40 bg-amber-950/30 text-amber-300'
              }`}
            >
              {editor.running ? 'UE Running' : editor.available ? 'UE Found' : 'UE Installing / Missing'}
            </span>
          )}
          {mcp && (
            <span
              className={`rounded border px-1.5 py-0.5 ${
                mcp.reachable
                  ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                  : 'border-slate-700 text-slate-400'
              }`}
            >
              MCP {mcp.reachable ? `Online (${mcp.toolCount})` : mcp.health}
            </span>
          )}
        </div>
      </div>

      <p className="text-[10px] text-slate-400">
        Connects Jinky directly to Unreal Engine 5.9&apos;s built-in local MCP server so she can open UE 5.9, pull <strong>free Fab assets</strong> via <code>FabToolset</code>, build Lumen-lit dioramas, and edit UMG HUD widgets with zero API cost.
      </p>

      <div className="grid gap-1.5 sm:grid-cols-2">
        <label className="space-y-0.5 text-[10px] text-slate-400">
          <span>UE 5.9 Install Folder (or UnrealEditor.exe)</span>
          <input
            value={unrealDir}
            maxLength={320}
            onChange={(e) => setUnrealDir(e.target.value)}
            placeholder="D:\Epic Games\UE_5.9"
            className="w-full rounded border border-slate-700 bg-[#0D1016] px-2 py-1 text-[10px] font-mono text-slate-100"
          />
        </label>
        <label className="space-y-0.5 text-[10px] text-slate-400">
          <span>Local MCP Endpoint (loopback only)</span>
          <input
            value={mcpEndpoint}
            maxLength={260}
            onChange={(e) => setMcpEndpoint(e.target.value)}
            placeholder="http://127.0.0.1:8000/mcp"
            className="w-full rounded border border-slate-700 bg-[#0D1016] px-2 py-1 text-[10px] font-mono text-slate-100"
          />
        </label>
      </div>

      <div className="grid gap-1.5 sm:grid-cols-2">
        <label className="block space-y-0.5 text-[10px] text-slate-400">
          <span>Project `.uproject` Path (optional — auto-filled when created below)</span>
          <input
            value={projectPath}
            maxLength={360}
            onChange={(e) => setProjectPath(e.target.value)}
            placeholder="Click 'Create UE 5.9 Project' or paste your .uproject path"
            className="w-full rounded border border-slate-700 bg-[#0D1016] px-2 py-1 text-[10px] font-mono text-slate-100"
          />
        </label>
        <label className="block space-y-0.5 text-[10px] text-slate-400">
          <span>New Project Folder Slug (for Create UE 5.9 Project)</span>
          <input
            value={projectSlug}
            maxLength={64}
            onChange={(e) => setProjectSlug(e.target.value)}
            placeholder="my-ue59-game"
            className="w-full rounded border border-slate-700 bg-[#0D1016] px-2 py-1 text-[10px] font-mono text-slate-100"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => void loadStatus(true)}
          className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-200 hover:bg-slate-800 disabled:opacity-40"
        >
          <RefreshCw className={`h-3 w-3 ${busy === 'check' ? 'animate-spin' : ''}`} /> Check UE 5.9 &amp; MCP
        </button>
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => void saveConfig()}
          className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-200 hover:bg-slate-800 disabled:opacity-40"
        >
          <Save className="h-3 w-3" /> Save Paths
        </button>
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => void scaffoldProject()}
          className="inline-flex items-center gap-1 rounded border border-indigo-500/40 bg-indigo-500/15 px-2.5 py-1 text-[10px] font-semibold text-indigo-100 hover:bg-indigo-500/25 disabled:opacity-40"
        >
          <FolderPlus className="h-3 w-3" /> Create UE 5.9 Project
        </button>
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => void launchEditor()}
          className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[10px] font-semibold text-emerald-100 hover:bg-emerald-500/25 disabled:opacity-40"
        >
          <ExternalLink className="h-3 w-3" /> Launch UE 5.9
        </button>
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => void registerInMcpAdapter()}
          className="inline-flex items-center gap-1 rounded border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-[10px] font-semibold text-sky-100 hover:bg-sky-500/25 disabled:opacity-40"
        >
          <Plug className="h-3 w-3" /> Register in MCP Adapter
        </button>
      </div>

      {error && <p role="alert" className="text-[10px] text-rose-300">{error}</p>}
      {notice && <p role="status" className="text-[10px] text-emerald-300">{notice}</p>}

      {editor && !editor.available && !notice && (
        <p className="text-[10px] text-amber-300/90">{editor.reason}</p>
      )}

      {!hidePipelineCard && <JinkyC2cPipelineCard onActivity={onActivity} />}

      {prompts.length > 0 && (
        <div className="space-y-1 border-t border-slate-800 pt-2">
          <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-500">
            Focused Step-by-Step Prompts for Local Jinky (smaller calls = cleaner UE tool execution)
          </p>
          <div className="grid gap-1 sm:grid-cols-2">
            {prompts.map((item) => (
              <div key={item.step} className="flex items-start justify-between gap-2 rounded border border-slate-800 bg-[#0D1016] px-2 py-1.5 text-[10px]">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-200">{item.step}. {item.title}</p>
                  <p className="text-[9px] text-slate-400">{item.prompt}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void copyPrompt(item)}
                  aria-label={`Copy prompt step ${item.step}`}
                  className="shrink-0 rounded border border-slate-700 p-1 text-slate-300 hover:bg-slate-800"
                >
                  {copiedStep === item.step ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
