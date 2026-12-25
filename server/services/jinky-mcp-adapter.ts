/**
 * Local-first MCP (Model Context Protocol, JSON-RPC 2.0 2024-11-05) Server Adapter (Phase 23).
 *
 * Security & trust boundaries:
 * - Loopback HTTP endpoints ONLY (`http://127.0.0.1:<port>/...` or `http://localhost:<port>/...`).
 * - No arbitrary command spawning, no remote URLs, no unapproved tool execution.
 * - Explicit per-server enablement AND per-tool allowlist.
 * - Every `tools/call` invocation requires `confirmed: true` from the local UI.
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Express, Request } from 'express';

export const MCP_PROTOCOL_VERSION = '2024-11-05';
export const MAX_MCP_SERVERS = 16;
export const MAX_MCP_ALLOWED_TOOLS = 64;
export const MCP_TIMEOUT_MS = 5000;
export const MCP_TOOL_CALL_TIMEOUT_MS = 60000;
export const MCP_MAX_RESPONSE_BYTES = 256 * 1024;
const MCP_TOOL_NAME_RE = /^[a-zA-Z0-9._:/-]{1,80}$/;

export interface McpDiscoveredTool {
  name: string;
  description: string;
  inputSchemaSummary: string;
}

export interface McpServerConfig {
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

export interface McpConfigFile {
  schemaVersion: 1;
  servers: McpServerConfig[];
}

export interface JinkyMcpAdapterDeps {
  isLocalRequest: (req: Request) => boolean;
  storageDir?: string;
}

export function validateLocalMcpEndpoint(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 260) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:') return null;
  if (parsed.username || parsed.password) return null;
  if (parsed.search || parsed.hash) return null;
  const host = parsed.hostname.toLowerCase();
  if (host !== '127.0.0.1' && host !== 'localhost') return null;
  if (!parsed.port) return null;
  const port = Number(parsed.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  return `${parsed.origin}${parsed.pathname || '/mcp'}`;
}

export function sanitizeMcpToolNames(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const unique = new Set<string>();
  for (const item of raw) {
    if (unique.size >= MAX_MCP_ALLOWED_TOOLS) break;
    if (typeof item !== 'string') continue;
    const name = item.trim();
    if (MCP_TOOL_NAME_RE.test(name)) unique.add(name);
  }
  return [...unique];
}

export function sanitizeMcpServerInput(raw: unknown): { name: string; endpoint: string; enabled: boolean; allowedTools: string[] } | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const input = raw as Record<string, unknown>;
  const name = typeof input.name === 'string' ? input.name.trim().slice(0, 80) : '';
  const endpoint = validateLocalMcpEndpoint(input.endpoint);
  if (!name || !endpoint) return null;
  return {
    name,
    endpoint,
    enabled: input.enabled === true,
    allowedTools: sanitizeMcpToolNames(input.allowedTools),
  };
}

export function isMcpToolAllowed(server: Pick<McpServerConfig, 'enabled' | 'allowedTools'>, toolName: string): boolean {
  if (!server.enabled) return false;
  if (!MCP_TOOL_NAME_RE.test(toolName)) return false;
  return server.allowedTools.includes(toolName);
}

function defaultConfig(): McpConfigFile {
  return { schemaVersion: 1, servers: [] };
}

function loadConfig(configPath: string): McpConfigFile {
  try {
    if (!fs.existsSync(configPath)) return defaultConfig();
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as Partial<McpConfigFile>;
    if (parsed.schemaVersion !== 1 || !Array.isArray(parsed.servers)) return defaultConfig();
    const servers: McpServerConfig[] = [];
    for (const entry of parsed.servers) {
      if (servers.length >= MAX_MCP_SERVERS) break;
      if (!entry || typeof entry !== 'object') continue;
      const endpoint = validateLocalMcpEndpoint(entry.endpoint);
      if (typeof entry.id !== 'string' || !entry.id || typeof entry.name !== 'string' || !endpoint) continue;
      servers.push({
        id: entry.id.slice(0, 80),
        name: entry.name.trim().slice(0, 80),
        endpoint,
        enabled: entry.enabled === true,
        allowedTools: sanitizeMcpToolNames(entry.allowedTools),
        lastHealth:
          entry.lastHealth === 'online' || entry.lastHealth === 'offline' || entry.lastHealth === 'error'
            ? entry.lastHealth
            : 'unknown',
        lastCheckedAt: typeof entry.lastCheckedAt === 'string' ? entry.lastCheckedAt : null,
        lastError: typeof entry.lastError === 'string' ? entry.lastError.slice(0, 300) : null,
        discoveredTools: Array.isArray(entry.discoveredTools)
          ? entry.discoveredTools
              .filter((t): t is McpDiscoveredTool => Boolean(t && typeof t === 'object' && typeof t.name === 'string' && MCP_TOOL_NAME_RE.test(t.name)))
              .slice(0, MAX_MCP_ALLOWED_TOOLS)
              .map((t) => ({
                name: t.name,
                description: typeof t.description === 'string' ? t.description.slice(0, 240) : '',
                inputSchemaSummary: typeof t.inputSchemaSummary === 'string' ? t.inputSchemaSummary.slice(0, 240) : 'object',
              }))
          : [],
      });
    }
    return { schemaVersion: 1, servers };
  } catch {
    return defaultConfig();
  }
}

function saveConfig(configPath: string, config: McpConfigFile): void {
  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  const tmp = `${configPath}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(config, null, 2), 'utf8');
  fs.renameSync(tmp, configPath);
}

export interface McpRpcOptions {
  sessionId?: string | null;
  protocolVersion?: string | null;
  timeoutMs?: number;
  notification?: boolean;
  label?: string;
}

export interface McpRpcResponse {
  result: unknown;
  sessionId: string | null;
}

export interface McpSessionContext {
  sessionId: string | null;
  protocolVersion: string;
}

export function parseMcpPayloadText(
  text: string,
  contentType?: string | null,
): { result?: unknown; error?: { message?: string } } {
  if (Buffer.byteLength(text, 'utf8') > MCP_MAX_RESPONSE_BYTES) {
    throw new Error('MCP response exceeded 256 KB safety limit.');
  }
  const trimmed = text.trim();
  if (!trimmed) return {};
  const isSse = (contentType ?? '').toLowerCase().includes('text/event-stream') || /^event:|^data:/m.test(trimmed);
  if (isSse) {
    const dataLines = trimmed
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trim())
      .filter((payload) => payload && payload !== '[DONE]');
    for (let i = dataLines.length - 1; i >= 0; i -= 1) {
      try {
        return JSON.parse(dataLines[i]) as { result?: unknown; error?: { message?: string } };
      } catch {
        // Keep scanning earlier SSE frames for valid JSON-RPC payload.
      }
    }
    throw new Error('MCP SSE response did not contain a valid JSON-RPC payload.');
  }
  return JSON.parse(trimmed) as { result?: unknown; error?: { message?: string } };
}

export async function postMcpJsonRpc(
  endpoint: string,
  method: string,
  params: Record<string, unknown>,
  id: number | null,
  options: McpRpcOptions = {},
): Promise<McpRpcResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? MCP_TIMEOUT_MS);
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    };
    if (options.sessionId) headers['Mcp-Session-Id'] = options.sessionId;
    if (options.protocolVersion) headers['MCP-Protocol-Version'] = options.protocolVersion;

    const payload = options.notification
      ? { jsonrpc: '2.0', method, params }
      : { jsonrpc: '2.0', id: id ?? 1, method, params };

    const response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const sessionId = response.headers.get('mcp-session-id') || options.sessionId || null;
    if (!response.ok) {
      let detail = '';
      try {
        const errText = await response.text();
        detail = errText.replace(/\s+/g, ' ').trim().slice(0, 240);
      } catch {
        // ignore unreadable error body
      }
      const label = options.label ?? 'local MCP endpoint';
      throw new Error(`HTTP ${response.status} from ${label}${detail ? `: ${detail}` : ''}`);
    }
    if (options.notification || response.status === 202 || response.status === 204) {
      return { result: null, sessionId };
    }
    const text = await response.text();
    const parsed = parseMcpPayloadText(text, response.headers.get('content-type'));
    if (parsed.error) {
      throw new Error(typeof parsed.error.message === 'string' ? parsed.error.message.slice(0, 240) : 'MCP JSON-RPC error');
    }
    return { result: parsed.result, sessionId };
  } finally {
    clearTimeout(timer);
  }
}

export async function initializeMcpSession(
  endpoint: string,
  clientName: string,
  options: { timeoutMs?: number; label?: string } = {},
): Promise<McpSessionContext> {
  const init = await postMcpJsonRpc(
    endpoint,
    'initialize',
    {
      protocolVersion: MCP_PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: clientName, version: '1.0.0' },
    },
    1,
    { timeoutMs: options.timeoutMs, label: options.label },
  );
  const initResult = init.result && typeof init.result === 'object' ? (init.result as { protocolVersion?: unknown }) : null;
  const protocolVersion =
    typeof initResult?.protocolVersion === 'string' && initResult.protocolVersion.trim()
      ? initResult.protocolVersion.trim()
      : MCP_PROTOCOL_VERSION;
  const session: McpSessionContext = { sessionId: init.sessionId, protocolVersion };
  try {
    await postMcpJsonRpc(
      endpoint,
      'notifications/initialized',
      {},
      null,
      {
        sessionId: session.sessionId,
        protocolVersion: session.protocolVersion,
        timeoutMs: options.timeoutMs,
        notification: true,
        label: options.label,
      },
    );
  } catch {
    // Some lightweight stateless servers do not accept notifications/initialized.
  }
  return session;
}

function summarizeInputSchema(schema: unknown): string {
  if (!schema || typeof schema !== 'object' || Array.isArray(schema)) return 'object';
  const props = (schema as { properties?: unknown }).properties;
  if (!props || typeof props !== 'object' || Array.isArray(props)) return 'object';
  const keys = Object.keys(props).slice(0, 8);
  return keys.length > 0 ? `{ ${keys.join(', ')} }` : 'object';
}

export function registerJinkyMcpAdapterServices(app: Express, deps: JinkyMcpAdapterDeps): void {
  const storageDir = deps.storageDir ?? path.join(process.cwd(), 'server', 'storage');
  const configPath = path.join(storageDir, 'jinky-mcp-config.json');

  app.get('/api/jinky/mcp/status', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    const config = loadConfig(configPath);
    return res.json({
      protocolVersion: MCP_PROTOCOL_VERSION,
      loopbackOnly: true,
      serverCount: config.servers.length,
      servers: config.servers,
    });
  });

  app.post('/api/jinky/mcp/servers', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    const sanitized = sanitizeMcpServerInput(req.body);
    if (!sanitized) {
      return res.status(400).json({ error: 'Provide a server name and loopback http://127.0.0.1:<port>/... or http://localhost:<port>/... endpoint.' });
    }
    const config = loadConfig(configPath);
    if (config.servers.length >= MAX_MCP_SERVERS) {
      return res.status(400).json({ error: `Maximum of ${MAX_MCP_SERVERS} local MCP servers reached.` });
    }
    const server: McpServerConfig = {
      id: crypto.randomUUID(),
      name: sanitized.name,
      endpoint: sanitized.endpoint,
      enabled: sanitized.enabled,
      allowedTools: sanitized.allowedTools,
      lastHealth: 'unknown',
      lastCheckedAt: null,
      lastError: null,
      discoveredTools: [],
    };
    config.servers.push(server);
    saveConfig(configPath, config);
    return res.status(201).json({ server });
  });

  app.delete('/api/jinky/mcp/servers/:id', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    const config = loadConfig(configPath);
    const before = config.servers.length;
    config.servers = config.servers.filter((s) => s.id !== req.params.id);
    if (config.servers.length === before) return res.status(404).json({ error: 'MCP server not found.' });
    saveConfig(configPath, config);
    return res.json({ removed: true });
  });

  app.post('/api/jinky/mcp/servers/:id/allow-tools', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    const config = loadConfig(configPath);
    const server = config.servers.find((s) => s.id === req.params.id);
    if (!server) return res.status(404).json({ error: 'MCP server not found.' });
    if (typeof req.body?.enabled === 'boolean') server.enabled = req.body.enabled;
    if (Array.isArray(req.body?.allowedTools)) server.allowedTools = sanitizeMcpToolNames(req.body.allowedTools);
    saveConfig(configPath, config);
    return res.json({ server });
  });

  app.post('/api/jinky/mcp/servers/:id/discover', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    const config = loadConfig(configPath);
    const server = config.servers.find((s) => s.id === req.params.id);
    if (!server) return res.status(404).json({ error: 'MCP server not found.' });
    const checkedAt = new Date().toISOString();
    try {
      const session = await initializeMcpSession(server.endpoint, 'PanelForge-Jinky');
      const { result: listRes } = await postMcpJsonRpc(
        server.endpoint,
        'tools/list',
        {},
        2,
        { sessionId: session.sessionId, protocolVersion: session.protocolVersion },
      );
      const listResult = listRes as { tools?: unknown[] } | null;
      const rawTools = Array.isArray(listResult?.tools) ? listResult.tools : [];
      server.discoveredTools = rawTools
        .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object' && typeof (t as Record<string, unknown>).name === 'string' && MCP_TOOL_NAME_RE.test((t as Record<string, unknown>).name as string)))
        .slice(0, MAX_MCP_ALLOWED_TOOLS)
        .map((t) => ({
          name: String(t.name),
          description: typeof t.description === 'string' ? t.description.slice(0, 240) : '',
          inputSchemaSummary: summarizeInputSchema(t.inputSchema),
        }));
      server.lastHealth = 'online';
      server.lastError = null;
      server.lastCheckedAt = checkedAt;
      saveConfig(configPath, config);
      return res.json({ server, discoveredCount: server.discoveredTools.length });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to reach local MCP endpoint.';
      const isAbortOrConn = /abort|fetch failed|ECONNREFUSED|ECONNRESET/i.test(msg);
      server.lastHealth = isAbortOrConn ? 'offline' : 'error';
      server.lastError = msg.slice(0, 300);
      server.lastCheckedAt = checkedAt;
      saveConfig(configPath, config);
      return res.status(503).json({ server, error: server.lastError });
    }
  });

  app.post('/api/jinky/mcp/servers/:id/call', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    const config = loadConfig(configPath);
    const server = config.servers.find((s) => s.id === req.params.id);
    if (!server) return res.status(404).json({ error: 'MCP server not found.' });
    const toolName = typeof req.body?.tool === 'string' ? req.body.tool.trim() : '';
    if (!isMcpToolAllowed(server, toolName)) {
      return res.status(403).json({ error: 'Tool is not enabled or allowlisted on this local MCP server.' });
    }
    if (req.body?.confirmed !== true) {
      return res.status(400).json({ error: 'Explicit user confirmation (confirmed: true) is required before calling an MCP tool.' });
    }
    const args = req.body?.arguments && typeof req.body.arguments === 'object' && !Array.isArray(req.body.arguments)
      ? (req.body.arguments as Record<string, unknown>)
      : {};
    try {
      const session = await initializeMcpSession(server.endpoint, 'PanelForge-Jinky');
      const { result } = await postMcpJsonRpc(
        server.endpoint,
        'tools/call',
        { name: toolName, arguments: args },
        3,
        {
          sessionId: session.sessionId,
          protocolVersion: session.protocolVersion,
          timeoutMs: MCP_TOOL_CALL_TIMEOUT_MS,
        },
      );
      return res.json({ ok: true, serverId: server.id, tool: toolName, result });
    } catch (error) {
      return res.status(502).json({ error: error instanceof Error ? error.message : 'MCP tool call failed.' });
    }
  });
}
