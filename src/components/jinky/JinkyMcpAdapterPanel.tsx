import React, { useCallback, useEffect, useState } from 'react';
import { Plug, Plus, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { InfoTooltip } from '../help/InfoTooltip';
import { useInlineConfirm } from '../common/InlineConfirmDialog';

interface McpDiscoveredTool {
  name: string;
  description: string;
  inputSchemaSummary: string;
}

interface McpServerConfig {
  id: string;
  name: string;
  endpoint: string;
  enabled: boolean;
  allowedTools: string[];
  lastHealth: 'unknown' | 'online' | 'offline' | 'error';
  lastCheckedAt: string | null;
  lastError: string | null;
  discoveredTools: McpDiscoveredTool[];
}

export const JinkyMcpAdapterPanel: React.FC<{
  onActivity?: (message: string, detail?: string, tone?: 'normal' | 'error') => void;
}> = ({ onActivity }) => {
  const { requestConfirm, confirmDialog } = useInlineConfirm();
  const [servers, setServers] = useState<McpServerConfig[]>([]);
  const [name, setName] = useState('');
  const [endpoint, setEndpoint] = useState('http://127.0.0.1:8787/mcp');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/jinky/mcp/status', { cache: 'no-store' });
      const data = await response.json() as { servers?: McpServerConfig[]; error?: string };
      if (!response.ok) throw new Error(data.error || 'Could not load MCP status.');
      setServers(Array.isArray(data.servers) ? data.servers : []);
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load MCP status.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const addServer = async () => {
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/jinky/mcp/servers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), endpoint: endpoint.trim(), enabled: false, allowedTools: [] }),
      });
      const data = await response.json() as { server?: McpServerConfig; error?: string };
      if (!response.ok || !data.server) throw new Error(data.error || 'Could not register MCP server.');
      setServers((prev) => [...prev, data.server!]);
      setName('');
      setNotice(`Registered "${data.server.name}" (disabled until you enable and allowlist tools).`);
      onActivity?.('Registered local MCP server', `${data.server.name} · ${data.server.endpoint}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not register MCP server.');
    }
  };

  const updateAllowlist = async (server: McpServerConfig, patch: { enabled?: boolean; allowedTools?: string[] }) => {
    setBusyId(server.id);
    setError('');
    try {
      const response = await fetch(`/api/jinky/mcp/servers/${encodeURIComponent(server.id)}/allow-tools`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = await response.json() as { server?: McpServerConfig; error?: string };
      if (!response.ok || !data.server) throw new Error(data.error || 'Could not update MCP allowlist.');
      setServers((prev) => prev.map((item) => (item.id === server.id ? data.server! : item)));
      onActivity?.('Updated MCP allowlist', `${data.server.name}: ${data.server.allowedTools.length} tools`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update MCP allowlist.');
    } finally {
      setBusyId(null);
    }
  };

  const discoverTools = async (server: McpServerConfig) => {
    setBusyId(server.id);
    setError('');
    setNotice('');
    try {
      const response = await fetch(`/api/jinky/mcp/servers/${encodeURIComponent(server.id)}/discover`, {
        method: 'POST',
      });
      const data = await response.json() as { server?: McpServerConfig; discoveredCount?: number; error?: string };
      if (data.server) setServers((prev) => prev.map((item) => (item.id === server.id ? data.server! : item)));
      if (!response.ok) throw new Error(data.error || 'Local MCP server offline.');
      setNotice(`Discovered ${data.discoveredCount ?? 0} tools from "${server.name}".`);
      onActivity?.('Discovered MCP tools', `${server.name}: ${data.discoveredCount ?? 0} found`);
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : 'Local MCP server offline.';
      setError(msg);
      onActivity?.('MCP discovery failed', msg, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const removeServer = async (server: McpServerConfig) => {
    const ok = await requestConfirm({
      title: `Remove MCP server "${server.name}"?`,
      message: 'This removes the local allowlist entry only. It does not stop any external process.',
      confirmLabel: 'Remove',
      cancelLabel: 'Keep',
      tone: 'danger',
    });
    if (!ok) return;
    setBusyId(server.id);
    try {
      const response = await fetch(`/api/jinky/mcp/servers/${encodeURIComponent(server.id)}`, { method: 'DELETE' });
      if (!response.ok) throw new Error('Could not remove MCP server.');
      setServers((prev) => prev.filter((item) => item.id !== server.id));
      onActivity?.('Removed local MCP server', server.name);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not remove MCP server.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section aria-label="Local MCP Server Adapter" className="rounded-lg border border-slate-800 bg-[#0A0D12] p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-200">
          <Plug className="h-3.5 w-3.5 text-sky-400" />
          <span>Local MCP Server Adapter (loopback only)</span>
          <InfoTooltip
            label="Local MCP Server Adapter"
            description="Connects strictly to user-registered loopback HTTP JSON-RPC 2.0 MCP servers (127.0.0.1 / localhost). New servers start disabled with zero allowlisted tools; every tool invocation requires explicit allowlisting and confirmation. No remote URLs or arbitrary command spawning."
          />
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => void loadStatus()}
          className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-0.5 text-[10px] text-slate-300 hover:bg-slate-800 disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      <div className="grid gap-1.5 sm:grid-cols-[160px_1fr_auto]">
        <input
          value={name}
          maxLength={80}
          placeholder="Server name"
          onChange={(e) => setName(e.target.value)}
          className="rounded border border-slate-700 bg-[#0D1016] px-2 py-1 text-[10px] text-slate-100"
        />
        <input
          value={endpoint}
          maxLength={260}
          placeholder="http://127.0.0.1:8787/mcp"
          onChange={(e) => setEndpoint(e.target.value)}
          className="rounded border border-slate-700 bg-[#0D1016] px-2 py-1 text-[10px] font-mono text-slate-100"
        />
        <button
          type="button"
          disabled={!name.trim() || !endpoint.trim()}
          onClick={() => void addServer()}
          className="inline-flex items-center gap-1 rounded border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-[10px] font-semibold text-sky-100 hover:bg-sky-500/25 disabled:opacity-40"
        >
          <Plus className="h-3 w-3" /> Add server
        </button>
      </div>

      {error && <p role="alert" className="text-[10px] text-rose-300">{error}</p>}
      {notice && <p role="status" className="text-[10px] text-emerald-300">{notice}</p>}

      {servers.length === 0 ? (
        <p className="text-[10px] text-slate-500">No local MCP servers registered. Add a loopback HTTP endpoint (`127.0.0.1` or `localhost`) to discover and allowlist tools.</p>
      ) : (
        <div className="space-y-2">
          {servers.map((server) => (
            <div key={server.id} className="rounded border border-slate-800 bg-[#0D1016] p-2 space-y-1.5 text-[10px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-slate-100">{server.name}</span>
                  <span className="font-mono text-slate-500">{server.endpoint}</span>
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[9px] uppercase ${
                      server.lastHealth === 'online'
                        ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                        : server.lastHealth === 'offline' || server.lastHealth === 'error'
                          ? 'border-amber-500/40 bg-amber-950/30 text-amber-300'
                          : 'border-slate-700 text-slate-400'
                    }`}
                  >
                    {server.lastHealth}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <label className="inline-flex items-center gap-1 text-slate-300">
                    <input
                      type="checkbox"
                      checked={server.enabled}
                      disabled={busyId === server.id}
                      onChange={(e) => void updateAllowlist(server, { enabled: e.target.checked })}
                    />
                    Enabled
                  </label>
                  <button
                    type="button"
                    disabled={busyId === server.id}
                    onClick={() => void discoverTools(server)}
                    className="rounded border border-slate-700 px-2 py-0.5 text-slate-200 hover:bg-slate-800 disabled:opacity-40"
                  >
                    Discover
                  </button>
                  <button
                    type="button"
                    disabled={busyId === server.id}
                    onClick={() => void removeServer(server)}
                    aria-label={`Remove ${server.name}`}
                    className="text-rose-300 hover:text-rose-200"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
              {server.lastError && <p className="text-amber-300">{server.lastError}</p>}
              {server.discoveredTools.length > 0 && (
                <div className="space-y-1 border-t border-slate-800 pt-1.5">
                  <p className="flex items-center gap-1 text-[9px] uppercase tracking-wide text-slate-500">
                    <ShieldCheck className="h-3 w-3 text-emerald-400" /> Tool allowlist ({server.allowedTools.length}/{server.discoveredTools.length})
                  </p>
                  {server.discoveredTools.map((tool) => {
                    const checked = server.allowedTools.includes(tool.name);
                    return (
                      <label key={tool.name} className="flex items-start gap-1.5 text-[10px] text-slate-300">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={busyId === server.id}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...new Set([...server.allowedTools, tool.name])]
                              : server.allowedTools.filter((t) => t !== tool.name);
                            void updateAllowlist(server, { allowedTools: next });
                          }}
                        />
                        <span>
                          <span className="font-mono text-slate-100">{tool.name}</span>{' '}
                          <span className="text-slate-500">{tool.inputSchemaSummary}</span>
                          {tool.description && <span className="block text-slate-400">{tool.description}</span>}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {confirmDialog}
    </section>
  );
};
